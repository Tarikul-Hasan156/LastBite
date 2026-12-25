package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"github.com/go-sql-driver/mysql"
	"lastbite/internal/authn"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"strings"
	"time"
	"unicode/utf8"
)

type Moderation struct{ Market Market }

// Operational totals contain no recipients, payloads, credentials or evidence.
func (s Moderation) Operations(ctx context.Context, admin uint64) (map[string]any, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return nil, e
	}
	var pending, failed, exhausted int64
	if e := s.Market.Repo.DB.QueryRowContext(ctx, `SELECT COALESCE(SUM(status IN ('queued','sending','failed')),0),COALESCE(SUM(status='failed'),0),COALESCE(SUM(status<>'sent' AND attempts>=8),0) FROM notifications`).Scan(&pending, &failed, &exhausted); e != nil {
		return nil, marketInternal
	}
	stats := s.Market.Repo.DB.Stats()
	return map[string]any{"outbox_pending": pending, "outbox_failed": failed, "outbox_exhausted": exhausted, "database_open_connections": stats.OpenConnections, "database_wait_count": stats.WaitCount, "worker_processing": "not_measured"}, nil
}

func (s Moderation) repo() repository.Moderation { return repository.Moderation{DB: s.Market.Repo.DB} }
func (s Moderation) OwnReview(ctx context.Context, consumer, claim uint64) (*model.Review, bool, error) {
	var status string
	if e := s.Market.Repo.DB.QueryRowContext(ctx, `SELECT status FROM claims WHERE id=? AND consumer_id=?`, claim, consumer).Scan(&status); e != nil {
		return nil, false, marketMissing
	}
	v, e := s.repo().Review(ctx, s.Market.Repo.DB, claim)
	if errors.Is(e, sql.ErrNoRows) {
		return nil, status == "collected", nil
	}
	if e != nil {
		return nil, false, marketInternal
	}
	return &v, false, nil
}
func (s Moderation) CreateReview(ctx context.Context, consumer, claim uint64, input model.ReviewInput) (model.Review, error) {
	input.Body = strings.TrimSpace(input.Body)
	if input.Rating < 1 || input.Rating > 5 {
		return model.Review{}, invalid("Choose an integer rating from 1 to 5 stars.")
	}
	if !utf8.ValidString(input.Body) || len(input.Body) > 60000 {
		return model.Review{}, invalid("The written review exceeds the supported text size.")
	}
	e := (Claims{Market: s.Market}).locked(ctx, claim, consumer, "consumer", func(tx *sql.Tx, c *model.ClaimRecord, p *model.Post, _ model.SellerProfile) error {
		if c.Status != "collected" {
			return claimError(409, "REVIEW_NOT_ELIGIBLE", "Only collected orders can be reviewed.")
		}
		_, e := s.repo().Review(ctx, tx, claim)
		if e == nil {
			return claimError(409, "REVIEW_EXISTS", "You have already reviewed this order.")
		}
		if !errors.Is(e, sql.ErrNoRows) {
			return e
		}
		_, e = tx.ExecContext(ctx, `INSERT INTO reviews(claim_id,consumer_user_id,seller_user_id,rating,body) VALUES(?,?,?,?,?)`, claim, consumer, p.SellerID, input.Rating, nullableText(input.Body))
		if e != nil {
			var dbErr *mysql.MySQLError
			if errors.As(e, &dbErr) && dbErr.Number == 1062 {
				return claimError(409, "REVIEW_EXISTS", "You have already reviewed this order.")
			}
		}
		return e
	})
	if e != nil {
		return model.Review{}, e
	}
	v, e := s.repo().Review(ctx, s.Market.Repo.DB, claim)
	if e != nil {
		return v, marketInternal
	}
	return v, nil
}
func (s Moderation) Warn(ctx context.Context, admin, target uint64, input model.ModerationInput) error {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" || len([]rune(reason)) > 500 {
		return invalid("Provide a warning reason of up to 500 characters.")
	}
	if admin == target {
		return marketForbidden
	}
	return s.Market.transaction(ctx, func(tx *sql.Tx) error {
		if e := s.Market.actor(ctx, tx, admin, model.Admin); e != nil {
			return e
		}
		var role, status string
		if e := tx.QueryRowContext(ctx, `SELECT role,status FROM users WHERE id=? FOR UPDATE`, target).Scan(&role, &status); e != nil {
			return e
		}
		if role != "consumer" && role != "seller" {
			return marketForbidden
		}
		if e := s.relatedReport(ctx, tx, input.ReportID); e != nil {
			return e
		}
		request := authn.Random()
		if e := s.repo().Audit(ctx, tx, admin, "user_warning", "user", target, map[string]string{"status": status}, map[string]any{"status": status, "reason": reason, "report_id": input.ReportID}, request); e != nil {
			return e
		}
		return s.Market.notify(ctx, tx, target, fmt.Sprintf("moderation:warning:%d:%s", target, request), "A message from LastBite moderation", "An Admin issued an account warning. Sign in to LastBite and open Account updates to read it privately. A warning does not automatically suspend your account.", "moderation_warning")
	})
}
func (s Moderation) Users(ctx context.Context, admin uint64, role, status string, page, limit int, filters ...string) ([]model.ManagedUser, int64, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return nil, 0, e
	}
	if (role != "" && role != "consumer" && role != "seller") || (status != "" && status != "active" && status != "suspended") || page < 1 || page > 10000 || limit < 1 || limit > 50 {
		return nil, 0, invalid("Invalid account filters or pagination.")
	}
	q, verification := "", ""
	if len(filters) > 0 {
		q = strings.TrimSpace(filters[0])
	}
	if len(filters) > 1 {
		verification = filters[1]
	}
	if len([]rune(q)) > 120 || (verification != "" && verification != "verified" && verification != "unverified") {
		return nil, 0, invalid("Invalid account search or verification filter.")
	}
	return s.repo().Users(ctx, role, status, page, limit, q, verification)
}

