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

func TestUX040ReferencesAndAuthorizedHistorySearch(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	up(t, f.db, 21, 23)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	c := mustClaim(t, f, 2, 2, "ux040-reference-claim")
	if c.Reference != model.RecordReference("RES", c.ID) {
		t.Fatal("new claim reference")
	}
	consumer, e := f.service.Get(ctx, c.ID, 2, false)
	if e != nil {
		t.Fatal(e)
	}
	seller, e := f.service.Get(ctx, c.ID, 1, true)
	if e != nil || consumer.Reference != seller.Reference {
		t.Fatal("cross-view reference", e)
	}
	before := append([]byte{}, consumer.Snapshot...)
	if _, e = f.service.Get(ctx, c.ID, 3, false); e == nil {
		t.Fatal("reference guessing bypassed ownership")
	}
	p, e := f.service.Market.GetPost(ctx, f.post.ID, 1, false)
	if e != nil || p.Reference != model.RecordReference("FOOD", p.ID) {
		t.Fatal("post reference", e)
	}
	profile, e := f.service.Market.Repo.Profile(ctx, f.db, 1, false)
	if e != nil || profile.Reference != "SHOP-000001" {
		t.Fatal("shop reference", e)
	}
	a := service.Authentication{DBUsers: repository.Users{DB: f.db}}
	u, e := a.Public(ctx, model.User{ID: 1, Name: "Seller personal name", Role: model.Seller})
	if e != nil || u.Reference != "USR-000001" || u.Reference == profile.Reference || u.Name != "Seller personal name" {
		t.Fatal("account/shop conflated", e)
	}
	mustExec(t, f.db, `INSERT INTO reports(reporter_user_id,target_type,target_post_id,reason) VALUES(2,'post',?,'ux040 actual concern')`, p.ID)
	var reportID uint64
	f.db.QueryRow(`SELECT id FROM reports WHERE reason='ux040 actual concern'`).Scan(&reportID)
	m := service.Moderation{Market: f.service.Market}
	report, e := (repository.Moderation{DB: f.db}).Report(ctx, reportID)
	if e != nil || report.Reference != model.RecordReference("RPT", reportID) {
		t.Fatal("report reference")
	}
	for _, event := range []struct {
		kind, target string
		id           uint64
	}{{"RES", "claim", c.ID}, {"FOOD", "post", p.ID}, {"RPT", "report", reportID}} {
		data, e := m.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Search: model.RecordReference(event.kind, event.id)})
		if e != nil || data.Total < 1 {
			t.Fatal("typed search", event.kind, e)
		}
		for _, v := range data.Items {
			if v.TargetType != event.target || v.TargetID != fmt.Sprint(event.id) || v.Reference != model.RecordReference(event.kind, event.id) {
				t.Fatal("numeric ID collision", v.ID)
			}
		}
	}
	for i := 0; i < 26; i++ {
		mustExec(t, f.db, `INSERT INTO admin_audit_logs(admin_user_id,action,entity_type,entity_id,after_state,created_at) VALUES(30,'user_warning','user',2,JSON_OBJECT('reason','Actual historical event','private_key','never-project'),?)`, f.now.Add(-40*24*time.Hour).Add(time.Duration(i)*time.Millisecond))
	}
	for _, search := range []string{"USR-000002", "PHASE4-2@EXAMPLE.TEST"} {
		data, e := m.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Search: search, Category: "account"})
		if e != nil || data.Total != 26 || len(data.Items) != 20 {
			t.Fatal("account/email count", data.Total, e)
		}
		next, e := m.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 2, Search: search, Category: "account"})
		if e != nil || len(next.Items) != 6 || next.Items[0].ID == data.Items[0].ID {
			t.Fatal("combined pagination")
		}
		cutoff := f.now.Add(-30 * 24 * time.Hour)
		recent, e := m.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Search: search, Category: "account", From: &cutoff})
		if e != nil || recent.Total != 0 {
			t.Fatal("date filters lost")
		}
		raw, _ := json.Marshal(data)
		if strings.Contains(string(raw), "never-project") || strings.Contains(string(raw), "phase4-2@example.test") {
			t.Fatal("private search input leaked into results")
		}
	}
	for _, search := range []string{"SHOP-000001", "Claim Shop"} {
		data, e := m.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Search: search})
		if e != nil || data.Total < 1 {
			t.Fatal("shop relationship search", e)
		}
		found := false
		for _, v := range data.Items {
			found = found || v.TargetType == "claim" && v.TargetID == fmt.Sprint(c.ID)
		}
		if !found {
			t.Fatal("shop search lost reservation association")
		}
	}
	for _, search := range []string{"RES-000000", "RES-2026-000123", "USR-000002-extra"} {
		if _, e := m.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Search: search}); e == nil {
			t.Fatal("malformed reference accepted")
		}
	}
	for _, search := range []string{"RES-999999", "missing@example.test", "No such shop", "' OR 1=1 --"} {
		data, e := m.HistoryCenter(ctx, 30, repository.HistoryFilter{Page: 1, Search: search})
		if e != nil || data.Total != 0 {
			t.Fatal("nonmatching/literal search", search, e)
		}
	}
	for _, actor := range []uint64{0, 1, 2} {
		if _, e := m.HistoryCenter(ctx, actor, repository.HistoryFilter{Page: 1, Search: c.Reference}); e == nil {
			t.Fatal("Admin search role bypass")
		}
	}
	after, e := f.service.Get(ctx, c.ID, 2, false)
	if e != nil || string(after.Snapshot) != string(before) || after.Status != "reserved" || after.TotalPrice != "40.20" {
		t.Fatal("lookup mutated reservation snapshot")
	}
}
