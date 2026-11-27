package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"lastbite/internal/model"
	"strconv"
	"time"
)

// Every branch is an explicit metadata projection. Never select notification
// payloads/recipients, claim credentials, user contacts or KYC storage keys.
const historyUnion = `
SELECT CONCAT('claim:',e.id) id,'reservations' category,e.created_at occurred_at,e.event_type event_type,
 COALESCE(e.actor_id,0) actor_id,'claim' target_type,e.claim_id target_id,e.new_status status,
 CONCAT('Reservation #',e.claim_id,': ',e.event_type) summary,
 JSON_OBJECT('quantity',c.quantity,'unit_price',c.unit_price_snapshot,'total_price',c.total_price,'consumer_id',CAST(c.consumer_id AS CHAR),'seller_id',CAST(p.seller_id AS CHAR),'post_id',CAST(c.post_id AS CHAR),'previous_status',e.old_status) details
 FROM claim_events e JOIN claims c ON c.id=e.claim_id JOIN posts p ON p.id=c.post_id
UNION ALL
SELECT CONCAT('reservation:',c.id),'reservations',c.reserved_at,'reservation_record',0,'claim',c.id,c.status,
 CONCAT('Reservation #',c.id,': stored reservation record'),JSON_OBJECT('quantity',c.quantity,'unit_price',c.unit_price_snapshot,'total_price',c.total_price,'collected_at',DATE_FORMAT(c.collected_at,'%Y-%m-%dT%H:%i:%s.%fZ'),'cancelled_at',DATE_FORMAT(c.cancelled_at,'%Y-%m-%dT%H:%i:%s.%fZ'),'no_show_at',DATE_FORMAT(c.no_show_at,'%Y-%m-%dT%H:%i:%s.%fZ'),'expired_at',DATE_FORMAT(c.expired_at,'%Y-%m-%dT%H:%i:%s.%fZ'))
 FROM claims c WHERE NOT EXISTS(SELECT 1 FROM claim_events e WHERE e.claim_id=c.id)
UNION ALL
SELECT CONCAT('notification:',n.id),'notifications',n.created_at,n.template_key,0,'user',n.user_id,n.status,
 CONCAT('Notification: ',n.template_key),JSON_OBJECT('notification_id',CAST(n.id AS CHAR),'read',n.read_at IS NOT NULL,'read_at',DATE_FORMAT(n.read_at,'%Y-%m-%dT%H:%i:%s.%fZ'),'sent_at',DATE_FORMAT(n.sent_at,'%Y-%m-%dT%H:%i:%s.%fZ'))
 FROM notifications n
UNION ALL
SELECT CONCAT('edit:',e.id),'posts',e.created_at,'post_edit',COALESCE(e.edited_by,0),'post',e.post_id,'recorded',
 CONCAT('Post #',e.post_id,': ',e.field_name),
 JSON_OBJECT('field',e.field_name,'version',e.post_version_after,'actor_kind',e.actor_kind,'material',e.is_material,
 'before',CASE WHEN e.field_name IN ('title','description','unit_price','max_per_user','pickup_start','pickup_end','total_quantity','remaining_quantity','food_category','post_type','storage_type','ingredients','allergens','cooked_at','consume_within_hours','consume_by','status','created') THEN COALESCE(e.old_value_json,JSON_QUOTE(e.old_value)) ELSE NULL END,
 'after',CASE WHEN e.field_name IN ('title','description','unit_price','max_per_user','pickup_start','pickup_end','total_quantity','remaining_quantity','food_category','post_type','storage_type','ingredients','allergens','cooked_at','consume_within_hours','consume_by','status','created') THEN COALESCE(e.new_value_json,JSON_QUOTE(e.new_value)) ELSE NULL END)
 FROM post_edit_logs e
UNION ALL
SELECT CONCAT('report:',r.id),'reports',r.created_at,'report_created',0,'report',r.id,r.status,
 CONCAT('Report #',r.id,' submitted'),JSON_OBJECT('target_type',r.target_type,'target_id',CAST(COALESCE(r.target_post_id,r.target_user_id) AS CHAR),'reason',r.reason,'resolved_at',DATE_FORMAT(r.resolved_at,'%Y-%m-%dT%H:%i:%s.%fZ'))
 FROM reports r
UNION ALL
SELECT CONCAT('report-closure:',r.id),'reports',r.resolved_at,'report_closed',COALESCE(r.resolved_by,0),'report',r.id,r.status,
 CONCAT('Report #',r.id,': ',r.status),JSON_OBJECT('resolved_at',DATE_FORMAT(r.resolved_at,'%Y-%m-%dT%H:%i:%s.%fZ'))
 FROM reports r WHERE r.resolved_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM admin_audit_logs a WHERE a.entity_type='report' AND a.entity_id=r.id AND a.action='report_resolved')
UNION ALL
SELECT CONCAT('review:',r.id),'reviews',r.created_at,'review_created',r.consumer_user_id,'review',r.id,r.status,
 CONCAT('Review #',r.id,' recorded'),JSON_OBJECT('rating',r.rating,'seller_id',CAST(r.seller_user_id AS CHAR),'claim_id',CAST(r.claim_id AS CHAR)) FROM reviews r
UNION ALL
SELECT CONCAT('kyc:',d.id),'kyc',d.submitted_at,'kyc_submitted',d.seller_user_id,'seller',d.seller_user_id,
 IF(d.archived_at IS NULL,'submitted','archived'),CONCAT('Seller #',d.seller_user_id,': verification submitted'),JSON_OBJECT('document_type',d.document_type,'archived_at',DATE_FORMAT(d.archived_at,'%Y-%m-%dT%H:%i:%s.%fZ')) FROM seller_verification_documents d
UNION ALL
SELECT CONCAT('audit:',a.id),CASE WHEN a.entity_type='user' AND a.action IN ('user_warning','user_suspended','user_reactivated') THEN 'account' WHEN a.entity_type='seller' THEN 'kyc' WHEN a.entity_type='report' THEN 'reports' WHEN a.entity_type='review' THEN 'reviews' WHEN a.entity_type='post' THEN 'posts' WHEN a.entity_type='claim' THEN 'reservations' ELSE 'audit' END,
 a.created_at,a.action,a.admin_user_id,a.entity_type,a.entity_id,'recorded',
 CONCAT(REPLACE(a.action,'_',' '),' · ',a.entity_type,' #',a.entity_id),
 JSON_OBJECT('reason',JSON_UNQUOTE(JSON_EXTRACT(a.after_state,'$.reason')),'previous_status',JSON_UNQUOTE(JSON_EXTRACT(a.before_state,'$.status')),'status',JSON_UNQUOTE(JSON_EXTRACT(a.after_state,'$.status')))
 FROM admin_audit_logs a`

