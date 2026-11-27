package integration

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
	"lastbite/internal/model"
	"lastbite/internal/service"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestPhaseEightDiscoveryOverlapLocationsAndShop(t *testing.T) {
	f := claimsFixture(t, 4, 4, false)
	m := f.service.Market
	ctx := context.Background()
	start, end := *f.post.PickupStart, *f.post.PickupEnd
	for _, tt := range []struct {
		from, to time.Time
		count    int
	}{{start, end, 1}, {end, end.Add(time.Hour), 0}, {start.Add(-time.Hour), start, 0}, {start.Add(-time.Hour), start.Add(time.Millisecond), 1}} {
		v, e := m.ListPosts(ctx, model.PostFilter{Public: true, Page: 1, Limit: 20, PickupFrom: &tt.from, PickupTo: &tt.to})
		if e != nil || v.Total != int64(tt.count) {
			t.Fatalf("overlap result %d %v", v.Total, e)
		}
	}
	if _, e := m.ListPosts(ctx, model.PostFilter{Public: true, PickupFrom: &start}); e == nil {
		t.Fatal("partial range accepted")
	}
	if _, e := m.ListPosts(ctx, model.PostFilter{Public: true, PickupFrom: &end, PickupTo: &start}); e == nil {
		t.Fatal("reversed range accepted")
	}
	v, e := m.Locations(ctx)
	if e != nil || len(v) != 1 || v[0].City != "Dhaka" {
		t.Fatal("public locations missing")
	}
	// Private draft location must never appear.
	mustExec(t, f.db, `INSERT INTO posts(seller_id,title,city,area) VALUES(1,'Private draft','Private city','Private area')`)
	v, e = m.Locations(ctx)
	if e != nil || len(v) != 1 {
		t.Fatal("private location exposed")
	}
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Other','other8@example.test','other8@example.test','fixture','seller',UTC_TIMESTAMP(3));INSERT INTO seller_profiles(user_id,shop_name,address,verification_status) VALUES(30,'Other','Other','approved')`)
	for i := 0; i < 55; i++ {
		mustExec(t, f.db, `INSERT INTO posts(seller_id,title,food_category,post_type,unit_price,total_quantity,remaining_quantity,max_per_user,pickup_start,pickup_end,storage_type,consume_within_hours,pickup_address,city,area,status) SELECT 30,?,food_category,post_type,unit_price,total_quantity,remaining_quantity,max_per_user,pickup_start,pickup_end,storage_type,consume_within_hours,pickup_address,city,area,'live' FROM posts WHERE id=?`, fmt.Sprint("Other food ", i), f.post.ID)
	}
	own, e := m.ListPosts(ctx, model.PostFilter{Public: true, SellerID: 1, Page: 1, Limit: 20})
	if e != nil || own.Total != 1 || own.Items[0].SellerID != 1 {
		t.Fatal("global first-page shop omission")
	}
	other, e := m.ListPosts(ctx, model.PostFilter{Public: true, SellerID: 30, Page: 3, Limit: 20})
	if e != nil || other.Total != 55 || len(other.Items) != 15 {
		t.Fatal("scoped shop pagination incomplete")
	}
	last, e := m.ListPosts(ctx, model.PostFilter{Public: true, EndingWithinMinutes: 120})
	if e != nil || last.Total != 0 {
		t.Fatal("last chance includes distant pickups")
	}
	mustExec(t, f.db, `UPDATE posts SET pickup_start=UTC_TIMESTAMP(3)-INTERVAL 1 HOUR,pickup_end=UTC_TIMESTAMP(3)+INTERVAL 30 MINUTE,version=version+1 WHERE id=?`, f.post.ID)
	last, e = m.ListPosts(ctx, model.PostFilter{Public: true, EndingWithinMinutes: 120})
	if e != nil || last.Total != 1 {
		t.Fatal("last chance excludes eligible pickup")
	}
}

func TestPhaseEightDiscoveryHTTPAndPasswordPolicy(t *testing.T) {
	h := newAuthHarness(t)
	h.call(t, "GET", "/posts?pickup_from=not-a-time", nil, 400)
	h.call(t, "GET", "/posts?pickup_from=2026-11-08T10:00:00Z", nil, 400)
	h.call(t, "GET", "/posts?seller_id=invalid", nil, 400)
	h.call(t, "GET", "/posts?ending_within_minutes=121", nil, 400)
	h.call(t, "GET", "/posts/locations", nil, 200)
	h.call(t, "POST", "/auth/register/consumer", map[string]string{"name": "Password policy", "email": "weak8@example.test", "password": "passwordpassword"}, 400)
	h.register(t, "role8@example.test", "")
	h.verify(t, "role8@example.test")
	h.login(t, "role8@example.test")
	h.call(t, "GET", "/seller/today", nil, 403)
	// New password-setting policy must not prevent a pre-existing verified account from signing in.
	hash, e := bcrypt.GenerateFromPassword([]byte("passwordpassword"), 12)
	if e != nil {
		t.Fatal("fixture hashing failed")
	}
	mustExec(t, h.dbUser.DB, `INSERT INTO users(name,email,email_normalized,password_hash,role,email_verified_at) VALUES('Legacy fixture','legacy8@example.test','legacy8@example.test',?,'consumer',UTC_TIMESTAMP(3))`, string(hash))
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": "legacy8@example.test", "password": "passwordpassword"}, 200)
}

