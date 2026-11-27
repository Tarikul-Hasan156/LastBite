package repository

import (
	"context"
	"database/sql"
	"lastbite/internal/model"
	"strings"
	"time"
)

type Claims struct{ DB *sql.DB }

const claimColumns = `c.id,c.post_id,c.consumer_id,p.seller_id,c.quantity,c.unit_price_snapshot,c.total_price,c.status,c.post_snapshot,c.reserved_at,c.collected_at,c.cancelled_at,c.no_show_at,c.stock_restored_at,p.pickup_start,p.pickup_end,c.cancel_without_penalty,c.material_change_post_version,c.pickup_code_ciphertext,COALESCE(c.pickup_code_key_version,''),c.otp_verifier,c.qr_verifier,c.pickup_code_attempts,c.code_locked_until,c.handover_proof_hash,c.handover_proof_expires_at,c.handover_post_version,COALESCE(c.idempotency_key,''),c.request_fingerprint,EXISTS(SELECT 1 FROM claim_events ce WHERE ce.claim_id=c.id AND ce.event_type='moderation_cancelled')`

func scanClaim(s scanner) (model.ClaimRecord, error) {
	var c model.ClaimRecord
	e := s.Scan(&c.ID, &c.PostID, &c.ConsumerID, &c.SellerID, &c.Quantity, &c.UnitPrice, &c.TotalPrice, &c.Status, &c.Snapshot, &c.ReservedAt, &c.CollectedAt, &c.CancelledAt, &c.NoShowAt, &c.StockRestoredAt, &c.PickupStart, &c.PickupEnd, &c.CancelWithoutPenalty, &c.MaterialVersion, &c.Ciphertext, &c.KeyVersion, &c.OTPVerifier, &c.QRVerifier, &c.Attempts, &c.LockedUntil, &c.ProofHash, &c.ProofExpires, &c.ProofVersion, &c.IdempotencyKey, &c.Fingerprint, &c.ModerationCancelled)
	c.Reference = model.RecordReference("RES", c.ID)
	return c, e
}
func (r Claims) Get(ctx context.Context, q Queryer, id uint64) (model.ClaimRecord, error) {
	return scanClaim(q.QueryRowContext(ctx, `SELECT `+claimColumns+` FROM claims c JOIN posts p ON p.id=c.post_id WHERE c.id=?`, id))
}
func (r Claims) ByKey(ctx context.Context, q Queryer, consumer uint64, key string) (model.ClaimRecord, error) {
	return scanClaim(q.QueryRowContext(ctx, `SELECT `+claimColumns+` FROM claims c JOIN posts p ON p.id=c.post_id WHERE c.consumer_id=? AND c.idempotency_key=?`, consumer, key))
}
func (r Claims) List(ctx context.Context, viewer uint64, seller bool, filter string, page, limit int, search ...model.ClaimSearch) (model.ClaimPage, error) {
	return r.list(ctx, viewer, seller, filter, page, limit, nil, search...)
}

// ListRecent scopes ordinary owner projections, leaving business lookups intact.
func (r Claims) ListRecent(ctx context.Context, viewer uint64, seller bool, filter string, page, limit int, cutoff time.Time, search ...model.ClaimSearch) (model.ClaimPage, error) {
	return r.list(ctx, viewer, seller, filter, page, limit, &cutoff, search...)
}
func (r Claims) list(ctx context.Context, viewer uint64, seller bool, filter string, page, limit int, cutoff *time.Time, search ...model.ClaimSearch) (model.ClaimPage, error) {
	column := "c.consumer_id"
	if seller {
		column = "p.seller_id"
	}
	where := column + `=?`
	args := []any{viewer}
	if cutoff != nil {
		where += ` AND (c.status='reserved' OR COALESCE(CASE c.status WHEN 'collected' THEN c.collected_at WHEN 'no_show' THEN c.no_show_at WHEN 'expired' THEN c.expired_at WHEN 'cancelled' THEN c.cancelled_at WHEN 'cancelled_by_provider' THEN c.cancelled_at WHEN 'cancelled_due_to_edit' THEN c.cancelled_at END,(SELECT MIN(ce.created_at) FROM claim_events ce WHERE ce.claim_id=c.id AND ce.new_status=c.status AND (ce.old_status IS NULL OR ce.old_status<>ce.new_status)))>=?)`
		args = append(args, *cutoff)
	}
	switch filter {
	case "active":
		where += ` AND c.status='reserved'`
	case "history":
		where += ` AND c.status<>'reserved'`
	case "today":
		where += ` AND p.pickup_start<DATE(UTC_TIMESTAMP(3)+INTERVAL 6 HOUR)+INTERVAL 18 HOUR AND p.pickup_end>DATE(UTC_TIMESTAMP(3)+INTERVAL 6 HOUR)-INTERVAL 6 HOUR`
	}

	if seller && len(search) > 0 {
		f := search[0]
		f.Query = strings.TrimSpace(f.Query)
		if f.Query != "" {
			where += ` AND (LOWER(JSON_UNQUOTE(JSON_EXTRACT(c.post_snapshot,'$.title'))) LIKE LOWER(?) ESCAPE '!' OR CAST(c.id AS CHAR)=?)`
			args = append(args, "%"+strings.NewReplacer("!", "!!", "%", "!%", "_", "!_").Replace(f.Query)+"%", strings.TrimPrefix(f.Query, "#"))
		}
		if f.Status != "" {
			where += ` AND c.status=?`
			args = append(args, f.Status)
		}
		if f.From != nil {
			where += ` AND p.pickup_end>? AND p.pickup_start<?`
			args = append(args, *f.From, *f.To)
		}
	}
	joins := ` FROM claims c JOIN posts p ON p.id=c.post_id WHERE ` + where
	result := model.ClaimPage{Items: []model.ClaimRecord{}, Page: page, Limit: limit}
	if e := r.DB.QueryRowContext(ctx, `SELECT COUNT(*)`+joins, args...).Scan(&result.Total); e != nil {
		return result, e
	}
	args = append(args, limit, (page-1)*limit)
	order := "c.reserved_at DESC,c.id DESC"
	if filter == "today" {
		order = "p.pickup_start,c.id"
	}
	if seller && len(search) > 0 {
		switch search[0].Sort {
		case "oldest":
			order = "c.reserved_at,c.id"
		case "pickup":
			order = "p.pickup_start,c.id"
		}
	}
	rows, e := r.DB.QueryContext(ctx, `SELECT `+claimColumns+joins+` ORDER BY `+order+` LIMIT ? OFFSET ?`, args...)
	if e != nil {
		return result, e
	}
	defer rows.Close()
	for rows.Next() {
		c, e := scanClaim(rows)
		if e != nil {
			return result, e
		}
		result.Items = append(result.Items, c)
	}
	return result, rows.Err()
}
func (r Claims) Event(ctx context.Context, tx *sql.Tx, id uint64, event string, actor *uint64, old, new string) error {
	var before any
	if old != "" {
		before = old
	}
	_, e := tx.ExecContext(ctx, `INSERT INTO claim_events(claim_id,event_type,actor_id,old_status,new_status) VALUES(?,?,?,?,?)`, id, event, actor, before, new)
	return e
}
