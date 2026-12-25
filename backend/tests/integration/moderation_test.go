package integration

import (
	"context"
	"fmt"
	"lastbite/internal/maildelivery"
	"lastbite/internal/model"
	"lastbite/internal/service"
	"strings"
	"sync"
	"testing"
)

func TestPhaseFiveReviewCreation(t *testing.T) {
	f := claimsFixture(t, 10, 10, false)
	s := service.Moderation{Market: f.service.Market}
	for rating := 1; rating <= 5; rating++ {
		c := mustClaim(t, f, 2, 1, fmt.Sprintf("rating-%d", rating))
		mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, c.ID)
		body := ""
		if rating%2 == 0 {
			body = "<script>alert('untrusted')</script>"
		}
		review, e := s.CreateReview(context.Background(), 2, c.ID, model.ReviewInput{Rating: rating, Body: body})
		if e != nil || review.Rating != rating || review.Body != body {
			t.Fatalf("rating %d failed: %v", rating, e)
		}
		if _, e = s.CreateReview(context.Background(), 2, c.ID, model.ReviewInput{Rating: 5, Body: "replacement"}); domainCode(e) != "REVIEW_EXISTS" {
			t.Fatal("duplicate review accepted")
		}
		own, eligible, e := s.OwnReview(context.Background(), 2, c.ID)
		if e != nil || eligible || own == nil || own.Rating != rating || own.Body != body {
			t.Fatal("existing review was changed")
		}
		current, e := f.service.Get(context.Background(), c.ID, 2, false)
		if e != nil || current.Status != "collected" || string(current.Snapshot) != string(c.Snapshot) {
			t.Fatal("review modified Claim")
		}
	}
	var count int
	f.db.QueryRow(`SELECT COUNT(*) FROM reviews`).Scan(&count)
	if count != 5 {
		t.Fatal("different collected Claims could not be reviewed")
	}
}
func TestPhaseFiveReviewEligibility(t *testing.T) {
	for _, status := range []string{"reserved", "cancelled", "expired", "no_show", "cancelled_by_provider", "cancelled_due_to_edit"} {
		t.Run(status, func(t *testing.T) {
			f := claimsFixture(t, 5, 5, false)
			c := mustClaim(t, f, 2, 1, "review-ineligible")
			if status != "reserved" {
				mustExec(t, f.db, `UPDATE claims SET status=? WHERE id=?`, status, c.ID)
			}
			s := service.Moderation{Market: f.service.Market}
			if _, e := s.CreateReview(context.Background(), 2, c.ID, model.ReviewInput{Rating: 5}); domainCode(e) != "REVIEW_NOT_ELIGIBLE" {
				t.Fatal("uncollected review accepted")
			}
		})
	}
	f := claimsFixture(t, 5, 5, false)
	c := mustClaim(t, f, 2, 1, "review-validation")
	mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, c.ID)
	s := service.Moderation{Market: f.service.Market}
	for _, rating := range []int{-1, 0, 6} {
		if _, e := s.CreateReview(context.Background(), 2, c.ID, model.ReviewInput{Rating: rating}); e == nil {
			t.Fatal("invalid rating")
		}
	}
	if _, e := s.CreateReview(context.Background(), 3, c.ID, model.ReviewInput{Rating: 5}); e == nil {
		t.Fatal("Claim ownership bypass")
	}
	mustExec(t, f.db, `UPDATE users SET status='suspended' WHERE id=2`)
	if _, e := s.CreateReview(context.Background(), 2, c.ID, model.ReviewInput{Rating: 5}); e == nil {
		t.Fatal("suspended reviewer accepted")
	}
	mustExec(t, f.db, `UPDATE users SET status='active',email_verified_at=NULL WHERE id=2`)
	if _, e := s.CreateReview(context.Background(), 2, c.ID, model.ReviewInput{Rating: 5}); e == nil {
		t.Fatal("unverified reviewer accepted")
	}
}
func TestPhaseFiveConcurrentDuplicateReviews(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	c := mustClaim(t, f, 2, 1, "concurrent-review")
	mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, c.ID)
	s := service.Moderation{Market: f.service.Market}
	var wg sync.WaitGroup
	out := make(chan error, 10)
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			_, e := s.CreateReview(context.Background(), 2, c.ID, model.ReviewInput{Rating: i%5 + 1})
			out <- e
		}(i)
	}
	wg.Wait()
	close(out)
	success := 0
	for e := range out {
		if e == nil {
			success++
		} else if domainCode(e) != "REVIEW_EXISTS" {
			t.Fatal(e)
		}
	}
	var count int
	f.db.QueryRow(`SELECT COUNT(*) FROM reviews WHERE claim_id=?`, c.ID).Scan(&count)
	if success != 1 || count != 1 {
		t.Fatal("concurrent review duplication")
	}
}
func TestPhaseFiveManualWarnings(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Admin','moderator@example.test','moderator@example.test','test-only','admin',UTC_TIMESTAMP(3))`)
	s := service.Moderation{Market: f.service.Market}
	if e := s.Warn(context.Background(), 30, 2, model.ModerationInput{Reason: "Please follow pickup instructions."}); e != nil {
		t.Fatal(e)
	}
	var status string
	f.db.QueryRow(`SELECT status FROM users WHERE id=2`).Scan(&status)
	if status != "active" {
		t.Fatal("warning suspended account")
	}
	var audit int
	f.db.QueryRow(`SELECT COUNT(*) FROM admin_audit_logs WHERE action='user_warning' AND admin_user_id=30 AND entity_id=2`).Scan(&audit)
	if audit != 1 {
		t.Fatal("warning audit missing")
	}
	if e := s.Warn(context.Background(), 2, 3, model.ModerationInput{Reason: "Unauthorized"}); e == nil {
		t.Fatal("non-Admin warned user")
	}
	if e := s.Warn(context.Background(), 30, 30, model.ModerationInput{Reason: "Self"}); e == nil {
		t.Fatal("self action allowed")
	}
	if e := s.Warn(context.Background(), 30, 2, model.ModerationInput{}); e == nil {
		t.Fatal("missing reason")
	}
	items, total, e := s.Users(context.Background(), 30, "consumer", "active", 1, 20)
	if e != nil || total != 22 || len(items) != 20 {
		t.Fatalf("user pagination %d %d %v", total, len(items), e)
	}
	for _, u := range items {
		if u.Role != "consumer" || u.Status != "active" || strings.Contains(u.Email, "moderator") {
			t.Fatal("user filtering")
		}
	}
	outbox := maildelivery.Outbox{DB: f.db, Key: f.service.Market.EmailKey, Mailer: &testMail{}}
	if sent, e := outbox.DeliverOne(context.Background()); e != nil || !sent {
		t.Fatal("warning notification dispatch")
	}
}