func TestPhaseEightSellerTodayDhakaBoundary(t *testing.T) {
	f := claimsFixture(t, 3, 3, false)
	zone := time.FixedZone("Dhaka", 21600)
	local := f.now.In(zone)
	day := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, zone).UTC()
	start, end := day.Add(23*time.Hour), day.Add(25*time.Hour)
	// Position a synthetic pickup window before any reservation, not through a forbidden Seller edit.
	mustExec(t, f.db, `UPDATE posts SET pickup_start=?,pickup_end=? WHERE id=?`, start, end, f.post.ID)
	_ = mustClaim(t, f, 2, 1, "phase8-today-window")
	first, e := f.service.Market.SellerToday(context.Background(), 1)
	if e != nil || first.Reserved != 1 || first.Packets != 1 {
		t.Fatal("current Dhaka day's overlap omitted")
	}
	f.now = day.Add(26 * time.Hour)
	second, e := f.service.Market.SellerToday(context.Background(), 1)
	if e != nil || second.Reserved != 1 || second.Date == first.Date {
		t.Fatal("cross-midnight pickup omitted")
	}
	f.now = day.Add(49 * time.Hour)
	third, e := f.service.Market.SellerToday(context.Background(), 1)
	if e != nil || third.Reserved != 0 {
		t.Fatal("pickup leaked into unrelated day")
	}
}

