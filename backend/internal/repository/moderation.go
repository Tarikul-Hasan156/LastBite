package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"lastbite/internal/model"
	"strconv"
	"time"
)

type Moderation struct{ DB *sql.DB }

func (r Moderation) Review(ctx context.Context, q Queryer, claim uint64) (model.Review, error) {
	var v model.Review
	e := q.QueryRowContext(ctx, `SELECT id,claim_id,seller_user_id,rating,COALESCE(body,''),status,created_at FROM reviews WHERE claim_id=?`, claim).Scan(&v.ID, &v.ClaimID, &v.SellerID, &v.Rating, &v.Body, &v.Status, &v.CreatedAt)
	return v, e
}
func (r Moderation) Users(ctx context.Context, role, status string, page, limit int, filters ...string) ([]model.ManagedUser, int64, error) {
	where := `u.role IN ('consumer','seller')`
	args := []any{}
	if role != "" {
		where += ` AND u.role=?`
		args = append(args, role)
	}
	if status != "" {
		where += ` AND u.status=?`
		args = append(args, status)
	}
	if len(filters) > 0 && filters[0] != "" {
		where += ` AND (LOCATE(?,u.name)>0 OR LOCATE(?,COALESCE(u.email_normalized,''))>0 OR CAST(u.id AS CHAR)=?)`
		args = append(args, filters[0], filters[0], filters[0])
	}
	if len(filters) > 1 && filters[1] != "" {
		if filters[1] == "verified" {
			where += ` AND u.email_verified_at IS NOT NULL`
		} else {
			where += ` AND u.email_verified_at IS NULL`
		}
	}
	joins := ` FROM users u LEFT JOIN seller_profiles s ON s.user_id=u.id WHERE ` + where
	var total int64
	if e := r.DB.QueryRowContext(ctx, `SELECT COUNT(*)`+joins, args...).Scan(&total); e != nil {
		return nil, 0, e
	}
	args = append(args, limit, (page-1)*limit)
	rows, e := r.DB.QueryContext(ctx, `SELECT u.id,u.name,COALESCE(u.email_normalized,''),u.role,u.status,u.email_verified_at IS NOT NULL,s.verification_status,u.created_at`+joins+` ORDER BY u.created_at DESC,u.id DESC LIMIT ? OFFSET ?`, args...)
	if e != nil {
		return nil, 0, e
	}
	defer rows.Close()
	items := []model.ManagedUser{}
	for rows.Next() {
		var u model.ManagedUser
		if e = rows.Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Status, &u.EmailVerified, &u.SellerVerification, &u.CreatedAt); e != nil {
			return nil, 0, e
		}
		items = append(items, u)
	}
	return items, total, rows.Err()
}
func (r Moderation) Audit(ctx context.Context, tx *sql.Tx, admin uint64, action, entity string, id uint64, before, after any, request string) error {
	b, e := json.Marshal(before)
	if e != nil {
		return e
	}
	a, e := json.Marshal(after)
	if e != nil {
		return e
	}
	_, e = tx.ExecContext(ctx, `INSERT INTO admin_audit_logs(admin_user_id,action,entity_type,entity_id,before_state,after_state,request_id) VALUES(?,?,?,?,?,?,?)`, admin, action, entity, id, b, a, request)
	return e
}

const reportColumns = `id,reporter_user_id,target_type,target_post_id,target_user_id,reason,COALESCE(description,''),status,resolved_by,COALESCE(resolution_notes,''),resolved_at,created_at`

