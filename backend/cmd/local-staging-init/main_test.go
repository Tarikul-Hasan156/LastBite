package main

import (
	"crypto/x509"
	"encoding/pem"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestStagingInitializerPreservesExistingSecretsAndVerifiableTLS(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "private")
	if e := run(dir); e != nil {
		t.Fatal("initialization failed")
	}
	env, e := os.ReadFile(filepath.Join(dir, ".env"))
	if e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(string(env), "SMTP_FROM=20234103156@cse.bubt.edu.bd") || !strings.Contains(string(env), "APP_ENV=staging") {
		t.Fatal("staging mail identity missing")
	}
	roots := x509.NewCertPool()
	ca, e := os.ReadFile(filepath.Join(dir, "ca.crt"))
	if e != nil || !roots.AppendCertsFromPEM(ca) {
		t.Fatal("CA unavailable")
	}
	for _, name := range []string{"mailpit", "frontend"} {
		b, e := os.ReadFile(filepath.Join(dir, name+".crt"))
		if e != nil {
			t.Fatal(e)
		}
		block, _ := pem.Decode(b)
		if block == nil {
			t.Fatal("certificate PEM missing")
		}
		cert, e := x509.ParseCertificate(block.Bytes)
		if e != nil {
			t.Fatal(e)
		}
		host := name
		if name == "frontend" {
			host = "localhost"
		}
		if _, e = cert.Verify(x509.VerifyOptions{Roots: roots, DNSName: host, CurrentTime: time.Now()}); e != nil {
			t.Fatal("local TLS chain invalid")
		}
		if _, e = cert.Verify(x509.VerifyOptions{Roots: roots, DNSName: "unapproved.invalid"}); e == nil {
			t.Fatal("unapproved hostname accepted")
		}
	}
	if e = run(dir); e == nil {
		t.Fatal("existing staging keys overwritten")
	}
	after, e := os.ReadFile(filepath.Join(dir, ".env"))
	if e != nil || string(after) != string(env) {
		t.Fatal("existing credentials changed")
	}
}
