package integration

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"lastbite/internal/config"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"testing"
	"time"
)

func TestMarketLifecycleAndVerification(t *testing.T) {
	h := newAuthHarness(t)
	ctx := context.Background()
	db := h.dbUser.DB
	mustExec(t, db, `INSERT INTO users(name,email,email_normalized,password_hash,role,email_verified_at) VALUES('Seller','market-seller@example.test','market-seller@example.test','test-only','seller',UTC_TIMESTAMP(3))`)

	var seller uint64
	db.QueryRow(`SELECT id FROM users WHERE email_normalized='market-seller@example.test'`).Scan(&seller)
	// Isolated fixtures establish roles/documents; no production data or fabricated claim flow.

	mustExec(t, db, `INSERT INTO seller_profiles(user_id,shop_name,address,city,area) VALUES(?,'Market shop','Address','Dhaka','Dhanmondi')`, seller)
	mustExec(t, db, `INSERT INTO seller_verification_documents(seller_user_id,document_type,private_storage_key,mime_type,size_bytes) VALUES(?,'trade_license','verification/test.pdf','application/pdf',10)`, seller)
	_, e := h.a.ProvisionAdmin(ctx, "Admin", "market-admin@example.test", "test-password-strong")
	if e != nil {
		t.Fatal(e)
	}
	h.verify(t, "market-admin@example.test")
	var admin uint64
	db.QueryRow(`SELECT id FROM users WHERE role='admin'`).Scan(&admin)
	now := time.Now().UTC().Truncate(time.Millisecond)
	m := service.Market{Repo: repository.Market{DB: db}, Config: config.MarketConfig{MaxImages: 5}, EmailKey: h.cfg.EmailKey, Clock: func() time.Time { return now }}
	n := int64(5)
	price := "20.10"
	start, end := now.Add(time.Hour), now.Add(3*time.Hour)
	input := model.PostInput{Title: "Fresh bread", Description: "Bread portions", Category: "bakery", Type: "sell", UnitPrice: &price, Total: &n, PickupStart: &start, PickupEnd: &end, ConsumeHours: 12, Storage: "room_temp", Ingredients: "Flour", Allergens: []string{"Wheat"}}
	p, e := m.CreatePost(ctx, seller, input)
	if e != nil {
		t.Fatal(e)
	}
	input.Status = "live"
	input.Version = p.Version
	if _, e = m.SavePost(ctx, seller, p.ID, input); e == nil {
		t.Fatal("pending seller published")
	}
	if e = m.Decide(ctx, seller, seller, "approved", ""); e == nil {
		t.Fatal("seller approved own account")
	}
	if e = m.Decide(ctx, admin, seller, "rejected", ""); e == nil {
		t.Fatal("rejection reason omitted")
	}
	if e = m.Decide(ctx, admin, seller, "approved", ""); e != nil {
		t.Fatal(e)
	}
	if e = m.Decide(ctx, admin, seller, "approved", ""); e != nil {
		t.Fatal(e)
	}
	p, e = m.AddImage(ctx, seller, p.ID, p.Version, model.FoodImage{StorageKey: "posts/test.jpg", ThumbnailKey: "posts/test-thumb.jpg", MIME: "image/jpeg", Size: 100, Width: 100, Height: 100, SHA256: make([]byte, 32)})
	if e != nil {
		t.Fatal(e)
	}
	input.Version = p.Version
	p, e = m.SavePost(ctx, seller, p.ID, input)
	if e != nil {
		t.Fatal(e)
	}
	if p.Status != "live" || p.UnitPrice == nil || *p.UnitPrice != "20.10" {
		t.Fatal("publish or exact price failed")
	}
	input.Version = p.Version
	input.Title = "Updated bread"
	p, e = m.SavePost(ctx, seller, p.ID, input)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = m.SavePost(ctx, seller, p.ID, input); e == nil {
		t.Fatal("stale update accepted")
	}
	input.Version = p.Version
	// Two concurrent editors submit the same version; exactly one may commit.
	input.Version = p.Version
	outcomes := make(chan error, 2)
	for _, title := range []string{"Concurrent A", "Concurrent B"} {
		in := input
		in.Title = title
		go func() { _, err := m.SavePost(ctx, seller, p.ID, in); outcomes <- err }()
	}
	successes := 0
	for i := 0; i < 2; i++ {
		if <-outcomes == nil {
			successes++
		}
	}
	if successes != 1 {
		t.Fatal("concurrent updates were not serialized")
	}
	p, e = m.GetPost(ctx, p.ID, seller, false)
	if e != nil {
		t.Fatal(e)
	}
	input.Title = p.Title
	input.Version = p.Version
	input.Ingredients = "Flour and salt"
	now = start.Add(-30 * time.Minute)
	if _, e = m.SavePost(ctx, seller, p.ID, input); e == nil {
		t.Fatal("tier3 cutoff ignored")
	}
	if _, e = m.RemoveImage(ctx, seller, p.ID, p.Images[0].ID, p.Version); e == nil {
		t.Fatal("published last image removed")
	}
	count, e := m.CloseExpired(ctx, 100)
	if e != nil || count != 0 {
		t.Fatalf("premature close %d %v", count, e)
	}
	now = end.Add(time.Second)
	count, e = m.CloseExpired(ctx, 100)
	if e != nil || count != 1 {
		t.Fatalf("expiry %d %v", count, e)
	}
	count, e = m.CloseExpired(ctx, 100)
	if e != nil || count != 0 {
		t.Fatal("close not idempotent")
	}
	var audit int
	db.QueryRow(`SELECT COUNT(*) FROM post_edit_logs WHERE post_id=?`, p.ID).Scan(&audit)
	if audit < 4 {
		t.Fatal("audit missing")
	}
	var notifications int
	db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE template_key='seller_verification'`).Scan(&notifications)
	if notifications != 1 {
		t.Fatal("decision notification duplication")
	}
	_, e = m.GetPost(ctx, p.ID, seller+100, false)
	var domain *service.MarketError
	if !errors.As(e, &domain) || domain.Status != 404 {
		t.Fatal("ownership not enforced")
	}
	if _, e = m.UpdateProfile(ctx, seller, model.ProfileInput{ShopName: "Unreviewed identity", Address: "Address", City: "Dhaka", Area: "Dhanmondi"}); e == nil {
		t.Fatal("approved identity changed without policy")
	}
	mustExec(t, db, `INSERT INTO users(name,email,email_normalized,password_hash,role,email_verified_at) VALUES('Rejected Seller','rejected@example.test','rejected@example.test','test-only','seller',UTC_TIMESTAMP(3))`)
	var rejected uint64
	db.QueryRow(`SELECT id FROM users WHERE email_normalized='rejected@example.test'`).Scan(&rejected)
	mustExec(t, db, `INSERT INTO seller_profiles(user_id,shop_name,address,city,area) VALUES(?,'Rejected shop','Address','Dhaka','Area')`, rejected)
	mustExec(t, db, `INSERT INTO seller_verification_documents(seller_user_id,document_type,private_storage_key,mime_type,size_bytes) VALUES(?,'nid','verification/rejected.pdf','application/pdf',10)`, rejected)
	if e = m.Decide(ctx, admin, rejected, "rejected", "Document cannot be verified."); e != nil {
		t.Fatal(e)
	}
	profile, e := m.Profile(ctx, rejected)
	if e != nil || profile.Status != "rejected" || profile.RejectionReason == "" {
		t.Fatal("rejection not persisted")
	}
	if e = m.Decide(ctx, admin, rejected, "approved", ""); e == nil {
		t.Fatal("unapproved reapplication allowed")
	}
	if _, e = m.SavePost(ctx, rejected, p.ID, input); e == nil {
		t.Fatal("another seller edited post")
	}
	// Synthetic reservations exist only in this isolated integration schema.
	for _, email := range []string{"reserved@example.test", "collected@example.test"} {
		mustExec(t, db, `INSERT INTO users(name,email,email_normalized,password_hash,role,email_verified_at) VALUES('Consumer',?,?,'test-only','consumer',UTC_TIMESTAMP(3))`, email, email)
	}
	var reserved, collected uint64
	db.QueryRow(`SELECT id FROM users WHERE email_normalized='reserved@example.test'`).Scan(&reserved)
	db.QueryRow(`SELECT id FROM users WHERE email_normalized='collected@example.test'`).Scan(&collected)
	for _, user := range []uint64{reserved, collected} {
		mustExec(t, db, `INSERT INTO claims(post_id,consumer_id,quantity,unit_price_snapshot,total_price,post_snapshot,pickup_code_ciphertext,pickup_code_key_version,idempotency_key,request_fingerprint,expires_at) VALUES(?,?,1,20.10,20.10,JSON_OBJECT('price','20.10'),REPEAT('x',34),'test-v1','fixture',UNHEX(SHA2('request',256)),UTC_TIMESTAMP(3)+INTERVAL 2 HOUR)`, p.ID, user)
	}
	mustExec(t, db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE consumer_id=?`, collected)
	mustExec(t, db, `UPDATE posts SET remaining_quantity=3 WHERE id=?`, p.ID)
	p, e = m.GetPost(ctx, p.ID, seller, false)
	if e != nil {
		t.Fatal(e)
	}
	input.Status = p.Status
	input.Version = p.Version
	input.Ingredients = p.Ingredients
	small := int64(1)
	input.Total = &small
	if _, e = m.SavePost(ctx, seller, p.ID, input); e == nil {
		t.Fatal("commitment quantity lost")
	}
	small = 4
	p, e = m.SavePost(ctx, seller, p.ID, input)
	if e != nil {
		t.Fatal(e)
	}
	var withoutPenalty bool
	db.QueryRow(`SELECT cancel_without_penalty FROM claims WHERE consumer_id=?`, reserved).Scan(&withoutPenalty)
	if !withoutPenalty {
		t.Fatal("material cancellation eligibility missing")
	}
	if e = m.CancelPost(ctx, seller, p.ID, p.Version, false); e != nil {
		t.Fatal(e)
	}
	if e = m.CancelPost(ctx, seller, p.ID, p.Version, false); e != nil {
		t.Fatal("cancel not idempotent")
	}
	p, e = m.GetPost(ctx, p.ID, seller, false)
	if e != nil || p.Remaining != 3 || p.Status != "cancelled" {
		t.Fatal("cancellation stock invalid")
	}
	var claimStatus, snapshot string
	db.QueryRow(`SELECT status,CAST(unit_price_snapshot AS CHAR) FROM claims WHERE consumer_id=?`, collected).Scan(&claimStatus, &snapshot)
	if claimStatus != "collected" || snapshot != "20.10" {
		t.Fatal("collected order modified")
	}
	for {
		sent, err := h.outbox.DeliverOne(ctx)
		if err != nil {
			t.Fatal("notification dispatch failed")
		}
		if !sent {
			break
		}
	}
	var pending int
	db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE template_key IN ('seller_verification','post_material_edit','post_cancelled') AND status<>'sent'`).Scan(&pending)
	if pending != 0 {
		t.Fatal("notification not delivered")
	}
	h.call(t, "POST", "/admin/auth/login", map[string]string{"identifier": "market-admin@example.test", "password": "test-password-strong"}, 200)
	auditResponse := h.call(t, "GET", fmt.Sprintf("/admin/posts/%d/edit-logs", p.ID), nil, 200)
	entries, ok := auditResponse["items"].([]any)
	if !ok || len(entries) == 0 {
		t.Fatal("admin audit unavailable")
	}
	entry := entries[0].(map[string]any)
	if _, ok = entry["old_value"]; !ok {
		t.Fatal("audit values missing")
	}
	// Public JSON never includes internal storage keys.
	b, _ := json.Marshal(p)
	var result map[string]any
	json.Unmarshal(b, &result)
	if result["storage_key"] != nil {
		t.Fatal("storage leaked")
	}
}

func TestPhaseThreeMigrationRoundTrip(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 18)
	if e := migration(t, db, 18, "down"); e != nil {
		t.Fatal(e)
	}
	if e := migration(t, db, 18, "up"); e != nil {
		t.Fatal(e)
	}
}
