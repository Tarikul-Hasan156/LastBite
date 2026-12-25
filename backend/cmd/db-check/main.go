// db-check verifies a configured existing database without creating or migrating it.
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/go-sql-driver/mysql"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"os"
	"time"
)

func main() {
	if err := run(); err != nil {
		var m *mysql.MySQLError
		if errors.As(err, &m) {
			fmt.Fprintf(os.Stderr, "MySQL connection check failed (code %d); no schema changes made\n", m.Number)
		} else {
			fmt.Fprintln(os.Stderr, "Database connection check failed; check configuration and server availability")
		}
		os.Exit(1)
	}
}
func run() error {
	c, err := database.DriverConfig(config.Load())
	if err != nil {
		return err
	}
	connector, err := mysql.NewConnector(c)
	if err != nil {
		return err
	}
	db := sql.OpenDB(connector)
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err = db.PingContext(ctx); err != nil {
		return err
	}
	var name, version, zone, serverID string
	var tables int
	if err = db.QueryRowContext(ctx, `SELECT DATABASE(),VERSION(),@@session.time_zone,@@server_uuid`).Scan(&name, &version, &zone, &serverID); err != nil {
		return err
	}
	if err = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()`).Scan(&tables); err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(struct {
		Database, Version, SessionTimeZone, ServerUUID string
		Tables                                         int
	}{name, version, zone, serverID, tables})
}
