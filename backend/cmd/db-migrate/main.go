// db-migrate is a deliberately scoped local setup runner. It never drops schemas or forces versions.
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	mysqlDriver "github.com/go-sql-driver/mysql"
	"github.com/golang-migrate/migrate/v4"
	migrateMySQL "github.com/golang-migrate/migrate/v4/database/mysql"
	"github.com/golang-migrate/migrate/v4/source/iofs"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"lastbite/migrations"
	"os"
	"regexp"
	"time"
)

func main() {
	apply := flag.Bool("apply", false, "apply reviewed forward migrations to lastbite")
	create := flag.Bool("create-if-missing", false, "create lastbite only if missing")
	server := flag.String("expected-server-uuid", "", "required identity of the intended server")
	expectedDB := flag.String("expected-database", "lastbite", "explicit intended database; defaults to native lastbite")
	flag.Parse()
	if err := run(*apply, *create, *server, *expectedDB); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
func run(apply, create bool, expected, expectedDB string) error {
	cfg := config.Load()
	if cfg.DBName != expectedDB || !regexp.MustCompile(`^[a-z][a-z0-9_]{0,63}$`).MatchString(expectedDB) || expected == "" {
		return errors.New("explicit matching database and expected server UUID are required")
	}
	c, err := database.DriverConfig(cfg)
	if err != nil {
		return err
	}
	c.DBName = ""
	c.MultiStatements = true
	connector, err := mysqlDriver.NewConnector(c)
	if err != nil {
		return errors.New("migration connection configuration invalid")
	}
	db := sql.OpenDB(connector)
	defer db.Close()
	db.SetMaxOpenConns(1)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	var uuid, version string
	if err = db.QueryRowContext(ctx, `SELECT @@server_uuid,VERSION()`).Scan(&uuid, &version); err != nil {
		return errors.New("cannot authenticate to the configured migration server")
	}
	if uuid != expected {
		return errors.New("server identity mismatch; no schema changes made")
	}
	var exists int
	if db.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name=?`, cfg.DBName).Scan(&exists) != nil {
		return errors.New("cannot inspect intended schema")
	}
	created := false
	if exists == 0 {
		if !create {
			return errors.New("lastbite does not exist; creation must be explicit")
		}
		if _, err = db.ExecContext(ctx, "CREATE DATABASE IF NOT EXISTS `"+cfg.DBName+"` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"); err != nil {
			return errors.New("could not create intended schema")
		}
		created = true
	}
	// Reconnect with an explicit database in the connector, including after reconnects.
	db.Close()
	c.DBName = cfg.DBName
	connector, err = mysqlDriver.NewConnector(c)
	if err != nil {
		return errors.New("cannot configure intended schema")
	}
	db = sql.OpenDB(connector)
	defer db.Close()
	db.SetMaxOpenConns(1)
	var tables, tracking int
	if db.QueryRowContext(ctx, `SELECT COUNT(*),COALESCE(SUM(table_name='schema_migrations'),0) FROM information_schema.tables WHERE table_schema=?`, cfg.DBName).Scan(&tables, &tracking) != nil {
		return errors.New("cannot inspect existing tables")
	}
	if tables > 0 && tracking == 0 {
		return errors.New("existing untracked tables found; refusing to replay migrations")
	}
	if !apply {
		return json.NewEncoder(os.Stdout).Encode(map[string]any{"database": cfg.DBName, "created": created, "server_version": version, "tables": tables, "migrations_applied": false})
	}
	if tracking > 0 {
		var v uint64
		var dirty bool
		if db.QueryRowContext(ctx, `SELECT version,dirty FROM schema_migrations`).Scan(&v, &dirty) != nil || dirty {
			return errors.New("migration history is unreadable or dirty; refusing to continue")
		}
	}
	source, err := iofs.New(migrations.Files, ".")
	if err != nil {
		return errors.New("embedded migration source unavailable")
	}
	driver, err := migrateMySQL.WithInstance(db, &migrateMySQL.Config{DatabaseName: cfg.DBName, MigrationsTable: "schema_migrations"})
	if err != nil {
		return errors.New("migration tracking initialization failed")
	}
	runner, err := migrate.NewWithInstance("iofs", source, "mysql", driver)
	if err != nil {
		return errors.New("migration runner initialization failed")
	}
	defer runner.Close()
	if err = runner.Up(); err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return errors.New("forward migration failed; inspect schema version and dirty state before retrying")
	}
	v, dirty, err := runner.Version()
	if err != nil {
		return errors.New("cannot verify migration result")
	}
	return json.NewEncoder(os.Stdout).Encode(map[string]any{"database": cfg.DBName, "created": created, "server_version": version, "migration_version": v, "dirty": dirty})
}
