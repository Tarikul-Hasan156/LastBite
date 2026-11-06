// email-policy exposes only read-only aggregate operator metadata, never recipients.
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"os"
	"time"
)

func main() {
	action := flag.String("action", "status", "snapshot or status")
	flag.Parse()
	if run(*action) != nil {
		fmt.Fprintln(os.Stderr, "Email policy inspection failed; no private details displayed.")
		os.Exit(1)
	}
}
func run(action string) error {
	c := config.Load()
	if os.Getenv("APP_ENV") != "staging" || c.DBName != "lastbite_staging" || c.DBHost != "mysql" || c.DBUser != "lastbite_staging" {
		return fmt.Errorf("scope rejected")
	}
	db, e := database.NewMySQL(c)
	if e != nil {
		return e
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	var actual string
	if e = db.QueryRowContext(ctx, `SELECT DATABASE()`).Scan(&actual); e != nil || actual != "lastbite_staging" {
		return fmt.Errorf("scope rejected")
	}
	if action == "snapshot" {
		var snapshot struct {
			AfterID      uint64    `json:"after_id"`
			Since        time.Time `json:"since"`
			ServerUUID   string    `json:"server_uuid"`
			AuthFailures int       `json:"auth_failures"`
		}
		if e = db.QueryRowContext(ctx, `SELECT COALESCE(MAX(id),0),UTC_TIMESTAMP(3),@@server_uuid FROM notifications`).Scan(&snapshot.AfterID, &snapshot.Since, &snapshot.ServerUUID); e != nil {
			return e
		}
		if e = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM notifications WHERE last_error_code='SMTP_AUTH_FAILED' AND status<>'sent'`).Scan(&snapshot.AuthFailures); e != nil {
			return e
		}
		return json.NewEncoder(os.Stdout).Encode(snapshot)
	}
	if action != "status" {
		return fmt.Errorf("unknown action")
	}
	rows, e := db.QueryContext(ctx, `SELECT template_key,status,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.delivery.transport')),'legacy_or_mailpit'),COALESCE(last_error_code,''),COUNT(*) FROM notifications GROUP BY template_key,status,3,4 ORDER BY template_key,status`)
	if e != nil {
		return e
	}
	defer rows.Close()
	type count struct {
		Template, Status, Transport, ErrorCode string
		Count                                  int64
	}
	var values []count
	for rows.Next() {
		var value count
		if e = rows.Scan(&value.Template, &value.Status, &value.Transport, &value.ErrorCode, &value.Count); e != nil {
			return e
		}
		values = append(values, value)
	}
	if e = rows.Err(); e != nil {
		return e
	}
	return json.NewEncoder(os.Stdout).Encode(values)
}