func TestPhaseEightCachePublicationSuspendAndConcurrentReads(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	ctx := context.Background()
	client := redis.NewClient(&redis.Options{Addr: "127.0.0.1:6379", DB: 2})
	defer client.Close()
	if client.Ping(ctx).Err() != nil {
		t.Fatal("isolated Redis required")
	}
	var db, server string
	f.db.QueryRow(`SELECT DATABASE(),@@server_uuid`).Scan(&db, &server)
	m := f.service.Market
	m.PublicCache = &service.PublicBrowseCache{Client: client, Scope: service.PublicCacheScope(db, server)}
	f.service.Market = m
	q := model.PostFilter{Public: true, Page: 1, Limit: 20}
	if _, e := m.ListPosts(ctx, q); e != nil {
		t.Fatal(e)
	}
	draftInput := f.input
	draftInput.Status = "draft"
	draft, e := m.CreatePost(ctx, 1, draftInput)
	if e != nil {
		t.Fatal(e)
	}
	before, e := m.ListPosts(ctx, q)
	if e != nil || before.Total != 1 {
		t.Fatal("private draft leaked")
	}
	draft, e = m.AddImage(ctx, 1, draft.ID, draft.Version, model.FoodImage{StorageKey: "posts/cache-publish.jpg", ThumbnailKey: "posts/cache-publish-thumb.jpg", MIME: "image/jpeg", Size: 100, Width: 100, Height: 100, SHA256: make([]byte, 32)})
	if e != nil {
		t.Fatal(e)
	}
	in := f.input
	in.Version = draft.Version
	in.Status = "live"
	if _, e = m.SavePost(ctx, 1, draft.ID, in); e != nil {
		t.Fatal(e)
	}
	after, e := m.ListPosts(ctx, q)
	if e != nil || after.Total != 2 {
		t.Fatal("publication not reflected")
	}
	var wg sync.WaitGroup
	errch := make(chan error, 8)
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); _, e := m.ListPosts(ctx, q); errch <- e }()
	}
	_ = mustClaim(t, f, 2, 1, "cache-concurrent-change")
	wg.Wait()
	close(errch)
	for e := range errch {
		if e != nil {
			t.Fatal(e)
		}
	}
	after, e = m.ListPosts(ctx, model.PostFilter{Public: true, Page: 1, Limit: 20, SellerID: 1})
	if e != nil {
		t.Fatal(e)
	}
	for _, p := range after.Items {
		if p.ID == f.post.ID && p.Remaining != 4 {
			t.Fatal("stale post-commit stock")
		}
	}
	mustExec(t, f.db, `UPDATE users SET status='suspended' WHERE id=1`)
	after, e = m.ListPosts(ctx, q)
	if e != nil || after.Total != 0 {
		t.Fatal("suspended Seller cache visibility leak")
	}
}
func TestPhaseEightDeadlineMigrationAndSnapshots(t *testing.T) {
	f := claimsFixture(t, 4, 4, false)
	up(t, f.db, 22, 22)
	m := f.service.Market
	ctx := context.Background()
	deadline := f.now.Add(3 * time.Hour)
	in := f.input
	in.Version = f.post.Version
	in.Status = "live"
	in.ConsumeBy = &deadline
	p, e := m.SavePost(ctx, 1, f.post.ID, in)
	if e != nil || p.ConsumeBy == nil || !p.ConsumeBy.Equal(deadline) {
		t.Fatalf("explicit declaration not persisted: %v", e)
	}
	f.post = p
	c := mustClaim(t, f, 2, 1, "phase8-deadline-snapshot")
	var snapshot map[string]any
	if json.Unmarshal(c.Snapshot, &snapshot) != nil || snapshot["consume_by"] == nil {
		t.Fatal("new reservation lacks declaration snapshot")
	}
	if e = migration(t, f.db, 22, "down"); e == nil {
		t.Fatal("downgrade discarded declared data")
	}
}
func TestPhaseEightPublicCacheMutationAndOutage(t *testing.T) {
	f := claimsFixture(t, 2, 2, false)
	ctx := context.Background()
	client := redis.NewClient(&redis.Options{Addr: "127.0.0.1:6379", DB: 2})
	defer client.Close()
	if client.Ping(ctx).Err() != nil {
		t.Fatal("isolated Redis required")
	}
	var db, server string
	if f.db.QueryRow(`SELECT DATABASE(),@@server_uuid`).Scan(&db, &server) != nil {
		t.Fatal("scope unavailable")
	}
	if !strings.HasPrefix(db, "lastbite_schema_test_") {
		t.Fatal("unsafe cache fixture")
	}
	m := f.service.Market
	m.PublicCache = &service.PublicBrowseCache{Client: client, Scope: service.PublicCacheScope(db, server)}
	f.service.Market = m
	query := model.PostFilter{Public: true, Page: 1, Limit: 20}
	first, e := m.ListPosts(ctx, query)
	if e != nil || first.Total != 1 {
		t.Fatal("cache miss failed")
	}
	keys, _ := client.Keys(ctx, "lastbite:public:browse:"+m.PublicCache.Scope+":*").Result()
	if len(keys) != 1 {
		t.Fatal("public cache not populated")
	}
	before, _ := client.PTTL(ctx, keys[0]).Result()
	time.Sleep(40 * time.Millisecond)
	second, e := m.ListPosts(ctx, query)
	after, _ := client.PTTL(ctx, keys[0]).Result()
	if e != nil || second.Total != 1 || after > before-20*time.Millisecond {
		t.Fatal("cache hit not reused")
	}
	payload, _ := client.Get(ctx, keys[0]).Result()
	if strings.Contains(payload, "phase4-2@example.test") || strings.Contains(payload, "password_hash") || strings.Contains(payload, "pickup_code") {
		t.Fatal("private content in shared cache")
	}
	in := f.input
	in.Title = "Updated public title"
	in.Version = f.post.Version
	in.Status = "live"
	updated, e := m.SavePost(ctx, 1, f.post.ID, in)
	if e != nil {
		t.Fatal(e)
	}
	f.post = updated
	second, e = m.ListPosts(ctx, query)
	if e != nil || second.Items[0].Title != updated.Title {
		t.Fatal("stale cached edit")
	}
	c := mustClaim(t, f, 2, 2, "phase8-cache-stock")
	second, e = m.ListPosts(ctx, query)
	if e != nil || second.Total != 0 {
		t.Fatal("stale cached availability")
	}
	if _, e = f.service.Cancel(ctx, 2, c.ID); e != nil {
		t.Fatal(e)
	}
	second, e = m.ListPosts(ctx, query)
	if e != nil || second.Total != 1 {
		t.Fatal("cache failed reopening")
	}
	client.PExpire(ctx, keys[0], time.Millisecond)
	time.Sleep(5 * time.Millisecond)
	if _, e = m.ListPosts(ctx, query); e != nil {
		t.Fatal("cache expiry fallback failed")
	}
	dead := redis.NewClient(&redis.Options{Addr: "127.0.0.1:1", DB: 2, MaxRetries: -1, DialTimeout: time.Millisecond})
	defer dead.Close()
	m.PublicCache = &service.PublicBrowseCache{Client: dead, Scope: m.PublicCache.Scope}
	if _, e = m.ListPosts(ctx, query); e != nil {
		t.Fatal("Redis outage broke public database fallback")
	}
	mustExec(t, f.db, `UPDATE posts SET status='hidden',version=version+1 WHERE id=?`, f.post.ID)
	m.PublicCache.Client = client
	second, e = m.ListPosts(ctx, query)
	if e != nil || second.Total != 0 {
		t.Fatal("hidden post leaked from cache")
	}
}
