package integration

import (
	"context"
	"encoding/json"
	"fmt"
	"lastbite/internal/authn"
	"lastbite/internal/model"
	"lastbite/internal/service"
	"net/url"
	"strings"
	"sync"
	"testing"
)

func TestPhase8DPasswordReset(t *testing.T) {
	h := newAuthHarness(t)
	up(t, h.dbUser.DB, 20, 23)
	h.register(t, "recovery@example.test", "")
	h.verify(t, "recovery@example.test")
	h.login(t, "recovery@example.test")
	ctx := context.Background()
	h.csrf = h.call(t, "GET", "/auth/csrf", nil, 200)["csrf_token"].(string)
	a := h.call(t, "POST", "/auth/password/reset-request", map[string]string{"email": "recovery@example.test"}, 202)
	b := h.call(t, "POST", "/auth/password/reset-request", map[string]string{"email": "absent@example.test"}, 202)
	if a["message"] != b["message"] {
		t.Fatal("enumerating reset")
	}
	token := func() string {
		var sealed string
		h.dbUser.DB.QueryRow(`SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.sealed')) FROM notifications WHERE template_key='password_reset' ORDER BY id DESC LIMIT 1`).Scan(&sealed)
		plain, e := authn.Open(h.cfg.EmailKey, sealed)
		if e != nil {
			t.Fatal("sealed email invalid")
		}
		var message struct {
			Body string `json:"body"`
		}
		json.Unmarshal([]byte(plain), &message)
		for _, part := range strings.Fields(message.Body) {
			u, e := url.Parse(part)
			if e == nil && u.Path == "/reset-password" {
				v, _ := url.ParseQuery(u.Fragment)
				return v.Get("token")
			}
		}
		t.Fatal("reset link missing")
		return ""
	}
	raw := token()
	var stored []byte
	h.dbUser.DB.QueryRow(`SELECT token_hash FROM password_reset_tokens ORDER BY id DESC LIMIT 1`).Scan(&stored)
	if len(stored) != 32 || string(stored) == raw {
		t.Fatal("plaintext token")
	}
	if h.a.ConfirmPasswordReset(ctx, "invalid", "another-unique-password") == nil || h.a.ConfirmPasswordReset(ctx, raw, "password1234") == nil {
		t.Fatal("invalid token/password accepted")
	}
	var wg sync.WaitGroup
	out := make(chan error, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); out <- h.a.ConfirmPasswordReset(ctx, raw, "a-unique-recovery-password") }()
	}
	wg.Wait()
	close(out)
	n := 0
	for e := range out {
		if e == nil {
			n++
		}
	}
	if n != 1 {
		t.Fatal("token reused concurrently")
	}
	h.call(t, "GET", "/me", nil, 401)
	if _, _, _, e := h.a.Login(ctx, "recovery@example.test", "a-unique-recovery-password", false); e != nil {
		t.Fatal("new password rejected")
	}
	if _, _, _, e := h.a.Login(ctx, "recovery@example.test", "test-password-strong", false); e == nil {
		t.Fatal("old password accepted")
	}
	if e := h.a.RequestPasswordReset(ctx, "recovery@example.test"); e != nil {
		t.Fatal(e)
	}
	expired := token()
	mustExec(t, h.dbUser.DB, `UPDATE password_reset_tokens SET created_at=UTC_TIMESTAMP(3)-INTERVAL 1 HOUR,expires_at=UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE WHERE used_at IS NULL`)
	if h.a.ConfirmPasswordReset(ctx, expired, "another-unique-password") != service.ErrResetInvalid {
		t.Fatal("expired token accepted")
	}
	mustExec(t, h.dbUser.DB, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(1,'email','recovery@example.test','claim_status',JSON_OBJECT('sealed','private-fixture'),'phase8d-update')`)
	items, unread, e := h.a.AccountUpdates(ctx, 1, 1)
	if e != nil || len(items) != 1 || unread != 1 {
		t.Fatal("notification projection invalid")
	}
	var id uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM notifications WHERE dedupe_key='phase8d-update'`).Scan(&id)
	if h.a.ReadUpdate(ctx, 2, id) == nil {
		t.Fatal("notification IDOR")
	}
	if h.a.ReadUpdate(ctx, 1, id) != nil || h.a.ReadUpdate(ctx, 1, id) != nil {
		t.Fatal("read action not idempotent")
	}
}
func TestPhase8DSellerSearch(t *testing.T) {
	f := claimsFixture(t, 8, 3, false)
	c := mustClaim(t, f, 2, 1, "phase8d-search")
	mustClaim(t, f, 3, 1, "phase8d-second")
	ctx := context.Background()
	q := model.ClaimSearch{Query: "claim TEST", Status: "reserved", Sort: "pickup"}
	out, e := f.service.List(ctx, 1, true, "", 1, 1, q)
	if e != nil || out.Total != 2 || len(out.Items) != 1 {
		t.Fatal("search/pagination")
	}
	out, e = f.service.List(ctx, 999, true, "", 1, 20, q)
	if e != nil || out.Total != 0 {
		t.Fatal("Seller isolation")
	}
	q.Query = "%_' OR 1=1"
	out, e = f.service.List(ctx, 1, true, "", 1, 20, q)
	if e != nil || out.Total != 0 {
		t.Fatal("search injection")
	}
	q.Query = ""
	q.Status = "bad"
	if _, e = f.service.List(ctx, 1, true, "", 1, 20, q); e == nil {
		t.Fatal("invalid status")
	}
	q.Status = ""
	q.Query = "#" + fmt.Sprint(c.ID)
	out, e = f.service.List(ctx, 1, true, "", 1, 20, q)
	if e != nil || out.Total != 1 {
		t.Fatal("reference search")
	}
	phaseFiveAdmin(t, f)
	m := service.Moderation{Market: f.service.Market}
	posts, e := m.SearchPosts(ctx, 30, "Claim test", 1)
	if e != nil || posts.Total != 1 {
		t.Fatal("Admin search")
	}
	if _, e = m.SearchPosts(ctx, 2, "Claim", 1); e == nil {
		t.Fatal("non-Admin discovery")
	}
}
func TestPhase8DWarningHistoryAndResetRestrictions(t *testing.T) {
	f := claimsFixture(t, 4, 2, false)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	m := service.Moderation{Market: f.service.Market}
	if e := m.Warn(ctx, 30, 2, model.ModerationInput{Reason: "Synthetic auditable warning"}); e != nil {
		t.Fatal(e)
	}
	items, total, e := m.AuditSearch(ctx, 30, "user_warning", "user", 1)
	if e != nil || total != 1 || len(items) != 1 || items[0].EntityID != 2 {
		t.Fatal("warning history filter failed")
	}
	if _, _, e = m.AuditSearch(ctx, 2, "", "", 1); e == nil {
		t.Fatal("audit authorization bypass")
	}
	h := newAuthHarness(t)
	up(t, h.dbUser.DB, 20, 23)
	_, e = h.a.ProvisionAdmin(ctx, "Private Fixture Admin", "recovery-admin@example.test", "fixture-admin-unique-password")
	if e != nil {
		t.Fatal(e)
	}
	mustExec(t, h.dbUser.DB, `UPDATE users SET email_verified_at=UTC_TIMESTAMP(3) WHERE role='admin'`)
	if h.a.RequestPasswordReset(ctx, "recovery-admin@example.test") != nil {
		t.Fatal("Admin request should be generic")
	}
	var count int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM password_reset_tokens`).Scan(&count)
	if count != 0 {
		t.Fatal("public Admin recovery exposed")
	}
	response, e := h.client.Post(h.api.URL+"/api/v1/auth/password/reset-request", "application/json", strings.NewReader(`{"email":"absent@example.test"}`))
	if e != nil {
		t.Fatal("CSRF probe failed")
	}
	defer response.Body.Close()
	if response.StatusCode != 403 {
		t.Fatal("password reset accepted without CSRF proof")
	}
}
func TestPhase8DTwoCityEligibleLocations(t *testing.T) {
	f := claimsFixture(t, 3, 1, false)
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,identity_normalized_at,password_hash,role,email_verified_at) VALUES(31,'Synthetic Chattogram Seller','two-city@example.test','two-city@example.test',UTC_TIMESTAMP(3),'fixture-only','seller',UTC_TIMESTAMP(3));INSERT INTO seller_profiles(user_id,shop_name,address,city,area,verification_status) VALUES(31,'Synthetic second-city shop','Synthetic pickup','Chattogram','Agrabad','approved')`)
	mustExec(t, f.db, `INSERT INTO posts(seller_id,title,food_category,post_type,unit_price,total_quantity,remaining_quantity,max_per_user,pickup_start,pickup_end,storage_type,consume_within_hours,pickup_address,city,area,status) SELECT 31,'Synthetic Chattogram listing',food_category,post_type,unit_price,total_quantity,remaining_quantity,max_per_user,pickup_start,pickup_end,storage_type,consume_within_hours,'Synthetic pickup','Chattogram','Agrabad','live' FROM posts WHERE id=?`, f.post.ID)
	locations, e := f.service.Market.Locations(context.Background())
	if e != nil || len(locations) != 2 {
		t.Fatal("two-city eligible public data omitted")
	}
	found := map[string]bool{}
	for _, v := range locations {
		found[v.City] = true
	}
	if !found["Dhaka"] || !found["Chattogram"] {
		t.Fatal("expected public cities missing")
	}
	mustExec(t, f.db, `UPDATE posts SET status='hidden' WHERE seller_id=31`)
	locations, e = f.service.Market.Locations(context.Background())
	if e != nil || len(locations) != 1 || locations[0].City != "Dhaka" {
		t.Fatal("private city disclosed after hide")
	}
}