func TestPhaseFiveReactivationAndAdminReads(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Admin','reactivator@example.test','reactivator@example.test','test-only','admin',UTC_TIMESTAMP(3))`)
	mustExec(t, f.db, `UPDATE users SET status='suspended',email_verified_at=NULL WHERE id=2`)
	mustExec(t, f.db, `INSERT INTO user_suspensions(user_id,reason_code,reason_text,created_by_admin_id) VALUES(2,'manual','Fixture history',30)`)
	s := service.Moderation{Market: f.service.Market}
	if e := s.Reactivate(context.Background(), 3, 2, model.ModerationInput{Reason: "Unauthorized"}); e == nil {
		t.Fatal("unauthorized reactivation")
	}
	if e := s.Reactivate(context.Background(), 30, 30, model.ModerationInput{Reason: "Self"}); e == nil {
		t.Fatal("unsafe Admin target")
	}
	if e := s.Reactivate(context.Background(), 30, 2, model.ModerationInput{Reason: "Reviewed account"}); e != nil {
		t.Fatal(e)
	}
	if e := s.Reactivate(context.Background(), 30, 2, model.ModerationInput{Reason: "Repeated action"}); e != nil {
		t.Fatal(e)
	}
	var status, role string
	var verified bool
	f.db.QueryRow(`SELECT status,role,email_verified_at IS NOT NULL FROM users WHERE id=2`).Scan(&status, &role, &verified)
	if status != "active" || role != "consumer" || verified {
		t.Fatal("reactivation bypassed verification/role")
	}
	var count int
	f.db.QueryRow(`SELECT COUNT(*) FROM admin_audit_logs WHERE action='user_reactivated' AND entity_id=2`).Scan(&count)
	if count != 1 {
		t.Fatal("duplicate reactivation audit")
	}
	history, total, e := s.History(context.Background(), 30, "user", 2, 1, 20)
	if e != nil || total != 1 || len(history) != 1 {
		t.Fatal("history unavailable")
	}
	mustExec(t, f.db, `INSERT INTO reports(reporter_user_id,target_type,target_post_id,reason,description) VALUES(2,'post',?,'Concern','<script>untrusted evidence</script>')`, f.post.ID)
	reports, total, e := s.Reports(context.Background(), 30, "open", "post", 1, 20)
	if e != nil || total != 1 || len(reports) != 1 {
		t.Fatal("report queue unavailable")
	}
	if _, _, e := s.Reports(context.Background(), 3, "open", "", 1, 20); e == nil {
		t.Fatal("reporter identity exposed")
	}
	if _, e = s.Report(context.Background(), 30, reports[0].ID); e != nil {
		t.Fatal(e)
	}
	if _, e = s.InspectPost(context.Background(), 30, f.post.ID); e != nil {
		t.Fatal(e)
	}
	if _, e = s.InspectPost(context.Background(), 3, f.post.ID); e == nil {
		t.Fatal("internal post inspect unauthorized")
	}
}

