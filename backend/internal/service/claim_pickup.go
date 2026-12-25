package service

import (
	"context"
	"database/sql"
	"fmt"
	"lastbite/internal/authn"
	"lastbite/internal/model"
	"lastbite/internal/pickup"
	"strconv"
	"strings"
	"time"
)

func (s Claims) locked(ctx context.Context, id, actor uint64, kind string, fn func(*sql.Tx, *model.ClaimRecord, *model.Post, model.SellerProfile) error) error {
	return s.Market.transaction(ctx, func(tx *sql.Tx) error {
		var consumer, post, seller uint64
		if e := s.Market.Repo.DB.QueryRowContext(ctx, `SELECT c.consumer_id,c.post_id,p.seller_id FROM claims c JOIN posts p ON p.id=c.post_id WHERE c.id=?`, id).Scan(&consumer, &post, &seller); e != nil {
			return e
		}
		if (kind == "consumer" && actor != consumer) || (kind == "seller" && actor != seller) {
			return marketMissing
		}
		var found uint64
		if e := tx.QueryRowContext(ctx, `SELECT id FROM users WHERE id=? FOR UPDATE`, consumer).Scan(&found); e != nil {
			return e
		}
		if kind == "consumer" {
			if e := s.Market.actor(ctx, tx, consumer, model.Consumer); e != nil {
				return e
			}
		}
		if e := tx.QueryRowContext(ctx, `SELECT id FROM users WHERE id=? FOR UPDATE`, seller).Scan(&found); e != nil {
			return e
		}
		if kind == "seller" {
			if e := s.Market.actor(ctx, tx, seller, model.Seller); e != nil {
				return e
			}
		}
		profile, e := s.Market.Repo.Profile(ctx, tx, seller, true)
		if e != nil {
			return e
		}
		p, e := s.Market.Repo.Post(ctx, tx, post, true)
		if e != nil {
			return e
		}
		if e = tx.QueryRowContext(ctx, `SELECT id FROM claims WHERE id=? FOR UPDATE`, id).Scan(&found); e != nil {
			return e
		}
		c, e := s.repo().Get(ctx, tx, id)
		if e != nil {
			return e
		}
		s.window(&c)
		return fn(tx, &c, &p, profile)
	})
}
func ClaimTransition(from, to string) bool {
	if from != "reserved" {
		return false
	}
	switch to {
	case "collected", "cancelled", "no_show", "cancelled_by_provider", "cancelled_due_to_edit":
		return true
	}
	return false
}
func (s Claims) eligiblePickup(c model.ClaimRecord, p model.Post, profile model.SellerProfile) error {
	if c.Status != "reserved" {
		return claimError(409, "INVALID_CLAIM_STATUS", "Only a reserved order can be collected.")
	}
	now := s.Market.now()
	if c.PickupStart == nil || c.PickupEnd == nil || now.Before(*c.PickupStart) || !now.Before(*c.PickupEnd) {
		return claimError(409, "PICKUP_WINDOW_CLOSED", "Collection is available only during the pickup window.")
	}
	if p.DeletedAt != nil || (p.Status != "live" && p.Status != "sold_out") || profile.Status != "approved" {
		return claimError(409, "PICKUP_UNAVAILABLE", "This reservation cannot be collected.")
	}
	return nil
}
func (s Claims) VerifyPickup(ctx context.Context, seller, id uint64, in model.PickupInput) (model.ClaimRecord, string, *time.Time, error) {
	if e := s.ready(); e != nil {
		return model.ClaimRecord{}, "", nil, e
	}
	var record model.ClaimRecord
	var proof string
	var expires *time.Time
	var rejected error
	e := s.locked(ctx, id, seller, "seller", func(tx *sql.Tx, c *model.ClaimRecord, p *model.Post, profile model.SellerProfile) error {
		rejected = nil
		proof = ""
		expires = nil
		if e := s.eligiblePickup(*c, *p, profile); e != nil {
			return e
		}
		now := s.Market.now()
		if c.KeyVersion != s.Config.KeyVersion || len(c.OTPVerifier) != 32 {
			return claimError(503, "PICKUP_UNAVAILABLE", "Pickup credentials are unavailable.")
		}
		if c.LockedUntil != nil && now.Before(*c.LockedUntil) {
			return claimError(429, "PICKUP_LOCKED", "Too many incorrect attempts. Try again after the verification lock ends.")
		}
		attempts := c.Attempts
		if c.LockedUntil != nil && !now.Before(*c.LockedUntil) {
			attempts = 0
		}
		valid := false
		if in.OTP != "" && in.QR == "" && len(in.OTP) == 6 {
			numeric := true
			for _, r := range in.OTP {
				if r < '0' || r > '9' {
					numeric = false
				}
			}
			valid = numeric && pickup.Equal(c.OTPVerifier, pickup.Verifier(s.Config.Key, id, "otp", in.OTP))
		} else if in.QR != "" && in.OTP == "" && len(in.QR) < 128 {
			prefix := "lastbite:pickup:v1:" + strconv.FormatUint(id, 10) + ":"
			if strings.HasPrefix(in.QR, prefix) {
				valid = pickup.Equal(c.QRVerifier, pickup.Verifier(s.Config.Key, id, "qr", strings.TrimPrefix(in.QR, prefix)))
			}
		}
		if !valid {
			attempts++
			var locked any
			if attempts >= 5 {
				until := now.Add(s.Config.LockDuration)
				locked = until
				c.LockedUntil = &until
			}
			if _, e := tx.ExecContext(ctx, `UPDATE claims SET pickup_code_attempts=?,code_locked_until=?,handover_proof_hash=NULL,handover_proof_expires_at=NULL,handover_post_version=NULL WHERE id=?`, attempts, locked, id); e != nil {
				return e
			}
			c.Attempts = attempts
			record = *c
			if attempts >= 5 {
				rejected = claimError(429, "PICKUP_LOCKED", "Verification is temporarily locked after five incorrect attempts.")
			} else {
				rejected = claimError(400, "INVALID_PICKUP_CREDENTIAL", fmt.Sprintf("The pickup credential is incorrect. %d attempts remain.", 5-attempts))
			}
			return nil
		}
		proof = authn.Random()
		until := now.Add(5 * time.Minute)
		if c.PickupEnd.Before(until) {
			until = *c.PickupEnd
		}
		expires = &until
		if _, e := tx.ExecContext(ctx, `UPDATE claims SET pickup_code_attempts=0,code_locked_until=NULL,handover_proof_hash=?,handover_proof_expires_at=?,handover_post_version=? WHERE id=?`, pickup.Verifier(s.Config.Key, id, "handover", proof), until, p.Version, id); e != nil {
			return e
		}
		c.Attempts = 0
		c.LockedUntil = nil
		record = *c
		return nil
	})
	if e != nil {
		return model.ClaimRecord{}, "", nil, e
	}
	if rejected != nil {
		return record, "", nil, rejected
	}
	return record, proof, expires, nil
}
func (s Claims) Collect(ctx context.Context, seller, id uint64, proof string) (model.ClaimRecord, error) {
	if e := s.ready(); e != nil {
		return model.ClaimRecord{}, e
	}
	if len(proof) != 43 {
		return model.ClaimRecord{}, claimError(400, "HANDOVER_CONFIRMATION_REQUIRED", "Verify the pickup credential, then confirm handover.")
	}
	e := s.locked(ctx, id, seller, "seller", func(tx *sql.Tx, c *model.ClaimRecord, p *model.Post, profile model.SellerProfile) error {
		if e := s.eligiblePickup(*c, *p, profile); e != nil {
			return e
		}
		if c.LockedUntil != nil && s.Market.now().Before(*c.LockedUntil) {
			return claimError(429, "PICKUP_LOCKED", "Pickup verification is locked.")
		}
		if c.ProofExpires == nil || !c.ProofExpires.After(s.Market.now()) || c.ProofVersion == nil || *c.ProofVersion != p.Version || !pickup.Equal(c.ProofHash, pickup.Verifier(s.Config.Key, id, "handover", proof)) {
			return claimError(409, "HANDOVER_PROOF_INVALID", "The verification expired or this post changed. Verify again before confirming.")
		}
		if !ClaimTransition(c.Status, "collected") {
			return claimError(409, "INVALID_CLAIM_STATUS", "This reservation cannot be collected.")
		}
		if _, e := tx.ExecContext(ctx, `UPDATE claims SET status='collected',collected_at=?,handover_proof_hash=NULL,handover_proof_expires_at=NULL,handover_post_version=NULL WHERE id=? AND status='reserved'`, s.Market.now(), id); e != nil {
			return e
		}
		if e := s.repo().Event(ctx, tx, id, "collected", &seller, "reserved", "collected"); e != nil {
			return e
		}
		if e := s.Market.notify(ctx, tx, c.ConsumerID, fmt.Sprintf("claim:%d:collected", id), "Your food was collected", "Your LastBite reservation has been marked Collected by the Seller. This records handover, not electronic payment processing.", "claim_status"); e != nil {
			return e
		}
		return s.Market.notify(ctx, tx, seller, fmt.Sprintf("claim:%d:collected:seller", id), "Food handover recorded", "Your shop marked a reservation Collected. This records food handover, not electronic payment verification.", "claim_status")
	})
	if e != nil {
		return model.ClaimRecord{}, e
	}
	return s.Get(ctx, id, seller, true)
}
func (s Claims) restore(ctx context.Context, tx *sql.Tx, c *model.ClaimRecord, p *model.Post, eligible bool, status string, actor *uint64) error {
	if !ClaimTransition(c.Status, status) || c.StockRestoredAt != nil {
		return claimError(409, "INVALID_CLAIM_STATUS", "This reservation is already complete.")
	}
	old := *p
	p.Remaining += c.Quantity
	if p.Remaining > p.Total {
		return claimError(409, "STOCK_RECONCILIATION_REQUIRED", "Inventory requires reconciliation.")
	}
	if p.PickupEnd != nil {
		p.Status = RestoredPostState(p.Status, p.Remaining, *p.PickupEnd, s.Market.now(), eligible, p.DeletedAt != nil)
	}
	if p.PickupEnd != nil && !p.PickupEnd.After(s.Market.now()) && (p.Status == "live" || p.Status == "sold_out") {
		p.Status = "closed"
	}
	if p.Status == "sold_out" && p.Remaining > 0 {
		p.Status = "closed"
	}
	p.Version++
	if e := s.Market.Repo.WritePost(ctx, tx, *p, old.Version); e != nil {
		return e
	}
	changes := []model.AuditChange{change("remaining_quantity", old.Remaining, p.Remaining, 1)}
	if old.Status != p.Status {
		changes = append(changes, change("status", old.Status, p.Status, 1))
	}
	if e := s.Market.Repo.Audit(ctx, tx, *p, actor, changes); e != nil {
		return e
	}
	dateField := "cancelled_at"
	if status == "no_show" {
		dateField = "no_show_at"
	}
	if _, e := tx.ExecContext(ctx, `UPDATE claims SET status=?,`+dateField+`=?,stock_restored_at=?,handover_proof_hash=NULL,handover_proof_expires_at=NULL,handover_post_version=NULL WHERE id=? AND status='reserved' AND stock_restored_at IS NULL`, status, s.Market.now(), s.Market.now(), c.ID); e != nil {
		return e
	}
	return s.repo().Event(ctx, tx, c.ID, status, actor, "reserved", status)
}
func (s Claims) Cancel(ctx context.Context, consumer, id uint64) (model.ClaimRecord, error) {
	if e := s.ready(); e != nil {
		return model.ClaimRecord{}, e
	}
	e := s.locked(ctx, id, consumer, "consumer", func(tx *sql.Tx, c *model.ClaimRecord, p *model.Post, profile model.SellerProfile) error {
		if c.Status != "reserved" {
			return claimError(409, "INVALID_CLAIM_STATUS", "Only a reserved order may be cancelled.")
		}
		if c.PickupEnd == nil || !c.PickupEnd.After(s.Market.now()) {
			return claimError(409, "PICKUP_WINDOW_ENDED", "The pickup window ended. This order is awaiting missed-pickup processing.")
		}
		var active int
		if e := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM users WHERE id=? AND status='active' AND email_verified_at IS NOT NULL`, p.SellerID).Scan(&active); e != nil {
			return e
		}
		target := "cancelled"
		if c.CancelWithoutPenalty && c.MaterialVersion != nil {
			target = "cancelled_due_to_edit"
		}
		if e := s.restore(ctx, tx, c, p, active == 1 && profile.Status == "approved", target, &consumer); e != nil {
			return e
		}
		if e := s.Market.notify(ctx, tx, p.SellerID, fmt.Sprintf("claim:%d:cancelled", id), "Reservation cancelled", "A Consumer cancelled a reservation. Open Incoming Reservations for the updated status.", "claim_cancelled"); e != nil {
			return e
		}
		return s.Market.notify(ctx, tx, consumer, fmt.Sprintf("claim:%d:cancelled:consumer", id), "Your reservation was cancelled", "Your LastBite reservation was cancelled. No cancellation fee or penalty was applied.", "claim_cancelled")
	})
	if e != nil {
		return model.ClaimRecord{}, e
	}
	return s.Get(ctx, id, consumer, false)
}
