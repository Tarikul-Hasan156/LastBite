package config

import (
	"encoding/base64"
	"strings"
	"testing"
)

func TestSecureDeploymentConfiguration(t *testing.T) {
	t.Setenv("JWT_SECRET", strings.Repeat("j", 40))
	t.Setenv("AUTH_EMAIL_KEY", base64.StdEncoding.EncodeToString([]byte(strings.Repeat("e", 32))))
	t.Setenv("APP_ENV", "staging")
	t.Setenv("SMTP_HOST", "smtp.example.invalid")
	t.Setenv("SMTP_FROM", "LastBite <no-reply@example.invalid>")
	t.Setenv("APP_ORIGIN", "http://localhost:3000")
	if _, e := LoadAuth(); e == nil {
		t.Fatal("staging accepted HTTP")
	}
	t.Setenv("APP_ORIGIN", "https://stage.example.invalid")
	c, e := LoadAuth()
	if e != nil || !c.Production {
		t.Fatal("staging did not enforce secure transport")
	}
	t.Setenv("PICKUP_SECRET_KEY", "")
	if _, e = LoadClaims(); e == nil {
		t.Fatal("secure deployment accepted missing pickup key")
	}
	t.Setenv("APP_ENV", "typo")
	if _, e = LoadAuth(); e == nil {
		t.Fatal("unknown environment accepted")
	}
}
func TestExplicitProxyBoundaries(t *testing.T) {
	for _, v := range []string{"0.0.0.0/0", "::/0", "not-a-network", "*"} {
		t.Setenv("TRUSTED_PROXIES", v)
		if _, _, e := Runtime(); e == nil {
			t.Fatal("unsafe proxy setting accepted")
		}
	}
	t.Setenv("TRUSTED_PROXIES", "127.0.0.1/32")
	t.Setenv("APP_PROCESS", "worker")
	m, p, e := Runtime()
	if e != nil || m != "worker" || len(p) != 1 {
		t.Fatal("valid runtime rejected")
	}
}

func TestRateNamespaceRejectsNativeScope(t *testing.T) {
	t.Setenv("TEST_RATE_NAMESPACE", "qa-run")
	c := Config{DBHost: "127.0.0.1", DBName: "lastbite"}
	if _, e := TestRateNamespace(c, "127.0.0.1:6379", 0, "http://localhost:3000"); e == nil {
		t.Fatal("native namespace override accepted")
	}
	c.DBName = "lastbite_schema_test"
	if _, e := TestRateNamespace(c, "127.0.0.1:6379", 0, "http://localhost:3001"); e == nil {
		t.Fatal("native Redis scope accepted")
	}
	if v, e := TestRateNamespace(c, "127.0.0.1:6379", 1, "http://localhost:3001"); e != nil || v != "qa-run" {
		t.Fatal("isolated scope rejected")
	}
}
