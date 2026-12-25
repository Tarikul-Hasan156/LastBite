package config

import (
	"strings"
	"testing"
)

func TestStagingEligibilityScope(t *testing.T) {
	t.Setenv("ML_ENABLED", "true")
	t.Setenv("ML_SERVICE_TOKEN", strings.Repeat("t", 40))
	t.Setenv("ML_SERVICE_ADDRESS", "http://172.29.241.2:18090")
	t.Setenv("ML_STAGING_SELLERS", "true")
	t.Setenv("APP_ENV", "staging")
	t.Setenv("DB_NAME", "lastbite_staging")
	t.Setenv("APP_ORIGIN", "https://localhost:3443")
	c, e := LoadMarket()
	if e != nil || !c.AllowsAssessment(98765) {
		t.Fatal("dynamic staging scope", e)
	}
	t.Setenv("APP_ENV", "production")
	if _, e = LoadMarket(); e == nil {
		t.Fatal("staging override outside staging")
	}
}

func TestML24Configuration(t *testing.T) {
	t.Setenv("ML_ENABLED", "false")
	t.Setenv("ML_SERVICE_TOKEN", "")
	c, e := LoadMarket()
	if e != nil || c.MLEnabled {
		t.Fatal("default disabled", e)
	}
	t.Setenv("ML_ENABLED", "true")
	if _, e = LoadMarket(); e == nil {
		t.Fatal("missing controlled posts")
	}
	t.Setenv("ML_PROTOTYPE_POST_IDS", "1,2")
	t.Setenv("ML_SERVICE_TOKEN", strings.Repeat("test-only-", 5))
	t.Setenv("ML_SERVICE_ADDRESS", "http://127.0.0.1:18090")
	c, e = LoadMarket()
	if e != nil || !c.MLEnabled || !c.MLPostIDs[1] {
		t.Fatal("valid private unavailable endpoint must not be dialed during startup", e)
	}
	t.Setenv("ML_SERVICE_ADDRESS", "http://169.254.169.254")
	if _, e = LoadMarket(); e == nil {
		t.Fatal("unsafe endpoint")
	}
}
