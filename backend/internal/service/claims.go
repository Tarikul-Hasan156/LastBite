package service

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"lastbite/internal/model"
	"lastbite/internal/pickup"
	"lastbite/internal/repository"
	"strconv"
	"strings"
	"time"
)

type Claims struct {
	Market Market
	Config config.ClaimsConfig
}

func (s Claims) repo() repository.Claims { return repository.Claims{DB: s.Market.Repo.DB} }
func (s Claims) ready() error {
	if !s.Config.Ready() {
		return &MarketError{503, "CLAIM_CONFIGURATION_REQUIRED", "Reservations require the remaining pickup configuration."}
	}
	return nil
}
func claimError(status int, code, msg string) error { return &MarketError{status, code, msg} }
func (s Claims) window(c *model.ClaimRecord) {
	if s.Config.WindowPolicy == "snapshot" {
		var p model.Post
		if json.Unmarshal(c.Snapshot, &p) == nil {
			c.PickupStart = p.PickupStart
			c.PickupEnd = p.PickupEnd
		}
	}
}
func (s Claims) ticket(c model.ClaimRecord, credentials bool) (model.ClaimRecord, error) {
	s.window(&c)
	if credentials && c.Status == "reserved" && c.PickupEnd != nil && c.PickupEnd.After(s.Market.now()) {
		if c.KeyVersion != s.Config.KeyVersion || len(s.Config.Key) != 32 {
			return c, claimError(503, "PICKUP_UNAVAILABLE", "Pickup credentials are temporarily unavailable.")
		}
		secret, e := pickup.Open(s.Config.Key, strconv.FormatUint(c.ID, 10), c.Ciphertext)
		if e != nil {
			return c, marketInternal
		}
		c.OTP = secret.OTP
		c.QR = pickup.QRValue(c.ID, secret.QR)
	}
	return c, nil
}
func (s Claims) Get(ctx context.Context, id, viewer uint64, seller bool) (model.ClaimRecord, error) {
	c, e := s.repo().Get(ctx, s.Market.Repo.DB, id)
	if e != nil || (!seller && c.ConsumerID != viewer) || (seller && c.SellerID != viewer) {
		return model.ClaimRecord{}, marketMissing
	}
	return s.ticket(c, !seller)
}
func (s Claims) List(ctx context.Context, viewer uint64, seller bool, filter string, page, limit int, search ...model.ClaimSearch) (model.ClaimPage, error) {
	if len(search) > 0 {
		f := search[0]
		validStatus := f.Status == "" || f.Status == "reserved" || f.Status == "collected" || f.Status == "cancelled" || f.Status == "cancelled_by_provider" || f.Status == "cancelled_due_to_edit" || f.Status == "no_show" || f.Status == "expired"
		if !seller || len([]rune(f.Query)) > 120 || !validStatus || (f.Sort != "" && f.Sort != "newest" && f.Sort != "oldest" && f.Sort != "pickup") || (f.From == nil) != (f.To == nil) || (f.From != nil && (!f.To.After(*f.From) || f.From.Year() < 1000 || f.To.Year() > 9999)) {
			return model.ClaimPage{}, invalid("Check reservation search, status, sort and pickup range.")
		}
	}
	result, e := s.repo().ListRecent(ctx, viewer, seller, filter, page, limit, s.Market.now().Add(-30*24*time.Hour), search...)
	if e != nil {
		return result, marketInternal
	}
	for i := range result.Items {
		s.window(&result.Items[i])
	}
	return result, nil
}
func (s Claims) Create(ctx context.Context, consumer, post uint64, in model.ClaimInput, key string) (model.ClaimRecord, bool, error) {
	if e := s.ready(); e != nil {
		return model.ClaimRecord{}, false, e
	}
	if len(key) < 8 || len(key) > 128 || strings.ContainsAny(key, "\r\n\t ") {
		return model.ClaimRecord{}, false, claimError(400, "IDEMPOTENCY_KEY_REQUIRED", "Provide a unique Idempotency-Key of 8 to 128 characters.")
	}
	for _, r := range key {
		if r < 33 || r > 126 {
			return model.ClaimRecord{}, false, invalid("Invalid Idempotency-Key.")
		}
	}
	if in.Quantity < 1 || in.Quantity > 4294967295 || in.PostVersion < 1 {
		return model.ClaimRecord{}, false, invalid("Provide a positive whole quantity and the displayed post version.")
	}
	canonical, _ := json.Marshal(struct {
		Post  uint64
		Input model.ClaimInput
	}{post, in})
	fingerprint := authn.Hash(string(canonical))
	var id uint64
	replayed := false
	e := s.Market.transaction(ctx, func(tx *sql.Tx) error {
		if e := s.Market.actor(ctx, tx, consumer, model.Consumer); e != nil {
			return e
		}
		existing, e := s.repo().ByKey(ctx, tx, consumer, key)
		if e == nil {
			if !pickup.Equal(existing.Fingerprint, fingerprint) {
				return claimError(409, "IDEMPOTENCY_CONFLICT", "This Idempotency-Key was used for a different reservation.")
			}
			id = existing.ID
			replayed = true
			return nil
		}
		if !errors.Is(e, sql.ErrNoRows) {
			return e
		}
		var active int
		if e = tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM claims WHERE consumer_id=? AND status='reserved'`, consumer).Scan(&active); e != nil {
			return e
		}
		if active >= 3 {
			return claimError(409, "CLAIM_LIMIT_EXCEEDED", "You may have at most 3 active reservations.")
		}
		var seller uint64
		if e = tx.QueryRowContext(ctx, `SELECT seller_id FROM posts WHERE id=?`, post).Scan(&seller); e != nil {
			return e
		}
		if e = s.Market.actor(ctx, tx, seller, model.Seller); e != nil {
			return claimError(409, "POST_UNAVAILABLE", "This food is unavailable.")
		}
		profile, e := s.Market.Repo.Profile(ctx, tx, seller, true)
		if e != nil {
			return e
		}
		if profile.Status != "approved" {
			return claimError(409, "POST_UNAVAILABLE", "This food is unavailable.")
		}
		var locked uint64
		if e = tx.QueryRowContext(ctx, `SELECT id FROM posts WHERE id=? FOR UPDATE`, post).Scan(&locked); e != nil {
			return e
		}
		p, e := s.Market.Repo.Post(ctx, tx, post, true)
		if e != nil {
			return e
		}
		if p.Status != "live" || p.DeletedAt != nil || p.PickupEnd == nil || !p.PickupEnd.After(s.Market.now()) {
			return claimError(409, "POST_UNAVAILABLE", "This food is unavailable.")
		}
		if p.Version != in.PostVersion {
			return marketConflict
		}
		if p.Remaining < in.Quantity {
			return claimError(409, "INSUFFICIENT_STOCK", "There are not enough portions available.")
		}
		states := `status='reserved'`
		if s.Config.CommitmentPolicy == "reserved_collected" {
			states = `status IN ('reserved','collected')`
		}
		var committed int64
		if e = tx.QueryRowContext(ctx, `SELECT COALESCE(SUM(quantity),0) FROM claims WHERE post_id=? AND consumer_id=? AND `+states+` FOR UPDATE`, post, consumer).Scan(&committed); e != nil {
			return e
		}
		if committed+in.Quantity > p.MaxPerUser {
			return claimError(409, "QUANTITY_LIMIT_EXCEEDED", "This quantity exceeds the per-person limit for this post.")
		}
		images, e := s.Market.Repo.Images(ctx, tx, []uint64{post}, true)
		if e != nil {
			return e
		}
		if len(images[post]) == 0 {
			return claimError(409, "POST_UNAVAILABLE", "This food is unavailable.")
		}
		p.Images = images[post]
		price := "0.00"
		if p.UnitPrice != nil {
			price = *p.UnitPrice
		}
		total, e := ClaimTotal(price, in.Quantity)
		if e != nil {
			return e
		}
		snapshot, e := json.Marshal(struct {
			model.Post
			Quantity int64  `json:"quantity"`
			Total    string `json:"total_price"`
			Phone    string `json:"shop_phone"`
			ML       any    `json:"ml_report"`
		}{p, in.Quantity, total, profile.ShopPhone, nil})
		if e != nil {
			return e
		}
		secret, e := pickup.Generate()
		if e != nil {
			return e
		}
		placeholder, e := pickup.Seal(s.Config.Key, "pending:"+authn.Random(), secret)
		if e != nil {
			return e
		}
		result, e := tx.ExecContext(ctx, `INSERT INTO claims(post_id,consumer_id,quantity,unit_price_snapshot,total_price,post_snapshot,pickup_code_ciphertext,pickup_code_key_version,idempotency_key,request_fingerprint,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`, post, consumer, in.Quantity, price, total, snapshot, placeholder, s.Config.KeyVersion, key, fingerprint, p.PickupEnd)
		if e != nil {
			return e
		}
		inserted, e := result.LastInsertId()
		if e != nil {
			return e
		}
		id = uint64(inserted)
		sealed, e := pickup.Seal(s.Config.Key, strconv.FormatUint(id, 10), secret)
		if e != nil {
			return e
		}
		if _, e = tx.ExecContext(ctx, `UPDATE claims SET pickup_code_ciphertext=?,otp_verifier=?,qr_verifier=? WHERE id=?`, sealed, pickup.Verifier(s.Config.Key, id, "otp", secret.OTP), pickup.Verifier(s.Config.Key, id, "qr", secret.QR), id); e != nil {
			return e
		}
		old := p
		p.Remaining -= in.Quantity
		p.Version++
		if p.Remaining == 0 {
			p.Status = "sold_out"
		}
		if e = s.Market.Repo.WritePost(ctx, tx, p, old.Version); e != nil {
			return e
		}
		if e = s.Market.Repo.Audit(ctx, tx, p, &consumer, []model.AuditChange{change("remaining_quantity", old.Remaining, p.Remaining, 1)}); e != nil {
			return e
		}
		if e = s.repo().Event(ctx, tx, id, "reserved", &consumer, "", "reserved"); e != nil {
			return e
		}
		if e = s.Market.notify(ctx, tx, consumer, fmt.Sprintf("claim:%d:reserved:consumer", id), "Your LastBite reservation is confirmed", "Open My Reservations in LastBite to view your pickup ticket. Pay the snapshot amount directly to the Seller at pickup for Sell orders.", "claim_reserved"); e != nil {
			return e
		}
		return s.Market.notify(ctx, tx, seller, fmt.Sprintf("claim:%d:reserved:seller", id), "New LastBite reservation", "A Consumer reserved food from your shop. Open Incoming Reservations for details.", "claim_reserved")
	})
	if e != nil {
		return model.ClaimRecord{}, false, e
	}
	c, e := s.Get(ctx, id, consumer, false)
	return c, replayed, e
}
func ClaimTotal(price string, quantity int64) (string, error) {
	normalized, e := Money(price)
	if e != nil {
		return "", e
	}
	parts := strings.Split(normalized, ".")
	whole, _ := strconv.ParseInt(parts[0], 10, 64)
	fraction, _ := strconv.ParseInt(parts[1], 10, 64)
	unit := whole*100 + fraction
	if quantity < 1 || quantity > 4294967295 || (unit > 0 && quantity > 999999999999/unit) {
		return "", invalid("The reservation total exceeds the supported amount.")
	}
	minor := unit * quantity
	if minor < 0 || minor > 999999999999 {
		return "", invalid("The reservation total exceeds the supported amount.")
	}
	return fmt.Sprintf("%d.%02d", minor/100, minor%100), nil
}