func scanReport(row scanner) (model.Report, error) {
	var r model.Report
	e := row.Scan(&r.ID, &r.ReporterID, &r.TargetType, &r.PostID, &r.UserID, &r.Reason, &r.Description, &r.Status, &r.ResolvedBy, &r.Resolution, &r.ResolvedAt, &r.CreatedAt)
	r.Reference = model.RecordReference("RPT", r.ID)
	return r, e
}
func (r Moderation) Report(ctx context.Context, id uint64) (model.Report, error) {
	return scanReport(r.DB.QueryRowContext(ctx, `SELECT `+reportColumns+` FROM reports WHERE id=?`, id))
}
func (r Moderation) Reports(ctx context.Context, status, target string, page, limit int, filters ...string) ([]model.Report, int64, error) {
	where := "1=1"
	args := []any{}
	if status != "" {
		where += ` AND status=?`
		args = append(args, status)
	}
	if target != "" {
		where += ` AND target_type=?`
		args = append(args, target)
	}
	if len(filters) > 0 && filters[0] != "" {
		where += ` AND (LOCATE(?,reason)>0 OR LOCATE(?,COALESCE(description,''))>0 OR CAST(id AS CHAR)=?)`
		args = append(args, filters[0], filters[0], filters[0])
	}
	var total int64
	if e := r.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM reports WHERE `+where, args...).Scan(&total); e != nil {
		return nil, 0, e
	}
	args = append(args, limit, (page-1)*limit)
	rows, e := r.DB.QueryContext(ctx, `SELECT `+reportColumns+` FROM reports WHERE `+where+` ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`, args...)
	if e != nil {
		return nil, 0, e
	}
	defer rows.Close()
	items := []model.Report{}
	for rows.Next() {
		v, e := scanReport(rows)
		if e != nil {
			return nil, 0, e
		}
		items = append(items, v)
	}
	return items, total, rows.Err()
}
func (r Moderation) History(ctx context.Context, entity string, id uint64, page, limit int) ([]model.ModerationAudit, int64, error) {
	var total int64
	if e := r.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM admin_audit_logs WHERE entity_type=? AND entity_id=?`, entity, id).Scan(&total); e != nil {
		return nil, 0, e
	}
	rows, e := r.DB.QueryContext(ctx, `SELECT id,admin_user_id,action,entity_type,entity_id,before_state,after_state,created_at FROM admin_audit_logs WHERE entity_type=? AND entity_id=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`, entity, id, limit, (page-1)*limit)
	if e != nil {
		return nil, 0, e
	}
	defer rows.Close()
	items := []model.ModerationAudit{}
	for rows.Next() {
		var a model.ModerationAudit
		var before, after []byte
		if e = rows.Scan(&a.ID, &a.AdminID, &a.Action, &a.EntityType, &a.EntityID, &before, &after, &a.CreatedAt); e != nil {
			return nil, 0, e
		}
		a.Before = before
		a.After = after
		items = append(items, a)
	}
	return items, total, rows.Err()
}

func (r Moderation) User(ctx context.Context, id uint64) (model.ManagedUser, error) {
	var u model.ManagedUser
	e := r.DB.QueryRowContext(ctx, `SELECT u.id,u.name,COALESCE(u.email_normalized,''),u.role,u.status,u.email_verified_at IS NOT NULL,s.verification_status,u.created_at FROM users u LEFT JOIN seller_profiles s ON s.user_id=u.id WHERE u.id=? AND u.role IN ('consumer','seller')`, id).Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Status, &u.EmailVerified, &u.SellerVerification, &u.CreatedAt)
	return u, e
}

func (r Moderation) Notices(ctx context.Context, user uint64, page, limit int, cutoff ...time.Time) ([]map[string]any, int64, error) {
	where := `entity_type='user' AND entity_id=? AND action IN ('user_warning','user_reactivated')`
	args := []any{user}
	if len(cutoff) > 0 {
		where += ` AND (created_at>=? OR EXISTS(SELECT 1 FROM users WHERE id=? AND role='admin'))`
		args = append(args, cutoff[0], user)
	}
	var total int64
	if e := r.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM admin_audit_logs WHERE `+where, args...).Scan(&total); e != nil {
		return nil, 0, e
	}
	rows, e := r.DB.QueryContext(ctx, `SELECT id,action,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(after_state,'$.reason')),''),created_at FROM admin_audit_logs WHERE `+where+` ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`, append(args, limit, (page-1)*limit)...)
	if e != nil {
		return nil, 0, e
	}
	defer rows.Close()
	items := []map[string]any{}
	for rows.Next() {
		var id uint64
		var action, reason string
		var at time.Time
		if e = rows.Scan(&id, &action, &reason, &at); e != nil {
			return nil, 0, e
		}
		items = append(items, map[string]any{"id": strconv.FormatUint(id, 10), "action": action, "reason": reason, "created_at": at})
	}
	return items, total, rows.Err()
}
