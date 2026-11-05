package authn

import (
	"github.com/golang-jwt/jwt/v5"
	"strings"
	"testing"
	"time"
)

func TestAccessTokenValidation(t *testing.T) {
	secret := strings.Repeat("s", 48)
	now := time.Now().Truncate(time.Second)
	family := Family()
	token, e := Sign(secret, 12, "consumer", family, now)
	if e != nil {
		t.Fatal(e)
	}
	claims, e := Parse(secret, token, now)
	if e != nil || claims.Subject != "12" || claims.Role != "consumer" {
		t.Fatal("valid JWT rejected")
	}
	if _, e = Parse(secret, token, now.Add(16*time.Minute)); e == nil {
		t.Fatal("expired JWT accepted")
	}
	if _, e = Parse(strings.Repeat("x", 48), token, now); e == nil {
		t.Fatal("wrong signature accepted")
	}
	c := Claims{Role: "consumer", Family: family, RegisteredClaims: jwt.RegisteredClaims{Subject: "12", Issuer: "wrong", Audience: jwt.ClaimStrings{"lastbite-web"}, ExpiresAt: jwt.NewNumericDate(now.Add(time.Minute))}}
	bad, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, c).SignedString([]byte(secret))
	if _, e = Parse(secret, bad, now); e == nil {
		t.Fatal("wrong issuer accepted")
	}
	none, _ := jwt.NewWithClaims(jwt.SigningMethodNone, c).SignedString(jwt.UnsafeAllowNoneSignatureType)
	if _, e = Parse(secret, none, now); e == nil {
		t.Fatal("unsigned JWT accepted")
	}
}
func TestEmailEncryption(t *testing.T) {
	key := []byte(strings.Repeat("k", 32))
	plain := Random()
	sealed, e := Seal(key, plain)
	if e != nil || strings.Contains(sealed, plain) {
		t.Fatal("email token was not protected")
	}
	opened, e := Open(key, sealed)
	if e != nil || opened != plain {
		t.Fatal("envelope decryption failed")
	}
	if _, e = Open([]byte(strings.Repeat("x", 32)), sealed); e == nil {
		t.Fatal("wrong key accepted")
	}
	if Random() == Random() {
		t.Fatal("random token collision")
	}
}
