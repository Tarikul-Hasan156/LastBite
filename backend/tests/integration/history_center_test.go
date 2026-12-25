package integration

import (
	"context"
	"encoding/json"
	"fmt"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"strings"
	"testing"
	"time"
)

func TestHistory039ClaimLifecycleCutoffAndOwnerIsolation(t *testing.T) {
	f := claimsFixture(t, 60, 60, false)
	ctx := context.Background()
	f.now = f.now.Truncate(time.Second)
	cutoff := f.now.Add(-30 * 24 * time.Hour)
	statuses := []string{"collected", "cancelled", "no_show", "expired", "cancelled_by_provider", "cancelled_due_to_edit"}
	var hidden uint64
	for _, status := range statuses {
		for i, at := range []time.Time{cutoff.Add(24 * time.Hour), cutoff, cutoff.Add(-time.Millisecond)} {
			c := mustClaim(t, f, 2, 1, fmt.Sprintf("039-%s-%d", status, i))
			column := map[string]string{"collected": "collected_at", "cancelled": "cancelled_at", "no_show": "no_show_at", "expired": "expired_at", "cancelled_by_provider": "cancelled_at", "cancelled_due_to_edit": "cancelled_at"}[status]
			mustExec(t, f.db, `UPDATE claims SET status=?,`+column+`=?,reserved_at=?,updated_at=? WHERE id=?`, status, at, cutoff.Add(-60*24*time.Hour), f.now, c.ID)
			if i == 2 {
				hidden = c.ID
			}
		}
	}
	active := mustClaim(t, f, 2, 1, "039-old-reserved")
	mustExec(t, f.db, `UPDATE claims SET reserved_at=? WHERE id=?`, cutoff.Add(-24*time.Hour), active.ID)
	other := mustClaim(t, f, 3, 1, "039-other-owner")
	result, e := f.service.List(ctx, 2, false, "history", 1, 50)
	if e != nil || result.Total != 12 || len(result.Items) != 12 {
		t.Fatalf("terminal boundaries: total=%d len=%d err=%v", result.Total, len(result.Items), e)
	}
	activePage, e := f.service.List(ctx, 2, false, "active", 1, 20)
	if e != nil || activePage.Total != 1 || activePage.Items[0].ID != active.ID {
		t.Fatal("old active claim hidden", e)
	}
	seller, e := f.service.List(ctx, 1, true, "", 1, 5, model.ClaimSearch{Query: "Claim test food", Sort: "oldest"})
	if e != nil || seller.Total != 14 || len(seller.Items) != 5 {
		t.Fatal("seller filtered count/pagination", seller.Total, e)
	}
	second, e := f.service.List(ctx, 1, true, "", 2, 5, model.ClaimSearch{Query: "Claim test food", Sort: "oldest"})
	if e != nil || len(second.Items) != 5 || second.Items[0].ID == seller.Items[0].ID {
		t.Fatal("unstable pagination")
	}
	if _, e = f.service.Get(ctx, hidden, 2, false); e != nil {
		t.Fatal("legitimate owner follow-up lost", e)
	}
	if _, e = f.service.Get(ctx, other.ID, 2, false); e == nil {
		t.Fatal("cross-account detail leak")
	}
	var total int
	f.db.QueryRow(`SELECT COUNT(*) FROM claims`).Scan(&total)
	if total != 20 {
		t.Fatal("history records removed", total)
	}
	// UTC rolling boundary is identical when the clock is expressed in Dhaka.
	dhaka, _ := time.LoadLocation("Asia/Dhaka")
	instant := f.now
	f.service.Market.Clock = func() time.Time { return instant.In(dhaka) }
	again, e := f.service.List(ctx, 2, false, "history", 1, 50)
	if e != nil || again.Total != 12 {
		t.Fatal("timezone changed cutoff")
	}
}

