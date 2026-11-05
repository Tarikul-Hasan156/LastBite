package database

import (
	"lastbite/internal/config"
	"testing"
	"time"
)

func TestDriverConfig(t *testing.T) {
	c, err := DriverConfig(config.Config{DBHost: "::1", DBPort: "3306", DBUser: "test", DBPassword: "p:@/?%word", DBName: "testdb"})
	if err != nil {
		t.Fatal(err)
	}
	if c.Addr != "[::1]:3306" || c.Passwd != "p:@/?%word" || c.Params["time_zone"] != "'+00:00'" || c.Loc != time.UTC || c.MultiStatements {
		t.Fatal("unsafe connection configuration")
	}
}
func TestMissingConfig(t *testing.T) {
	if _, err := DriverConfig(config.Config{}); err == nil {
		t.Fatal("missing settings accepted")
	}
}
