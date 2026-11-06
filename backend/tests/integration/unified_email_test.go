package integration

import (
	"bytes"
	"context"
	"lastbite/internal/authn"
	"lastbite/internal/maildelivery"
	"mime/multipart"
	"net/http"
	"net/url"
	"sync"
	"testing"
	"time"
)

type unifiedDelivery struct{ to, link string }
type unifiedMailer struct {
	mu                sync.Mutex
	deliveries        []unifiedDelivery
	failure           string
	active, maxActive int
	delay             time.Duration
}

func (m *unifiedMailer) Send(_ context.Context, to, link string) error {
	m.mu.Lock()
	m.active++
	if m.active > m.maxActive {
		m.maxActive = m.active
	}
	failure := m.failure
	m.mu.Unlock()
	if m.delay > 0 {
		time.Sleep(m.delay)
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.active--
	m.deliveries = append(m.deliveries, unifiedDelivery{to, link})
	if failure != "" {
		return &maildelivery.DeliveryError{Code: failure}
	}
	return nil
}
func (m *unifiedMailer) SendNotification(ctx context.Context, to, subject, body string) error {
	return m.Send(ctx, to, body)
}
func unifiedPolicy(t *testing.T, h *authHarness, slots uint64, recipients ...string) *maildelivery.DeliveryPolicy {
	t.Helper()
	p := &maildelivery.DeliveryPolicy{ID: authn.Random(), Recipients: recipients, Templates: []string{"email_verification"}}
	if e := h.dbUser.DB.QueryRow(`SELECT COALESCE(MAX(id),0),UTC_TIMESTAMP(3),@@server_uuid FROM notifications`).Scan(&p.AfterID, &p.Since, &p.ServerUUID); e != nil {
		t.Fatal("policy snapshot failed")
	}
	p.LastID = p.AfterID + slots
	p.Until = p.Since.Add(time.Hour)
	return p
}
func unifiedSeller(t *testing.T, h *authHarness, email string) {
	t.Helper()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	for key, value := range map[string]string{"name": "Unified Seller", "email": email, "password": "test-password-strong", "shop_name": "Unified Shop", "address": "Synthetic address", "document_type": "trade_license"} {
		writer.WriteField(key, value)
	}
	document, _ := writer.CreateFormFile("document", "synthetic.pdf")
	document.Write([]byte("%PDF-1.4\nSynthetic only\n%%EOF"))
	writer.Close()
	req, _ := http.NewRequest("POST", h.api.URL+"/api/v1/auth/register/seller", &body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	req.Header.Set("Origin", h.cfg.Origin)
	req.Header.Set("X-CSRF-Token", h.csrf)
	res, e := h.client.Do(req)
	if e != nil {
		t.Fatal("seller registration failed")
	}
	res.Body.Close()
	if res.StatusCode != 202 {
		t.Fatal("seller registration rejected")
	}
}
func TestUnifiedEmailConsumerSellerAdminAndHistoricalFallback(t *testing.T) {
	h := newAuthHarnessOrigin(t, "https://localhost:3443")
	h.register(t, "historical-unified@example.test", "")
	time.Sleep(5 * time.Millisecond)
	recipients := []string{"consumer-unified@example.test", "seller-unified@example.test", "admin-unified@example.test"}
	p := unifiedPolicy(t, h, 3, recipients...)
	h.register(t, recipients[0], "")
	unifiedSeller(t, h, recipients[1])
	if created, e := h.a.ProvisionAdmin(context.Background(), "Unified Private Admin", recipients[2], "test-password-strong"); e != nil || !created {
		t.Fatal("private Admin provisioning failed")
	}
	sender := &unifiedMailer{}
	o := maildelivery.Outbox{DB: h.dbUser.DB, Key: h.cfg.EmailKey, Mailer: h.mail, External: sender, Policy: p}
	for i := 0; i < 4; i++ {
		if attempted, e := o.DeliverOne(context.Background()); e != nil || !attempted {
			t.Fatal("shared outbox failed")
		}
	}
	if len(sender.deliveries) != 3 || len(h.mail.messages) != 1 || h.mail.messages[0].to != "historical-unified@example.test" {
		t.Fatal("historical queue reached external sender or role missing")
	}
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": recipients[0], "password": "test-password-strong"}, 401)
	for _, message := range sender.deliveries {
		u, e := url.Parse(message.link)
		if e != nil || u.Host != "localhost:3443" {
			t.Fatal("wrong verification origin")
		}
		fragment, _ := url.ParseQuery(u.Fragment)
		h.call(t, "POST", "/auth/email/verify", map[string]string{"token": fragment.Get("token")}, 200)
		h.call(t, "POST", "/auth/email/verify", map[string]string{"token": fragment.Get("token")}, 400)
	}
	h.login(t, recipients[0])
	h.call(t, "GET", "/admin/overview", nil, 403)
	h.login(t, recipients[1])
	h.call(t, "POST", "/seller/posts", map[string]string{"status": "live"}, 403)
	h.call(t, "GET", "/admin/overview", nil, 403)
	var status string
	h.dbUser.DB.QueryRow(`SELECT verification_status FROM seller_profiles`).Scan(&status)
	if status != "pending" {
		t.Fatal("email verification approved Seller")
	}
	h.call(t, "POST", "/admin/auth/login", map[string]string{"identifier": recipients[2], "password": "test-password-strong"}, 200)
	h.call(t, "POST", "/auth/register/admin", map[string]string{}, 404)
	if created, e := h.a.ProvisionAdmin(context.Background(), "No overwrite", recipients[2], authn.Random()); e != nil || created {
		t.Fatal("existing Admin recreated")
	}
	h.call(t, "POST", "/auth/email/resend-verification", map[string]string{"email": recipients[0]}, 202)
	var count int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM email_verification_tokens`).Scan(&count)
	if count != 4 {
		t.Fatal("verified account received a new token")
	}
}
func TestUnifiedEmailRoutingFiltersAndRestartBoundary(t *testing.T) {
	h := newAuthHarnessOrigin(t, "https://localhost:3443")
	p := unifiedPolicy(t, h, 2, "approved-filter@example.test")
	h.register(t, "unapproved-filter@example.test", "")
	h.register(t, "approved-filter@example.test", "")
	sender := &unifiedMailer{}
	o := maildelivery.Outbox{DB: h.dbUser.DB, Key: h.cfg.EmailKey, Mailer: h.mail, External: sender, Policy: p}
	for i := 0; i < 2; i++ {
		if _, e := o.DeliverOne(context.Background()); e != nil {
			t.Fatal(e)
		}
	}
	if len(sender.deliveries) != 1 || sender.deliveries[0].to != "approved-filter@example.test" || len(h.mail.messages) != 1 {
		t.Fatal("recipient allowlist bypassed")
	}
	h.register(t, "outside-window@example.test", "")
	copyPolicy := *p
	copyPolicy.Recipients = append(copyPolicy.Recipients, "outside-window@example.test")
	o.Policy = &copyPolicy
	if _, e := o.DeliverOne(context.Background()); e != nil {
		t.Fatal(e)
	}
	if len(sender.deliveries) != 1 || len(h.mail.messages) != 2 {
		t.Fatal("restart widened bounded selection")
	}
	// An existing permitted event excluded from the operator template list stays local.
	var owner uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM users WHERE email_normalized='approved-filter@example.test'`).Scan(&owner)
	sealed, _ := authn.Seal(h.cfg.EmailKey, `{"subject":"Existing event","body":"Synthetic only"}`)
	mustExec(t, h.dbUser.DB, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(?,'email',?,'claim_reserved',JSON_OBJECT('sealed',?),?)`, owner, "approved-filter@example.test", sealed, authn.Random())
	o.Policy = p
	if _, e := o.DeliverOne(context.Background()); e != nil {
		t.Fatal(e)
	}
	if len(sender.deliveries) != 1 {
		t.Fatal("wrong template sent externally")
	}
}
func TestUnifiedEmailAuthFailureFreezesPolicyAndUnknownAcceptanceQuarantines(t *testing.T) {
	h := newAuthHarnessOrigin(t, "https://localhost:3443")
	p := unifiedPolicy(t, h, 3, "first-failure@example.test", "second-failure@example.test", "uncertain@example.test")
	h.register(t, "first-failure@example.test", "")
	h.register(t, "second-failure@example.test", "")
	sender := &unifiedMailer{failure: "SMTP_AUTH_FAILED"}
	o := maildelivery.Outbox{DB: h.dbUser.DB, Key: h.cfg.EmailKey, Mailer: h.mail, External: sender, Policy: p}
	for i := 0; i < 2; i++ {
		if _, e := o.DeliverOne(context.Background()); e != nil {
			t.Fatal(e)
		}
	}
	if len(sender.deliveries) != 1 {
		t.Fatal("failed Google authentication retried across notifications")
	}
	var held int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM notifications WHERE last_error_code='SMTP_AUTH_FAILED' AND status='failed'`).Scan(&held)
	if held != 2 {
		t.Fatal("authentication failure did not remain pending review")
	}
	// A different isolated activation demonstrates uncertain acceptance, not a real retry.
	p = unifiedPolicy(t, h, 1, "uncertain@example.test")
	h.register(t, "uncertain@example.test", "")
	sender = &unifiedMailer{failure: "SMTP_ACCEPTANCE_UNCERTAIN"}
	o.External = sender
	o.Policy = p
	if _, e := o.DeliverOne(context.Background()); e != nil {
		t.Fatal(e)
	}
	restarted := o
	if attempted, e := restarted.DeliverOne(context.Background()); e != nil || attempted {
		t.Fatal("uncertain SMTP acceptance retried on restart")
	}
	if len(sender.deliveries) != 1 {
		t.Fatal("duplicate uncertain delivery")
	}
}
func TestUnifiedEmailConcurrentWorkersAndCrashRecovery(t *testing.T) {
	h := newAuthHarnessOrigin(t, "https://localhost:3443")
	p := unifiedPolicy(t, h, 3, "race-a@example.test", "race-b@example.test", "crash@example.test")
	h.register(t, "race-a@example.test", "")
	h.register(t, "race-b@example.test", "")
	sender := &unifiedMailer{delay: 30 * time.Millisecond}
	o := maildelivery.Outbox{DB: h.dbUser.DB, Key: h.cfg.EmailKey, Mailer: h.mail, External: sender, Policy: p}
	var wg sync.WaitGroup
	errs := make(chan error, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); _, e := o.DeliverOne(context.Background()); errs <- e }()
	}
	wg.Wait()
	close(errs)
	for e := range errs {
		if e != nil {
			t.Fatal("concurrent worker failed")
		}
	}
	for i := 0; i < 2; i++ {
		if _, e := o.DeliverOne(context.Background()); e != nil {
			t.Fatal(e)
		}
	}
	if len(sender.deliveries) != 2 || sender.maxActive != 1 {
		t.Fatal("concurrent external sends were not serialized")
	}
	h.register(t, "crash@example.test", "")
	mustExec(t, h.dbUser.DB, `UPDATE notifications SET status='sending',attempts=1,updated_at=UTC_TIMESTAMP(3)-INTERVAL 6 MINUTE,payload=JSON_SET(payload,'$.delivery',JSON_OBJECT('policy',?,'phase','prepared','transport','restricted_google')) WHERE recipient='crash@example.test'`, p.Fingerprint())
	if _, e := o.DeliverOne(context.Background()); e != nil {
		t.Fatal(e)
	}
	var phase string
	h.dbUser.DB.QueryRow(`SELECT last_error_code FROM notifications WHERE recipient='crash@example.test'`).Scan(&phase)
	if phase != "EMAIL_DELIVERY_REVIEW_REQUIRED" || len(sender.deliveries) != 2 {
		t.Fatal("crash could duplicate an uncertain external attempt")
	}
}

