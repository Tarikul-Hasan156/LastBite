package integration

import (
	"context"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"testing"
)

// Synthetic per-test schema only; no owner/staging account is modified.
func TestPhase8MProfileNoticeProjectionIsolation(t *testing.T) {
	f := claimsFixture(t, 3, 3, false)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	tx, e := f.db.BeginTx(ctx, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer tx.Rollback()
	repo := repository.Moderation{DB: f.db}
	for i, event := range []struct {
		user           uint64
		action, reason string
	}{{2, "user_warning", "Owner warning"}, {2, "user_reactivated", "First distinct reactivation"}, {2, "user_reactivated", "Second distinct reactivation"}, {3, "user_warning", "Other account private reason"}} {
		if e := repo.Audit(ctx, tx, 30, event.action, "user", event.user, nil, map[string]any{"reason": event.reason, "admin_only_note": "Never project internal metadata"}, string(rune('a'+i))); e != nil {
			t.Fatal(e)
		}
	}
	if e := tx.Commit(); e != nil {
		t.Fatal(e)
	}
	s := service.Moderation{Market: f.service.Market}
	items, total, e := s.Notices(ctx, 2, 1, 2)
	if e != nil || total != 3 || len(items) != 2 {
		t.Fatalf("owner pagination: total=%d items=%d err=%v", total, len(items), e)
	}
	if items[0]["reason"] != "Second distinct reactivation" || items[1]["reason"] != "First distinct reactivation" {
		t.Fatal("distinct events/order lost")
	}
	for _, item := range items {
		if len(item) != 4 || item["reason"] == "Other account private reason" {
			t.Fatal("private projection changed")
		}
	}
	next, n, e := s.Notices(ctx, 2, 2, 2)
	if e != nil || n != 3 || len(next) != 1 || next[0]["reason"] != "Owner warning" {
		t.Fatal("next page lost historical warning")
	}
	other, n, e := s.Notices(ctx, 3, 1, 20)
	if e != nil || n != 1 || len(other) != 1 || other[0]["reason"] != "Other account private reason" {
		t.Fatal("cross-account isolation failed")
	}
	empty, n, e := s.Notices(ctx, 4, 1, 20)
	if e != nil || n != 0 || len(empty) != 0 {
		t.Fatal("unrelated owner received events")
	}
}