func (s Moderation) requireAdmin(ctx context.Context, admin uint64) error {
	var id uint64
	if e := s.Market.Repo.DB.QueryRowContext(ctx, `SELECT id FROM users WHERE id=? AND role='admin' AND status='active' AND email_verified_at IS NOT NULL`, admin).Scan(&id); e != nil {
		return marketForbidden
	}
	return nil
}
func (s Moderation) Reports(ctx context.Context, admin uint64, status, target string, page, limit int, filters ...string) ([]model.Report, int64, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return nil, 0, e
	}
	q := ""
	if len(filters) > 0 {
		q = strings.TrimSpace(filters[0])
	}
	if len([]rune(q)) > 120 {
		return nil, 0, invalid("Search must be at most 120 characters.")
	}
	return s.repo().Reports(ctx, status, target, page, limit, q)
}
func (s Moderation) Report(ctx context.Context, admin, id uint64) (model.Report, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return model.Report{}, e
	}
	v, e := s.repo().Report(ctx, id)
	if errors.Is(e, sql.ErrNoRows) {
		return v, marketMissing
	}
	if e != nil {
		return v, marketInternal
	}
	return v, nil
}
func (s Moderation) History(ctx context.Context, admin uint64, entity string, id uint64, page, limit int) ([]model.ModerationAudit, int64, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return nil, 0, e
	}
	return s.repo().History(ctx, entity, id, page, limit)
}
func (s Moderation) InspectPost(ctx context.Context, admin, id uint64) (model.Post, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return model.Post{}, e
	}
	p, e := s.Market.Repo.Post(ctx, s.Market.Repo.DB, id, false)
	if errors.Is(e, sql.ErrNoRows) {
		return p, marketMissing
	}
	if e != nil {
		return p, marketInternal
	}
	images, e := s.Market.Repo.Images(ctx, s.Market.Repo.DB, []uint64{id})
	if e != nil {
		return p, marketInternal
	}
	p.Images = images[id]
	if p.Images == nil {
		p.Images = []model.FoodImage{}
	}
	s.Market.warnings(&p)
	return p, nil
}

