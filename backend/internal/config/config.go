package config

import (
	"errors"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	AppPort    string
	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	JWTSecret  string
}

func Load() Config {
	return Config{
		AppPort:    get("APP_PORT", "8080"),
		DBHost:     get("DB_HOST", "127.0.0.1"),
		DBPort:     get("DB_PORT", "3306"),
		DBUser:     get("DB_USER", get("MYSQL_USER", "lastbite")),
		DBPassword: get("DB_PASSWORD", get("MYSQL_PASSWORD", "")),
		DBName:     get("DB_NAME", get("MYSQL_DATABASE", "lastbite")),
		JWTSecret:  get("JWT_SECRET", ""),
	}
}

func get(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// ValidateDatabase rejects missing settings without including credentials in errors.
func (c Config) ValidateDatabase() error {
	if strings.TrimSpace(c.DBHost) == "" || strings.TrimSpace(c.DBUser) == "" || strings.TrimSpace(c.DBName) == "" {
		return errors.New("DB_HOST, DB_USER and DB_NAME must be configured")
	}
	if c.DBPassword == "" {
		return errors.New("DB_PASSWORD must be configured")
	}
	port, err := strconv.Atoi(c.DBPort)
	if err != nil || port < 1 || port > 65535 {
		return errors.New("DB_PORT must be between 1 and 65535")
	}
	return nil
}
