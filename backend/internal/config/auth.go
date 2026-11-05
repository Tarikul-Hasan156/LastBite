package config

import (
	"encoding/base64"
	"errors"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type AuthConfig struct {
	Origin, JWTSecret, RedisURL, SMTPHost, SMTPUser, SMTPPassword, SMTPFrom, PrivateRoot string
	SMTPPort                                                                             int
	EmailKey                                                                             []byte
	VerificationTTL                                                                      time.Duration
	Production                                                                           bool
}

func LoadAuth() (AuthConfig, error) {
	c := AuthConfig{Origin: get("APP_ORIGIN", "http://localhost:3000"), JWTSecret: get("JWT_SECRET", ""), RedisURL: get("REDIS_URL", "redis://127.0.0.1:6379/0"), SMTPHost: get("SMTP_HOST", "127.0.0.1"), SMTPUser: get("SMTP_USER", ""), SMTPPassword: get("SMTP_PASSWORD", ""), SMTPFrom: get("SMTP_FROM", "LastBite <no-reply@lastbite.local>"), PrivateRoot: get("PRIVATE_STORAGE_ROOT", "private"), Production: get("APP_ENV", "development") == "production"}
	environment := get("APP_ENV", "development")
	if environment != "development" && environment != "test" && environment != "staging" && environment != "production" {
		return c, errors.New("APP_ENV is invalid")
	}
	c.Production = environment == "staging" || environment == "production"
	if c.Production && (get("SMTP_HOST", "") == "" || get("SMTP_FROM", "") == "") {
		return c, errors.New("secure deployments require explicit SMTP_HOST and SMTP_FROM")
	}
	port, err := strconv.Atoi(get("SMTP_PORT", "1025"))
	if err != nil || port < 1 || port > 65535 {
		return c, errors.New("SMTP_PORT is invalid")
	}
	c.SMTPPort = port
	c.EmailKey, err = base64.StdEncoding.DecodeString(get("AUTH_EMAIL_KEY", ""))
	if err != nil || len(c.EmailKey) != 32 {
		return c, errors.New("AUTH_EMAIL_KEY must encode 32 random bytes")
	}
	mins, err := strconv.Atoi(get("EMAIL_VERIFICATION_TTL_MINUTES", "30"))
	if err != nil || mins < 1 || mins > 1440 {
		return c, errors.New("email verification expiration is invalid")
	}
	c.VerificationTTL = time.Duration(mins) * time.Minute
	return c, c.Validate()
}
func (c AuthConfig) Validate() error {
	u, e := url.Parse(c.Origin)
	if e != nil || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || u.Path != "" || (u.Scheme != "http" && u.Scheme != "https") {
		return errors.New("APP_ORIGIN must be an origin without a path")
	}
	if c.Production && u.Scheme != "https" {
		return errors.New("production APP_ORIGIN must use HTTPS")
	}
	if len(c.JWTSecret) < 32 || strings.Contains(c.JWTSecret, "change_me") {
		return errors.New("JWT_SECRET must be a strong secret of at least 32 bytes")
	}
	if len(c.EmailKey) != 32 {
		return errors.New("email encryption key is invalid")
	}
	if strings.ContainsAny(c.SMTPFrom, "\r\n") || c.SMTPHost == "" {
		return errors.New("SMTP settings are invalid")
	}
	return nil
}