func (s Moderation) Reactivate(ctx context.Context, admin, target uint64, input model.ModerationInput) error {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" || len([]rune(reason)) > 500 {
		return invalid("Provide a reactivation reason of up to 500 characters.")
	}
	if admin == target {
		return marketForbidden
	}
	return s.Market.transaction(ctx, func(tx *sql.Tx) error {
		if e := s.Market.actor(ctx, tx, admin, model.Admin); e != nil {
			return e
		}
		var role, status string
		if e := tx.QueryRowContext(ctx, `SELECT role,status FROM users WHERE id=? FOR UPDATE`, target).Scan(&role, &status); e != nil {
			return e
		}
		if role != "consumer" && role != "seller" {
			return marketForbidden
		}
		if status == "active" {
			return nil
		}
		if status != "suspended" {
			return claimError(409, "ACCOUNT_STATE_CONFLICT", "This account cannot be reactivated.")
		}
		if _, e := tx.ExecContext(ctx, `UPDATE users SET status='active' WHERE id=? AND status='suspended'`, target); e != nil {
			return e
		}
		if _, e := tx.ExecContext(ctx, `UPDATE user_suspensions SET lifted_at=GREATEST(UTC_TIMESTAMP(3),starts_at) WHERE user_id=? AND lifted_at IS NULL`, target); e != nil {
			return e
		}
		request := authn.Random()
		if e := s.repo().Audit(ctx, tx, admin, "user_reactivated", "user", target, map[string]string{"status": status}, map[string]any{"status": "active", "reason": reason}, request); e != nil {
			return e
		}
		return s.Market.notify(ctx, tx, target, fmt.Sprintf("moderation:reactivated:%d:%s", target, request), "Your LastBite account was reactivated", "An Admin reactivated your account. Email verification and separate Seller approval requirements still apply.", "moderation_reactivated")
	})
}

func (s Moderation) User(ctx context.Context, admin, id uint64) (model.ManagedUser, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return model.ManagedUser{}, e
	}
	u, e := s.repo().User(ctx, id)
	if errors.Is(e, sql.ErrNoRows) {
		return u, marketMissing
	}
	if e != nil {
		return u, marketInternal
	}
	return u, nil
}

func (s Moderation) Notices(ctx context.Context, user uint64, page, limit int) ([]map[string]any, int64, error) {
	return s.repo().Notices(ctx, user, page, limit, s.Market.now().Add(-30*24*time.Hour))
}

