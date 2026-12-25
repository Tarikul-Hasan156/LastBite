package integration

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"lastbite/internal/maildelivery"
	"lastbite/internal/ratelimit"
	"lastbite/internal/repository"
	"lastbite/internal/router"
	"lastbite/internal/service"
	"mime/multipart"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"
)

type testLimiter struct {
	mu     sync.Mutex
	counts map[string]int
	failed bool
}

func (l *testLimiter) Allow(_ context.Context, key string, n int, _ time.Duration) (bool, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.failed {
		return false, errors.New("unavailable")
	}
	l.counts[key]++
	return l.counts[key] <= n, nil
}

type sentEmail struct{ to, link string }
type testMail struct{ messages []sentEmail }

func (m *testMail) Send(_ context.Context, to, link string) error {
	m.messages = append(m.messages, sentEmail{to, link})
	return nil
}

type authHarness struct {
	dbUser  repository.Users
	api     *httptest.Server
	client  *http.Client
	cfg     config.AuthConfig
	csrf    string
	mail    *testMail
	outbox  maildelivery.Outbox
	limiter *testLimiter
	a       service.Authentication
}

func newAuthHarness(t *testing.T) *authHarness {
	return newAuthHarnessOrigin(t, "https://lastbite.test")
}
func newAuthHarnessOrigin(t *testing.T, origin string) *authHarness {
	t.Helper()
	db := testDB(t)
	up(t, db, 1, 19)
	cfg := config.AuthConfig{Origin: origin, JWTSecret: strings.Repeat("s", 48), EmailKey: []byte(strings.Repeat("k", 32)), VerificationTTL: 30 * time.Minute, PrivateRoot: t.TempDir()}
	limiter := &testLimiter{counts: map[string]int{}}
	api := httptest.NewTLSServer(router.WithAuthentication(db, cfg, limiter, config.MarketConfig{MediaRoot: t.TempDir(), MaxImageBytes: 5 * 1024 * 1024, MaxImages: 5, MaxImageSide: 1600, ThumbnailSide: 400, MaxImagePixels: 24000000}))
	t.Cleanup(api.Close)
	jar, _ := cookiejar.New(nil)
	client := api.Client()
	client.Jar = jar
	mail := &testMail{}
	a := service.Authentication{DBUsers: repository.Users{DB: db}, Sessions: repository.RefreshTokens{DB: db}, Config: cfg}
	h := &authHarness{dbUser: a.DBUsers, api: api, client: client, cfg: cfg, mail: mail, outbox: maildelivery.Outbox{DB: db, Key: cfg.EmailKey, Mailer: mail}, limiter: limiter, a: a}
	r := h.call(t, "GET", "/auth/csrf", nil, 200)
	h.csrf = r["csrf_token"].(string)
	return h
}
func (h *authHarness) call(t *testing.T, method, path string, body any, status int) map[string]any {
	t.Helper()
	var reader io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		reader = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, h.api.URL+"/api/v1"+path, reader)
	req.Header.Set("Origin", h.cfg.Origin)
	req.Header.Set("Content-Type", "application/json")
	if method != "GET" {
		req.Header.Set("X-CSRF-Token", h.csrf)
	}
	res, e := h.client.Do(req)
	if e != nil {
		t.Fatal("HTTP request failed")
	}
	defer res.Body.Close()
	if res.StatusCode != status {
		t.Fatalf("%s %s returned %d, expected %d", method, strings.Split(path, "?")[0], res.StatusCode, status)
	}
	for _, c := range res.Cookies() {
		if strings.Contains(c.Name, "lastbite_") && (!c.Secure || !c.HttpOnly || c.SameSite != http.SameSiteStrictMode || c.Path != "/") {
			t.Fatal("insecure cookie attributes")
		}
	}
	var data map[string]any
	json.NewDecoder(res.Body).Decode(&data)
	return data
}
func (h *authHarness) register(t *testing.T, email, phone string) {
	t.Helper()
	h.call(t, "POST", "/auth/register/consumer", map[string]string{"name": "Test Consumer", "email": email, "phone": phone, "password": "test-password-strong"}, 202)
}
func (h *authHarness) verify(t *testing.T, email string) string {
	t.Helper()
	for {
		sent, e := h.outbox.DeliverOne(context.Background())
		if e != nil {
			t.Fatal("email outbox failed")
		}
		if !sent {
			break
		}
	}
	var raw string
	for _, m := range h.mail.messages {
		if m.to == email {
			u, _ := url.Parse(m.link)
			values, _ := url.ParseQuery(u.Fragment)
			raw = values.Get("token")
		}
	}
	if raw == "" {
		t.Fatal("verification email missing")
	}
	h.call(t, "POST", "/auth/email/verify", map[string]string{"token": raw}, 200)
	return raw
}
func (h *authHarness) login(t *testing.T, identifier string) {
	t.Helper()
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": identifier, "password": "test-password-strong"}, 200)
}

