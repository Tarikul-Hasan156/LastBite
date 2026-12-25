package pickup

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"strconv"
)

type Credentials struct {
	OTP string `json:"otp"`
	QR  string `json:"qr"`
}

func Generate() (Credentials, error) {
	n, e := rand.Int(rand.Reader, big.NewInt(1000000))
	if e != nil {
		return Credentials{}, e
	}
	b := make([]byte, 32)
	if _, e = rand.Read(b); e != nil {
		return Credentials{}, e
	}
	return Credentials{fmt.Sprintf("%06d", n.Int64()), base64.RawURLEncoding.EncodeToString(b)}, nil
}
func derive(key []byte, label string) []byte {
	h := hmac.New(sha256.New, key)
	h.Write([]byte("lastbite-pickup-v1:" + label))
	return h.Sum(nil)
}
func Verifier(key []byte, id uint64, kind, value string) []byte {
	h := hmac.New(sha256.New, derive(key, "verifiers"))
	fmt.Fprintf(h, "%d:%s:%s", id, kind, value)
	return h.Sum(nil)
}
func Equal(a, b []byte) bool { return len(a) == 32 && hmac.Equal(a, b) }
func Seal(key []byte, binding string, c Credentials) ([]byte, error) {
	block, e := aes.NewCipher(derive(key, "encryption"))
	if e != nil {
		return nil, e
	}
	g, e := cipher.NewGCM(block)
	if e != nil {
		return nil, e
	}
	n := make([]byte, g.NonceSize())
	if _, e = rand.Read(n); e != nil {
		return nil, e
	}
	p, e := json.Marshal(c)
	if e != nil {
		return nil, e
	}
	return g.Seal(n, n, p, []byte("lastbite-pickup-v1:"+binding)), nil
}
func Open(key []byte, binding string, sealed []byte) (Credentials, error) {
	var c Credentials
	block, e := aes.NewCipher(derive(key, "encryption"))
	if e != nil {
		return c, e
	}
	g, e := cipher.NewGCM(block)
	if e != nil || len(sealed) < g.NonceSize() {
		return c, errors.New("credential unavailable")
	}
	p, e := g.Open(nil, sealed[:g.NonceSize()], sealed[g.NonceSize():], []byte("lastbite-pickup-v1:"+binding))
	if e != nil {
		return c, errors.New("credential unavailable")
	}
	e = json.Unmarshal(p, &c)
	return c, e
}
func QRValue(id uint64, secret string) string {
	return "lastbite:pickup:v1:" + strconv.FormatUint(id, 10) + ":" + secret
}
