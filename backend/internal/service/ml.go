package service

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"errors"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"lastbite/internal/authn"
	"lastbite/internal/ml"

	"lastbite/internal/repository"
	"lastbite/internal/storage"
	"os"
)

type ML struct {
	Market  Market
	Client  ml.Client
	Storage storage.Images
}

// Match marketplace Seller -> profile -> post lock order. Assessment processing
// never locks Consumer/Claim rows and never acquires these locks during HTTP.
func lockMLPost(ctx context.Context, tx *sql.Tx, post uint64) error {
	var seller, locked uint64
	if e := tx.QueryRowContext(ctx, `SELECT seller_id FROM posts WHERE id=?`, post).Scan(&seller); e != nil {
		return e
	}
	if e := tx.QueryRowContext(ctx, `SELECT id FROM users WHERE id=? FOR UPDATE`, seller).Scan(&locked); e != nil {
		return e
	}
	if e := tx.QueryRowContext(ctx, `SELECT user_id FROM seller_profiles WHERE user_id=? FOR UPDATE`, seller).Scan(&locked); e != nil {
		return e
	}
	return tx.QueryRowContext(ctx, `SELECT id FROM posts WHERE id=? FOR UPDATE`, post).Scan(&locked)
}

func SupportedProduce(s string) bool {
	switch s {
	case "banana", "bittermelon", "cucumber", "eggplant", "orange", "papaya", "pineapple", "tomato":
		return true
	}
	return false
}