func (s Moderation) Suspend(ctx context.Context, admin, target uint64, input model.ModerationInput) error {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" || len([]rune(reason)) > 500 {
		return invalid("Provide a suspension reason of up to 500 characters.")
	}
	if admin == target {
		return marketForbidden
	}
	var targetRole string
	if e := s.Market.Repo.DB.QueryRowContext(ctx, `SELECT role FROM users WHERE id=?`, target).Scan(&targetRole); e != nil {
		return marketMissing
	}
	return s.Market.transaction(ctx, func(tx *sql.Tx) error {
		if e := s.Market.actor(ctx, tx, admin, model.Admin); e != nil {
			return e
		}
		if targetRole != "consumer" && targetRole != "seller" {
			return marketForbidden
		}
		posts, claims, e := s.lockAccountImpact(ctx, tx, target, targetRole)
		if e != nil {
			return e
		}
		var role, status string
		if e := tx.QueryRowContext(ctx, `SELECT role,status FROM users WHERE id=? FOR UPDATE`, target).Scan(&role, &status); e != nil {
			return e
		}
		if role != "consumer" && role != "seller" {
			return marketForbidden
		}
		if status == "suspended" {
			return nil
		}
		if e := s.relatedReport(ctx, tx, input.ReportID); e != nil {
			return e
		}
		if _, e = tx.ExecContext(ctx, `UPDATE users SET status='suspended' WHERE id=? AND status='active'`, target); e != nil {
			return e
		}
		if _, e = tx.ExecContext(ctx, `INSERT INTO user_suspensions(user_id,reason_code,reason_text,created_by_admin_id) VALUES(?,'manual_admin',?,?)`, target, reason, admin); e != nil {
			return e
		}
		if _, e = tx.ExecContext(ctx, `UPDATE refresh_tokens SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE user_id=?`, target); e != nil {
			return e
		}
		request := authn.Random()
		for _, p := range posts {
			if role == "seller" && (p.Status == "live" || p.Status == "sold_out") {
				before := *p
				p.Status = "hidden"
				p.Version++
				if e := s.Market.Repo.WritePost(ctx, tx, *p, before.Version); e != nil {
					return e
				}
				if e := s.Market.Repo.Audit(ctx, tx, *p, &admin, []model.AuditChange{change("status", before.Status, p.Status, 1)}); e != nil {
					return e
				}
				if e := s.repo().Audit(ctx, tx, admin, "post_hidden", "post", p.ID, map[string]string{"status": before.Status}, map[string]any{"status": "hidden", "reason": reason, "source": "seller_suspension"}, request); e != nil {
					return e
				}
			}
			for i := range claims {
				c := &claims[i]
				if c.PostID != p.ID {
					continue
				}
				var eligible bool
				if e := tx.QueryRowContext(ctx, `SELECT u.status='active' AND u.email_verified_at IS NOT NULL AND sp.verification_status='approved' FROM users u JOIN seller_profiles sp ON sp.user_id=u.id WHERE u.id=?`, p.SellerID).Scan(&eligible); e != nil {
					return e
				}
				if e := s.moderationCancel(ctx, tx, c, p, eligible, admin, input, request); e != nil {
					return e
				}
			}
		}
		if e = s.repo().Audit(ctx, tx, admin, "user_suspended", "user", target, map[string]string{"status": status}, map[string]any{"status": "suspended", "reason": reason, "report_id": input.ReportID}, request); e != nil {
			return e
		}
		return s.Market.notify(ctx, tx, target, fmt.Sprintf("moderation:suspended:%d:%s", target, request), "Your LastBite account was suspended", "An Admin suspended your LastBite account. Contact LastBite for account support. Reactivation requires an authorized Admin.", "moderation_suspended")
	})
}
func (s Moderation) HidePost(ctx context.Context, admin, id uint64, input model.ModerationInput) error {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" || len([]rune(reason)) > 500 {
		return invalid("Provide a moderation reason of up to 500 characters.")
	}
	var seller uint64
	if e := s.Market.Repo.DB.QueryRowContext(ctx, `SELECT seller_id FROM posts WHERE id=?`, id).Scan(&seller); e != nil {
		return marketMissing
	}
	return s.Market.withPost(ctx, seller, id, func(tx *sql.Tx, state *postTx) error {
		p := state.Post
		if p.Status == "hidden" {
			return nil
		}
		if e := s.relatedReport(ctx, tx, input.ReportID); e != nil {
			return e
		}
		request := authn.Random()
		before := p
		p.Status = "hidden"
		p.Version++
		if e := s.Market.Repo.WritePost(ctx, tx, p, before.Version); e != nil {
			return e
		}
		if e := s.Market.Repo.Audit(ctx, tx, p, &admin, []model.AuditChange{change("status", before.Status, p.Status, 1)}); e != nil {
			return e
		}
		for _, commitment := range state.Claims {
			if commitment.Status != "reserved" {
				continue
			}
			c, e := (repository.Claims{}).Get(ctx, tx, commitment.ID)
			if e != nil {
				return e
			}
			if e = s.moderationCancel(ctx, tx, &c, &p, false, admin, input, request); e != nil {
				return e
			}
		}
		if e := s.Market.notify(ctx, tx, seller, fmt.Sprintf("moderation:post:%d:hidden", id), "Food post hidden", "An Admin has hidden your food post. Affected active reservations have been cancelled. Historical records are preserved.", "moderation_post_hidden"); e != nil {
			return e
		}
		return s.repo().Audit(ctx, tx, admin, "post_hidden", "post", id, map[string]string{"status": before.Status}, map[string]any{"status": "hidden", "reason": reason, "report_id": input.ReportID}, request)
	}, admin)
}

