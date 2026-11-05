package service

import (
	"context"
	"database/sql"
	"fmt"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"time"
)

func (m Market) AddImage(ctx context.Context, seller, post uint64, version uint32, asset model.FoodImage) (model.Post, error) {
	e := m.withPost(ctx, seller, post, func(tx *sql.Tx, s *postTx) error {
		p := s.Post
		if version != p.Version {
			return marketConflict
		}
		images, e := m.Repo.Images(ctx, tx, []uint64{post})
		if e != nil {
			return e
		}
		if len(images[post]) >= m.Config.MaxImages {
			return invalid(fmt.Sprintf("A post may contain at most %d active images.", m.Config.MaxImages))
		}
		p.Version++
		changes := []model.AuditChange{change("images", imageIDs(images[post]), map[string]string{"added": asset.StorageKey}, 3)}
		if e = m.material(ctx, tx, &p, s.Post, changes, s.Claims); e != nil {
			return e
		}
		if _, e = tx.ExecContext(ctx, `INSERT INTO post_images(post_id,storage_key,thumbnail_storage_key,mime_type,size_bytes,width_px,height_px,sha256,sort_order) VALUES(?,?,?,?,?,?,?,?,?)`, post, asset.StorageKey, asset.ThumbnailKey, asset.MIME, asset.Size, asset.Width, asset.Height, asset.SHA256, len(images[post])); e != nil {
			return e
		}
		if e = m.Repo.WritePost(ctx, tx, p, s.Post.Version); e != nil {
			return e
		}
		return m.Repo.Audit(ctx, tx, p, &seller, changes)
	})
	if e != nil {
		return model.Post{}, e
	}
	return m.GetPost(ctx, post, seller, false)
}
func imageIDs(images []model.FoodImage) []uint64 {
	ids := []uint64{}
	for _, image := range images {
		ids = append(ids, image.ID)
	}
	return ids
}
func (m Market) RemoveImage(ctx context.Context, seller, post, image uint64, version uint32) (model.Post, error) {
	e := m.withPost(ctx, seller, post, func(tx *sql.Tx, s *postTx) error {
		p := s.Post
		if version != p.Version {
			return marketConflict
		}
		images, e := m.Repo.Images(ctx, tx, []uint64{post})
		if e != nil {
			return e
		}
		found := false
		for _, img := range images[post] {
			if img.ID == image {
				found = true
			}
		}
		if !found {
			return marketMissing
		}
		if len(images[post]) <= 1 && (p.Status == "live" || p.Status == "sold_out") {
			return invalid("A published post must keep at least one active image.")
		}
		p.Version++
		changes := []model.AuditChange{change("images", imageIDs(images[post]), map[string]uint64{"archived": image}, 3)}
		if e = m.material(ctx, tx, &p, s.Post, changes, s.Claims); e != nil {
			return e
		}
		if _, e = tx.ExecContext(ctx, `UPDATE post_images SET archived_at=UTC_TIMESTAMP(3) WHERE id=? AND post_id=? AND archived_at IS NULL`, image, post); e != nil {
			return e
		}
		if _, e = tx.ExecContext(ctx, `UPDATE ml_reports SET is_visible=FALSE WHERE post_id=? AND image_id=?`, post, image); e != nil {
			return e
		}
		if e = m.Repo.WritePost(ctx, tx, p, s.Post.Version); e != nil {
			return e
		}
		return m.Repo.Audit(ctx, tx, p, &seller, changes)
	})
	if e != nil {
		return model.Post{}, e
	}
	return m.GetPost(ctx, post, seller, false)
}
func (m Market) CancelPost(ctx context.Context, seller, post uint64, version uint32, delete bool) error {
	return m.withPost(ctx, seller, post, func(tx *sql.Tx, s *postTx) error {
		old := s.Post
		p := old
		if old.Status == "cancelled" && !delete {
			return nil
		}
		if version != old.Version {
			return marketConflict
		}
		reserved := int64(0)
		consumers := map[uint64]bool{}
		for _, c := range s.Claims {
			if c.Status != "reserved" {
				continue
			}
			result, e := tx.ExecContext(ctx, `UPDATE claims SET status='cancelled_by_provider',cancelled_at=UTC_TIMESTAMP(3),stock_restored_at=UTC_TIMESTAMP(3),cancel_without_penalty=TRUE WHERE id=? AND status='reserved' AND stock_restored_at IS NULL`, c.ID)
			if e != nil {
				return e
			}
			n, e := result.RowsAffected()
			if e != nil {
				return e
			}
			if n == 1 {
				if !ClaimTransition(c.Status, "cancelled_by_provider") {
					return marketConflict
				}
				if e = (repository.Claims{DB: m.Repo.DB}).Event(ctx, tx, c.ID, "cancelled_by_provider", &seller, "reserved", "cancelled_by_provider"); e != nil {
					return e
				}
				reserved += c.Quantity
				consumers[c.Consumer] = true
			}
		}
		p.Remaining += reserved
		if p.Remaining > p.Total {
			return &MarketError{409, "STOCK_RECONCILIATION_REQUIRED", "Existing stock commitments need reconciliation before cancellation."}
		}
		if old.Status != "draft" {
			p.Status = "cancelled"
		}
		if delete && reserved == 0 {
			now := m.now()
			p.DeletedAt = &now
		}
		p.Version++
		changes := []model.AuditChange{}
		if p.Status != old.Status {
			changes = append(changes, change("status", old.Status, p.Status, 1))
		}
		if p.DeletedAt != nil {
			changes = append(changes, change("deleted_at", old.DeletedAt, p.DeletedAt, 1))
		}
		if old.Status == "draft" && !delete {
			return invalid("Delete an unpublished draft instead of cancelling it.")
		}
		if e := m.Repo.WritePost(ctx, tx, p, old.Version); e != nil {
			return e
		}
		if e := m.Repo.Audit(ctx, tx, p, &seller, changes); e != nil {
			return e
		}
		for consumer := range consumers {
			if e := m.notify(ctx, tx, consumer, fmt.Sprintf("post-cancel:%d:%d:%d", post, p.Version, consumer), "Your reserved food post was cancelled", "The seller cancelled a food post linked to your reservation. The affected reservation was cancelled without penalty; collected orders are unchanged.", "post_cancelled"); e != nil {
				return e
			}
		}
		return nil
	})
}

