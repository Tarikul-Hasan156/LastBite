package service

import (
	"context"
	"database/sql"
	"fmt"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"sort"
)

// moderationCancel reuses the Phase 4 restoration algorithm. The existing terminal
// provider-cancellation state is paired with a durable, distinct moderation event
// and a protected reason/actor audit; it is never represented as consumer action.
func (s Moderation) moderationCancel(ctx context.Context, tx *sql.Tx, c *model.ClaimRecord, p *model.Post, eligible bool, admin uint64, input model.ModerationInput, operation string) error {
	if c.Status != "reserved" {
		return nil
	}
	claims := Claims{Market: s.Market}
	if e := claims.restore(ctx, tx, c, p, eligible, "cancelled_by_provider", &admin); e != nil {
		return e
	}
	if e := (repository.Claims{}).Event(ctx, tx, c.ID, "moderation_cancelled", &admin, "reserved", "cancelled_by_provider"); e != nil {
		return e
	}
	if e := s.repo().Audit(ctx, tx, admin, "claim_moderation_cancelled", "claim", c.ID, map[string]string{"status": "reserved"}, map[string]any{"status": "cancelled_by_provider", "source": "admin_moderation", "reason": input.Reason, "report_id": input.ReportID}, operation); e != nil {
		return e
	}
	for _, recipient := range []uint64{c.ConsumerID, p.SellerID} {
		if e := s.Market.notify(ctx, tx, recipient, fmt.Sprintf("moderation:claim:%d:%d", c.ID, recipient), "Reservation cancelled by LastBite", "A reservation has been cancelled due to a safety or moderation action. This cancellation will not be marked as a no-show.", "moderation_cancelled"); e != nil {
			return e
		}
	}
	return nil
}

// lockAccountImpact acquires the same classes of locks as Phase 4: Admin,
// sorted Consumers, sorted Sellers/profiles, sorted Posts, then Claims. Discovery
// is outside the transaction snapshot. A current locking read verifies the set
// after locks, so a concurrent reservation/post creation causes a full retry.
func (s Moderation) lockAccountImpact(ctx context.Context, tx *sql.Tx, target uint64, role string) ([]*model.Post, []model.ClaimRecord, error) {
	where := `p.seller_id=?`
	if role == "consumer" {
		where = `EXISTS(SELECT 1 FROM claims c WHERE c.post_id=p.id AND c.consumer_id=? AND c.status='reserved')`
	}
	discover := func(q repository.Queryer, locking bool) ([]uint64, error) {
		suffix := ""
		if locking {
			suffix = " FOR UPDATE"
		}
		rows, e := q.QueryContext(ctx, `SELECT p.id FROM posts p WHERE `+where+` ORDER BY p.id`+suffix, target)
		if e != nil {
			return nil, e
		}
		defer rows.Close()
		ids := []uint64{}
		for rows.Next() {
			var id uint64
			if e = rows.Scan(&id); e != nil {
				return nil, e
			}
			ids = append(ids, id)
		}
		return ids, rows.Err()
	}
	ids, e := discover(s.Market.Repo.DB, false)
	if e != nil {
		return nil, nil, e
	}
	consumers := map[uint64]bool{}
	sellers := map[uint64]bool{}
	if role == "consumer" {
		consumers[target] = true
	} else {
		sellers[target] = true
	}
	for _, id := range ids {
		var seller uint64
		if e = s.Market.Repo.DB.QueryRowContext(ctx, `SELECT seller_id FROM posts WHERE id=?`, id).Scan(&seller); e != nil {
			return nil, nil, e
		}
		sellers[seller] = true
		cs, e := s.Market.Repo.ReservedConsumers(ctx, id)
		if e != nil {
			return nil, nil, e
		}
		for _, c := range cs {
			consumers[c] = true
		}
	}
	lockUsers := func(set map[uint64]bool) error {
		sorted := []uint64{}
		for id := range set {
			sorted = append(sorted, id)
		}
		sort.Slice(sorted, func(i, j int) bool { return sorted[i] < sorted[j] })
		for _, id := range sorted {
			var found uint64
			if e := tx.QueryRowContext(ctx, `SELECT id FROM users WHERE id=? FOR UPDATE`, id).Scan(&found); e != nil {
				return e
			}
		}
		return nil
	}
	if e = lockUsers(consumers); e != nil {
		return nil, nil, e
	}
	if e = lockUsers(sellers); e != nil {
		return nil, nil, e
	}
	sellerIDs := []uint64{}
	for seller := range sellers {
		sellerIDs = append(sellerIDs, seller)
	}
	sort.Slice(sellerIDs, func(i, j int) bool { return sellerIDs[i] < sellerIDs[j] })
	for _, seller := range sellerIDs {
		if _, e = s.Market.Repo.Profile(ctx, tx, seller, true); e != nil {
			return nil, nil, e
		}
	}
	current, e := discover(tx, true)
	if e != nil {
		return nil, nil, e
	}
	if len(current) != len(ids) {
		return nil, nil, lockSetChanged
	}
	for i := range ids {
		if current[i] != ids[i] {
			return nil, nil, lockSetChanged
		}
	}
	posts := []*model.Post{}
	claims := []model.ClaimRecord{}
	for _, id := range ids {
		p, e := s.Market.Repo.Post(ctx, tx, id, true)
		if e != nil {
			return nil, nil, e
		}
		posts = append(posts, &p)
		rows, e := tx.QueryContext(ctx, `SELECT id,consumer_id FROM claims WHERE post_id=? AND status='reserved' ORDER BY id FOR UPDATE`, id)
		if e != nil {
			return nil, nil, e
		}
		cids := []uint64{}
		for rows.Next() {
			var cid, consumer uint64
			if e = rows.Scan(&cid, &consumer); e != nil {
				rows.Close()
				return nil, nil, e
			}
			if !consumers[consumer] {
				rows.Close()
				return nil, nil, lockSetChanged
			}
			cids = append(cids, cid)
		}
		e = rows.Err()
		rows.Close()
		if e != nil {
			return nil, nil, e
		}
		for _, cid := range cids {
			c, e := (repository.Claims{}).Get(ctx, tx, cid)
			if e != nil {
				return nil, nil, e
			}
			if role == "seller" || c.ConsumerID == target {
				claims = append(claims, c)
			}
		}
	}
	return posts, claims, nil
}