func TestHistory039NotificationsTimelineAndNoDeletion(t *testing.T) {
	f := claimsFixture(t, 3, 3, false)
	up(t, f.db, 21, 23)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	now := f.now.Truncate(time.Second)
	cutoff := now.Add(-30 * 24 * time.Hour)
	a := service.Authentication{DBUsers: repository.Users{DB: f.db}, Clock: func() time.Time { return now }}
	for i, at := range []time.Time{cutoff.Add(24 * time.Hour), cutoff, cutoff.Add(-time.Millisecond)} {
		mustExec(t, f.db, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key,created_at) VALUES(2,'email','private@example.test','claim_reserved',JSON_OBJECT('sealed','private-secret'),?,?)`, fmt.Sprintf("039-notice-%d", i), at)
		mustExec(t, f.db, `INSERT INTO admin_audit_logs(admin_user_id,action,entity_type,entity_id,after_state,created_at) VALUES(30,'user_warning','user',2,JSON_OBJECT('reason','Actual historical warning','internal_key','private-secret'),?)`, at)
	}
	mustExec(t, f.db, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key,created_at) VALUES(3,'email','other@example.test','claim_reserved',JSON_OBJECT(),'039-other',?)`, now)
	items, unread, e := a.AccountUpdates(ctx, 2, 1, "reservations")
	if e != nil || len(items) != 2 || unread != 2 {
		t.Fatal("notification cutoff", len(items), unread, e)
	}
	var old, other uint64
	f.db.QueryRow(`SELECT id FROM notifications WHERE dedupe_key='039-notice-2'`).Scan(&old)
	f.db.QueryRow(`SELECT id FROM notifications WHERE dedupe_key='039-other'`).Scan(&other)
	if a.ReadUpdate(ctx, 2, old) == nil || a.ReadUpdate(ctx, 2, other) == nil {
		t.Fatal("read hidden or other owner's notification")
	}
	visible := items[0].ID
	var id uint64
	fmt.Sscan(visible, &id)
	if a.ReadUpdate(ctx, 2, id) != nil || a.ReadUpdate(ctx, 2, id) != nil || a.ReadAllUpdates(ctx, 2) != nil || a.ReadAllUpdates(ctx, 2) != nil {
		t.Fatal("idempotent visible read")
	}
	_, unread, e = a.AccountUpdates(ctx, 2, 1)
	if e != nil || unread != 0 {
		t.Fatal("read persistence")
	}
	var unreadStored, total int
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE read_at IS NULL`).Scan(&unreadStored)
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications`).Scan(&total)
	if unreadStored != 2 || total != 4 {
		t.Fatal("read-all touched hidden/other or deleted records")
	}
	m := service.Moderation{Market: f.service.Market}
	m.Market.Clock = func() time.Time { return now }
	events, n, e := m.Notices(ctx, 2, 1, 1)
	if e != nil || n != 2 || len(events) != 1 {
		t.Fatal("account timeline cutoff/count", n, e)
	}
	events, n, e = m.Notices(ctx, 2, 2, 1)
	if e != nil || n != 2 || len(events) != 1 || len(events[0]) != 4 {
		t.Fatal("timeline pagination/privacy")
	}
	mustExec(t, f.db, `UPDATE users SET status='suspended' WHERE id=2`)
	var status string
	f.db.QueryRow(`SELECT status FROM users WHERE id=2`).Scan(&status)
	if status != "suspended" {
		t.Fatal("historical visibility altered current restriction")
	}
}

func TestHistory039LegacyTerminalEventFallbackDoesNotUseLaterUpdates(t *testing.T) {
	f := claimsFixture(t, 4, 4, false)
	f.now = f.now.Truncate(time.Second)
	cutoff := f.now.Add(-30 * 24 * time.Hour)
	for i, at := range []time.Time{cutoff, cutoff.Add(-time.Millisecond)} {
		c := mustClaim(t, f, 2, 1, fmt.Sprintf("039-legacy-terminal-%d", i))
		mustExec(t, f.db, `UPDATE claims SET status='cancelled',cancelled_at=NULL,updated_at=? WHERE id=?`, f.now, c.ID)
		mustExec(t, f.db, `INSERT INTO claim_events(claim_id,event_type,old_status,new_status,created_at) VALUES(?,'cancelled','reserved','cancelled',?)`, c.ID, at)
		mustExec(t, f.db, `INSERT INTO claim_events(claim_id,event_type,old_status,new_status,created_at) VALUES(?,'later_metadata','cancelled','cancelled',?)`, c.ID, f.now)
	}
	page, e := f.service.List(context.Background(), 2, false, "history", 1, 20)
	if e != nil || page.Total != 1 || len(page.Items) != 1 {
		t.Fatal("later metadata extended terminal visibility", page.Total, e)
	}
}

