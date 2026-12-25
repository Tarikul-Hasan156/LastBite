package integration

import (
	"context"
	"fmt"
	"lastbite/internal/model"
	"lastbite/internal/service"
	"strings"
	"sync"
	"testing"
	"time"
)

func phaseFiveAdmin(t *testing.T, f *claimFixture) {
	t.Helper()
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Admin','final-admin@example.test','final-admin@example.test','test-only','admin',UTC_TIMESTAMP(3))`)
}
func TestPhaseFiveFinalPublicReviews(t *testing.T) {
	f := claimsFixture(t, 10, 10, false)
	phaseFiveAdmin(t, f)
	s := service.Moderation{Market: f.service.Market}
	ctx := context.Background()
	var reviewIDs []uint64
	for i, rating := range []int{2, 5} {
		c := mustClaim(t, f, uint64(i+2), 1, fmt.Sprint("rating-final-", i))
		mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, c.ID)
		v, e := s.CreateReview(ctx, uint64(i+2), c.ID, model.ReviewInput{Rating: rating, Body: "<script>safe text</script>"})
		if e != nil {
			t.Fatal(e)
		}
		reviewIDs = append(reviewIDs, v.ID)
	}
	v, e := s.PublicReviews(ctx, 1, 1, 20)
	if e != nil || v.Total != 2 || v.Average == nil || *v.Average != "3.5" || len(v.Items) != 2 {
		t.Fatalf("aggregate: %+v %v", v, e)
	}
	if e = s.HideReview(ctx, 2, reviewIDs[0], model.ModerationInput{Reason: "Concern"}); e == nil {
		t.Fatal("non-admin hide")
	}
	if e = s.HideReview(ctx, 30, reviewIDs[0], model.ModerationInput{}); e == nil {
		t.Fatal("empty reason")
	}
	for _, id := range reviewIDs {
		for i := 0; i < 2; i++ {
			if e = s.HideReview(ctx, 30, id, model.ModerationInput{Reason: "Reviewed"}); e != nil {
				t.Fatal(e)
			}
		}
	}
	v, e = s.PublicReviews(ctx, 1, 1, 20)
	if e != nil || v.Total != 0 || v.Average != nil || len(v.Items) != 0 {
		t.Fatal("hidden rating included")
	}
	var audits int
	f.db.QueryRow(`SELECT COUNT(*) FROM admin_audit_logs WHERE action='review_hidden'`).Scan(&audits)
	if audits != 2 {
		t.Fatal("hide retry duplicated audit")
	}
}
func TestPhaseFiveFinalConcurrentReports(t *testing.T) {
	f := claimsFixture(t, 10, 10, false)
	phaseFiveAdmin(t, f)
	s := service.Moderation{Market: f.service.Market}
	ctx := context.Background()
	in := service.ReportInput{TargetType: "post", TargetID: f.post.ID, Reason: "Food concern"}
	var wg sync.WaitGroup
	out := make(chan error, 8)
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); _, e := s.CreateReport(ctx, 2, in); out <- e }()
	}
	wg.Wait()
	close(out)
	success := 0
	for e := range out {
		if e == nil {
			success++
		} else if domainCode(e) != "REPORT_ALREADY_OPEN" {
			t.Fatal(e)
		}
	}
	if success != 1 {
		t.Fatal("concurrent duplicates")
	}
	for _, actor := range []uint64{1, 30} {
		if _, e := s.CreateReport(ctx, actor, in); e == nil {
			t.Fatal("self/admin report")
		}
	}
	var id uint64
	f.db.QueryRow(`SELECT id FROM reports`).Scan(&id)
	if e := s.BeginReportReview(ctx, 30, id); e != nil {
		t.Fatal(e)
	}
	if _, e := s.CreateReport(ctx, 2, in); domainCode(e) != "REPORT_ALREADY_OPEN" {
		t.Fatal("in-review duplicate")
	}
	if e := s.ResolveReport(ctx, 30, id, "dismissed", "Private investigation"); e != nil {
		t.Fatal(e)
	}
	if _, e := s.CreateReport(ctx, 2, in); e != nil {
		t.Fatal("terminal report blocks future report", e)
	}
	var n int
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE user_id=2`).Scan(&n)
	if n != 3 {
		t.Fatalf("reporter outbox %d", n)
	}
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE user_id=1`).Scan(&n)
	if n != 0 {
		t.Fatal("target notified")
	}
}
func TestPhaseFiveFinalSafetyCancellation(t *testing.T) {
	for _, action := range []string{"hide", "consumer", "seller"} {
		t.Run(action, func(t *testing.T) {
			f := claimsFixture(t, 2, 2, false)
			phaseFiveAdmin(t, f)
			s := service.Moderation{Market: f.service.Market}
			ctx := context.Background()
			c := mustClaim(t, f, 2, 2, "safety-final")
			for retry := 0; retry < 2; retry++ {
				var e error
				in := model.ModerationInput{Reason: "Safety review"}
				switch action {
				case "hide":
					e = s.HidePost(ctx, 30, f.post.ID, in)
				case "consumer":
					e = s.Suspend(ctx, 30, 2, in)
				case "seller":
					e = s.Suspend(ctx, 30, 1, in)
				}
				if e != nil {
					t.Fatal(e)
				}
			}
			got, e := f.service.Get(ctx, c.ID, 2, false)
			if e != nil || got.Status != "cancelled_by_provider" || !got.ModerationCancelled || got.OTP != "" || string(got.Snapshot) != string(c.Snapshot) {
				t.Fatalf("cancellation not preserved: %v", e)
			}
			p, e := f.service.Market.Repo.Post(ctx, f.db, f.post.ID, false)
			if e != nil || p.Remaining != 2 {
				t.Fatal("restoration", e)
			}
			if action == "consumer" && p.Status != "live" {
				t.Fatal("eligible soldout did not reopen")
			}
			if action != "consumer" && p.Status != "hidden" {
				t.Fatal("unsafe reopening")
			}
			var n int
			f.db.QueryRow(`SELECT COUNT(*) FROM claim_events WHERE event_type='moderation_cancelled'`).Scan(&n)
			if n != 1 {
				t.Fatal("duplicate event")
			}
			if _, _, _, e = f.service.VerifyPickup(ctx, 1, c.ID, model.PickupInput{OTP: c.OTP}); e == nil {
				t.Fatal("moderated pickup allowed")
			}
			if action != "hide" {
				id := uint64(2)
				if action == "seller" {
					id = 1
				}
				if e = s.Reactivate(ctx, 30, id, model.ModerationInput{Reason: "Reviewed"}); e != nil {
					t.Fatal(e)
				}
			}
		})
	}
}

