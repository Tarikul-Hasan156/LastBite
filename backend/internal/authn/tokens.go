package authn

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"github.com/golang-jwt/jwt/v5"
	"strconv"
	"time"
)

var ErrToken = errors.New("invalid or expired token")

func Random() string {
	b := make([]byte, 32)
	if _, e := rand.Read(b); e != nil {
		panic("secure randomness unavailable")
	}
	return base64.RawURLEncoding.EncodeToString(b)
}
func Family() string {
	b := make([]byte, 16)
	if _, e := rand.Read(b); e != nil {
		panic("secure randomness unavailable")
	}
	b[6] = (b[6] & 15) | 64
	b[8] = (b[8] & 63) | 128
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:])
}
func Hash(raw string) []byte { s := sha256.Sum256([]byte(raw)); return s[:] }
func Seal(key []byte, plain string) (string, error) {
	block, e := aes.NewCipher(key)
	if e != nil {
		return "", e
	}
	g, e := cipher.NewGCM(block)
	if e != nil {
		return "", e
	}
	n := make([]byte, g.NonceSize())
	if _, e = rand.Read(n); e != nil {
		return "", e
	}
	return base64.RawURLEncoding.EncodeToString(g.Seal(n, n, []byte(plain), []byte("lastbite-email-v1"))), nil
}
func Open(key []byte, sealed string) (string, error) {
	b, e := base64.RawURLEncoding.DecodeString(sealed)
	if e != nil {
		return "", ErrToken
	}
	block, e := aes.NewCipher(key)
	if e != nil {
		return "", ErrToken
	}
	g, e := cipher.NewGCM(block)
	if e != nil || len(b) < g.NonceSize() {
		return "", ErrToken
	}
	plain, e := g.Open(nil, b[:g.NonceSize()], b[g.NonceSize():], []byte("lastbite-email-v1"))
	if e != nil {
		return "", ErrToken
	}
	return string(plain), nil
}

type Claims struct {
	Role   string `json:"role"`
	Family string `json:"sid"`
	jwt.RegisteredClaims
}

func Sign(secret string, id uint64, role, family string, now time.Time) (string, error) {
	c := Claims{Role: role, Family: family, RegisteredClaims: jwt.RegisteredClaims{Subject: strconv.FormatUint(id, 10), Issuer: "lastbite", Audience: jwt.ClaimStrings{"lastbite-web"}, IssuedAt: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(now.Add(15 * time.Minute))}}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, c).SignedString([]byte(secret))
}
func Parse(secret, token string, now time.Time) (Claims, error) {
	var c Claims
	_, err := jwt.ParseWithClaims(token, &c, func(t *jwt.Token) (any, error) { return []byte(secret), nil }, jwt.WithValidMethods([]string{"HS256"}), jwt.WithIssuer("lastbite"), jwt.WithAudience("lastbite-web"), jwt.WithExpirationRequired(), jwt.WithIssuedAt(), jwt.WithTimeFunc(func() time.Time { return now }))
	id, e := strconv.ParseUint(c.Subject, 10, 64)
	if err != nil || e != nil || id == 0 || len(c.Family) != 36 || (c.Role != "consumer" && c.Role != "seller" && c.Role != "admin") {
		return Claims{}, ErrToken
	}
	return c, nil
}
func Equal(a, b string) bool { return hmac.Equal([]byte(a), []byte(b)) }
