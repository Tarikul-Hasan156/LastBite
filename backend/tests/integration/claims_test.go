package integration

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"lastbite/internal/config"
	"lastbite/internal/maildelivery"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"strings"
	"sync"
	"testing"
	"time"
)

type claimFixture struct {
	db      *sql.DB
	service service.Claims
	post    model.Post
	now     time.Time
	input   model.PostInput
}

func claimsFixture(t *testing.T, total, max int64, free bool) *claimFixture {
	t.Helper()
	db := testDB(t)
	up(t, db, 1, 20)
	for id := 1; id <= 23; id++ {
		role := "consumer"
		if id == 1 {
			role = "seller"
		}
		mustExec(t, db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(?,'Test',?,?,'test-only',?,UTC_TIMESTAMP(3))`, id, fmt.Sprintf("phase4-%d@example.test", id), fmt.Sprintf("phase4-%d@example.test", id), role)
	}
	mustExec(t, db, `INSERT INTO seller_profiles(user_id,shop_name,address,city,area,verification_status) VALUES(1,'Claim Shop','Address','Dhaka','Dhanmondi','approved')`)
	f := &claimFixture{db: db, now: time.Now().UTC().Truncate(time.Millisecond)}
	market := service.Market{Repo: repository.Market{DB: db}, Config: config.MarketConfig{MaxImages: 5}, EmailKey: []byte(strings.Repeat("e", 32)), Clock: func() time.Time { return f.now }}
	f.service = service.Claims{Market: market, Config: config.ClaimsConfig{Key: []byte(strings.Repeat("p", 32)), KeyVersion: "test-v1", LockDuration: 15 * time.Minute, CommitmentPolicy: "reserved_collected", WindowPolicy: "current"}}
	start, end := f.now.Add(2*time.Hour), f.now.Add(4*time.Hour)
	price := "20.10"
	in := model.PostInput{Title: "Claim test food", Description: "Test", Category: "bakery", Type: "sell", UnitPrice: &price, Total: &total, MaxPerUser: &max, PickupStart: &start, PickupEnd: &end, Storage: "room_temp", ConsumeHours: 12, Ingredients: "Flour", Allergens: []string{"Wheat"}}
	if free {
		in.Type = "free"
		in.UnitPrice = nil
	}
	p, e := market.CreatePost(context.Background(), 1, in)
	if e != nil {
		t.Fatal(e)
	}
	p, e = market.AddImage(context.Background(), 1, p.ID, p.Version, model.FoodImage{StorageKey: "posts/fixture.jpg", ThumbnailKey: "posts/fixture-thumb.jpg", MIME: "image/jpeg", Size: 100, Width: 100, Height: 100, SHA256: make([]byte, 32)})
	if e != nil {
		t.Fatal(e)
	}
	in.Status = "live"
	in.Version = p.Version
	p, e = market.SavePost(context.Background(), 1, p.ID, in)
	if e != nil {
		t.Fatal(e)
	}
	f.post = p
	f.input = in
	return f
}
func (f *claimFixture) create(consumer uint64, quantity int64, key string) (model.ClaimRecord, bool, error) {
	p, e := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
	if e != nil {
		return model.ClaimRecord{}, false, e
	}
	return f.service.Create(context.Background(), consumer, p.ID, model.ClaimInput{Quantity: quantity, PostVersion: p.Version}, key)
}
func mustClaim(t *testing.T, f *claimFixture, consumer uint64, quantity int64, key string) model.ClaimRecord {
	t.Helper()
	c, _, e := f.create(consumer, quantity, key)
	if e != nil {
		t.Fatal(e)
	}
	return c
}
func TestClaimsSellFreeSnapshotsAndLimits(t *testing.T) {
	for _, free := range []bool{false, true} {
		t.Run(fmt.Sprint(free), func(t *testing.T) {
			f := claimsFixture(t, 12, 3, free)
			c := mustClaim(t, f, 2, 2, "initial-key")
			if c.Quantity != 2 || len(c.OTP) != 6 || !strings.HasPrefix(c.QR, "lastbite:pickup:v1:") {
				t.Fatal("ticket incomplete")
			}
			want := "40.20"
			if free {
				want = "0.00"
			}
			if c.TotalPrice != want {
				t.Fatal("incorrect exact total")
			}
			replay, yes, e := f.service.Create(context.Background(), 2, c.PostID, model.ClaimInput{Quantity: 2, PostVersion: f.post.Version}, "initial-key")
			if e != nil || !yes || replay.ID != c.ID || replay.OTP != c.OTP || replay.QR != c.QR {
				t.Fatal("idempotency failed")
			}
			if _, _, e = f.create(2, 3, "initial-key"); e == nil {
				t.Fatal("idempotency payload conflict accepted")
			}
			if _, _, e = f.create(2, 2, "over-limit"); e == nil {
				t.Fatal("cumulative limit bypassed")
			}
			mustClaim(t, f, 2, 1, "second-claim")
			mustClaim(t, f, 3, 1, "another-user")
			if _, e = f.service.Get(context.Background(), c.ID, 3, false); e == nil {
				t.Fatal("Consumer IDOR")
			}
			if _, e = f.service.Get(context.Background(), c.ID, 4, true); e == nil {
				t.Fatal("Seller IDOR")
			}
			if _, e = f.service.Cancel(context.Background(), 3, c.ID); e == nil {
				t.Fatal("cross-user cancel")
			}
			if _, e = f.service.Cancel(context.Background(), 2, c.ID); e != nil {
				t.Fatal(e)
			}
			if _, e = f.service.Cancel(context.Background(), 2, c.ID); e == nil {
				t.Fatal("terminal cancelled twice")
			}
			var stock int
			f.db.QueryRow(`SELECT remaining_quantity FROM posts WHERE id=?`, c.PostID).Scan(&stock)
			if stock != 10 {
				t.Fatalf("stock %d", stock)
			}
			var plaintext sql.NullString
			var verifier, cipher []byte
			f.db.QueryRow(`SELECT pickup_code,otp_verifier,pickup_code_ciphertext FROM claims WHERE id=?`, c.ID).Scan(&plaintext, &verifier, &cipher)
			if plaintext.Valid || len(verifier) != 32 || strings.Contains(string(cipher), c.OTP) {
				t.Fatal("insecure credential storage")
			}
		})
	}
}
func TestClaimsFinalPacketConcurrency(t *testing.T) {
	for _, count := range []int{2, 20} {
		t.Run(fmt.Sprint(count), func(t *testing.T) {
			f := claimsFixture(t, 1, 1, false)
			var wg sync.WaitGroup
			results := make(chan error, count)
			start := make(chan struct{})
			for i := 0; i < count; i++ {
				wg.Add(1)
				go func(i int) {
					defer wg.Done()
					<-start
					_, _, e := f.service.Create(context.Background(), uint64(i+2), f.post.ID, model.ClaimInput{Quantity: 1, PostVersion: f.post.Version}, fmt.Sprintf("concurrent-%d", i))
					results <- e
				}(i)
			}
			close(start)
			wg.Wait()
			close(results)
			success := 0
			for e := range results {
				if e == nil {
					success++
				}
			}
			var remaining, claims int
			var status string
			f.db.QueryRow(`SELECT remaining_quantity,status FROM posts WHERE id=?`, f.post.ID).Scan(&remaining, &status)
			f.db.QueryRow(`SELECT COUNT(*) FROM claims`).Scan(&claims)
			if success != 1 || claims != 1 || remaining != 0 || status != "sold_out" {
				t.Fatalf("oversell %d %d %d %s", success, claims, remaining, status)
			}
		})
	}
}
func TestConcurrentIdempotencyAndMultiTabs(t *testing.T) {
	f := claimsFixture(t, 20, 20, false)
	const n = 8
	results := make(chan model.ClaimRecord, n)
	errs := make(chan error, n)
	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			c, _, e := f.service.Create(context.Background(), 2, f.post.ID, model.ClaimInput{Quantity: 2, PostVersion: f.post.Version}, "same-key-concurrent")
			results <- c
			errs <- e
		}()
	}
	wg.Wait()
	close(errs)
	close(results)
	for e := range errs {
		if e != nil {
			t.Fatal(e)
		}
	}
	var id uint64
	for c := range results {
		if id != 0 && c.ID != id {
			t.Fatal("duplicate idempotent Claim")
		}
		id = c.ID
	}
	for i := 0; i < 2; i++ {
		mustClaim(t, f, 2, 1, fmt.Sprintf("active-limit-%d", i))
	}
	if _, _, e := f.create(2, 1, "fourth-active"); e == nil {
		t.Fatal("active limit bypassed")
	}
}
func TestPickupTwoStepAndLockout(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	c := mustClaim(t, f, 2, 1, "pickup-claim")
	if _, _, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP}); e == nil {
		t.Fatal("early pickup permitted")
	}
	f.now = *f.post.PickupStart
	for i := 0; i < 5; i++ {
		wrong := "000000"
		if wrong == c.OTP {
			wrong = "111111"
		}
		_, _, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: wrong})
		if e == nil {
			t.Fatal("bad code accepted")
		}
	}
	if _, _, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{QR: c.QR}); e == nil {
		t.Fatal("QR bypassed shared lock")
	}
	f.now = f.now.Add(15*time.Minute - time.Millisecond)
	if _, _, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP}); e == nil {
		t.Fatal("lock ended early")
	}
	f.now = f.now.Add(time.Millisecond)
	_, proof, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{QR: c.QR})
	if e != nil || proof == "" {
		t.Fatal("QR verification failed")
	}
	var status string
	f.db.QueryRow(`SELECT status FROM claims WHERE id=?`, c.ID).Scan(&status)
	if status != "reserved" {
		t.Fatal("verification collected without handover")
	}
	if _, e = f.service.Collect(context.Background(), 1, c.ID, c.OTP); e == nil {
		t.Fatal("raw OTP bypassed handover")
	}
	result, e := f.service.Collect(context.Background(), 1, c.ID, proof)
	if e != nil || result.Status != "collected" {
		t.Fatal(e)
	}
	if _, e = f.service.Collect(context.Background(), 1, c.ID, proof); e == nil {
		t.Fatal("replayed collection")
	}
	if _, _, _, e = f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP}); e == nil {
		t.Fatal("terminal credential accepted")
	}
	if _, _, e = f.create(2, 5, "collected-limit"); e == nil {
		t.Fatal("collected commitment ignored")
	}
}
func TestCancellationReopeningAndNoShows(t *testing.T) {
	f := claimsFixture(t, 2, 2, false)
	c := mustClaim(t, f, 2, 2, "soldout-reservation")
	if _, e := f.service.Cancel(context.Background(), 2, c.ID); e != nil {
		t.Fatal(e)
	}
	p, e := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
	if e != nil || p.Status != "live" || p.Remaining != 2 {
		t.Fatal("sold-out not reopened")
	}
	c = mustClaim(t, f, 2, 2, "no-show-reservation")
	f.now = f.post.PickupEnd.Add(time.Millisecond)
	n, e := f.service.NoShows(context.Background(), 100)
	if e != nil || n != 1 {
		t.Fatalf("no-show %d %v", n, e)
	}
	n, e = f.service.NoShows(context.Background(), 100)
	if e != nil || n != 0 {
		t.Fatal("job not idempotent")
	}
	c, e = f.service.Get(context.Background(), c.ID, 2, false)
	if e != nil || c.Status != "no_show" || c.OTP != "" {
		t.Fatal("wrong missed-pickup status")
	}
	p, _ = f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
	if p.Status != "closed" || p.Remaining != 2 {
		t.Fatal("no-show inventory reopened")
	}
	var userStatus string
	f.db.QueryRow(`SELECT status FROM users WHERE id=2`).Scan(&userStatus)
	if userStatus != "active" {
		t.Fatal("no-show suspended Consumer")
	}
}
func TestReminderAndClaimOutbox(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	mustClaim(t, f, 2, 1, "reminder-reservation")
	f.now = f.post.PickupStart.Add(-time.Hour)
	n, e := f.service.Reminders(context.Background(), 100)
	if e != nil || n != 1 {
		t.Fatalf("reminder %d %v", n, e)
	}
	n, e = f.service.Reminders(context.Background(), 100)
	if e != nil || n != 0 {
		t.Fatal("duplicate reminder")
	}
	outbox := maildelivery.Outbox{DB: f.db, Key: f.service.Market.EmailKey, Mailer: &testMail{}}
	for {
		sent, e := outbox.DeliverOne(context.Background())
		if e != nil {
			t.Fatal(e)
		}
		if !sent {
			break
		}
	}
	var unsent int
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE status<>'sent'`).Scan(&unsent)
	if unsent != 0 {
		t.Fatal("outbox not delivered")
	}
}
func TestClaimValidationFailures(t *testing.T) {
	f := claimsFixture(t, 5, 1, true)
	for _, n := range []int64{0, -1, 2, 6} {
		_, _, e := f.create(2, n, fmt.Sprintf("invalid-quantity-%d", n))
		if e == nil {
			t.Fatal("invalid quantity accepted")
		}
	}
	mustExec(t, f.db, `UPDATE users SET status='suspended' WHERE id=2`)
	if _, _, e := f.create(2, 1, "suspended-consumer"); e == nil {
		t.Fatal("suspended Consumer reserved")
	}
	mustExec(t, f.db, `UPDATE seller_profiles SET verification_status='pending' WHERE user_id=1`)
	if _, _, e := f.create(3, 1, "unapproved-seller"); e == nil {
		t.Fatal("unapproved Seller reserved")
	}
	mustExec(t, f.db, `UPDATE seller_profiles SET verification_status='approved' WHERE user_id=1`)
	f.now = f.post.PickupEnd.Add(time.Second)
	_, _, e := f.create(3, 1, "expired-window")
	var domain *service.MarketError
	if !errors.As(e, &domain) || domain.Code != "POST_UNAVAILABLE" {
		t.Fatal("expired post accepted")
	}
}

func domainCode(e error) string {
	var d *service.MarketError
	if errors.As(e, &d) {
		return d.Code
	}
	return ""
}
func TestClaimMultiTabActiveLimit(t *testing.T) {
	f := claimsFixture(t, 20, 20, false)
	var wg sync.WaitGroup
	out := make(chan error, 10)
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			var e error
			for retry := 0; retry < 15; retry++ {
				_, _, e = f.create(2, 1, fmt.Sprintf("multiple-tabs-%d", i))
				if domainCode(e) != "VERSION_CONFLICT" {
					break
				}
			}
			out <- e
		}(i)
	}
	wg.Wait()
	close(out)
	success := 0
	for e := range out {
		if e == nil {
			success++
		} else if domainCode(e) != "CLAIM_LIMIT_EXCEEDED" {
			t.Fatal(e)
		}
	}
	var count, remaining int
	f.db.QueryRow(`SELECT COUNT(*) FROM claims WHERE consumer_id=2 AND status='reserved'`).Scan(&count)
	f.db.QueryRow(`SELECT remaining_quantity FROM posts WHERE id=?`, f.post.ID).Scan(&remaining)
	if success != 3 || count != 3 || remaining != 17 {
		t.Fatalf("active race %d %d %d", success, count, remaining)
	}
}
func TestClaimSameKeyDifferentPayloadConcurrent(t *testing.T) {
	f := claimsFixture(t, 10, 10, false)
	out := make(chan error, 2)
	for _, qty := range []int64{1, 2} {
		go func(q int64) {
			_, _, e := f.service.Create(context.Background(), 2, f.post.ID, model.ClaimInput{Quantity: q, PostVersion: f.post.Version}, "conflicting-key")
			out <- e
		}(qty)
	}
	success, conflicts := 0, 0
	for i := 0; i < 2; i++ {
		e := <-out
		if e == nil {
			success++
		} else if domainCode(e) == "IDEMPOTENCY_CONFLICT" {
			conflicts++
		} else {
			t.Fatal(e)
		}
	}
	if success != 1 || conflicts != 1 {
		t.Fatal("conflicting idempotency failed")
	}
}
func TestCancellationCollectionRace(t *testing.T) {
	for i := 0; i < 3; i++ {
		f := claimsFixture(t, 2, 2, false)
		c := mustClaim(t, f, 2, 1, "race-handover")
		f.now = *f.post.PickupStart
		_, proof, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP})
		if e != nil {
			t.Fatal(e)
		}
		out := make(chan error, 2)
		go func() { _, e := f.service.Cancel(context.Background(), 2, c.ID); out <- e }()
		go func() { _, e := f.service.Collect(context.Background(), 1, c.ID, proof); out <- e }()
		success := 0
		for j := 0; j < 2; j++ {
			if <-out == nil {
				success++
			}
		}
		c, e = f.service.Get(context.Background(), c.ID, 2, false)
		if e != nil || success != 1 || (c.Status != "collected" && c.Status != "cancelled") {
			t.Fatal("invalid handover/cancel race")
		}
		var stock int
		f.db.QueryRow(`SELECT remaining_quantity FROM posts WHERE id=?`, f.post.ID).Scan(&stock)
		if (c.Status == "collected" && stock != 1) || (c.Status == "cancelled" && stock != 2) {
			t.Fatal("stock race")
		}
	}
}
func TestConcurrentPickupVerification(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	c := mustClaim(t, f, 2, 1, "concurrent-pickup")
	f.now = *f.post.PickupStart
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: "not-six-digits"})
		}()
	}
	wg.Wait()
	var attempts int
	var until time.Time
	f.db.QueryRow(`SELECT pickup_code_attempts,code_locked_until FROM claims WHERE id=?`, c.ID).Scan(&attempts, &until)
	if attempts != 5 || !until.Equal(f.now.Add(15*time.Minute)) {
		t.Fatal("concurrent brute-force limit failed")
	}
	f.now = f.now.Add(15 * time.Minute)
	proofs := make(chan string, 2)
	errs := make(chan error, 2)
	for i := 0; i < 2; i++ {
		go func() {
			_, p, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP})
			proofs <- p
			errs <- e
		}()
	}
	for i := 0; i < 2; i++ {
		if e := <-errs; e != nil {
			t.Fatal(e)
		}
	}
	collect := make(chan error, 2)
	for i := 0; i < 2; i++ {
		p := <-proofs
		go func(proof string) { _, e := f.service.Collect(context.Background(), 1, c.ID, proof); collect <- e }(p)
	}
	success := 0
	for i := 0; i < 2; i++ {
		if <-collect == nil {
			success++
		}
	}
	if success != 1 {
		t.Fatal("concurrent double collection")
	}
}
func TestClaimCreationPostRaces(t *testing.T) {
	for _, action := range []string{"quantity_edit", "seller_cancel", "post_close"} {
		t.Run(action, func(t *testing.T) {
			f := claimsFixture(t, 2, 2, false)
			if action == "post_close" {
				f.now = f.post.PickupEnd.Add(time.Millisecond)
			}
			out := make(chan error, 2)
			go func() { _, _, e := f.create(2, 1, "post-race-claim"); out <- e }()
			go func() {
				var e error
				switch action {
				case "quantity_edit":
					in := f.input
					qty := int64(1)
					in.Total = &qty
					in.Version = f.post.Version
					_, e = f.service.Market.SavePost(context.Background(), 1, f.post.ID, in)
				case "seller_cancel":
					e = f.service.Market.CancelPost(context.Background(), 1, f.post.ID, f.post.Version, false)
				case "post_close":
					_, e = f.service.Market.CloseExpired(context.Background(), 100)
				}
				out <- e
			}()
			for i := 0; i < 2; i++ {
				<-out
			}
			var total, remaining, committed int64
			var status string
			f.db.QueryRow(`SELECT total_quantity,remaining_quantity,status FROM posts WHERE id=?`, f.post.ID).Scan(&total, &remaining, &status)
			f.db.QueryRow(`SELECT COALESCE(SUM(quantity),0) FROM claims WHERE post_id=? AND status IN ('reserved','collected')`, f.post.ID).Scan(&committed)
			if remaining < 0 || remaining+committed != total {
				t.Fatal("inventory invariant violated")
			}
			if action == "post_close" && status != "closed" {
				t.Fatal("expired post remained live")
			}
			if action == "seller_cancel" && status != "cancelled" { // a stale-version rejection is safe; retry the explicit Seller action.
				p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
				if e := f.service.Market.CancelPost(context.Background(), 1, p.ID, p.Version, false); e != nil {
					t.Fatal(e)
				}
			}
		})
	}
}
func TestNoShowCollectionAndRestorationExpiryRaces(t *testing.T) {
	f := claimsFixture(t, 1, 1, false)
	c := mustClaim(t, f, 2, 1, "expiry-race")
	f.now = *f.post.PickupStart
	_, proof, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP})
	if e != nil {
		t.Fatal(e)
	}
	f.now = f.post.PickupEnd.Add(time.Millisecond)
	var wg sync.WaitGroup
	errs := make(chan error, 3)
	wg.Add(3)
	go func() { defer wg.Done(); _, e := f.service.NoShows(context.Background(), 100); errs <- e }()
	go func() { defer wg.Done(); _, e := f.service.Market.CloseExpired(context.Background(), 100); errs <- e }()
	go func() { defer wg.Done(); _, e := f.service.Collect(context.Background(), 1, c.ID, proof); errs <- e }()
	wg.Wait()
	close(errs)
	for e := range errs {
		if e != nil && domainCode(e) != "PICKUP_WINDOW_CLOSED" && domainCode(e) != "INVALID_CLAIM_STATUS" {
			t.Fatal(e)
		}
	}
	c, e = f.service.Get(context.Background(), c.ID, 2, false)
	if e != nil || c.Status != "no_show" {
		t.Fatal("no-show/collection race")
	}
	p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
	if p.Remaining != 1 || p.Status != "closed" {
		t.Fatal("restoration/expiry race")
	}
}