func TestHistory039AdminUnionAuthorizationPrivacyAndAllTime(t *testing.T) {
	f := claimsFixture(t, 4, 4, false)
	up(t, f.db, 21, 23)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	s := service.Moderation{Market: f.service.Market}
	old := f.now.Add(-120 * 24 * time.Hour)
	c := mustClaim(t, f, 2, 1, "039-admin-claim")
	mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=? WHERE id=?`, old, c.ID)
	mustExec(t, f.db, `INSERT INTO reviews(claim_id,consumer_user_id,seller_user_id,rating,body,created_at) VALUES(?,2,1,4,'Private synthetic body',?)`, c.ID, old)
	mustExec(t, f.db, `INSERT INTO reports(reporter_user_id,target_type,target_post_id,reason,description,created_at) VALUES(2,'post',?,'Actual concern','Reporter private description',?)`, f.post.ID, old)
	mustExec(t, f.db, `INSERT INTO seller_verification_documents(seller_user_id,document_type,private_storage_key,mime_type,size_bytes,submitted_at) VALUES(1,'nid','verification/039-private-key','image/png',100,?)`, old)
	mustExec(t, f.db, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key,created_at) VALUES(2,'email','private-recipient@example.test','password_reset',JSON_OBJECT('sealed','private-secret'),'039-admin-notice',?)`, old)
	mustExec(t, f.db, `UPDATE notifications SET status='sent',sent_at=? WHERE dedupe_key='039-admin-notice'`, old)
	for i := 0; i < 26; i++ {
		mustExec(t, f.db, `INSERT INTO admin_audit_logs(admin_user_id,action,entity_type,entity_id,after_state,created_at) VALUES(30,'user_warning','user',2,JSON_OBJECT('reason','Actual warning','credential','private-secret'),?)`, old.Add(time.Duration(i)*time.Millisecond))
	}
	for _, actor := range []uint64{0, 1, 2} {
		if _, e := s.HistoryCenter(ctx, actor, repository.HistoryFilter{Page: 1}); e == nil {
			t.Fatal("non-Admin accessed history", actor)
		}
	}
	all, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1})
	if e != nil {
		t.Fatal(e)
	}
	if len(all.Items) != 20 || all.Total < 30 {
		t.Fatal("combined history count/page", all.Total)
	}
	next, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 2})
	if e != nil {
		t.Fatal(e)
	}
	seen := map[string]bool{}
	var last time.Time
	for _, v := range append(all.Items, next.Items...) {
		if seen[v.ID] {
			t.Fatal("duplicate union identity")
		}
		seen[v.ID] = true
		if !last.IsZero() && v.OccurredAt.After(last) {
			t.Fatal("chronological order")
		}
		last = v.OccurredAt
	}
	for _, category := range []string{"reservations", "notifications", "account", "posts", "reports", "reviews", "kyc"} {
		page, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Category: category})
		if e != nil || page.Total < 1 || len(page.Items) < 1 {
			t.Fatalf("category %s: %v", category, e)
		}
	}
	cutoff := f.now.Add(-30 * 24 * time.Hour)
	actions, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Action: "user_warning"})
	if e != nil || actions.Total != 26 {
		t.Fatal("recorded Action filter lost", actions.Total, e)
	}
	notifications, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Category: "notifications", Search: "password_reset"})
	if e != nil {
		t.Fatal(e)
	}
	var metadata map[string]any
	if e = json.Unmarshal(notifications.Items[0].Details, &metadata); e != nil {
		t.Fatal(e)
	}
	rawStamp, ok := metadata["sent_at"].(string)
	if !ok {
		t.Fatal("expected recorded sent timestamp")
	}
	stamp, e := time.Parse(time.RFC3339Nano, rawStamp)
	if e != nil || !stamp.Equal(old) {
		t.Fatal("metadata timestamp lost its UTC zone", e)
	}
	recent, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Category: "account", From: &cutoff})
	if e != nil || recent.Total != 0 {
		t.Fatal("Admin date filter")
	}
	search, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Search: "039-private-key"})
	if e != nil || search.Total != 0 {
		t.Fatal("private KYC key searchable")
	}
	empty, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Search: "' OR 1=1 --"})
	if e != nil || empty.Total != 0 {
		t.Fatal("literal search")
	}
	for _, category := range []string{"notifications", "account", "kyc", "reports", "reservations"} {
		page, e := s.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Category: category})
		if e != nil {
			t.Fatal(e)
		}
		raw, _ := json.Marshal(page)
		for _, secret := range []string{"private-secret", "private-recipient", "039-private-key", "Reporter private description", "pickup_code", "password_hash", "reporter_user_id", "payload"} {
			if strings.Contains(string(raw), secret) {
				t.Fatal("private projection leak", secret)
			}
		}
	}
	reports, n, e := s.Reports(ctx, 30, "open", "", 1, 20)
	if e != nil || n != 1 || len(reports) != 1 {
		t.Fatal("old open report hidden")
	}
	own, n, e := s.Notices(ctx, 2, 1, 20)
	if e != nil || n != 0 || len(own) != 0 {
		t.Fatal("old account warnings visible to owner")
	}
	var total int
	f.db.QueryRow(`SELECT COUNT(*) FROM admin_audit_logs`).Scan(&total)
	if total != 26 {
		t.Fatal("audit rows removed")
	}
}

