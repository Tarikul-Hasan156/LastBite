package maildelivery

import (
	"context"
	"lastbite/internal/config"
	"testing"
	"time"
)

func testPolicy() DeliveryPolicy {
	now := time.Now().UTC()
	return DeliveryPolicy{ID: "isolated-policy-only", ServerUUID: "isolated-server", AfterID: 10, LastID: 13, Since: now.Add(-time.Minute), Until: now.Add(time.Minute), Recipients: []string{"approved@example.test"}, Templates: []string{"email_verification", "seller_verification"}}
}
func TestUnifiedPolicyRoleAndBoundaries(t *testing.T) {
	p := testPolicy()
	if p.Validate() != nil {
		t.Fatal("valid policy rejected")
	}
	now := time.Now().UTC()
	for _, role := range []string{"consumer", "seller", "admin"} {
		if !p.Eligible(11, "approved@example.test", "email_verification", role, "approved@example.test", now, now, false, true) {
			t.Fatal("existing role verification blocked")
		}
	}
	cases := []struct {
		id                        uint64
		to, template, role, email string
		created, now              time.Time
		verified, active          bool
	}{
		{10, "approved@example.test", "email_verification", "consumer", "approved@example.test", now, now, false, true},
		{14, "approved@example.test", "email_verification", "consumer", "approved@example.test", now, now, false, true},
		{11, "other@example.test", "email_verification", "consumer", "other@example.test", now, now, false, true},
		{11, "approved@example.test", "invented_event", "consumer", "approved@example.test", now, now, false, true},
		{11, "approved@example.test", "email_verification", "consumer", "mismatch@example.test", now, now, false, true},
		{11, "approved@example.test", "email_verification", "consumer", "approved@example.test", p.Since.Add(-time.Second), now, false, true},
		{11, "approved@example.test", "email_verification", "consumer", "approved@example.test", now, p.Until, false, true},
		{11, "approved@example.test", "email_verification", "consumer", "approved@example.test", now, now, true, true},
		{11, "approved@example.test", "email_verification", "consumer", "approved@example.test", now, now, false, false},
		{11, "approved@example.test", "seller_verification", "admin", "approved@example.test", now, now, true, true},
		{11, "approved@example.test", "seller_verification", "consumer", "approved@example.test", now, now, true, true},
	}
	for _, c := range cases {
		if p.Eligible(c.id, c.to, c.template, c.role, c.email, c.created, c.now, c.verified, c.active) {
			t.Fatal("ineligible external notification accepted")
		}
	}
	p.LastID = 1000
	if p.Validate() == nil {
		t.Fatal("unbounded external batch accepted")
	}
	p = testPolicy()
	p.Until = p.Since.Add(2 * time.Hour)
	if p.Validate() == nil {
		t.Fatal("unbounded lifetime accepted")
	}
	p = testPolicy()
	p.Templates = []string{"invented_event"}
	if p.Validate() == nil {
		t.Fatal("new business template accepted")
	}
}
func TestUnifiedDefaultDoesNotNeedGoogleAndRejectsUnexpectedModes(t *testing.T) {
	t.Setenv("EMAIL_DELIVERY_MODE", "")
	if _, e := NewWorkerOutbox(context.Background(), nil, config.AuthConfig{SMTPHost: "mailpit"}, config.Config{}); e != nil {
		t.Fatal("default requires Google credentials")
	}
	if _, e := NewWorkerOutbox(context.Background(), nil, config.AuthConfig{SMTPHost: "smtp.gmail.com"}, config.Config{}); e == nil {
		t.Fatal("implicit external SMTP accepted")
	}
	t.Setenv("EMAIL_DELIVERY_MODE", "unrestricted")
	if _, e := NewWorkerOutbox(context.Background(), nil, config.AuthConfig{}, config.Config{}); e == nil {
		t.Fatal("unrestricted mode accepted")
	}
	t.Setenv("EMAIL_DELIVERY_MODE", "restricted_google")
	t.Setenv("APP_ENV", "development")
	if _, e := NewWorkerOutbox(context.Background(), nil, config.AuthConfig{}, config.Config{}); e == nil {
		t.Fatal("native/development activation accepted")
	}
}

func TestUnifiedPolicyUTCAndDhakaRepresentSameWindow(t *testing.T) {
	parse := func(value string) time.Time {
		t.Helper()
		v, e := time.Parse(time.RFC3339Nano, value)
		if e != nil {
			t.Fatal("test timestamp invalid")
		}
		return v
	}
	p := testPolicy()
	p.Since = parse("2026-11-05T23:52:37.123Z")
	p.Until = p.Since.Add(30 * time.Minute)
	utc := parse("2026-11-05T23:57:32Z")
	dhaka := parse("2026-11-06T05:57:32+06:00")
	for _, now := range []time.Time{utc, dhaka} {
		if !p.Eligible(11, "approved@example.test", "email_verification", "consumer", "approved@example.test", p.Since, now, false, true) {
			t.Fatal("equivalent UTC/Dhaka instant rejected")
		}
	}
	if p.Eligible(11, "approved@example.test", "email_verification", "consumer", "approved@example.test", p.Since, p.Until, false, true) {
		t.Fatal("exact expiry accepted")
	}
	p.Since = parse("2026-11-05T17:52:37Z")
	p.Until = p.Since.Add(30 * time.Minute)
	if p.Eligible(11, "approved@example.test", "email_verification", "consumer", "approved@example.test", p.Since, dhaka, false, true) {
		t.Fatal("old incorrectly generated policy was extended")
	}
}