var _ ratelimit.Limiter = (*testLimiter)(nil)

func TestAuthenticationHTTPFlow(t *testing.T) {
	h := newAuthHarness(t)
	h.call(t, "GET", "/me", nil, 401)
	h.call(t, "POST", "/auth/register/consumer", map[string]string{"name": "Missing", "password": "test-password-strong"}, 400)
	h.register(t, "person@example.test", "01712345678")
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": "person@example.test", "password": "test-password-strong"}, 401)
	var verified int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM users WHERE email_verified_at IS NOT NULL`).Scan(&verified)
	if verified != 0 {
		t.Fatal("registration verified email automatically")
	}
	duplicate := h.call(t, "POST", "/auth/register/consumer", map[string]string{"name": "Another", "email": "PERSON@example.test", "password": "test-password-strong"}, 202)
	if duplicate["message"] != genericMessage() {
		t.Fatal("enumerating registration response")
	}
	h.register(t, "phone-duplicate@example.test", "+8801712345678")
	var count int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM users`).Scan(&count)
	if count != 1 {
		t.Fatal("duplicate identity inserted")
	}
	raw := h.verify(t, "person@example.test")
	h.call(t, "POST", "/auth/email/verify", map[string]string{"token": raw}, 400)
	h.login(t, "PERSON@example.test")
	h.call(t, "GET", "/me", nil, 200)
	h.call(t, "GET", "/admin/overview", nil, 403)
	h.call(t, "GET", "/seller/profile", nil, 403)
	h.call(t, "GET", "/consumer/claims/999", nil, 404)
	h.call(t, "POST", "/auth/logout", map[string]string{}, 200)
	h.call(t, "GET", "/me", nil, 401)
	h.login(t, "+8801712345678")
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": "person@example.test", "password": "wrong-password"}, 401)
	_, e := h.dbUser.DB.Exec(`UPDATE users SET status='suspended'`)
	if e != nil {
		t.Fatal(e)
	}
	h.call(t, "GET", "/me", nil, 401)
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": "person@example.test", "password": "test-password-strong"}, 401)
}
func genericMessage() string {
	return "If these details can be registered, a verification email will arrive shortly."
}
func TestEmailExpiryResendAndCSRF(t *testing.T) {
	h := newAuthHarness(t)
	h.register(t, "expiry@example.test", "")
	for {
		ok, e := h.outbox.DeliverOne(context.Background())
		if e != nil {
			t.Fatal(e)
		}
		if !ok {
			break
		}
	}
	u, _ := url.Parse(h.mail.messages[0].link)
	v, _ := url.ParseQuery(u.Fragment)
	raw := v.Get("token")
	h.call(t, "GET", "/auth/email/verify?token="+raw, nil, 404)
	if _, e := h.dbUser.DB.Exec(`UPDATE email_verification_tokens SET created_at=UTC_TIMESTAMP(3)-INTERVAL 2 HOUR,expires_at=UTC_TIMESTAMP(3)-INTERVAL 1 HOUR`); e != nil {
		t.Fatal(e)
	}
	h.call(t, "POST", "/auth/email/verify", map[string]string{"token": raw}, 400)
	for i := 0; i < 3; i++ {
		h.call(t, "POST", "/auth/email/resend-verification", map[string]string{"email": "expiry@example.test"}, 202)
	}
	h.call(t, "POST", "/auth/email/resend-verification", map[string]string{"email": "expiry@example.test"}, 429)
	h.verify(t, "expiry@example.test")
	h.csrf = "invalid"
	h.call(t, "POST", "/auth/login", map[string]string{}, 403)
}
func TestSellerAdminAndPrivateDocuments(t *testing.T) {
	h := newAuthHarness(t)
	var buffer bytes.Buffer
	w := multipart.NewWriter(&buffer)
	for key, value := range map[string]string{"name": "Seller", "email": "seller@example.test", "password": "test-password-strong", "shop_name": "Test Shop", "address": "Sample address", "document_type": "trade_license"} {
		w.WriteField(key, value)
	}
	f, _ := w.CreateFormFile("document", "proof.pdf")
	f.Write([]byte("%PDF-1.4\nSample verification document\n%%EOF"))
	w.Close()
	req, _ := http.NewRequest("POST", h.api.URL+"/api/v1/auth/register/seller", &buffer)
	req.Header.Set("Content-Type", w.FormDataContentType())
	req.Header.Set("Origin", h.cfg.Origin)
	req.Header.Set("X-CSRF-Token", h.csrf)
	res, e := h.client.Do(req)
	if e != nil || res.StatusCode != 202 {
		t.Fatal("seller registration failed")
	}
	res.Body.Close()
	h.verify(t, "seller@example.test")
	h.login(t, "seller@example.test")
	h.call(t, "GET", "/seller/profile", nil, 200)
	h.call(t, "POST", "/seller/posts", map[string]string{"status": "live"}, 403)
	h.call(t, "GET", "/admin/sellers/1/documents/1", nil, 403)
	var status, key string
	h.dbUser.DB.QueryRow(`SELECT verification_status FROM seller_profiles`).Scan(&status)
	h.dbUser.DB.QueryRow(`SELECT private_storage_key FROM seller_verification_documents`).Scan(&key)
	if status != "pending" || !strings.HasPrefix(key, "verification/") {
		t.Fatal("seller verification state or privacy invalid")
	}
	if _, e = h.dbUser.DB.Exec(`UPDATE seller_profiles SET verification_status='approved'`); e != nil {
		t.Fatal(e)
	}
	h.call(t, "POST", "/seller/posts", map[string]string{"status": "live"}, 400)
	created, e := h.a.ProvisionAdmin(context.Background(), "Admin", "admin@example.test", "test-password-strong")
	if e != nil || !created {
		t.Fatal("admin seed failed")
	}
	created, e = h.a.ProvisionAdmin(context.Background(), "Admin", "admin@example.test", "different-password-strong")
	if e != nil || created {
		t.Fatal("admin seed not idempotent")
	}
	h.call(t, "POST", "/admin/auth/login", map[string]string{"identifier": "admin@example.test", "password": "test-password-strong"}, 401)
	h.verify(t, "admin@example.test")
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": "admin@example.test", "password": "test-password-strong"}, 401)
	h.call(t, "POST", "/admin/auth/login", map[string]string{"identifier": "admin@example.test", "password": "test-password-strong"}, 200)
	h.call(t, "GET", "/admin/overview", nil, 200)
	h.call(t, "POST", "/auth/register/admin", map[string]string{}, 404)
	h.call(t, "POST", "/auth/register/consumer", map[string]string{"name": "No", "email": "no@example.test", "password": "test-password-strong", "role": "admin"}, 400)
}
func TestSessionReplayRevokesAccess(t *testing.T) {
	h := newAuthHarness(t)
	h.register(t, "session@example.test", "")
	h.verify(t, "session@example.test")
	h.login(t, "session@example.test")
	u, _ := url.Parse(h.api.URL)
	var oldRefresh *http.Cookie
	for _, c := range h.client.Jar.Cookies(u) {
		if c.Name == "__Host-lastbite_refresh" {
			copy := *c
			oldRefresh = &copy
		}
	}
	if oldRefresh == nil {
		t.Fatal("refresh cookie missing")
	}
	h.call(t, "POST", "/auth/refresh", map[string]string{}, 200)
	h.client.Jar.SetCookies(u, []*http.Cookie{oldRefresh})
	h.call(t, "POST", "/auth/refresh", map[string]string{}, 401)
	h.call(t, "GET", "/me", nil, 401)
	var active int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM refresh_tokens WHERE revoked_at IS NULL`).Scan(&active)
	if active != 0 {
		t.Fatal("refresh replay left active family")
	}
}
func TestRateLimitAndFailClosed(t *testing.T) {
	h := newAuthHarness(t)
	for i := 0; i < 5; i++ {
		h.call(t, "POST", "/auth/login", map[string]string{"identifier": "unknown@example.test", "password": "test-password-strong"}, 401)
	}
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": "unknown@example.test", "password": "test-password-strong"}, 429)
	h.limiter.failed = true
	h.call(t, "POST", "/auth/login", map[string]string{"identifier": "other@example.test", "password": "test-password-strong"}, 503)
}
func TestAuthMigrationRoundTrip(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 19)
	if e := migration(t, db, 17, "down"); e != nil {
		t.Fatal(e)
	}
	up(t, db, 17, 17)
}
func TestVerificationPayloadIsEncrypted(t *testing.T) {
	h := newAuthHarness(t)
	h.register(t, "encrypted@example.test", "")
	var sealed string
	h.dbUser.DB.QueryRow(`SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.sealed')) FROM notifications`).Scan(&sealed)
	if strings.Contains(sealed, "token=") || strings.Contains(sealed, "verify-email") {
		t.Fatal("verification token stored in plaintext")
	}
	link, e := authn.Open(h.cfg.EmailKey, sealed)
	if e != nil || !strings.Contains(link, "/verify-email#token=") {
		t.Fatal("encrypted payload invalid")
	}
}