func TestHistory039HTTPAuthorizationValidationAndDetails(t *testing.T) {
	h := newAuthHarness(t)
	up(t, h.dbUser.DB, 20, 23)
	for _, path := range []string{"/admin/history?range=all", "/admin/history-entry?id=audit:1"} {
		h.call(t, "GET", path, nil, 401)
	}
	const email = "history039-http@example.test"
	h.register(t, email, "")
	h.verify(t, email)
	h.login(t, email)
	h.call(t, "GET", "/admin/history", nil, 403)
	// Roles are immutable: create separate synthetic identities, never bypass the trigger.
	mustExec(t, h.dbUser.DB, `INSERT INTO users(name,email,email_normalized,password_hash,role,email_verified_at) SELECT 'Synthetic seller','history039-seller@example.test','history039-seller@example.test',password_hash,'seller',email_verified_at FROM users WHERE email_normalized=?`, email)
	mustExec(t, h.dbUser.DB, `INSERT INTO seller_profiles(user_id,shop_name,address,city,area,verification_status) SELECT id,'Synthetic shop','Test address','Dhaka','Mirpur','approved' FROM users WHERE email_normalized='history039-seller@example.test'`)
	h.login(t, "history039-seller@example.test")
	h.call(t, "GET", "/admin/history-entry?id=audit:1", nil, 403)
	mustExec(t, h.dbUser.DB, `INSERT INTO users(name,email,email_normalized,password_hash,role,email_verified_at) SELECT 'Synthetic Admin','history039-admin@example.test','history039-admin@example.test',password_hash,'admin',email_verified_at FROM users WHERE email_normalized=?`, email)
	h.call(t, "POST", "/admin/auth/login", map[string]string{"identifier": "history039-admin@example.test", "password": "test-password-strong"}, 200)
	var id uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM users WHERE email_normalized='history039-admin@example.test'`).Scan(&id)
	mustExec(t, h.dbUser.DB, `INSERT INTO admin_audit_logs(admin_user_id,action,entity_type,entity_id,after_state,created_at) VALUES(?,'user_warning','user',?,JSON_OBJECT('reason','Actual private Admin context','secret','never-return'),UTC_TIMESTAMP(3)-INTERVAL 120 DAY)`, id, id)
	all := h.call(t, "GET", "/admin/history?range=all&category=account", nil, 200)
	if all["total"].(float64) != 1 {
		t.Fatal("Admin lost old history")
	}
	h.call(t, "GET", "/admin/history?range=30", nil, 200)
	for _, query := range []string{"category=reservations%7Cnotifications", "category=invalid", "range=tomorrow", "page=0", "page=10001", "role=owner", "search=" + strings.Repeat("a", 121)} {
		h.call(t, "GET", "/admin/history?"+query, nil, 400)
	}
	h.call(t, "GET", "/admin/history-entry?id=missing:1", nil, 404)
	detail := h.call(t, "GET", "/admin/history-entry?id=audit:1", nil, 200)
	raw, _ := json.Marshal(detail)
	if strings.Contains(string(raw), "never-return") {
		t.Fatal("raw audit JSON leaked")
	}
	if len(detail["timeline"].([]any)) != 1 {
		t.Fatal("invented timeline events")
	}
	// A repository error is an error, never a fabricated empty success.
	repo := repository.Moderation{DB: h.dbUser.DB}
	h.dbUser.DB.Close()
	if _, e := repo.HistoryCenter(context.Background(), repository.HistoryFilter{Page: 1}); e == nil {
		t.Fatal("database failure reported as empty history")
	}
}
