package integration

import (
	"context"
	"lastbite/internal/maildelivery"
	"sync"
	"testing"
	"time"
)

func TestControlledVerificationDoesNotSendUnrelatedOutbox(t *testing.T) {
	h := newAuthHarnessOrigin(t, "https://localhost:3443")
	h.register(t, "older@example.test", "")
	time.Sleep(5 * time.Millisecond)
	var fence time.Time
	if e := h.dbUser.DB.QueryRow(`SELECT UTC_TIMESTAMP(3)`).Scan(&fence); e != nil {
		t.Fatal(e)
	}
	h.register(t, "approved-new@example.test", "")
	var id uint64
	if e := h.dbUser.DB.QueryRow(`SELECT id FROM notifications WHERE recipient='approved-new@example.test'`).Scan(&id); e != nil {
		t.Fatal(e)
	}
	o := maildelivery.Outbox{DB: h.dbUser.DB, Key: h.cfg.EmailKey, Mailer: h.mail}
	for _, bad := range []struct {
		id        uint64
		recipient string
		since     time.Time
	}{{0, "approved-new@example.test", fence}, {id, "", fence}, {id, "approved-new@example.test", time.Time{}}} {
		if _, e := o.DeliverVerification(context.Background(), bad.id, bad.recipient, bad.since); e == nil {
			t.Fatal("missing scope accepted")
		}
	}
	for _, scope := range []struct {
		recipient string
		since     time.Time
	}{{"unapproved@example.test", fence}, {"approved-new@example.test", fence.Add(time.Hour)}} {
		if sent, e := o.DeliverVerification(context.Background(), id, scope.recipient, scope.since); e != nil || sent {
			t.Fatal("unapproved notification attempted")
		}
	}
	if sent, e := o.DeliverVerification(context.Background(), id, "approved-new@example.test", fence); e != nil || !sent {
		t.Fatal("approved fresh notification not delivered")
	}
	if len(h.mail.messages) != 1 || h.mail.messages[0].to != "approved-new@example.test" {
		t.Fatal("unrelated recipient was selected")
	}
	var queued int
	if h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM notifications WHERE recipient='older@example.test' AND status='queued' AND attempts=0`).Scan(&queued) != nil || queued != 1 {
		t.Fatal("unrelated queue changed")
	}
	var verified int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM users WHERE email_verified_at IS NOT NULL`).Scan(&verified)
	if verified != 0 {
		t.Fatal("delivery marked an account verified")
	}
	if sent, e := o.DeliverVerification(context.Background(), id, "approved-new@example.test", fence); e != nil || sent {
		t.Fatal("sent notification replayed")
	}
}
func TestControlledVerificationExpiredTokenAndFailure(t *testing.T) {
	h := newAuthHarnessOrigin(t, "https://localhost:3443")
	var fence time.Time
	h.dbUser.DB.QueryRow(`SELECT UTC_TIMESTAMP(3)`).Scan(&fence)
	h.register(t, "expired-controlled@example.test", "")
	var id uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM notifications WHERE recipient='expired-controlled@example.test'`).Scan(&id)
	mustExec(t, h.dbUser.DB, `UPDATE email_verification_tokens SET created_at=UTC_TIMESTAMP(3)-INTERVAL 2 HOUR,expires_at=UTC_TIMESTAMP(3)-INTERVAL 1 HOUR`)
	if _, e := h.outbox.DeliverVerification(context.Background(), id, "expired-controlled@example.test", fence); e == nil {
		t.Fatal("expired link sent")
	}
	if len(h.mail.messages) != 0 {
		t.Fatal("expired token reached mail provider")
	}
	h.register(t, "failure-controlled@example.test", "")
	h.dbUser.DB.QueryRow(`SELECT id FROM notifications WHERE recipient='failure-controlled@example.test'`).Scan(&id)
	sender := &phaseSixMailer{fail: true}
	o := maildelivery.Outbox{DB: h.dbUser.DB, Key: h.cfg.EmailKey, Mailer: sender}
	attempted, e := o.DeliverVerification(context.Background(), id, "failure-controlled@example.test", fence)
	if !attempted || e == nil {
		t.Fatal("controlled delivery failure was hidden")
	}
	var failed int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM notifications WHERE id=? AND status='failed' AND attempts=1 AND next_attempt_at IS NOT NULL`, id).Scan(&failed)
	if failed != 1 {
		t.Fatal("failure was not durably scheduled")
	}
}
func TestControlledVerificationConcurrentClaimAndVerifiedAccount(t *testing.T) {
	h := newAuthHarnessOrigin(t, "https://localhost:3443")
	var fence time.Time
	h.dbUser.DB.QueryRow(`SELECT UTC_TIMESTAMP(3)`).Scan(&fence)
	h.register(t, "race-controlled@example.test", "")
	var id uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM notifications`).Scan(&id)
	results := make(chan bool, 2)
	errs := make(chan error, 2)
	var wg sync.WaitGroup
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			sent, e := h.outbox.DeliverVerification(context.Background(), id, "race-controlled@example.test", fence)
			results <- sent
			errs <- e
		}()
	}
	wg.Wait()
	close(results)
	close(errs)
	count := 0
	for sent := range results {
		if sent {
			count++
		}
	}
	for e := range errs {
		if e != nil {
			t.Fatal("concurrent scoped delivery failed")
		}
	}
	if count != 1 || len(h.mail.messages) != 1 {
		t.Fatal("same notification delivered concurrently")
	}
	raw := h.verify(t, "race-controlled@example.test")
	_ = raw // Verification used the real POST endpoint; the original token remains private.
	if sent, e := h.outbox.DeliverVerification(context.Background(), id, "race-controlled@example.test", fence); e != nil || sent {
		t.Fatal("verified account was selected")
	}
	h.call(t, "POST", "/auth/email/resend-verification", map[string]string{"email": "race-controlled@example.test"}, 202)
	var n int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM email_verification_tokens`).Scan(&n)
	if n != 1 {
		t.Fatal("verified account received another token")
	}
}