func (s Moderation) BeginReportReview(ctx context.Context, admin, id uint64) error {
	return s.Market.transaction(ctx, func(tx *sql.Tx) error {
		if e := s.Market.actor(ctx, tx, admin, model.Admin); e != nil {
			return e
		}
		var status string
		if e := tx.QueryRowContext(ctx, `SELECT status FROM reports WHERE id=? FOR UPDATE`, id).Scan(&status); e != nil {
			return e
		}
		if status == "in_review" {
			return nil
		}
		if status != "open" {
			return claimError(409, "REPORT_STATE_CONFLICT", "Only an open report can enter review.")
		}
		if _, e := tx.ExecContext(ctx, `UPDATE reports SET status='in_review' WHERE id=? AND status='open'`, id); e != nil {
			return e
		}
		return s.repo().Audit(ctx, tx, admin, "report_review_started", "report", id, map[string]string{"status": status}, map[string]string{"status": "in_review"}, authn.Random())
	})
}
func (s Moderation) ResolveReport(ctx context.Context, admin, id uint64, status, reason string) error {
	reason = strings.TrimSpace(reason)
	if (status != "resolved" && status != "dismissed") || reason == "" || len([]rune(reason)) > 500 {
		return invalid("Choose Resolved or Dismissed and provide resolution notes of up to 500 characters.")
	}
	return s.Market.transaction(ctx, func(tx *sql.Tx) error {
		if e := s.Market.actor(ctx, tx, admin, model.Admin); e != nil {
			return e
		}
		var old string
		if e := tx.QueryRowContext(ctx, `SELECT status FROM reports WHERE id=? FOR UPDATE`, id).Scan(&old); e != nil {
			return e
		}
		if old != "in_review" {
			return claimError(409, "REPORT_STATE_CONFLICT", "Only a report currently in review can be resolved. Refresh its status.")
		}
		if _, e := tx.ExecContext(ctx, `UPDATE reports SET status=?,resolved_by=?,resolution_notes=?,resolved_at=UTC_TIMESTAMP(3) WHERE id=? AND status='in_review'`, status, admin, reason, id); e != nil {
			return e
		}
		var reporter uint64
		if e := tx.QueryRowContext(ctx, `SELECT reporter_user_id FROM reports WHERE id=?`, id).Scan(&reporter); e != nil {
			return e
		}
		if e := s.Market.notify(ctx, tx, reporter, fmt.Sprintf("report:reviewed:%d", id), "Your LastBite report was reviewed", "Your report has been reviewed. Thank you for helping keep LastBite safe.", "report_reviewed"); e != nil {
			return e
		}
		return s.repo().Audit(ctx, tx, admin, "report_resolved", "report", id, map[string]string{"status": old}, map[string]any{"status": status, "reason": reason}, authn.Random())
	})
}

func (s Moderation) relatedReport(ctx context.Context, tx *sql.Tx, id *uint64) error {
	if id == nil {
		return nil
	}
	if *id == 0 {
		return invalid("Invalid related report.")
	}
	var found uint64
	return tx.QueryRowContext(ctx, `SELECT id FROM reports WHERE id=? FOR UPDATE`, *id).Scan(&found)
}
