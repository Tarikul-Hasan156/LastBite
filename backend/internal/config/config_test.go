package config

import "testing"

func TestExistingMySQLSettingsFallback(t *testing.T) {
	t.Setenv("DB_USER", "")
	t.Setenv("DB_PASSWORD", "")
	t.Setenv("DB_NAME", "")
	t.Setenv("MYSQL_USER", "existing-user")
	t.Setenv("MYSQL_PASSWORD", "test-only-value")
	t.Setenv("MYSQL_DATABASE", "existing-db")
	c := Load()
	if c.DBUser != "existing-user" || c.DBPassword != "test-only-value" || c.DBName != "existing-db" {
		t.Fatal("existing MYSQL settings not reused")
	}
}
func TestExplicitDBSettingsTakePrecedence(t *testing.T) {
	t.Setenv("DB_USER", "local-user")
	t.Setenv("DB_PASSWORD", "local-test-value")
	t.Setenv("DB_NAME", "local-db")
	t.Setenv("MYSQL_USER", "docker-user")
	t.Setenv("MYSQL_PASSWORD", "docker-test-value")
	t.Setenv("MYSQL_DATABASE", "docker-db")
	c := Load()
	if c.DBUser != "local-user" || c.DBPassword != "local-test-value" || c.DBName != "local-db" {
		t.Fatal("local DB overrides ignored")
	}
}
