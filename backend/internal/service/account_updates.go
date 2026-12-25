package service

import (
	"context"
	"fmt"
	"time"
)

type AccountUpdate struct {
	ID       string    `json:"id"`
	Title    string    `json:"title"`
	Created  time.Time `json:"created_at"`
	Read     bool      `json:"read"`
	Category string    `json:"category"`
}

var notificationTitles = map[string]string{"seller_verification": "Your Seller verification status changed", "post_material_edit": "A reserved food post was updated", "post_cancelled": "A food post was cancelled", "claim_reserved": "A reservation was confirmed", "claim_cancelled": "A reservation was cancelled", "claim_status": "A reservation status changed", "claim_reminder": "Your pickup window is approaching", "moderation_warning": "An account warning was issued", "moderation_reactivated": "Your account was reactivated", "moderation_suspended": "An account moderation decision was recorded", "report_submitted": "Your report was received", "report_reviewed": "Your report was reviewed", "moderation_cancelled": "A reservation was cancelled by moderation", "moderation_post_hidden": "A food post was hidden by moderation"}

func (a Authentication) notificationCutoff() time.Time {
	now := time.Now().UTC()
	if a.Clock != nil {
		now = a.Clock().UTC()
	}
	return now.Add(-30 * 24 * time.Hour)
}

const notificationWindowSQL = ` AND (created_at>=? OR EXISTS(SELECT 1 FROM users u WHERE u.id=notifications.user_id AND u.role='admin'))`
const safeNotificationSQL = `template_key IN ('seller_verification','post_material_edit','post_cancelled','claim_reserved','claim_cancelled','claim_status','claim_reminder','moderation_warning','moderation_reactivated','moderation_suspended','report_submitted','report_reviewed','moderation_cancelled','moderation_post_hidden')`

func notificationCategory(template string) string {
	switch template {
	case "claim_reserved", "claim_cancelled", "claim_status", "claim_reminder", "post_material_edit", "post_cancelled":
		return "reservations"
	case "seller_verification":
		return "account"
	default:
		return "moderation"
	}
}
func (a Authentication) AccountUpdates(ctx context.Context, user uint64, page int, categories ...string) ([]AccountUpdate, int, error) {
	cutoff := a.notificationCutoff()
	var unread int
	e := a.DBUsers.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM notifications WHERE user_id=? AND read_at IS NULL AND `+safeNotificationSQL+notificationWindowSQL, user, cutoff).Scan(&unread)
	if e != nil {
		return nil, 0, e
	}
	filter := ""
	if len(categories) > 0 && categories[0] != "" {
		switch categories[0] {
		case "reservations":
			filter = " AND template_key IN ('claim_reserved','claim_cancelled','claim_status','claim_reminder','post_material_edit','post_cancelled')"
		case "account":
			filter = " AND template_key='seller_verification'"
		case "moderation":
			filter = " AND template_key IN ('moderation_warning','moderation_reactivated','moderation_suspended','report_submitted','report_reviewed','moderation_cancelled','moderation_post_hidden')"
		default:
			return nil, 0, fmt.Errorf("invalid category")
		}
	}
	rows, e := a.DBUsers.DB.QueryContext(ctx, `SELECT id,template_key,created_at,read_at IS NOT NULL FROM notifications WHERE user_id=? AND `+safeNotificationSQL+notificationWindowSQL+filter+` ORDER BY created_at DESC,id DESC LIMIT 20 OFFSET ?`, user, cutoff, (page-1)*20)
	if e != nil {
		return nil, 0, e
	}
	defer rows.Close()
	out := []AccountUpdate{}
	for rows.Next() {
		var id uint64
		var template string
		var n AccountUpdate
		if e = rows.Scan(&id, &template, &n.Created, &n.Read); e != nil {
			return nil, 0, e
		}
		n.ID = fmt.Sprint(id)
		n.Title = notificationTitles[template]
		n.Category = notificationCategory(template)
		out = append(out, n)
	}
	return out, unread, rows.Err()
}
func (a Authentication) ReadUpdate(ctx context.Context, user, id uint64) error {
	cutoff := a.notificationCutoff()
	r, e := a.DBUsers.DB.ExecContext(ctx, `UPDATE notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP(3)) WHERE id=? AND user_id=? AND `+safeNotificationSQL+notificationWindowSQL, id, user, cutoff)
	if e != nil {
		return e
	}
	n, e := r.RowsAffected()
	if e != nil {
		return fmt.Errorf("notification unavailable")
	}
	if n == 0 {
		var exists bool
		if a.DBUsers.DB.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM notifications WHERE id=? AND user_id=? AND `+safeNotificationSQL+notificationWindowSQL+`)`, id, user, cutoff).Scan(&exists) != nil || !exists {
			return fmt.Errorf("notification unavailable")
		}
	}
	return nil
}

func (a Authentication) ReadAllUpdates(ctx context.Context, user uint64) error {
	_, e := a.DBUsers.DB.ExecContext(ctx, `UPDATE notifications SET read_at=UTC_TIMESTAMP(3) WHERE user_id=? AND read_at IS NULL AND `+safeNotificationSQL+notificationWindowSQL, user, a.notificationCutoff())
	return e
}