func TestClaimUpdatedPickupAndMaterialCancellation(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	c := mustClaim(t, f, 2, 1, "updated-pickup")
	in := f.input
	p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
	laterStart, laterEnd := in.PickupStart.Add(time.Hour), in.PickupEnd.Add(time.Hour)
	in.PickupStart = &laterStart
	in.PickupEnd = &laterEnd
	in.Version = p.Version
	if _, e := f.service.Market.SavePost(context.Background(), 1, p.ID, in); e != nil {
		t.Fatal(e)
	}
	current, e := f.service.Get(context.Background(), c.ID, 2, false)
	if e != nil || !current.PickupStart.Equal(laterStart) || !current.PickupEnd.Equal(laterEnd) || !current.CancelWithoutPenalty || current.MaterialVersion == nil {
		t.Fatal("updated operational window or cancellation eligibility missing")
	}
	var original model.Post
	if e = json.Unmarshal(current.Snapshot, &original); e != nil || !original.PickupStart.Equal(*f.post.PickupStart) {
		t.Fatal("snapshot mutated")
	}
	cancelled, e := f.service.Cancel(context.Background(), 2, c.ID)
	if e != nil || cancelled.Status != "cancelled_due_to_edit" {
		t.Fatal("material cancellation status")
	}
}
func TestClaimReopenEligibilityAndSellerCancellation(t *testing.T) {
	for _, restriction := range []string{"suspended", "unapproved", "hidden", "seller_cancel"} {
		t.Run(restriction, func(t *testing.T) {
			f := claimsFixture(t, 1, 1, false)
			c := mustClaim(t, f, 2, 1, "restricted-reopen")
			switch restriction {
			case "suspended":
				mustExec(t, f.db, `UPDATE users SET status='suspended' WHERE id=1`)
			case "unapproved":
				mustExec(t, f.db, `UPDATE seller_profiles SET verification_status='pending' WHERE user_id=1`)
			case "hidden":
				mustExec(t, f.db, `UPDATE posts SET status='hidden' WHERE id=?`, f.post.ID)
			case "seller_cancel":
				p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
				if e := f.service.Market.CancelPost(context.Background(), 1, p.ID, p.Version, false); e != nil {
					t.Fatal(e)
				}
			}
			if restriction != "seller_cancel" {
				if _, e := f.service.Cancel(context.Background(), 2, c.ID); e != nil {
					t.Fatal(e)
				}
			}
			var remaining int
			var status string
			f.db.QueryRow(`SELECT remaining_quantity,status FROM posts WHERE id=?`, f.post.ID).Scan(&remaining, &status)
			if status == "live" || remaining != 1 {
				t.Fatal("ineligible inventory reopened")
			}
			if restriction == "seller_cancel" {
				c, e := f.service.Get(context.Background(), c.ID, 2, false)
				if e != nil || c.Status != "cancelled_by_provider" {
					t.Fatal("provider cancellation integration")
				}
			}
		})
	}
}
func TestClaimProofInvalidationAndAudit(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	c := mustClaim(t, f, 2, 1, "proof-invalidation")
	f.now = *f.post.PickupStart
	_, proof, _, e := f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP})
	if e != nil {
		t.Fatal(e)
	}
	f.now = f.now.Add(5 * time.Minute)
	if _, e = f.service.Collect(context.Background(), 1, c.ID, proof); e == nil {
		t.Fatal("expired proof accepted")
	}
	_, proof, _, e = f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP})
	if e != nil {
		t.Fatal(e)
	}
	p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
	in := f.input
	in.Version = p.Version
	in.Title = "Changed title"
	if _, e = f.service.Market.SavePost(context.Background(), 1, p.ID, in); e != nil {
		t.Fatal(e)
	}
	if _, e = f.service.Collect(context.Background(), 1, c.ID, proof); e == nil {
		t.Fatal("stale verification accepted after edit")
	}
	if _, _, _, e = f.service.VerifyPickup(context.Background(), 3, c.ID, model.PickupInput{OTP: c.OTP}); e == nil {
		t.Fatal("wrong Seller verified")
	}
	_, proof, _, e = f.service.VerifyPickup(context.Background(), 1, c.ID, model.PickupInput{OTP: c.OTP})
	if e != nil {
		t.Fatal(e)
	}
	if _, e = f.service.Collect(context.Background(), 1, c.ID, proof); e != nil {
		t.Fatal(e)
	}
	var events int
	f.db.QueryRow(`SELECT COUNT(*) FROM claim_events WHERE claim_id=? AND event_type='collected'`, c.ID).Scan(&events)
	if events != 1 {
		t.Fatal("handover audit missing")
	}
	f.now = f.post.PickupEnd.Add(time.Second)
	if n, e := f.service.NoShows(context.Background(), 100); e != nil || n != 0 {
		t.Fatal("collected Claim became no-show")
	}
}
func TestPhaseFourMigrationRoundTrip(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 20)
	if e := migration(t, db, 19, "down"); e != nil {
		t.Fatal(e)
	}
	if e := migration(t, db, 19, "up"); e != nil {
		t.Fatal(e)
	}
}

