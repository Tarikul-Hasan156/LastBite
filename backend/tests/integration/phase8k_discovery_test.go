package integration

import (
	"context"
	"encoding/json"
	"lastbite/internal/model"
	"strings"
	"testing"
)

func TestPhase8KCrossCityFiltersAndPublicShopPrivacy(t *testing.T) {
	f := claimsFixture(t, 6, 6, false)
	m := f.service.Market
	ctx := context.Background()
	mustExec(t, f.db, `UPDATE posts SET city='Dhaka',area='Mirpur',storage_type='room_temp',consume_within_hours=4 WHERE id=?`, f.post.ID)
	mustExec(t, f.db, `INSERT INTO posts(seller_id,title,food_category,post_type,unit_price,total_quantity,remaining_quantity,max_per_user,pickup_start,pickup_end,storage_type,consume_within_hours,pickup_address,city,area,status) SELECT seller_id,'Chattogram isolated fixture',food_category,post_type,unit_price,total_quantity,remaining_quantity,max_per_user,pickup_start,pickup_end,'refrigerated',12,pickup_address,'Chattogram','Agrabad','live' FROM posts WHERE id=?`, f.post.ID)
	for _, tc := range []struct {
		city, area, storage string
		hours               int
		total               int64
	}{{"Dhaka", "Mirpur", "room_temp", 4, 1}, {"Chattogram", "Agrabad", "refrigerated", 12, 1}, {"Chattogram", "Agrabad", "refrigerated", 4, 0}, {"Dhaka", "Agrabad", "", 0, 0}} {
		out, e := m.ListPosts(ctx, model.PostFilter{Public: true, City: tc.city, Area: tc.area, Storage: tc.storage, ConsumeWithin: tc.hours, Page: 1, Limit: 20})
		if e != nil || out.Total != tc.total {
			t.Fatalf("composed city filters: %v %d", e, out.Total)
		}
		for _, p := range out.Items {
			if !p.SellerVerified {
				t.Fatal("eligible Seller badge not authoritative")
			}
		}
	}
	for _, bad := range []model.PostFilter{{Public: true, Storage: "invented"}, {Public: true, ConsumeWithin: 65536}, {Public: true, ConsumeWithin: -1}} {
		if _, e := m.ListPosts(ctx, bad); e == nil {
			t.Fatal("invalid public filter accepted")
		}
	}
	shop, e := m.PublicShop(ctx, 1)
	if e != nil || !shop.Verified || shop.ID != 1 {
		t.Fatal("public Shop missing", e)
	}
	raw, _ := json.Marshal(shop)
	for _, private := range []string{"email", "phone", "documents", "rejection", "password", "name\""} {
		if strings.Contains(string(raw), `"`+private) {
			t.Fatal("private Shop field exposed")
		}
	}
	mustExec(t, f.db, `UPDATE users SET status='suspended' WHERE id=1`)
	if _, e = m.PublicShop(ctx, 1); e == nil {
		t.Fatal("suspended Seller Shop exposed")
	}
	out, e := m.ListPosts(ctx, model.PostFilter{Public: true, Page: 1, Limit: 20})
	if e != nil || out.Total != 0 {
		t.Fatal("suspended inventory exposed")
	}
}