// With public reports, preserve unrelated edits while checking image and produce.
// The earlier private prototype retains its strict version check for
// non-image edits, including A->B->A cover changes.
func (m Market) invalidateML(ctx context.Context, tx *sql.Tx, id uint64) error {
	if !m.Config.MLEnabled && !m.Config.PublicReports {
		return nil
	}
	condition := "r.generation<>p.version"
	if m.Config.PublicReports {
		condition = "(p.ml_produce IS NOT NULL AND r.produce<>p.ml_produce)"
	}
	_, e := tx.ExecContext(ctx, `UPDATE ml_reports r JOIN posts p ON p.id=r.post_id JOIN users u ON u.id=p.seller_id JOIN seller_profiles sp ON sp.user_id=p.seller_id SET r.is_current=0,r.is_visible=0,r.failure_code=IF(r.status='pending','obsolete',r.failure_code),r.status=IF(r.status='pending','failed',r.status) WHERE r.post_id=? AND r.generation IS NOT NULL AND r.is_current=1 AND (?=0 OR r.model_version<>? OR u.status<>'active' OR u.email_verified_at IS NULL OR sp.verification_status<>'approved' OR `+condition+` OR NOT (p.food_category <=> 'fruit_vegetable') OR p.deleted_at IS NOT NULL OR p.status IN ('hidden','cancelled','closed') OR NOT EXISTS(SELECT 1 FROM post_images a WHERE a.id=r.image_id AND a.post_id=p.id AND a.sha256=r.image_sha AND a.mime_type IN ('image/jpeg','image/png') AND a.size_bytes BETWEEN 1 AND 8388608 AND a.width_px*a.height_px BETWEEN 1 AND 16000000 AND LENGTH(a.storage_key)>0) OR r.image_id<>COALESCE((SELECT i.id FROM post_images i WHERE i.post_id=p.id AND i.archived_at IS NULL ORDER BY i.sort_order,i.id LIMIT 1),0))`, id, m.Config.PublicReports || m.Config.AllowsAssessment(id), ml.ModelID)
	return e
}
func (s ML) Request(ctx context.Context, seller, post uint64, produce string, version uint32, retry ...string) (uint64, error) {
	if !s.Market.Config.MLEnabled {
		return 0, &MarketError{503, "ML_DISABLED", "Assessment is disabled."}
	}
	if !s.Market.Config.AllowsAssessment(post) {
		return 0, marketMissing
	}
	if !SupportedProduce(produce) {
		return 0, invalid("Declare a supported test produce type.")
	}
	var id uint64
	e := s.Market.withPost(ctx, seller, post, func(tx *sql.Tx, state *postTx) error {
		p := state.Post
		if state.Profile.Status != "approved" {
			return marketForbidden
		}
		if p.Version != version {
			return marketConflict
		}
		if p.Category != "fruit_vegetable" || p.DeletedAt != nil || p.Status == "hidden" || p.Status == "cancelled" || p.Status == "closed" {
			return invalid("Post is not eligible for this prototype.")
		}
		var storageKey string
		var img uint64
		var hash []byte
		var mime string
		var size, w, h int64
		if e := tx.QueryRowContext(ctx, `SELECT storage_key,id,sha256,mime_type,size_bytes,width_px,height_px FROM post_images WHERE post_id=? AND archived_at IS NULL ORDER BY sort_order,id LIMIT 1`, post).Scan(&storageKey, &img, &hash, &mime, &size, &w, &h); e != nil {
			return invalid("A valid primary image is required.")
		}
		if storageKey == "" || len(hash) != 32 || (mime != "image/jpeg" && mime != "image/png") || size < 1 || size > 8<<20 || w < 1 || h < 1 || w*h > 16000000 {
			return invalid("Primary image is outside model limits.")
		}
		if s.Market.Config.PublicReports {
			var chosen string
			if e := tx.QueryRowContext(ctx, "SELECT COALESCE(ml_produce,'') FROM posts WHERE id=?", post).Scan(&chosen); e != nil {
				return e
			}
			if chosen != "" && chosen != produce {
				return marketConflict
			}
			var current, kind, status string
			e := tx.QueryRowContext(ctx, "SELECT id,produce,status FROM ml_reports WHERE post_id=? AND image_id=? AND image_sha=? AND is_current=1 AND model_version=? ORDER BY id DESC LIMIT 1 FOR UPDATE", post, img, hash, ml.ModelID).Scan(&id, &kind, &status)
			if e == nil {
				if kind != produce {
					return marketConflict
				}
				current = fmt.Sprint(id)
				if status == "failed" && len(retry) > 0 && retry[0] == current {
					_, e = tx.ExecContext(ctx, "UPDATE ml_reports SET status='pending',attempts=0,next_attempt_at=UTC_TIMESTAMP(3),failure_code=NULL,assessed_at=NULL,lease_until=NULL,work_token=NULL WHERE id=?", id)
				}
				return e
			}
			if e != sql.ErrNoRows {
				return e
			}
		}
		if _, e := tx.ExecContext(ctx, `INSERT INTO ml_reports(post_id,image_id,model_version,status,is_visible,generation,produce,image_sha,is_current) VALUES(?,?,?,'pending',0,?,?,?,1) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)`, post, img, ml.ModelID, p.Version, produce, hash); e != nil {
			return e
		}
		var declared string
		if e := tx.QueryRowContext(ctx, `SELECT id,produce FROM ml_reports WHERE post_id=? AND image_id=? AND model_version=? AND generation=?`, post, img, ml.ModelID, p.Version).Scan(&id, &declared); e != nil {
			return e
		}
		if declared != produce {
			return marketConflict
		}
		return nil
	})
	return id, e
}
func (s ML) List(ctx context.Context, seller, post uint64) ([]repository.MLReport, error) {
	p, e := s.Market.GetPost(ctx, post, seller, false)
	if e != nil {
		return nil, e
	}
	if !s.Market.Config.MLEnabled {
		return []repository.MLReport{}, nil
	}
	rows, e := (repository.MLReports{DB: s.Market.Repo.DB}).List(ctx, post)
	if e != nil {
		return nil, e
	}
	// Pure status read: never advertise stale state after disabled edits.
	for i := range rows {
		if !s.Market.Config.AllowsAssessment(post) || p.Category != "fruit_vegetable" || p.DeletedAt != nil || p.Status == "hidden" || p.Status == "closed" || p.Status == "cancelled" || len(p.Images) == 0 || rows[i].ImageID != p.Images[0].ID || (!s.Market.Config.PublicReports && rows[i].Generation != uint64(p.Version)) || rows[i].ModelID != ml.ModelID {
			rows[i].Current = false
		}
	}
	return rows, nil
}
func (s ML) Process(ctx context.Context, id uint64) error {
	if !s.Market.Config.MLEnabled {
		return nil
	}
	db := s.Market.Repo.DB
	var post, img, generation uint64
	var hash []byte
	var key, token string
	var attempts int
	token = authn.Random()
	// Post first, then report: same lock order as invalidation. Lease recovers
	// crashed workers; work token prevents an expired worker committing late.
	if e := db.QueryRowContext(ctx, `SELECT post_id FROM ml_reports WHERE id=?`, id).Scan(&post); e != nil {
		return e
	}
	tx, e := db.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if e = lockMLPost(ctx, tx, post); e != nil {
		return e
	}
	if e = s.Market.invalidateML(ctx, tx, post); e != nil {
		return e
	}
	var status string
	var current bool
	var available bool
	e = tx.QueryRowContext(ctx, `SELECT r.image_id,r.generation,r.image_sha,i.storage_key,r.attempts,r.status,r.is_current,(r.lease_until IS NULL OR r.lease_until<UTC_TIMESTAMP(3)) AND r.next_attempt_at<=UTC_TIMESTAMP(3) FROM ml_reports r JOIN post_images i ON i.id=r.image_id WHERE r.id=? FOR UPDATE`, id).Scan(&img, &generation, &hash, &key, &attempts, &status, &current, &available)
	if e != nil {
		return e
	}
	if status != "pending" || !current || !available {
		return tx.Commit()
	}
	if attempts >= 3 {
		_, e = tx.ExecContext(ctx, `UPDATE ml_reports SET status='failed',failure_code='retry_exhausted',assessed_at=UTC_TIMESTAMP(3),lease_until=NULL WHERE id=?`, id)
		if e != nil {
			return e
		}
		return tx.Commit()
	}
	_, e = tx.ExecContext(ctx, `UPDATE ml_reports SET attempts=attempts+1,work_token=?,lease_until=UTC_TIMESTAMP(3)+INTERVAL 90 SECOND WHERE id=?`, token, id)
	if e != nil {
		return e
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	// No transaction/lock remains during file IO or HTTP inference.
	raw, readErr := s.readImage(key, hash)
	var result *ml.Result
	inferErr := readErr
	if inferErr == nil {
		result, inferErr = s.Client.Predict(ctx, ml.Request{PostID: post, ImageID: img, Image: raw})
	}
	return s.Market.transaction(ctx, func(tx *sql.Tx) error {
		if e := lockMLPost(ctx, tx, post); e != nil {
			return e
		}
		if e := s.Market.invalidateML(ctx, tx, post); e != nil {
			return e
		}
		var valid int
		if e := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM ml_reports WHERE id=? AND is_current=1 AND status='pending' AND work_token=?`, id, token).Scan(&valid); e != nil {
			return e
		}
		if valid == 0 {
			return nil
		}
		if inferErr != nil {
			if errors.Is(inferErr, ml.ErrInvalidImage) || attempts+1 >= 3 {
				_, e := tx.ExecContext(ctx, `UPDATE ml_reports SET status='failed',failure_code=?,assessed_at=UTC_TIMESTAMP(3),lease_until=NULL WHERE id=?`, map[bool]string{true: "invalid_image", false: "retry_exhausted"}[errors.Is(inferErr, ml.ErrInvalidImage)], id)
				return e
			}
			_, e := tx.ExecContext(ctx, `UPDATE ml_reports SET failure_code='service_unavailable',lease_until=NULL,next_attempt_at=UTC_TIMESTAMP(3)+INTERVAL ? SECOND WHERE id=?`, 5*(attempts+1), id)
			return e
		}
		if result == nil {
			return errors.New("missing ML result")
		}
		_, e := tx.ExecContext(ctx, `UPDATE ml_reports SET status='assessed',label=?,confidence=?,raw_confidence=?,p_rotten=?,notice=?,assessed_at=UTC_TIMESTAMP(3),failure_code=NULL,lease_until=NULL,is_visible=0 WHERE id=?`, result.Label, result.Confidence, result.Confidence, result.PRotten, result.Notice, id)
		return e
	})
}
func (s ML) readImage(key string, expected []byte) ([]byte, error) {
	path, e := s.Storage.Open(key)
	if e != nil {
		return nil, ml.ErrInvalidImage
	}
	f, e := os.Open(path)
	if e != nil {
		return nil, ml.ErrInvalidImage
	}
	defer f.Close()
	raw, e := io.ReadAll(io.LimitReader(f, 8<<20+1))
	if e != nil || len(raw) > 8<<20 {
		return nil, ml.ErrInvalidImage
	}
	sum := sha256.Sum256(raw)
	if !bytes.Equal(sum[:], expected) {
		return nil, ml.ErrInvalidImage
	}
	cfg, format, e := image.DecodeConfig(bytes.NewReader(raw))
	if e != nil || (format != "jpeg" && format != "png") || cfg.Width < 1 || cfg.Height < 1 || int64(cfg.Width)*int64(cfg.Height) > 16000000 {
		return nil, ml.ErrInvalidImage
	}
	return raw, nil
}

func (s ML) Eligible(ctx context.Context, seller, post uint64) (bool, error) {
	if !s.Market.Config.MLEnabled || !s.Market.Config.AllowsAssessment(post) {
		return false, nil
	}
	var eligible bool
	err := s.Market.Repo.DB.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM posts p JOIN users u ON u.id=p.seller_id AND u.status='active' AND u.email_verified_at IS NOT NULL JOIN seller_profiles sp ON sp.user_id=p.seller_id JOIN post_images i ON i.id=(SELECT id FROM post_images WHERE post_id=p.id AND archived_at IS NULL ORDER BY sort_order,id LIMIT 1) WHERE p.id=? AND p.seller_id=? AND sp.verification_status='approved' AND p.food_category='fruit_vegetable' AND p.deleted_at IS NULL AND p.status IN ('draft','live','sold_out') AND i.mime_type IN ('image/jpeg','image/png') AND i.size_bytes BETWEEN 1 AND 8388608 AND i.width_px*i.height_px BETWEEN 1 AND 16000000 AND LENGTH(i.sha256)=32 AND LENGTH(i.storage_key)>0)`, post, seller).Scan(&eligible)
	return eligible, err
}