func TestPhaseFiveHideReservationRace(t *testing.T) {
	for i := 0; i < 3; i++ {
		f := claimsFixture(t, 5, 5, false)
		mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Admin','hide-admin@example.test','hide-admin@example.test','test-only','admin',UTC_TIMESTAMP(3))`)
		s := service.Moderation{Market: f.service.Market}
		out := make(chan error, 2)
		start := make(chan struct{})
		go func() { <-start; _, _, e := f.create(2, 1, "hide-reserve-race"); out <- e }()
		go func() {
			<-start
			out <- s.HidePost(context.Background(), 30, f.post.ID, model.ModerationInput{Reason: "Inspect"})
		}()
		close(start)
		success := 0
		for j := 0; j < 2; j++ {
			e := <-out
			if e == nil {
				success++
			} else if domainCode(e) != "POST_UNAVAILABLE" && domainCode(e) != "VERSION_CONFLICT" {
				t.Fatal(e)
			}
		}
		if success < 1 {
			t.Fatal("hide/reservation race")
		}
		var reserved int
		f.db.QueryRow(`SELECT COUNT(*) FROM claims WHERE status='reserved'`).Scan(&reserved)
		p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
		if p.Status == "hidden" && reserved > 0 {
			t.Fatal("hidden active Claim created without policy")
		}
	}
}

