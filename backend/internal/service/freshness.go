package service

import (
	"context"
	"database/sql"
	"lastbite/internal/ml"
	"lastbite/internal/model"
)

// The caller holds the post lock and has applied any requested image order.
func (m Market) freshnessSave(ctx context.Context, tx *sql.Tx, p, old model.Post, in model.PostInput, changes *[]model.AuditChange) error {
	if !m.Config.PublicReports {
		return nil
	}
	var prev string
	if e := tx.QueryRowContext(ctx, "SELECT COALESCE(ml_produce,'') FROM posts WHERE id=?", p.ID).Scan(&prev); e != nil {
		return e
	}
	choice := prev
	if in.Produce != nil {
		choice = *in.Produce
	}
	if p.Category != "fruit_vegetable" {
		choice = ""
	}
	if choice != "" && choice != "unsupported" && !SupportedProduce(choice) {
		return invalid("Choose a valid produce type.")
	}
	publishing := old.Status == "draft" && p.Status == "live"
	if publishing && p.Category == "fruit_vegetable" && choice == "" {
		return invalid("Select the produce type before publishing.")
	}
	if choice == "" && p.Category == "fruit_vegetable" && prev != "" {
		return invalid("Choose a produce type.")
	}
	if choice == "unsupported" && prev != "unsupported" {
		var active int
		if e := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM ml_reports WHERE post_id=? AND is_current=1 AND image_id=(SELECT id FROM post_images WHERE post_id=? AND archived_at IS NULL ORDER BY sort_order,id LIMIT 1)`, p.ID, p.ID).Scan(&active); e != nil {
			return e
		}
		if active > 0 {
			return invalid("This cover already has a produce assessment. Choose the matching produce or replace the cover.")
		}
	}
	if choice != prev {
		if _, e := tx.ExecContext(ctx, "UPDATE posts SET ml_produce=NULLIF(?,'') WHERE id=?", choice, p.ID); e != nil {
			return e
		}
		*changes = append(*changes, change("produce", prev, choice, 1))
	}
	if !SupportedProduce(choice) || (!publishing && in.Reviewed == "") {
		return nil
	}
	if p.Status != "live" && p.Status != "sold_out" {
		return invalid("Only published posts may share a report.")
	}
	var report string
	e := tx.QueryRowContext(ctx, `SELECT CAST(r.id AS CHAR) FROM ml_reports r JOIN post_images i ON i.post_id=r.post_id AND i.id=r.image_id WHERE r.post_id=? AND r.produce=? AND r.model_version=? AND r.is_current=1 AND r.status='assessed' AND r.raw_confidence IS NOT NULL AND r.notice=? AND i.sha256=r.image_sha AND i.id=(SELECT id FROM post_images WHERE post_id=? AND archived_at IS NULL ORDER BY sort_order,id LIMIT 1) ORDER BY r.id DESC LIMIT 1 FOR UPDATE`, p.ID, choice, ml.ModelID, ml.Notice, p.ID).Scan(&report)
	if e != nil || report != in.Reviewed {
		return invalid("Check and review the current cover photo before publishing.")
	}
	_, e = tx.ExecContext(ctx, "UPDATE ml_reports SET publication_granted=1,is_visible=1 WHERE id=?", report)
	return e
}

func (m Market) freshnessRead(ctx context.Context, p *model.Post, public bool) error {
	if !m.Config.PublicReports || p.Category != "fruit_vegetable" {
		return nil
	}
	if e := m.Repo.DB.QueryRowContext(ctx, "SELECT COALESCE(ml_produce,'') FROM posts WHERE id=?", p.ID).Scan(&p.Produce); e != nil {
		return e
	}
	if !public {
		return nil
	}
	if p.Produce == "unsupported" {
		return nil
	}
	p.Produce = ""
	if len(p.Images) == 0 || !(p.Status == "live" || p.Status == "sold_out") {
		return nil
	}
	var v model.Freshness
	e := m.Repo.DB.QueryRowContext(ctx, `SELECT r.produce,r.label,r.raw_confidence,r.notice FROM posts p JOIN ml_reports r ON r.post_id=p.id JOIN post_images i ON i.id=r.image_id AND i.post_id=p.id JOIN users u ON u.id=p.seller_id JOIN seller_profiles s ON s.user_id=u.id WHERE p.id=? AND p.version=? AND p.deleted_at IS NULL AND p.status IN ('live','sold_out') AND p.pickup_end>UTC_TIMESTAMP(3) AND p.food_category='fruit_vegetable' AND u.status='active' AND u.email_verified_at IS NOT NULL AND s.verification_status='approved' AND r.produce=p.ml_produce AND r.image_id=? AND i.archived_at IS NULL AND i.sha256=r.image_sha AND r.model_version=? AND r.status='assessed' AND r.is_current=1 AND r.is_visible=1 AND r.publication_granted=1 AND r.notice=? LIMIT 1`, p.ID, p.Version, p.Images[0].ID, ml.ModelID, ml.Notice).Scan(&v.Produce, &v.Label, &v.Score, &v.Notice)
	if e == nil {
		p.Freshness = &v
	} else if e != sql.ErrNoRows {
		return e
	}
	return nil
}
