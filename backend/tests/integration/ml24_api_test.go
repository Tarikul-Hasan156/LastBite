package integration

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"io"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"lastbite/internal/repository"
	"lastbite/internal/router"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestML24SellerAPIAndCSRF(t *testing.T) {
	f, s, _ := ml24Fixture(t)
	t.Setenv("PICKUP_SECRET_KEY", base64.StdEncoding.EncodeToString(f.service.Config.Key))
	t.Setenv("PICKUP_KEY_VERSION", "test-v1")
	s.Market.Config.MLAddress = "http://127.0.0.1:18090"
	s.Market.Config.MLToken = strings.Repeat("test-only-", 5)
	mustExec(t, f.db, `INSERT INTO users(id,name,email,email_normalized,password_hash,role,email_verified_at) VALUES(44,'Other Seller','other44@example.test','other44@example.test','test-only','seller',UTC_TIMESTAMP(3))`)
	cfg := config.AuthConfig{Origin: "https://lastbite.test", JWTSecret: strings.Repeat("s", 48), EmailKey: f.service.Market.EmailKey, PrivateRoot: t.TempDir(), VerificationTTL: 30 * time.Minute}
	api := httptest.NewTLSServer(router.WithAuthentication(f.db, cfg, &testLimiter{counts: map[string]int{}}, s.Market.Config))
	defer api.Close()
	tokens := map[uint64]string{}
	for _, id := range []uint64{1, 2, 44} {
		family := authn.Family()
		if e := (repository.RefreshTokens{DB: f.db}).Issue(context.Background(), id, family, []byte(authn.Random()), time.Now().Add(time.Hour)); e != nil {
			t.Fatal(e)
		}
		role := "seller"
		if id == 2 {
			role = "consumer"
		}
		tokens[id], _ = authn.Sign(cfg.JWTSecret, id, role, family, time.Now())
	}
	var post string
	f.db.QueryRow(`SELECT CAST(id AS CHAR) FROM posts WHERE id=?`, f.post.ID).Scan(&post)
	path := "/api/v1/seller/posts/" + post + "/assessments"
	csrf := authn.Random()
	produce := "banana"
	call := func(user uint64, method string, validCSRF bool, want int) {
		t.Helper()
		body, _ := json.Marshal(map[string]any{"produce": produce, "post_version": f.post.Version})
		if produce == "malformed" {
			body = []byte("{")
		}
		req, _ := http.NewRequest(method, api.URL+path, bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", cfg.Origin)
		if validCSRF {
			req.Header.Set("X-CSRF-Token", csrf)
			req.AddCookie(&http.Cookie{Name: "__Host-lastbite_csrf", Value: csrf})
		}
		if user != 0 {
			req.AddCookie(&http.Cookie{Name: "__Host-lastbite_access", Value: tokens[user]})
		}
		r, e := api.Client().Do(req)
		if e != nil {
			t.Fatal(e)
		}
		defer r.Body.Close()
		b, _ := io.ReadAll(r.Body)
		if r.StatusCode != want {
			t.Fatalf("status %d expected %d body %s", r.StatusCode, want, b)
		}
		if user != 1 && bytes.Contains(b, []byte("p_rotten")) {
			t.Fatal("assessment leak")
		}
	}
	call(0, "GET", true, 401)
	call(2, "GET", true, 403)
	call(44, "GET", true, 404)
	call(1, "POST", false, 403)
	call(1, "POST", true, 202)
	call(1, "GET", true, 200)
	call(44, "POST", true, 404)
	produce = "malformed"
	call(1, "POST", true, 400)
	produce = "apple"
	call(1, "POST", true, 400)
	produce = "tomato"
	call(1, "POST", true, 409)
	produce = "banana"
	for range 6 {
		call(1, "POST", true, 202)
	}
	call(1, "POST", true, 429)
}
