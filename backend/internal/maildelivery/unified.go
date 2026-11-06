package maildelivery

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"lastbite/internal/config"
	"lastbite/internal/identity"
	"os"
	"strings"
	"time"
)

// Existing business events only. This list does not introduce new notifications.
var ExistingTemplates = map[string]bool{
	"email_verification": true, "seller_verification": true, "post_material_edit": true, "post_cancelled": true,
	"claim_reserved": true, "claim_cancelled": true, "claim_status": true, "claim_reminder": true,
	"moderation_warning": true, "moderation_reactivated": true, "moderation_suspended": true,
	"report_submitted": true, "report_reviewed": true, "moderation_cancelled": true, "moderation_post_hidden": true,
}

// An immutable activation window admits at most LastID-AfterID distinct new
// notifications. Restarting does not advance the watermark or renew expiration.
type DeliveryPolicy struct {
	ID         string    `json:"id"`
	ServerUUID string    `json:"server_uuid"`
	AfterID    uint64    `json:"after_id"`
	LastID     uint64    `json:"last_id"`
	Since      time.Time `json:"since"`
	Until      time.Time `json:"until"`
	Recipients []string  `json:"recipients"`
	Templates  []string  `json:"templates"`
}

func (p DeliveryPolicy) Validate() error {
	if len(p.ID) < 16 || p.ServerUUID == "" || p.LastID <= p.AfterID || p.LastID-p.AfterID > 10 || p.Since.IsZero() || !p.Until.After(p.Since) || p.Until.Sub(p.Since) > time.Hour || len(p.Recipients) == 0 || len(p.Recipients) > 10 || len(p.Templates) == 0 {
		return errors.New("restricted delivery policy invalid")
	}
	for _, r := range p.Recipients {
		normalized, e := identity.Email(r)
		if e != nil || normalized == "" || normalized != r {
			return errors.New("restricted recipient invalid")
		}
	}
	for _, t := range p.Templates {
		if !ExistingTemplates[t] {
			return errors.New("restricted template invalid")
		}
	}
	return nil
}
func (p DeliveryPolicy) Fingerprint() string {
	b, _ := json.Marshal(p)
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}
func (p DeliveryPolicy) Eligible(id uint64, to, template, role, registeredEmail string, created, now time.Time, verified, active bool) bool {
	if id <= p.AfterID || id > p.LastID || created.Before(p.Since) || now.Before(p.Since) || !now.Before(p.Until) || to != registeredEmail {
		return false
	}
	contains := func(values []string, target string) bool {
		for _, v := range values {
			if v == target {
				return true
			}
		}
		return false
	}
	if !contains(p.Recipients, to) || !contains(p.Templates, template) {
		return false
	}
	if template == "email_verification" {
		return active && !verified && (role == "consumer" || role == "seller" || role == "admin")
	}
	if role == "admin" || (role != "consumer" && role != "seller") {
		return false
	}
	if template == "seller_verification" && role != "seller" {
		return false
	}
	return true
}

// NewWorkerOutbox is the one application-wide delivery-mode factory. Only the
// existing authorized staging worker may load restricted Google credentials.
func NewWorkerOutbox(ctx context.Context, db *sql.DB, c config.AuthConfig, scope config.Config) (Outbox, error) {
	mode := os.Getenv("EMAIL_DELIVERY_MODE")
	if mode == "" {
		mode = "mailpit"
	}
	out := Outbox{DB: db, Key: c.EmailKey, Mailer: SMTP{Config: c}}
	if mode == "mailpit" {
		if c.SMTPUser != "" || c.SMTPPassword != "" || (c.SMTPHost != "mailpit" && c.SMTPHost != "localhost" && c.SMTPHost != "127.0.0.1" && c.SMTPHost != "::1") {
			return out, errors.New("Mailpit mode requires an unauthenticated local SMTP sink")
		}
		return out, nil
	}
	if mode != "restricted_google" || os.Getenv("APP_ENV") != "staging" {
		return out, errors.New("email delivery mode invalid")
	}
	data, e := os.ReadFile(os.Getenv("EMAIL_DELIVERY_POLICY_FILE"))
	if e != nil {
		return out, errors.New("restricted policy unavailable")
	}
	var policy DeliveryPolicy
	if json.Unmarshal(data, &policy) != nil || policy.Validate() != nil {
		return out, errors.New("restricted policy invalid")
	}
	for _, r := range policy.Recipients {
		if strings.HasSuffix(r, ".test") || strings.HasSuffix(r, ".invalid") {
			return out, errors.New("restricted real inbox required")
		}
	}
	// Reuse provider validation and the same SMTP primitive, not the one-shot cap.
	if _, e = NewControlledSMTP(c, scope, policy.Recipients[0], true); e != nil {
		return out, e
	}
	var actual, server string
	if db.QueryRowContext(ctx, "SELECT DATABASE(),@@server_uuid").Scan(&actual, &server) != nil || actual != "lastbite_staging" || server != policy.ServerUUID {
		return out, errors.New("restricted database identity mismatch")
	}
	fallback := c
	fallback.SMTPHost = "mailpit"
	fallback.SMTPPort = 1025
	fallback.SMTPUser = ""
	fallback.SMTPPassword = ""
	out.Mailer = SMTP{Config: fallback}
	out.External = SMTP{Config: c}
	out.Policy = &policy
	return out, nil
}
