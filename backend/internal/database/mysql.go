package database

import (
	"context"
	"database/sql"
	"errors"
	"net"
	"time"

	"github.com/go-sql-driver/mysql"
	"lastbite/internal/config"
)

// DriverConfig sets UTC on every new pooled connection, not only Go time parsing.
func DriverConfig(cfg config.Config) (*mysql.Config, error) {
	if err := cfg.ValidateDatabase(); err != nil {
		return nil, err
	}
	c := mysql.NewConfig()
	c.User, c.Passwd, c.DBName = cfg.DBUser, cfg.DBPassword, cfg.DBName
	c.Net, c.Addr = "tcp", net.JoinHostPort(cfg.DBHost, cfg.DBPort)
	c.ParseTime, c.Loc = true, time.UTC
	c.Timeout, c.ReadTimeout, c.WriteTimeout = 5*time.Second, 10*time.Second, 10*time.Second
	if err := c.Apply(mysql.Charset("utf8mb4", "utf8mb4_unicode_ci")); err != nil {
		return nil, errors.New("invalid connection encoding")
	}
	c.Params = map[string]string{"time_zone": "'+00:00'"}
	c.MultiStatements = false
	return c, nil
}

func NewMySQL(cfg config.Config) (*sql.DB, error) {
	c, err := DriverConfig(cfg)
	if err != nil {
		return nil, err
	}
	connector, err := mysql.NewConnector(c)
	if err != nil {
		return nil, errors.New("invalid MySQL connection configuration")
	}
	db := sql.OpenDB(connector)
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)
	db.SetConnMaxIdleTime(2 * time.Minute)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	for {
		if err := db.PingContext(ctx); err == nil {
			return db, nil
		}
		select {
		case <-ctx.Done():
			db.Close()
			return nil, errors.New("database unavailable within startup timeout")
		case <-time.After(time.Second):
		}
	}
}
