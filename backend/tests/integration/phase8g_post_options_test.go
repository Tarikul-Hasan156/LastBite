package integration

import (
	"context"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"testing"
)

func TestSellerPostOptionsRoleAndSafeProjection(t *testing.T) {
	h := newAuthHarness(t)
	h.call(t, "GET", "/seller/post-options", nil, 401)
	h.register(t, "post-options-consumer@example.test", "")
	h.verify(t, "post-options-consumer@example.test")
	h.login(t, "post-options-consumer@example.test")
	h.call(t, "GET", "/seller/post-options", nil, 403)
	_, err := h.dbUser.CreatePublic(context.Background(), repository.PublicUserInput{Name: "Synthetic Seller", Email: "post-options-seller@example.test", PasswordHash: "fixture-only", Role: model.Seller, ShopName: "Fixture Shop", Address: "Synthetic address"})
	if err != nil {
		t.Fatal("seller fixture failed")
	}
	mustExec(t, h.dbUser.DB, `UPDATE users s JOIN users c ON c.email_normalized='post-options-consumer@example.test' SET s.password_hash=c.password_hash,s.email_verified_at=UTC_TIMESTAMP(3) WHERE s.email_normalized='post-options-seller@example.test'`)
	h.login(t, "post-options-seller@example.test")
	options := h.call(t, "GET", "/seller/post-options", nil, 200)
	if len(options) != 3 || options["max_images"] != float64(5) || options["max_image_bytes"] != float64(5<<20) {
		t.Fatal("unsafe or incorrect media option projection")
	}
	types, ok := options["image_types"].([]any)
	if !ok || len(types) != 3 || types[0] != "image/jpeg" || types[1] != "image/png" || types[2] != "image/webp" {
		t.Fatal("incorrect supported image formats")
	}
}