func TestPhaseFiveReportResolutionConcurrency(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	for _, id := range []int{30, 31} {
		mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(?,'Admin',?,?,'test-only','admin',UTC_TIMESTAMP(3))`, id, fmt.Sprintf("resolver-%d@example.test", id), fmt.Sprintf("resolver-%d@example.test", id))
	}
	result := mustExec(t, f.db, `INSERT INTO reports(reporter_user_id,target_type,target_post_id,reason,description) VALUES(2,'post',?,'Concern','Private evidence')`, f.post.ID)
	raw, _ := result.LastInsertId()
	id := uint64(raw)
	s := service.Moderation{Market: f.service.Market}
	if e := s.ResolveReport(context.Background(), 30, id, "resolved", "Reviewed"); domainCode(e) != "REPORT_STATE_CONFLICT" {
		t.Fatal("unapproved open-to-resolved transition")
	}
	if e := s.BeginReportReview(context.Background(), 3, id); e == nil {
		t.Fatal("unauthorized review transition")
	}
	if e := s.BeginReportReview(context.Background(), 30, id); e != nil {
		t.Fatal(e)
	}
	if e := s.BeginReportReview(context.Background(), 31, id); e != nil {
		t.Fatal("repeated start review")
	}
	out := make(chan error, 2)
	go func() { out <- s.ResolveReport(context.Background(), 30, id, "resolved", "Action reviewed") }()
	go func() { out <- s.ResolveReport(context.Background(), 31, id, "dismissed", "No violation established") }()
	success := 0
	for i := 0; i < 2; i++ {
		e := <-out
		if e == nil {
			success++
		} else if domainCode(e) != "REPORT_STATE_CONFLICT" {
			t.Fatal(e)
		}
	}
	if success != 1 {
		t.Fatal("concurrent resolution overwrote state")
	}
	report, e := s.Report(context.Background(), 30, id)
	if e != nil || report.ResolvedBy == nil || report.ResolvedAt == nil || report.Resolution == "" || report.Reason != "Concern" || report.Description != "Private evidence" {
		t.Fatal("resolution metadata/history lost")
	}
	_, count, e := s.History(context.Background(), 30, "report", id, 1, 20)
	if e != nil || count != 2 {
		t.Fatal("resolution audit missing or duplicated")
	}
	var emails int
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications`).Scan(&emails)
	if emails != 1 {
		t.Fatal("generic reporter resolution notification missing")
	}
}

func TestPhaseFiveSuspensionReservationRace(t *testing.T) {
	for i := 0; i < 3; i++ {
		f := claimsFixture(t, 5, 5, false)
		mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Admin','suspend-admin@example.test','suspend-admin@example.test','test-only','admin',UTC_TIMESTAMP(3))`)
		s := service.Moderation{Market: f.service.Market}
		out := make(chan error, 2)
		start := make(chan struct{})
		go func() { <-start; _, _, e := f.create(2, 1, "suspend-reserve-race"); out <- e }()
		go func() {
			<-start
			out <- s.Suspend(context.Background(), 30, 2, model.ModerationInput{Reason: "Manual review"})
		}()
		close(start)
		success := 0
		for j := 0; j < 2; j++ {
			e := <-out
			if e == nil {
				success++
			} else if domainCode(e) != "FORBIDDEN" {
				t.Fatal(e)
			}
		}
		var status string
		var active int
		f.db.QueryRow(`SELECT status FROM users WHERE id=2`).Scan(&status)
		f.db.QueryRow(`SELECT COUNT(*) FROM claims WHERE consumer_id=2 AND status='reserved'`).Scan(&active)
		if success < 1 || status != "suspended" || active != 0 {
			t.Fatal("suspension/Claim impact policy bypass")
		}
	}
}

func TestPhaseFiveMissingReportDoesNotMutate(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Admin','link-admin@example.test','link-admin@example.test','test-only','admin',UTC_TIMESTAMP(3))`)
	s := service.Moderation{Market: f.service.Market}
	missing := uint64(999999)
	input := model.ModerationInput{Reason: "Reviewed", ReportID: &missing}
	for _, action := range []func() error{func() error { return s.Warn(context.Background(), 30, 2, input) }, func() error { return s.Suspend(context.Background(), 30, 2, input) }, func() error { return s.HidePost(context.Background(), 30, f.post.ID, input) }} {
		if e := action(); domainCode(e) != "NOT_FOUND" {
			t.Fatalf("invalid report link accepted: %v", e)
		}
	}
	var n int
	f.db.QueryRow(`SELECT COUNT(*) FROM admin_audit_logs`).Scan(&n)
	if n != 0 {
		t.Fatal("failed moderation wrote audit")
	}
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications`).Scan(&n)
	if n != 0 {
		t.Fatal("failed moderation emitted notification")
	}
	var status string
	f.db.QueryRow(`SELECT status FROM users WHERE id=2`).Scan(&status)
	if status != "active" {
		t.Fatal("invalid report link suspended user")
	}
	p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
	if p.Status != "live" {
		t.Fatal("invalid report link hid post")
	}
}