type retryClaimMail struct{ calls int }

func (m *retryClaimMail) Send(context.Context, string, string) error { return nil }
func (m *retryClaimMail) SendNotification(context.Context, string, string, string) error {
	m.calls++
	if m.calls == 1 {
		return errors.New("test transport failure")
	}
	return nil
}
func TestClaimNotificationRetry(t *testing.T) {
	f := claimsFixture(t, 3, 3, false)
	mustClaim(t, f, 2, 1, "notification-retry")
	mail := &retryClaimMail{}
	outbox := maildelivery.Outbox{DB: f.db, Key: f.service.Market.EmailKey, Mailer: mail}
	if sent, e := outbox.DeliverOne(context.Background()); e != nil || !sent {
		t.Fatal("outbox dispatch failed")
	}
	var failed int
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE status='failed' AND attempts=1`).Scan(&failed)
	if failed != 1 {
		t.Fatal("failed mail not retained for retry")
	}
	mustExec(t, f.db, `UPDATE notifications SET next_attempt_at=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE status='failed'`)
	for {
		sent, e := outbox.DeliverOne(context.Background())
		if e != nil {
			t.Fatal(e)
		}
		if !sent {
			break
		}
	}
	var total, sent int
	f.db.QueryRow(`SELECT COUNT(*),SUM(status='sent') FROM notifications`).Scan(&total, &sent)
	if total != 2 || sent != 2 || mail.calls != 3 {
		t.Fatal("notification retry duplicated business events")
	}
}

func TestClaimUpdatedReminderSchedule(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	mustClaim(t, f, 2, 1, "reminder-schedule")
	f.now = f.post.PickupStart.Add(-time.Hour)
	if n, e := f.service.Reminders(context.Background(), 100); e != nil || n != 1 {
		t.Fatal("first reminder")
	}
	p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
	in := f.input
	start, end := in.PickupStart.Add(2*time.Hour), in.PickupEnd.Add(2*time.Hour)
	in.PickupStart = &start
	in.PickupEnd = &end
	in.Version = p.Version
	if _, e := f.service.Market.SavePost(context.Background(), 1, p.ID, in); e != nil {
		t.Fatal(e)
	}
	f.now = start.Add(-time.Hour)
	if n, e := f.service.Reminders(context.Background(), 100); e != nil || n != 1 {
		t.Fatalf("updated pickup reminder %d %v", n, e)
	}
	if n, e := f.service.Reminders(context.Background(), 100); e != nil || n != 0 {
		t.Fatal("duplicate updated reminder")
	}
}

func TestPickupAdvancementRestrictionAtomic(t *testing.T) {
	for _, field := range []string{"start", "end"} {
		t.Run(field, func(t *testing.T) {
			f := claimsFixture(t, 5, 5, false)
			c := mustClaim(t, f, 2, 1, "advance-window-claim")
			before, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
			var audit, notifications, events int
			f.db.QueryRow(`SELECT COUNT(*) FROM post_edit_logs`).Scan(&audit)
			f.db.QueryRow(`SELECT COUNT(*) FROM notifications`).Scan(&notifications)
			f.db.QueryRow(`SELECT COUNT(*) FROM claim_events`).Scan(&events)
			in := f.input
			in.Version = before.Version
			if field == "start" {
				v := in.PickupStart.Add(-time.Minute)
				in.PickupStart = &v
			} else {
				v := in.PickupEnd.Add(-time.Minute)
				in.PickupEnd = &v
			}
			_, e := f.service.Market.SavePost(context.Background(), 1, f.post.ID, in)
			if domainCode(e) != "PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN" {
				t.Fatalf("wrong business error: %v", e)
			}
			after, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
			current, _ := f.service.Get(context.Background(), c.ID, 2, false)
			if after.Version != before.Version || !after.PickupStart.Equal(*before.PickupStart) || !after.PickupEnd.Equal(*before.PickupEnd) || current.Status != "reserved" || string(current.Snapshot) != string(c.Snapshot) || current.CancelWithoutPenalty || current.MaterialVersion != nil {
				t.Fatal("prohibited edit changed records")
			}
			var got int
			for query, want := range map[string]int{`SELECT COUNT(*) FROM post_edit_logs`: audit, `SELECT COUNT(*) FROM notifications`: notifications, `SELECT COUNT(*) FROM claim_events`: events} {
				f.db.QueryRow(query).Scan(&got)
				if got != want {
					t.Fatal("prohibited edit emitted side effects")
				}
			}
		})
	}
}
func TestPickupAdvancementWithoutReservedClaims(t *testing.T) {
	for _, state := range []string{"none", "cancelled", "collected"} {
		t.Run(state, func(t *testing.T) {
			f := claimsFixture(t, 5, 5, false)
			if state != "none" {
				c := mustClaim(t, f, 2, 1, "terminal-window-claim")
				if state == "cancelled" {
					if _, e := f.service.Cancel(context.Background(), 2, c.ID); e != nil {
						t.Fatal(e)
					}
				} else {
					mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, c.ID)
				}
			}
			p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
			in := f.input
			in.Version = p.Version
			start, end := in.PickupStart.Add(-time.Minute), in.PickupEnd.Add(-time.Minute)
			in.PickupStart = &start
			in.PickupEnd = &end
			updated, e := f.service.Market.SavePost(context.Background(), 1, p.ID, in)
			if e != nil || !updated.PickupStart.Equal(start) || !updated.PickupEnd.Equal(end) {
				t.Fatalf("valid unreserved advancement denied: %v", e)
			}
		})
	}
}
func TestPickupAdvancementReservationRace(t *testing.T) {
	for _, field := range []string{"start", "end"} {
		t.Run(field, func(t *testing.T) {
			for iteration := 0; iteration < 3; iteration++ {
				f := claimsFixture(t, 5, 5, false)
				in := f.input
				in.Version = f.post.Version
				if field == "start" {
					v := in.PickupStart.Add(-time.Minute)
					in.PickupStart = &v
				} else {
					v := in.PickupEnd.Add(-time.Minute)
					in.PickupEnd = &v
				}
				type outcome struct {
					kind string
					err  error
				}
				out := make(chan outcome, 2)
				start := make(chan struct{})
				go func() {
					<-start
					_, _, e := f.service.Create(context.Background(), 2, f.post.ID, model.ClaimInput{Quantity: 1, PostVersion: f.post.Version}, "advancement-race")
					out <- outcome{"claim", e}
				}()
				go func() {
					<-start
					_, e := f.service.Market.SavePost(context.Background(), 1, f.post.ID, in)
					out <- outcome{"edit", e}
				}()
				close(start)
				success := 0
				for i := 0; i < 2; i++ {
					r := <-out
					if r.err == nil {
						success++
					} else if domainCode(r.err) != "VERSION_CONFLICT" && domainCode(r.err) != "PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN" {
						t.Fatal(r.err)
					}
				}
				if success != 1 {
					t.Fatal("concurrent reservation and earlier edit both committed")
				}
				p, _ := f.service.Market.GetPost(context.Background(), f.post.ID, 1, false)
				var reserved int
				f.db.QueryRow(`SELECT COUNT(*) FROM claims WHERE status='reserved'`).Scan(&reserved)
				if reserved > 0 && (!p.PickupStart.Equal(*f.post.PickupStart) || !p.PickupEnd.Equal(*f.post.PickupEnd)) {
					t.Fatal("reservation race bypassed policy")
				}
			}
		})
	}
}
