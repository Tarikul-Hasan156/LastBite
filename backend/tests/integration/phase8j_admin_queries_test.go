package integration

import (
	"context"
	"lastbite/internal/model"
	"lastbite/internal/service"
	"strings"
	"testing"
)

func TestPhase8JAdminSearchFiltersAndAuthorization(t *testing.T) {
	f := claimsFixture(t, 4, 4, false)
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Synthetic Admin','admin8j@example.test','admin8j@example.test','fixture','admin',UTC_TIMESTAMP(3))`)
	s := service.Moderation{Market: f.service.Market}
	ctx := context.Background()
	if _, _, e := s.Users(ctx, 2, "", "", 1, 20, "", ""); e == nil {
		t.Fatal("Consumer accessed Admin users")
	}
	users, total, e := s.Users(ctx, 30, "seller", "active", 1, 20, "1", "verified")
	if e != nil || total != 1 || len(users) != 1 || users[0].ID != 1 {
		t.Fatalf("ID/role/verification filter failed: %v %d", e, total)
	}
	_, total, e = s.Users(ctx, 30, "", "", 1, 20, "' OR 1=1 --", "")
	if e != nil || total != 0 {
		t.Fatal("account query did not remain literal")
	}
	if _, _, e = s.Users(ctx, 30, "", "", 1, 20, strings.Repeat("a", 121), ""); e == nil {
		t.Fatal("unbounded account search")
	}
	if _, _, e = s.Users(ctx, 30, "", "", 1, 20, "", "unknown"); e == nil {
		t.Fatal("invalid verification accepted")
	}
	mustExec(t, f.db, `INSERT INTO reports(reporter_user_id,target_type,target_post_id,reason,description) VALUES(2,'post',?,'Synthetic concern','Specific investigation')`, f.post.ID)
	reports, total, e := s.Reports(ctx, 30, "open", "post", 1, 20, "Specific")
	if e != nil || total != 1 || len(reports) != 1 {
		t.Fatal("server report search failed")
	}
	_, total, e = s.Reports(ctx, 30, "open", "post", 1, 20, "not-present")
	if e != nil || total != 0 {
		t.Fatal("report search returned unmatched records")
	}
	if _, _, e = s.Reviews(ctx, 2, "", 1, 20, "", "", ""); e == nil {
		t.Fatal("Consumer accessed Admin reviews")
	}
	for _, filters := range [][]string{{"", "6", "newest"}, {"", "4", "arbitrary"}, {strings.Repeat("a", 121), "", ""}} {
		if _, _, e = s.Reviews(ctx, 30, "", 1, 20, filters...); e == nil {
			t.Fatal("invalid review filter accepted")
		}
	}
	c := mustClaim(t, f, 2, 1, "phase8j-review")
	mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, c.ID)
	if _, e := s.CreateReview(ctx, 2, c.ID, model.ReviewInput{Rating: 4, Body: "Synthetic review filter"}); e != nil {
		t.Fatal(e)
	}
	reviews, total, e := s.Reviews(ctx, 30, "visible", 1, 20, "Synthetic", "4", "oldest")
	if e != nil || total != 1 || len(reviews) != 1 || reviews[0].Rating != 4 {
		t.Fatal("review search/rating/sort failed", e)
	}
	_, total, e = s.Reviews(ctx, 30, "visible", 1, 20, "Synthetic", "5", "newest")
	if e != nil || total != 0 {
		t.Fatal("rating filter leaked an unmatched review")
	}
	_, total, e = s.Reviews(ctx, 30, "", 1, 20, "' OR 1=1 --", "", "")
	if e != nil || total != 0 {
		t.Fatal("review search was not literal")
	}
}
