// staging-smtp-test is an opt-in, one-attempt, approved-inbox staging tool.
// It is never started by the application or background worker.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"lastbite/internal/identity"
	"lastbite/internal/maildelivery"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

var stateDir = "/app/smtp-state"

type registration struct {
	Notification  uint64
	User          uint64
	Since         time.Time
	RecipientHash string
}

func digest(s string) string   { v := sha256.Sum256([]byte(s)); return hex.EncodeToString(v[:]) }
func state(name string) string { return filepath.Join(stateDir, name) }
func claim(name string) error {
	f, e := os.OpenFile(state(name), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if e != nil {
		return errors.New("SMTP_TEST_ATTEMPT_ALREADY_CLAIMED")
	}
	defer f.Close()
	_, e = f.WriteString(time.Now().UTC().Format(time.RFC3339))
	return e
}
func save(name string, data any) error {
	b, e := json.Marshal(data)
	if e != nil {
		return e
	}
	return os.WriteFile(state(name), b, 0600)
}
func accepted(recipient string) bool {
	b, e := os.ReadFile(state("basic-accepted.json"))
	return e == nil && string(b) == `"`+digest(recipient)+`"`
}
func main() {
	action := flag.String("action", "status", "status, basic, register, verification, verify")
	flag.Parse()
	if e := run(*action); e != nil {
		code := "SMTP_TEST_FAILED"
		var stage *maildelivery.DeliveryError
		if errors.As(e, &stage) {
			code = stage.Code
		} else if strings.HasPrefix(e.Error(), "SMTP_TEST_") || e.Error() == "WAITING_FOR_OWNER_LINK_CONFIRMATION" {
			code = e.Error()
		}
		fmt.Fprintln(os.Stderr, code)
		os.Exit(1)
	}
}
func run(action string) error {
	if action == "status" {
		fmt.Println("ONE_SHOT_ONLY; MAILPIT_REMAINS_DEFAULT; NO_EMAIL_SENT")
		return nil
	}
	if action != "basic" && action != "register" && action != "verification" && action != "verify" {
		return errors.New("SMTP_TEST_ACTION_REJECTED")
	}
	c, e := config.LoadAuth()
	if e != nil {
		return errors.New("SMTP_TEST_CONFIGURATION_REJECTED")
	}
	scope := config.Load()
	recipient := os.Getenv("SMTP_TEST_APPROVED_RECIPIENT")
	normalized, e := identity.Email(recipient)
	if e != nil || normalized != recipient {
		return errors.New("SMTP_TEST_RECIPIENT_REJECTED")
	}
	sender, e := maildelivery.NewControlledSMTP(c, scope, recipient, os.Getenv("SMTP_TEST_ENABLED") == "true" && os.Getenv("APP_ENV") == "staging")
	if e != nil {
		return e
	}
	db, e := database.NewMySQL(scope)
	if e != nil {
		return errors.New("SMTP_TEST_DATABASE_UNAVAILABLE")
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	var actual string
	if db.QueryRowContext(ctx, "SELECT DATABASE()").Scan(&actual) != nil || actual != "lastbite_staging" {
		return errors.New("SMTP_TEST_DATABASE_SCOPE_REJECTED")
	}
	if action == "basic" {
		if e = claim("basic-attempt"); e != nil {
			return e
		}
		e = sender.SendNotification(ctx, recipient, "LastBite - SMTP Delivery Test", "This is a test email from the LastBite staging environment. No action is required.")
		if e != nil {
			return e
		}
		if e = save("basic-accepted.json", digest(recipient)); e != nil {
			return errors.New("SMTP_TEST_ACCEPTED_STATE_UNCERTAIN")
		}
		fmt.Println("SMTP_SERVER_ACCEPTED_ONE_TEST_MESSAGE; INBOX_RECEIPT_NOT_VERIFIED")
		return nil
	}
	if !accepted(recipient) || os.Getenv("SMTP_TEST_BASIC_RECEIPT_CONFIRMED") != "true" {
		return errors.New("SMTP_TEST_OWNER_RECEIPT_CONFIRMATION_REQUIRED")
	}
	if action == "register" {
		return register(ctx, db, c, recipient)
	}
	var record registration
	b, e := os.ReadFile(state("registration.json"))
	if e != nil || json.Unmarshal(b, &record) != nil || record.Notification == 0 || record.RecipientHash != digest(recipient) {
		return errors.New("SMTP_TEST_REGISTRATION_STATE_REJECTED")
	}
	if action == "verification" {
		if e = claim("verification-attempt"); e != nil {
			return e
		}
		attempted, e := (maildelivery.Outbox{DB: db, Key: c.EmailKey, Mailer: sender}).DeliverVerification(ctx, record.Notification, recipient, record.Since)
		if e != nil {
			return e
		}
		if !attempted {
			return errors.New("SMTP_TEST_NOTIFICATION_UNAVAILABLE")
		}
		fmt.Println("SMTP_SERVER_ACCEPTED_ONE_VERIFICATION_LINK; WAITING_FOR_OWNER_RECEIPT_AND_CLICK")
		return nil
	}
	var verified sql.NullTime
	var owner uint64
	if db.QueryRowContext(ctx, `SELECT id,email_verified_at FROM users WHERE id=? AND email_normalized=? AND created_at>=? AND role='consumer'`, record.User, recipient, record.Since).Scan(&owner, &verified) != nil {
		return errors.New("SMTP_TEST_ACCOUNT_SCOPE_REJECTED")
	}
	if !verified.Valid {
		return errors.New("WAITING_FOR_OWNER_LINK_CONFIRMATION")
	}
	if os.Getenv("SMTP_TEST_VERIFICATION_RECEIPT_CONFIRMED") != "true" {
		return errors.New("SMTP_TEST_OWNER_RECEIPT_CONFIRMATION_REQUIRED")
	}
	// The owner already consumed this new test account's link. Never verify an
	// existing owner account or consume an unverified token automatically.
	var sealed string
	if db.QueryRowContext(ctx, `SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.sealed')) FROM notifications WHERE id=? AND user_id=?`, record.Notification, owner).Scan(&sealed) != nil {
		return errors.New("SMTP_TEST_PAYLOAD_REJECTED")
	}
	link, e := authn.Open(c.EmailKey, sealed)
	if e != nil {
		return errors.New("SMTP_TEST_PAYLOAD_REJECTED")
	}
	u, e := url.Parse(link)
	if e != nil {
		return errors.New("SMTP_TEST_LINK_REJECTED")
	}
	fragment, e := url.ParseQuery(u.Fragment)
	if e != nil {
		return errors.New("SMTP_TEST_LINK_REJECTED")
	}
	if e = post(ctx, c.Origin, "/auth/email/verify", map[string]string{"token": fragment.Get("token")}, 400); e != nil {
		return e
	}
	if e = post(ctx, c.Origin, "/auth/login", map[string]string{"identifier": recipient, "password": os.Getenv("SMTP_TEST_NEW_CONSUMER_PASSWORD")}, 200); e != nil {
		return e
	}
	fmt.Println("OWNER_VERIFIED_NEW_ACCOUNT; REPLAY_REJECTED; LOGIN_PASSED")
	return nil
}
func register(ctx context.Context, db *sql.DB, c config.AuthConfig, recipient string) error {
	var exists int
	if db.QueryRowContext(ctx, `SELECT COUNT(*) FROM users WHERE email_normalized=?`, recipient).Scan(&exists) != nil {
		return errors.New("SMTP_TEST_ACCOUNT_INSPECTION_FAILED")
	}
	if exists != 0 {
		return errors.New("SMTP_TEST_EXISTING_ACCOUNT_PRESERVED_USE_NEW_APPROVED_INBOX")
	}
	password := os.Getenv("SMTP_TEST_NEW_CONSUMER_PASSWORD")
	if len(password) < 12 || len(password) > 72 {
		return errors.New("SMTP_TEST_NEW_PASSWORD_REQUIRED")
	}
	if e := claim("registration-attempt"); e != nil {
		return e
	}
	var since time.Time
	if db.QueryRowContext(ctx, `SELECT UTC_TIMESTAMP(3)`).Scan(&since) != nil {
		return errors.New("SMTP_TEST_CLOCK_UNAVAILABLE")
	}
	if e := post(ctx, c.Origin, "/auth/register/consumer", map[string]string{"name": "SMTP Staging Test Consumer", "email": recipient, "password": password}, 202); e != nil {
		return e
	}
	record := registration{Since: since, RecipientHash: digest(recipient)}
	e := db.QueryRowContext(ctx, `SELECT n.id,u.id FROM users u JOIN notifications n ON n.user_id=u.id WHERE u.email_normalized=? AND u.email_verified_at IS NULL AND u.role='consumer' AND u.created_at>=? AND n.template_key='email_verification' AND n.status='queued' AND n.created_at>=? ORDER BY n.id DESC LIMIT 1`, recipient, since, since).Scan(&record.Notification, &record.User)
	if e != nil {
		return errors.New("SMTP_TEST_NEW_NOTIFICATION_UNAVAILABLE")
	}
	if e = save("registration.json", record); e != nil {
		return errors.New("SMTP_TEST_REGISTRATION_STATE_FAILED")
	}
	fmt.Println("NEW_UNVERIFIED_TEST_CONSUMER_QUEUED; EXISTING_ACCOUNTS_UNCHANGED")
	return nil
}
func post(ctx context.Context, origin, route string, data any, expected int) error {
	client := &http.Client{Timeout: 10 * time.Second, Transport: &http.Transport{Proxy: nil}, CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("redirect refused") }}
	defer client.CloseIdleConnections()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "http://backend:8080/api/v1/auth/csrf", nil)
	req.Header.Set("Origin", origin)
	res, e := client.Do(req)
	if e != nil {
		return errors.New("SMTP_TEST_API_UNAVAILABLE")
	}
	var payload struct {
		CSRF string `json:"csrf_token"`
	}
	decode := json.NewDecoder(io.LimitReader(res.Body, 8192)).Decode(&payload)
	res.Body.Close()
	if res.StatusCode != 200 || decode != nil || payload.CSRF == "" {
		return errors.New("SMTP_TEST_CSRF_UNAVAILABLE")
	}
	body, _ := json.Marshal(data)
	next, _ := http.NewRequestWithContext(ctx, http.MethodPost, "http://backend:8080/api/v1"+route, bytes.NewReader(body))
	next.Header.Set("Origin", origin)
	next.Header.Set("Content-Type", "application/json")
	next.Header.Set("X-CSRF-Token", payload.CSRF)
	for _, cookie := range res.Cookies() {
		if cookie.Name == "__Host-lastbite_csrf" {
			next.AddCookie(cookie)
		}
	}
	response, e := client.Do(next)
	if e != nil {
		return errors.New("SMTP_TEST_API_UNAVAILABLE")
	}
	defer response.Body.Close()
	io.Copy(io.Discard, io.LimitReader(response.Body, 8192))
	if response.StatusCode != expected {
		return errors.New("SMTP_TEST_API_REJECTED")
	}
	return nil
}
