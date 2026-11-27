package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"github.com/go-sql-driver/mysql"
	"lastbite/internal/authn"
	"lastbite/internal/model"
	"strings"
	"unicode/utf8"
)

// PublicReview deliberately excludes Claim and Consumer identifiers.
type PublicReview struct {
	ID        uint64 `json:"id,string"`
	Rating    int    `json:"rating"`
	Body      string `json:"body"`
	CreatedAt string `json:"created_at"`
}
type PublicReviews struct {
	Items   []PublicReview `json:"items"`
	Total   int64          `json:"total"`
	Average *string        `json:"average"`
}

func (s Moderation) PublicReviews(ctx context.Context, seller uint64, page, limit int) (PublicReviews, error) {
	out := PublicReviews{Items: []PublicReview{}}
	if page < 1 || page > 10000 || limit < 1 || limit > 50 {
		return out, invalid("Invalid review pagination.")
	}
	// One repeatable-read transaction keeps count, average and page consistent with hiding.
	tx, e := s.Market.Repo.DB.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
	if e != nil {
		return out, marketInternal
	}
	defer tx.Rollback()
	var exists uint64
	if e = tx.QueryRowContext(ctx, `SELECT u.id FROM users u JOIN seller_profiles sp ON sp.user_id=u.id WHERE u.id=? AND u.status='active' AND u.email_verified_at IS NOT NULL AND sp.verification_status='approved'`, seller).Scan(&exists); e != nil {
		return out, marketMissing
	}
	const eligible = ` FROM reviews r JOIN claims c ON c.id=r.claim_id WHERE r.seller_user_id=? AND r.status='visible' AND c.status='collected'`
	if e = tx.QueryRowContext(ctx, `SELECT COUNT(*),CAST(ROUND(AVG(r.rating),1) AS CHAR)`+eligible, seller).Scan(&out.Total, &out.Average); e != nil {
		return out, marketInternal
	}
	rows, e := tx.QueryContext(ctx, `SELECT r.id,r.rating,COALESCE(r.body,''),DATE_FORMAT(r.created_at,'%Y-%m-%dT%H:%i:%sZ')`+eligible+` ORDER BY r.created_at DESC,r.id DESC LIMIT ? OFFSET ?`, seller, limit, (page-1)*limit)
	if e != nil {
		return out, marketInternal
	}
	for rows.Next() {
		var v PublicReview
		if e = rows.Scan(&v.ID, &v.Rating, &v.Body, &v.CreatedAt); e != nil {
			rows.Close()
			return out, marketInternal
		}
		out.Items = append(out.Items, v)
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return out, marketInternal
	}
	if e = tx.Commit(); e != nil {
		return out, marketInternal
	}
	return out, nil
}

func (s Moderation) HideReview(ctx context.Context, admin, id uint64, input model.ModerationInput) error {
	reason := strings.TrimSpace(input.Reason)
	if !utf8.ValidString(reason) || reason == "" || len([]rune(reason)) > 500 {
		return invalid("Provide a moderation reason of up to 500 characters.")
	}
	return s.Market.transaction(ctx, func(tx *sql.Tx) error {
		if e := s.Market.actor(ctx, tx, admin, model.Admin); e != nil {
			return e
		}
		var status string
		if e := tx.QueryRowContext(ctx, `SELECT status FROM reviews WHERE id=? FOR UPDATE`, id).Scan(&status); e != nil {
			return e
		}
		if status == "hidden" {
			return nil
		}
		if e := s.relatedReport(ctx, tx, input.ReportID); e != nil {
			return e
		}
		if _, e := tx.ExecContext(ctx, `UPDATE reviews SET status='hidden' WHERE id=? AND status='visible'`, id); e != nil {
			return e
		}
		return s.repo().Audit(ctx, tx, admin, "review_hidden", "review", id, map[string]string{"status": status}, map[string]any{"status": "hidden", "reason": reason, "report_id": input.ReportID}, authn.Random())
	})
}

type ReportInput struct {
	TargetType string `json:"target_type"`
	TargetID   uint64 `json:"target_id,string"`
	Reason     string `json:"reason"`
}

