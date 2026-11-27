package repository

import (
	"context"
	"lastbite/internal/model"
)

func (r Moderation) AuditSearch(ctx context.Context, action, entity string, page int) ([]model.ModerationAudit, int64, error) {
	where := "1=1"
	args := []any{}
	if action != "" {
		where += " AND action=?"
		args = append(args, action)
	}
	if entity != "" {
		where += " AND entity_type=?"
		args = append(args, entity)
	}
	var total int64
	if e := r.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM admin_audit_logs WHERE `+where, args...).Scan(&total); e != nil {
		return nil, 0, e
	}
	args = append(args, 20, (page-1)*20)
	rows, e := r.DB.QueryContext(ctx, `SELECT id,admin_user_id,action,entity_type,entity_id,before_state,after_state,created_at FROM admin_audit_logs WHERE `+where+` ORDER BY id DESC LIMIT ? OFFSET ?`, args...)
	if e != nil {
		return nil, 0, e
	}
	defer rows.Close()
	out := []model.ModerationAudit{}
	for rows.Next() {
		var a model.ModerationAudit
		var before, after []byte
		if e = rows.Scan(&a.ID, &a.AdminID, &a.Action, &a.EntityType, &a.EntityID, &before, &after, &a.CreatedAt); e != nil {
			return nil, 0, e
		}
		a.Before = before
		a.After = after
		out = append(out, a)
	}
	return out, total, rows.Err()
}
