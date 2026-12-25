package model

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestPrivateFieldsNotSerialized(t *testing.T) {
	b, err := json.Marshal(User{PasswordHash: "SECRET_HASH", Email: ptr("PRIVATE_EMAIL"), Phone: ptr("PRIVATE_PHONE")})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(b), "SECRET") || strings.Contains(string(b), "PRIVATE") {
		t.Fatal("private account fields serialized")
	}
	b, _ = json.Marshal(VerificationDocument{PrivateStorageKey: "verification/PRIVATE_PROOF", MIMEType: "PRIVATE_MIME"})
	if strings.Contains(string(b), "PRIVATE") {
		t.Fatal("private document fields serialized")
	}
}
func ptr(s string) *string { return &s }
