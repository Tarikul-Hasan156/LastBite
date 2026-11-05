package pickup

import (
	"strings"
	"testing"
)

func TestCredentials(t *testing.T) {
	key := []byte(strings.Repeat("k", 32))
	c, e := Generate()
	if e != nil || len(c.OTP) != 6 || len(c.QR) != 43 {
		t.Fatal("generation")
	}
	b, e := Seal(key, "42", c)
	if e != nil {
		t.Fatal(e)
	}
	opened, e := Open(key, "42", b)
	if e != nil || opened != c {
		t.Fatal("authenticated encryption")
	}
	if _, e = Open(key, "43", b); e == nil {
		t.Fatal("claim binding bypass")
	}
	b[len(b)-1] ^= 1
	if _, e = Open(key, "42", b); e == nil {
		t.Fatal("tamper accepted")
	}
	if Equal(Verifier(key, 42, "otp", c.OTP), Verifier(key, 43, "otp", c.OTP)) {
		t.Fatal("verifier not claim-bound")
	}
	if Equal(Verifier(key, 42, "otp", c.OTP), Verifier(key, 42, "qr", c.OTP)) {
		t.Fatal("verifier domains overlap")
	}
}