func (s Moderation) CreateReport(ctx context.Context, actor uint64, input ReportInput) (uint64, error) {
	input.Reason = strings.TrimSpace(input.Reason)
	if input.TargetID == 0 || (input.TargetType != "post" && input.TargetType != "user") || !utf8.ValidString(input.Reason) || input.Reason == "" || len([]rune(input.Reason)) > 100 {
		return 0, invalid("Choose a valid target and provide a reason of up to 100 characters.")
	}
	var id uint64
	e := s.Market.transaction(ctx, func(tx *sql.Tx) error {
		var role, status string
		var verified bool
		if e := tx.QueryRowContext(ctx, `SELECT role,status,email_verified_at IS NOT NULL FROM users WHERE id=? FOR UPDATE`, actor).Scan(&role, &status, &verified); e != nil {
			return e
		}
		if (role != "consumer" && role != "seller") || status != "active" || !verified {
			return marketForbidden
		}
		var post, user any
		var target uint64
		if input.TargetType == "post" {
			if e := tx.QueryRowContext(ctx, `SELECT p.seller_id FROM posts p JOIN users u ON u.id=p.seller_id JOIN seller_profiles s ON s.user_id=u.id WHERE p.id=? AND p.deleted_at IS NULL AND p.status NOT IN ('draft','hidden') AND u.status='active' AND u.email_verified_at IS NOT NULL AND s.verification_status='approved'`, input.TargetID).Scan(&target); e != nil {
				return e
			}
			post = input.TargetID
		} else {
			if e := tx.QueryRowContext(ctx, `SELECT id FROM users WHERE id=? AND role IN ('consumer','seller')`, input.TargetID).Scan(&target); e != nil {
				return e
			}
			user = input.TargetID
		}
		if target == actor {
			return claimError(403, "SELF_REPORT_FORBIDDEN", "You cannot report yourself or your own food.")
		}
		result, e := tx.ExecContext(ctx, `INSERT INTO reports(reporter_user_id,target_type,target_post_id,target_user_id,reason,status) VALUES(?,?,?,?,?,'open')`, actor, input.TargetType, post, user, input.Reason)
		if e != nil {
			var dbErr *mysql.MySQLError
			if errors.As(e, &dbErr) && dbErr.Number == 1062 {
				return claimError(409, "REPORT_ALREADY_OPEN", "You already have an active report for this item.")
			}
			return e
		}
		n, e := result.LastInsertId()
		if e != nil {
			return e
		}
		id = uint64(n)
		return s.Market.notify(ctx, tx, actor, fmt.Sprintf("report:submitted:%d", id), "Your LastBite report", "Your report has been submitted and will be reviewed by our team.", "report_submitted")
	})
	return id, e
}

// Reviews is an Admin-only inspection list; hidden records remain available.
func (s Moderation) Reviews(ctx context.Context, admin uint64, status string, page, limit int, filters ...string) ([]model.Review, int64, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return nil, 0, e
	}
	if (status != "" && status != "visible" && status != "hidden") || page < 1 || page > 10000 || limit < 1 || limit > 50 {
		return nil, 0, invalid("Invalid review filters.")
	}
	where := "1=1"
	args := []any{}
	if status != "" {
		where = "status=?"
		args = append(args, status)
	}
	q, rating, sort := "", "", ""
	if len(filters) > 0 {
		q = strings.TrimSpace(filters[0])
	}
	if len(filters) > 1 {
		rating = filters[1]
	}
	if len(filters) > 2 {
		sort = filters[2]
	}
	if len([]rune(q)) > 120 || (rating != "" && rating != "1" && rating != "2" && rating != "3" && rating != "4" && rating != "5") || (sort != "" && sort != "newest" && sort != "oldest") {
		return nil, 0, invalid("Invalid review search, rating or sort.")
	}
	if q != "" {
		where += ` AND (LOCATE(?,COALESCE(body,''))>0 OR seller_user_id IN (SELECT user_id FROM seller_profiles WHERE LOCATE(?,shop_name)>0))`
		args = append(args, q, q)
	}
	if rating != "" {
		where += ` AND rating=?`
		args = append(args, rating)
	}
	order := " DESC"
	if sort == "oldest" {
		order = " ASC"
	}
	var total int64
	if e := s.Market.Repo.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM reviews WHERE `+where, args...).Scan(&total); e != nil {
		return nil, 0, marketInternal
	}
	args = append(args, limit, (page-1)*limit)
	rows, e := s.Market.Repo.DB.QueryContext(ctx, `SELECT id,claim_id,seller_user_id,rating,COALESCE(body,''),status,created_at FROM reviews WHERE `+where+` ORDER BY created_at`+order+`,id`+order+` LIMIT ? OFFSET ?`, args...)
	if e != nil {
		return nil, 0, marketInternal
	}
	defer rows.Close()
	items := []model.Review{}
	for rows.Next() {
		var v model.Review
		if e = rows.Scan(&v.ID, &v.ClaimID, &v.SellerID, &v.Rating, &v.Body, &v.Status, &v.CreatedAt); e != nil {
			return nil, 0, marketInternal
		}
		items = append(items, v)
	}
	return items, total, rows.Err()
}