func TestConsumerResourceOwnership(t *testing.T) {
	h := newAuthHarness(t)
	h.register(t, "owner@example.test", "")
	h.register(t, "other@example.test", "")
	h.verify(t, "owner@example.test")
	var owner, other uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM users WHERE email_normalized='owner@example.test'`).Scan(&owner)
	h.dbUser.DB.QueryRow(`SELECT id FROM users WHERE email_normalized='other@example.test'`).Scan(&other)
	r := mustExec(t, h.dbUser.DB, `INSERT INTO users(name,email,email_normalized,identity_normalized_at,password_hash,role) VALUES('Shop','ownership-shop@example.test','ownership-shop@example.test',UTC_TIMESTAMP(3),'test','seller')`)
	seller, _ := r.LastInsertId()
	mustExec(t, h.dbUser.DB, `INSERT INTO seller_profiles(user_id,shop_name,address) VALUES(?,'Shop','Address')`, seller)
	r = mustExec(t, h.dbUser.DB, `INSERT INTO posts(seller_id) VALUES(?)`, seller)
	post, _ := r.LastInsertId()
	r = mustExec(t, h.dbUser.DB, `INSERT INTO claims(post_id,consumer_id,quantity,post_snapshot,pickup_code_ciphertext,pickup_code_key_version,idempotency_key,request_fingerprint,expires_at) VALUES(?,?,1,JSON_OBJECT(),REPEAT('x',34),'test-v1','other-order',UNHEX(SHA2('test',256)),UTC_TIMESTAMP(3)+INTERVAL 1 HOUR)`, post, other)
	claim, _ := r.LastInsertId()
	h.login(t, "owner@example.test")
	h.call(t, "GET", fmt.Sprintf("/consumer/claims/%d", claim), nil, 404)
	mustExec(t, h.dbUser.DB, `INSERT INTO claims(post_id,consumer_id,quantity,post_snapshot,pickup_code_ciphertext,pickup_code_key_version,idempotency_key,request_fingerprint,expires_at) VALUES(?,?,1,JSON_OBJECT(),REPEAT('x',34),'test-v1','own-order',UNHEX(SHA2('test',256)),UTC_TIMESTAMP(3)+INTERVAL 1 HOUR)`, post, owner)
	var own uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM claims WHERE consumer_id=?`, owner).Scan(&own)
	h.call(t, "GET", fmt.Sprintf("/consumer/claims/%d", own), nil, 200)
	rejectSQL(t, h.dbUser.DB, `UPDATE users SET role='admin' WHERE id=?`, owner)
}

func TestUnverifiedCannotReceiveRefreshSession(t *testing.T) {
	h := newAuthHarness(t)
	h.register(t, "unverified-session@example.test", "")
	var id uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM users WHERE email_normalized='unverified-session@example.test'`).Scan(&id)
	if err := h.a.Sessions.Issue(context.Background(), id, authn.Family(), []byte(authn.Random()), time.Now().Add(time.Hour)); err == nil {
		t.Fatal("refresh session issued before email ownership verification")
	}
}

func (m *testMail) SendNotification(_ context.Context, to, subject, body string) error { return nil }
