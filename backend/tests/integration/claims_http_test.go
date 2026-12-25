package integration

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"lastbite/internal/repository"
	"lastbite/internal/router"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestClaimHTTPAuthorizationAndPickup(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	t.Setenv("PICKUP_SECRET_KEY", base64.StdEncoding.EncodeToString(f.service.Config.Key))
	t.Setenv("PICKUP_KEY_VERSION", "test-v1")
	f.service.Market.Config.MediaRoot = t.TempDir()
	if e := os.Mkdir(filepath.Join(f.service.Market.Config.MediaRoot, "posts"), 0700); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(filepath.Join(f.service.Market.Config.MediaRoot, "posts", "fixture.jpg"), []byte("isolated image fixture"), 0600); e != nil {
		t.Fatal(e)
	}
	cfg := config.AuthConfig{Origin: "https://lastbite.test", JWTSecret: strings.Repeat("s", 48), EmailKey: f.service.Market.EmailKey, PrivateRoot: t.TempDir(), VerificationTTL: 30 * time.Minute}
	api := httptest.NewTLSServer(router.WithAuthentication(f.db, cfg, &testLimiter{counts: map[string]int{}}, f.service.Market.Config))
	defer api.Close()
	client := api.Client()
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(30,'Admin','http-admin@example.test','http-admin@example.test','test-only','admin',UTC_TIMESTAMP(3))`)
	tokens := map[uint64]string{}
	for _, id := range []uint64{1, 2, 3, 30} {
		family := authn.Family()
		if e := (repository.RefreshTokens{DB: f.db}).Issue(context.Background(), id, family, []byte(authn.Random()), time.Now().Add(time.Hour)); e != nil {
			t.Fatal(e)
		}
		role := "consumer"
		if id == 1 {
			role = "seller"
		}
		if id == 30 {
			role = "admin"
		}
		tokens[id], _ = authn.Sign(cfg.JWTSecret, id, role, family, time.Now())
	}
	csrf := authn.Random()
	call := func(user uint64, method, path string, body any, key string, status int) map[string]any {
		t.Helper()
		var reader io.Reader
		if body != nil {
			b, _ := json.Marshal(body)
			reader = bytes.NewReader(b)
		}
		req, _ := http.NewRequest(method, api.URL+"/api/v1"+path, reader)
		req.Header.Set("Origin", cfg.Origin)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-CSRF-Token", csrf)
		req.AddCookie(&http.Cookie{Name: "__Host-lastbite_csrf", Value: csrf})
		if user != 0 {
			req.AddCookie(&http.Cookie{Name: "__Host-lastbite_access", Value: tokens[user]})
		}
		if key != "" {
			req.Header.Set("Idempotency-Key", key)
		}
		res, e := client.Do(req)
		if e != nil {
			t.Fatal("HTTP transport failed")
		}
		defer res.Body.Close()
		if res.StatusCode != status {
			t.Fatalf("%s %s: status %d expected %d", method, path, res.StatusCode, status)
		}
		var data map[string]any
		json.NewDecoder(res.Body).Decode(&data)
		return data
	}
	path := fmt.Sprintf("/posts/%d/claims", f.post.ID)
	payload := map[string]any{"quantity": 2, "post_version": f.post.Version}
	call(0, "POST", path, payload, "http-idempotency", 401)
	call(1, "POST", path, payload, "http-idempotency", 403)
	created := call(2, "POST", path, payload, "http-idempotency", 201)
	id := created["claim"].(map[string]any)["id"].(string)
	call(2, "POST", path, payload, "http-idempotency", 200)
	call(3, "GET", "/consumer/claims/"+id, nil, "", 404)
	call(2, "GET", "/consumer/claims", nil, "", 200)
	call(2, "GET", "/seller/claims", nil, "", 403)
	call(1, "GET", "/seller/claims/"+id, nil, "", 200)
	call(0, "GET", "/consumer/claims/"+id, nil, "", 401)
	call(1, "POST", "/seller/claims/"+id+"/collect", map[string]string{"otp": "123456"}, "", 400)
	mustExec(t, f.db, `UPDATE post_images SET archived_at=UTC_TIMESTAMP(3) WHERE post_id=?`, f.post.ID)
	call(2, "GET", "/media/posts/fixture.jpg", nil, "", 200)
	call(3, "GET", "/media/posts/fixture.jpg", nil, "", 404)
	call(0, "GET", "/media/posts/fixture.jpg", nil, "", 404)
	mustExec(t, f.db, `UPDATE posts SET pickup_start=UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE,pickup_end=UTC_TIMESTAMP(3)+INTERVAL 1 HOUR,version=version+1 WHERE id=?`, f.post.ID)
	ticket := call(2, "GET", "/consumer/claims/"+id, nil, "", 200)["claim"].(map[string]any)
	otp := ticket["pickup_code"].(string)
	verified := call(1, "POST", "/seller/claims/"+id+"/verify", map[string]string{"otp": otp}, "", 200)
	proof := verified["confirmation_token"].(string)
	if verified["claim"].(map[string]any)["status"] != "reserved" {
		t.Fatal("verification performed handover")
	}
	collected := call(1, "POST", "/seller/claims/"+id+"/collect", map[string]string{"confirmation": proof}, "", 200)
	if collected["claim"].(map[string]any)["status"] != "collected" {
		t.Fatal("handover failed")
	}
	call(1, "POST", "/seller/claims/"+id+"/collect", map[string]string{"confirmation": proof}, "", 409)
	ticket = call(2, "GET", "/consumer/claims/"+id, nil, "", 200)["claim"].(map[string]any)
	if ticket["pickup_code"] != nil || ticket["qr_value"] != nil {
		t.Fatal("terminal pickup credentials exposed")
	} // Phase 5 uses the same authenticated collected Claim without changing its snapshot/state.
	reviewPath := "/consumer/claims/" + id + "/review"
	call(0, "POST", reviewPath, map[string]any{"rating": 5}, "", 401)
	call(1, "POST", reviewPath, map[string]any{"rating": 5}, "", 403)
	call(3, "POST", reviewPath, map[string]any{"rating": 5}, "", 404)
	call(2, "POST", reviewPath, map[string]any{}, "", 400)
	for _, rating := range []any{0, -1, 6, 1.5, "5"} {
		call(2, "POST", reviewPath, map[string]any{"rating": rating}, "", 400)
	}
	call(2, "POST", reviewPath, map[string]any{"rating": 5, "consumer_id": "3"}, "", 400)
	call(2, "POST", reviewPath, map[string]any{"rating": 5, "body": "<script>unsafe text</script>"}, "", 201)
	call(2, "POST", reviewPath, map[string]any{"rating": 1, "body": "replacement"}, "", 409)
	ownReview := call(2, "GET", reviewPath, nil, "", 200)
	if ownReview["eligible"] != false || ownReview["review"].(map[string]any)["rating"].(float64) != 5 {
		t.Fatal("submitted review changed")
	}
	call(2, "PUT", reviewPath, map[string]any{"rating": 1}, "", 404)
	call(2, "DELETE", reviewPath, map[string]any{}, "", 404)
	call(2, "GET", "/admin/users", nil, "", 403)
	call(30, "GET", "/admin/users?role=consumer&status=active", nil, "", 200)
	call(30, "GET", "/admin/users/2", nil, "", 200)
	call(30, "POST", "/admin/users/2/warn", map[string]string{"reason": "Please follow pickup instructions."}, "", 200)
	call(30, "POST", "/admin/users/30/warn", map[string]string{"reason": "Self warning"}, "", 403)
	call(2, "POST", "/admin/users/3/warn", map[string]string{"reason": "Unauthorized"}, "", 403)
	notices := call(2, "GET", "/me/moderation-notices", nil, "", 200)
	entries := notices["items"].([]any)
	if len(entries) != 1 {
		t.Fatal("own warning unavailable")
	}
	notice := entries[0].(map[string]any)
	if notice["admin_id"] != nil || notice["report_id"] != nil || notice["reason"] != "Please follow pickup instructions." {
		t.Fatal("unsafe notice fields")
	}
	other := call(3, "GET", "/me/moderation-notices", nil, "", 200)
	if len(other["items"].([]any)) != 0 {
		t.Fatal("another account warning leaked")
	}
	call(30, "GET", "/admin/users/2/history", nil, "", 200)
	call(2, "GET", "/admin/users/2/history", nil, "", 403)
	call(30, "GET", "/admin/reports?status=open", nil, "", 200)
	call(2, "GET", "/admin/reports", nil, "", 403)
	call(3, "POST", "/admin/users/2/suspend", map[string]string{"reason": "Unauthorized"}, "", 403)
	call(30, "POST", "/admin/users/30/suspend", map[string]string{"reason": "Self"}, "", 403)
	call(30, "POST", "/admin/users/2/suspend", map[string]string{"reason": "Manual fixture review"}, "", 200)
	call(2, "GET", "/me", nil, "", 401)
	call(30, "POST", "/admin/users/2/reactivate", map[string]string{"reason": "Reviewed fixture account"}, "", 200)
	call(2, "GET", "/me", nil, "", 401)
	family := authn.Family()
	if e := (repository.RefreshTokens{DB: f.db}).Issue(context.Background(), 2, family, []byte(authn.Random()), time.Now().Add(time.Hour)); e != nil {
		t.Fatal(e)
	}
	tokens[2], _ = authn.Sign(cfg.JWTSecret, 2, "consumer", family, time.Now())
	call(2, "GET", "/me", nil, "", 200)
	call(30, "POST", fmt.Sprintf("/admin/posts/%d/hide", f.post.ID), map[string]string{"reason": "Reviewed food post"}, "", 200)
	call(0, "GET", fmt.Sprintf("/posts/%d", f.post.ID), nil, "", 404)
	call(2, "GET", "/consumer/claims/"+id, nil, "", 200)
}