// RestoredPostState is the contract for the upcoming Claim transaction. It does not restore stock itself.
func RestoredPostState(status string, remaining int64, end time.Time, now time.Time, eligible, deleted bool) string {
	if status == "sold_out" && remaining > 0 && end.After(now) && eligible && !deleted {
		return "live"
	}
	return status
}
func (m Market) CloseExpired(ctx context.Context, limit int) (int, error) {
	if limit < 1 || limit > 500 {
		limit = 100
	}
	rows, e := m.Repo.DB.QueryContext(ctx, `SELECT id FROM posts WHERE status IN ('live','sold_out') AND pickup_end<=? AND deleted_at IS NULL ORDER BY pickup_end,id LIMIT ?`, m.now(), limit)
	if e != nil {
		return 0, marketInternal
	}
	var ids []uint64
	for rows.Next() {
		var id uint64
		if e = rows.Scan(&id); e != nil {
			rows.Close()
			return 0, marketInternal
		}
		ids = append(ids, id)
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return 0, marketInternal
	}
	closed := 0
	for _, id := range ids {
		changed := false
		e = m.transaction(ctx, func(tx *sql.Tx) error {
			p, e := m.Repo.Post(ctx, tx, id, true)
			if e != nil {
				return e
			}
			if p.DeletedAt != nil || !oneOf(p.Status, "live", "sold_out") || p.PickupEnd == nil || p.PickupEnd.After(m.now()) {
				return nil
			}
			before := p.Status
			p.Status = "closed"
			expected := p.Version
			p.Version++
			if e = m.Repo.WritePost(ctx, tx, p, expected); e != nil {
				return e
			}
			if e = m.Repo.Audit(ctx, tx, p, nil, []model.AuditChange{change("status", before, "closed", 1)}); e != nil {
				return e
			}
			changed = true
			return nil
		})
		if e != nil {
			return closed, e
		}
		if changed {
			closed++
		}
	}
	return closed, nil
}