func TestUnifiedEmailSafePreAcceptanceRetryUsesExistingBackoff(t *testing.T) {
	h := newAuthHarnessOrigin(t, "https://localhost:3443")
	p := unifiedPolicy(t, h, 1, "retry-unified@example.test")
	h.register(t, "retry-unified@example.test", "")
	sender := &unifiedMailer{failure: "SMTP_CONNECT_FAILED"}
	o := maildelivery.Outbox{DB: h.dbUser.DB, Key: h.cfg.EmailKey, Mailer: h.mail, External: sender, Policy: p}
	if _, e := o.DeliverOne(context.Background()); e != nil {
		t.Fatal(e)
	}
	var count int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM notifications WHERE status='failed' AND attempts=1 AND next_attempt_at>UTC_TIMESTAMP(3) AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.delivery.phase'))='retry_allowed'`).Scan(&count)
	if count != 1 {
		t.Fatal("safe pre-acceptance failure lost its backoff")
	}
	if attempted, e := o.DeliverOne(context.Background()); e != nil || attempted {
		t.Fatal("backoff bypassed")
	}
	mustExec(t, h.dbUser.DB, `UPDATE notifications SET next_attempt_at=UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE`)
	sender.failure = ""
	if _, e := o.DeliverOne(context.Background()); e != nil {
		t.Fatal(e)
	}
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM notifications WHERE status='sent' AND attempts=2`).Scan(&count)
	if count != 1 || len(sender.deliveries) != 2 {
		t.Fatal("safe retry did not recover")
	}
}
