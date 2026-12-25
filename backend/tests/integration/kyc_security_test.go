package integration

import (
	"context"
	"io"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestKYCAdminAuthorizationAndIDs(t *testing.T) {
	h := newAuthHarness(t)
	h.call(t, "GET", "/admin/sellers/1/documents/1?preview=1", nil, 401)
	h.register(t, "kyc-consumer@example.test", "")
	h.verify(t, "kyc-consumer@example.test")
	h.login(t, "kyc-consumer@example.test")
	h.call(t, "GET", "/admin/sellers/1/documents/1?preview=1", nil, 403)
	_, err := h.dbUser.CreatePublic(context.Background(), repository.PublicUserInput{Name: "Synthetic Seller", Email: "kyc-seller@example.test", PasswordHash: "fixture-only", Role: model.Seller, ShopName: "Fixture shop", Address: "Synthetic address"})
	if err != nil {
		t.Fatal("seller fixture failed")
	}
	mustExec(t, h.dbUser.DB, `UPDATE users SET email_verified_at=UTC_TIMESTAMP(3) WHERE email_normalized='kyc-seller@example.test'`)
	// Reuse the synthetic Consumer password hash without changing immutable roles.
	mustExec(t, h.dbUser.DB, `UPDATE users s JOIN users c ON c.email_normalized='kyc-consumer@example.test' SET s.password_hash=c.password_hash WHERE s.email_normalized='kyc-seller@example.test'`)
	h.login(t, "kyc-seller@example.test")
	h.call(t, "GET", "/admin/sellers/2/documents/1?preview=1", nil, 403)
	_, e := h.a.ProvisionAdmin(context.Background(), "KYC Admin", "kyc-admin@example.test", "test-password-strong")
	if e != nil {
		t.Fatal("fixture admin unavailable")
	}
	h.verify(t, "kyc-admin@example.test")
	h.csrf = h.call(t, "GET", "/auth/csrf", nil, 200)["csrf_token"].(string)
	h.call(t, "POST", "/admin/auth/login", map[string]string{"identifier": "kyc-admin@example.test", "password": "test-password-strong"}, 200)
	for _, path := range []string{"/admin/sellers/0/documents/1", "/admin/sellers/1/documents/0", "/admin/sellers/no/documents/1", "/admin/sellers/1/documents/999999", "/admin/sellers/1/documents/%2e%2e%2fprivate"} {
		h.call(t, "GET", path, nil, 404)
	}
	mustExec(t, h.dbUser.DB, `INSERT INTO seller_verification_documents(seller_user_id,document_type,private_storage_key,mime_type,size_bytes) VALUES(2,'nid','verification/fixture.pdf','application/pdf',26)`)
	h.call(t, "GET", "/admin/sellers/1/documents/1?preview=1", nil, 404)
	os.MkdirAll(filepath.Join(h.cfg.PrivateRoot, "verification"), 0700)
	data := []byte("%PDF-1.4\nfixture\n%%EOF")
	os.WriteFile(filepath.Join(h.cfg.PrivateRoot, "verification/fixture.pdf"), data, 0600)
	for _, suffix := range []string{"", "?preview=1"} {
		req, _ := http.NewRequest("GET", h.api.URL+"/api/v1/admin/sellers/2/documents/1"+suffix, nil)
		res, e := h.client.Do(req)
		if e != nil {
			t.Fatal("request failed")
		}
		body, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if res.StatusCode != 200 || string(body) != string(data) || !strings.Contains(res.Header.Get("Content-Disposition"), ".pdf") || !strings.Contains(res.Header.Get("Cache-Control"), "no-store") {
			t.Fatal("private document response invalid")
		}
	}
}