func TestPhaseFiveFinalPickupModerationRaces(t *testing.T) {
	for _, operation := range []string{"otp", "handover", "no_show", "two_admins", "consumer_restore", "seller_reserve"} {
		t.Run(operation, func(t *testing.T) {
			f := claimsFixture(t, 5, 5, false)
			phaseFiveAdmin(t, f)
			ctx := context.Background()
			s := service.Moderation{Market: f.service.Market}
			c := mustClaim(t, f, 2, 1, "race-final-claim")
			f.now = f.now.Add(2*time.Hour + time.Minute)
			proof := ""
			if operation == "handover" {
				_, p, _, e := f.service.VerifyPickup(ctx, 1, c.ID, model.PickupInput{OTP: c.OTP})
				if e != nil {
					t.Fatal(e)
				}
				proof = p
			}
			if operation == "no_show" {
				f.now = f.now.Add(3 * time.Hour)
			}
			if operation == "two_admins" {
				mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(31,'Admin','other-final@example.test','other-final@example.test','test-only','admin',UTC_TIMESTAMP(3))`)
			}
			start := make(chan struct{})
			out := make(chan error, 2)
			go func() {
				<-start
				var e error
				switch operation {
				case "consumer_restore":
					e = s.Suspend(ctx, 30, 2, model.ModerationInput{Reason: "Safety"})
				case "seller_reserve":
					e = s.Suspend(ctx, 30, 1, model.ModerationInput{Reason: "Safety"})
				default:
					e = s.HidePost(ctx, 30, f.post.ID, model.ModerationInput{Reason: "Safety"})
				}
				out <- e
			}()
			go func() {
				<-start
				var e error
				switch operation {
				case "otp":
					_, _, _, e = f.service.VerifyPickup(ctx, 1, c.ID, model.PickupInput{OTP: c.OTP})
				case "handover":
					_, e = f.service.Collect(ctx, 1, c.ID, proof)
				case "no_show":
					_, e = f.service.NoShows(ctx, 100)
				case "two_admins":
					e = s.HidePost(ctx, 31, f.post.ID, model.ModerationInput{Reason: "Safety"})
				case "consumer_restore":
					_, e = f.service.Cancel(ctx, 2, c.ID)
				case "seller_reserve":
					_, _, e = f.create(3, 1, "race-seller-reserve")
				}
				out <- e
			}()
			close(start)
			for i := 0; i < 2; i++ {
				e := <-out
				if e != nil {
					code := domainCode(e)
					switch code {
					case "INVALID_CLAIM_STATUS", "PICKUP_UNAVAILABLE", "POST_UNAVAILABLE", "VERSION_CONFLICT", "FORBIDDEN", "INVALID_HANDOVER_PROOF", "HANDOVER_EXPIRED":
					default:
						t.Fatalf("unexpected race failure %s %v", code, e)
					}
				}
			}
			var reserved int
			f.db.QueryRow(`SELECT COUNT(*) FROM claims WHERE status='reserved'`).Scan(&reserved)
			if reserved != 0 {
				t.Fatal("unsafe reserved claim after moderation")
			}
			got, e := f.service.Get(ctx, c.ID, 2, false)
			if e != nil {
				t.Fatal(e)
			}
			if string(got.Snapshot) != string(c.Snapshot) {
				t.Fatal("snapshot changed")
			}
			p, e := f.service.Market.Repo.Post(ctx, f.db, f.post.ID, false)
			if e != nil {
				t.Fatal(e)
			}
			want := int64(5)
			if got.Status == "collected" {
				want = 4
			}
			if p.Remaining != want {
				t.Fatal("stock race", p.Remaining, want)
			}
			if got.ModerationCancelled && got.Status == "no_show" {
				t.Fatal("moderation became no-show")
			}
		})
	}
}
func TestPhaseFiveFinalModerationRollbackReplayAndManyPosts(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	s := service.Moderation{Market: f.service.Market}
	// Twelve posts, one reserved Claim each; no fixtures touch the native database.
	ids := []uint64{f.post.ID}
	for i := 0; i < 11; i++ {
		in := f.input
		in.Status = ""
		in.Version = 0
		p, e := f.service.Market.CreatePost(ctx, 1, in)
		if e != nil {
			t.Fatal(e)
		}
		p, e = f.service.Market.AddImage(ctx, 1, p.ID, p.Version, model.FoodImage{StorageKey: fmt.Sprintf("posts/many-%d.jpg", i), ThumbnailKey: fmt.Sprintf("posts/many-%d-thumb.jpg", i), MIME: "image/jpeg", Size: 100, Width: 100, Height: 100, SHA256: make([]byte, 32)})
		if e != nil {
			t.Fatal(e)
		}
		in.Status = "live"
		in.Version = p.Version
		p, e = f.service.Market.SavePost(ctx, 1, p.ID, in)
		if e != nil {
			t.Fatal(e)
		}
		ids = append(ids, p.ID)
	}
	for i, id := range ids {
		p, e := f.service.Market.GetPost(ctx, id, 1, false)
		if e != nil {
			t.Fatal(e)
		}
		_, _, e = f.service.Create(ctx, uint64(2+i), id, model.ClaimInput{Quantity: 1, PostVersion: p.Version}, fmt.Sprintf("many-claim-%d", i))
		if e != nil {
			t.Fatal(e)
		}
	}
	// Failure after state/inventory writes must roll back the whole business action.
	mustExec(t, f.db, `CREATE TRIGGER fail_moderation_outbox BEFORE INSERT ON notifications FOR EACH ROW BEGIN IF NEW.template_key='moderation_cancelled' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='isolated failure injection'; END IF; END`)
	if e := s.Suspend(ctx, 30, 1, model.ModerationInput{Reason: "Safety"}); e == nil {
		t.Fatal("failure injection ignored")
	}
	var n int
	f.db.QueryRow(`SELECT COUNT(*) FROM claims WHERE status='reserved'`).Scan(&n)
	if n != 12 {
		t.Fatal("partial cancellation committed")
	}
	f.db.QueryRow(`SELECT COUNT(*) FROM admin_audit_logs`).Scan(&n)
	if n != 0 {
		t.Fatal("partial audit committed")
	}
	mustExec(t, f.db, `DROP TRIGGER fail_moderation_outbox`)
	for i := 0; i < 2; i++ {
		if e := s.Suspend(ctx, 30, 1, model.ModerationInput{Reason: "Safety"}); e != nil {
			t.Fatal(e)
		}
	}
	f.db.QueryRow(`SELECT COUNT(*) FROM claims WHERE status='reserved'`).Scan(&n)
	if n != 0 {
		t.Fatal("missed claims")
	}
	f.db.QueryRow(`SELECT COUNT(*) FROM posts WHERE status='hidden' AND remaining_quantity=5`).Scan(&n)
	if n != 12 {
		t.Fatal("missed posts/restoration")
	}
	f.db.QueryRow(`SELECT COUNT(*) FROM claim_events WHERE event_type='moderation_cancelled'`).Scan(&n)
	if n != 12 {
		t.Fatal("missing/duplicate cancellation events")
	}
}

func TestPhaseFiveFinalReviewHideAggregateRace(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	s := service.Moderation{Market: f.service.Market}
	var hide uint64
	for i, rating := range []int{2, 5} {
		c := mustClaim(t, f, uint64(i+2), 1, fmt.Sprintf("aggregate-race-%d", i))
		mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, c.ID)
		v, e := s.CreateReview(ctx, uint64(i+2), c.ID, model.ReviewInput{Rating: rating})
		if e != nil {
			t.Fatal(e)
		}
		if i == 0 {
			hide = v.ID
		}
	}
	start := make(chan struct{})
	out := make(chan error, 2)
	go func() { <-start; out <- s.HideReview(ctx, 30, hide, model.ModerationInput{Reason: "Safety"}) }()
	go func() {
		<-start
		for i := 0; i < 20; i++ {
			v, e := s.PublicReviews(ctx, 1, 1, 20)
			if e != nil {
				out <- e
				return
			}
			if v.Average == nil || (v.Total == 2 && *v.Average != "3.5") || (v.Total == 1 && *v.Average != "5.0") || int64(len(v.Items)) != v.Total {
				out <- fmt.Errorf("inconsistent review snapshot")
				return
			}
		}
		out <- nil
	}()
	close(start)
	for i := 0; i < 2; i++ {
		if e := <-out; e != nil {
			t.Fatal(e)
		}
	}
}
func TestPhaseFiveFinalReportValidationAndDatabaseUniqueness(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	s := service.Moderation{Market: f.service.Market}
	for _, in := range []service.ReportInput{{TargetType: "user", TargetID: 2, Reason: "Self"}, {TargetType: "post", TargetID: f.post.ID}, {TargetType: "review", TargetID: 1, Reason: "Unsupported"}, {TargetType: "post", TargetID: 999999, Reason: "Missing"}, {TargetType: "post", TargetID: f.post.ID, Reason: strings.Repeat("x", 101)}} {
		if _, e := s.CreateReport(ctx, 2, in); e == nil {
			t.Fatal("invalid report accepted")
		}
	}
	in := service.ReportInput{TargetType: "post", TargetID: f.post.ID, Reason: "Concern"}
	for _, sql := range []string{`UPDATE users SET email_verified_at=NULL WHERE id=2`, `UPDATE users SET email_verified_at=UTC_TIMESTAMP(3),status='suspended' WHERE id=2`} {
		mustExec(t, f.db, sql)
		if _, e := s.CreateReport(ctx, 2, in); e == nil {
			t.Fatal("ineligible reporter")
		}
	}
	mustExec(t, f.db, `UPDATE users SET status='active' WHERE id=2`)
	id, e := s.CreateReport(ctx, 2, in)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = f.db.Exec(`INSERT INTO reports(reporter_user_id,target_type,target_post_id,reason) VALUES(2,'post',?,'Bypass service')`, f.post.ID); e == nil {
		t.Fatal("database duplicate protection absent")
	}
	if _, e = s.CreateReport(ctx, 3, in); e != nil {
		t.Fatal("different reporter", e)
	}
	if _, e = s.CreateReport(ctx, 1, service.ReportInput{TargetType: "user", TargetID: 3, Reason: "Concern"}); e != nil {
		t.Fatal("seller report", e)
	}
	if _, e = s.CreateReport(ctx, 2, service.ReportInput{TargetType: "user", TargetID: 1, Reason: "Concern"}); e != nil {
		t.Fatal("different target", e)
	}
	if e = s.BeginReportReview(ctx, 30, id); e != nil {
		t.Fatal(e)
	}
	if e = s.ResolveReport(ctx, 30, id, "resolved", "Reviewed"); e != nil {
		t.Fatal(e)
	}
	if _, e = s.CreateReport(ctx, 2, in); e != nil {
		t.Fatal("resolved blocks report", e)
	}
}

func TestPhaseFiveFinalConsumerRestorationEligibilityAndHistory(t *testing.T) {
	for _, state := range []string{"hidden", "expired", "suspended_seller", "pending_seller"} {
		t.Run(state, func(t *testing.T) {
			f := claimsFixture(t, 3, 3, false)
			phaseFiveAdmin(t, f)
			ctx := context.Background()
			s := service.Moderation{Market: f.service.Market}
			collected := mustClaim(t, f, 3, 1, "history-collected")
			mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, collected.ID)
			c := mustClaim(t, f, 2, 2, "ineligible-stock")
			switch state {
			case "hidden":
				mustExec(t, f.db, `UPDATE posts SET status='hidden' WHERE id=?`, f.post.ID)
			case "expired":
				f.now = f.now.Add(5 * time.Hour)
			case "suspended_seller":
				mustExec(t, f.db, `UPDATE users SET status='suspended' WHERE id=1`)
			case "pending_seller":
				mustExec(t, f.db, `UPDATE seller_profiles SET verification_status='pending',verified_at=NULL WHERE user_id=1`)
			}
			if e := s.Suspend(ctx, 30, 2, model.ModerationInput{Reason: "Safety"}); e != nil {
				t.Fatal(e)
			}
			p, e := f.service.Market.Repo.Post(ctx, f.db, f.post.ID, false)
			if e != nil || p.Remaining != 2 || p.Status == "live" {
				t.Fatal("ineligible inventory reopened", e)
			}
			got, e := f.service.Get(ctx, collected.ID, 3, false)
			if e != nil || got.Status != "collected" || string(got.Snapshot) != string(collected.Snapshot) {
				t.Fatal("collected history changed", e)
			}
			if _, e = f.service.NoShows(ctx, 100); e != nil {
				t.Fatal(e)
			}
			got, e = f.service.Get(ctx, c.ID, 2, false)
			if e != nil || got.Status != "cancelled_by_provider" || !got.ModerationCancelled {
				t.Fatal("moderation cancellation overwritten", e)
			}
			var links int
			f.db.QueryRow(`SELECT COUNT(DISTINCT request_id) FROM admin_audit_logs WHERE action IN ('user_suspended','claim_moderation_cancelled')`).Scan(&links)
			if links != 1 {
				t.Fatal("moderation operation audit correlation lost")
			}
		})
	}
}

func TestPhaseFiveFinalReportAccessibleCancelledPost(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	ctx := context.Background()
	s := service.Moderation{Market: f.service.Market}
	mustExec(t, f.db, `UPDATE posts SET status='cancelled' WHERE id=?`, f.post.ID)
	if _, e := f.service.Market.GetPost(ctx, f.post.ID, 0, true); e != nil {
		t.Fatal("historical public detail unavailable", e)
	}
	if _, e := s.CreateReport(ctx, 2, service.ReportInput{TargetType: "post", TargetID: f.post.ID, Reason: "Historical food concern"}); e != nil {
		t.Fatal("accessible post report rejected", e)
	}
	var status string
	f.db.QueryRow(`SELECT status FROM posts WHERE id=?`, f.post.ID).Scan(&status)
	if status != "cancelled" {
		t.Fatal("report changed publication state")
	}
}
