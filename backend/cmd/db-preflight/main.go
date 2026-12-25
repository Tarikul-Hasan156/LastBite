// db-preflight performs read-only database inspection; it never loads or prints .env files.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"lastbite/internal/preflight"
	"os"
	"time"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
func run() error {
	db, err := database.NewMySQL(config.Load())
	if err != nil {
		return err
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	report, err := preflight.Inspect(ctx, db)
	if err != nil {
		return err
	}
	e := json.NewEncoder(os.Stdout)
	e.SetIndent("", "  ")
	return e.Encode(report)
}