type HistoryFilter struct {
	Category, Search, Status, Role, ID, Action string
	TargetType, TargetID                       string
	From, To                                   *time.Time
	Page                                       int
}
type HistoryEntry struct {
	Reference  string          `json:"reference"`
	ID         string          `json:"id"`
	Category   string          `json:"category"`
	OccurredAt time.Time       `json:"occurred_at"`
	EventType  string          `json:"event_type"`
	ActorID    string          `json:"actor_id"`
	ActorRole  string          `json:"actor_role"`
	TargetType string          `json:"target_type"`
	TargetID   string          `json:"target_id"`
	Status     string          `json:"status"`
	Summary    string          `json:"summary"`
	Details    json.RawMessage `json:"details"`
}
type HistoryPage struct {
	Items      []HistoryEntry   `json:"items"`
	Total      int64            `json:"total"`
	Page       int              `json:"page"`
	Limit      int              `json:"limit"`
	Categories map[string]int64 `json:"categories"`
}

func (r Moderation) HistoryCenter(ctx context.Context, f HistoryFilter) (HistoryPage, error) {
	out := HistoryPage{Items: []HistoryEntry{}, Page: f.Page, Limit: 20, Categories: map[string]int64{}}
	tx, e := r.DB.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
	if e != nil {
		return out, e
	}
	defer tx.Rollback()
	// All categories share one combined ordered result set and one WHERE clause.
	from := ` FROM (` + historyUnion + `) h LEFT JOIN users u ON u.id=h.actor_id WHERE 1=1`
	args := []any{}
	if f.TargetType != "" {
		from += ` AND h.target_type=? AND h.target_id=?`
		args = append(args, f.TargetType, f.TargetID)
	}
	if f.From != nil {
		from += ` AND h.occurred_at>=?`
		args = append(args, *f.From)
	}
	if f.To != nil {
		from += ` AND h.occurred_at<?`
		args = append(args, *f.To)
	}
	if f.Search != "" {
		clause, values := historySearch(f.Search)
		from += clause
		args = append(args, values...)
	}
	if f.Status != "" {
		from += ` AND h.status=?`
		args = append(args, f.Status)
	}
	if f.Role != "" {
		from += ` AND u.role=?`
		args = append(args, f.Role)
	}
	if f.Action != "" {
		from += ` AND h.event_type=?`
		args = append(args, f.Action)
	}
	if f.ID != "" {
		from += ` AND h.id=?`
		args = append(args, f.ID)
	}
	rows, e := tx.QueryContext(ctx, `SELECT h.category,COUNT(*)`+from+` GROUP BY h.category`, args...)
	if e != nil {
		return out, e
	}
	for rows.Next() {
		var category string
		var n int64
		if e = rows.Scan(&category, &n); e != nil {
			rows.Close()
			return out, e
		}
		out.Categories[category] = n
		out.Total += n
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return out, e
	}
	if f.Category != "" {
		from += ` AND h.category=?`
		args = append(args, f.Category)
		out.Total = out.Categories[f.Category]
	}
	args = append(args, 20, (f.Page-1)*20)
	rows, e = tx.QueryContext(ctx, `SELECT h.id,h.category,h.occurred_at,h.event_type,CAST(h.actor_id AS CHAR),COALESCE(u.role,''),h.target_type,CAST(h.target_id AS CHAR),h.status,h.summary,h.details`+from+` ORDER BY h.occurred_at DESC,h.id DESC LIMIT ? OFFSET ?`, args...)
	if e != nil {
		return out, e
	}
	defer rows.Close()
	for rows.Next() {
		var v HistoryEntry
		if e = rows.Scan(&v.ID, &v.Category, &v.OccurredAt, &v.EventType, &v.ActorID, &v.ActorRole, &v.TargetType, &v.TargetID, &v.Status, &v.Summary, &v.Details); e != nil {
			return out, e
		}
		id, _ := strconv.ParseUint(v.TargetID, 10, 64)
		v.Reference = model.RecordReference(map[string]string{"claim": "RES", "post": "FOOD", "report": "RPT", "user": "USR", "seller": "SHOP"}[v.TargetType], id)
		out.Items = append(out.Items, v)
	}
	if e = rows.Err(); e != nil {
		return out, e
	}
	rows.Close()
	return out, tx.Commit()
}
