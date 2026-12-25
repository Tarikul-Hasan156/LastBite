package service

import (
	"context"
	"database/sql"
	"time"
)

type PublicLocation struct {
	City string `json:"city"`
	Area string `json:"area"`
}

func (m Market) Locations(ctx context.Context) ([]PublicLocation, error) {
	rows, e := m.Repo.DB.QueryContext(ctx, `SELECT DISTINCT p.city,p.area FROM posts p JOIN users u ON u.id=p.seller_id JOIN seller_profiles s ON s.user_id=u.id WHERE p.deleted_at IS NULL AND p.status='live' AND p.remaining_quantity>0 AND p.pickup_end>UTC_TIMESTAMP(3) AND u.status='active' AND u.email_verified_at IS NOT NULL AND s.verification_status='approved' AND p.city IS NOT NULL AND p.city<>'' ORDER BY p.city,p.area LIMIT 1001`)
	if e != nil {
		return nil, marketInternal
	}
	defer rows.Close()
	out := []PublicLocation{}
	for rows.Next() {
		var p PublicLocation
		var area sql.NullString
		if e = rows.Scan(&p.City, &area); e != nil {
			return nil, marketInternal
		}
		p.Area = area.String
		out = append(out, p)
	}
	if rows.Err() != nil {
		return nil, marketInternal
	}
	if len(out) > 1000 {
		return nil, invalid("Too many locations; narrow marketplace scope before expanding location choices.")
	}
	return out, nil
}

type TodaySummary struct {
	Reserved  int64  `json:"reserved"`
	Collected int64  `json:"collected"`
	Cancelled int64  `json:"cancelled"`
	Missed    int64  `json:"missed"`
	Packets   int64  `json:"packets"`
	Date      string `json:"date"`
}

func (m Market) SellerToday(ctx context.Context, seller uint64) (TodaySummary, error) {
	now := m.now().In(time.FixedZone("Asia/Dhaka", 6*3600))
	start := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location()).UTC()
	end := start.Add(24 * time.Hour)
	out := TodaySummary{Date: now.Format("2006-01-02")}
	e := m.Repo.DB.QueryRowContext(ctx, `SELECT COALESCE(SUM(c.status='reserved'),0),COALESCE(SUM(c.status='collected'),0),COALESCE(SUM(c.status IN ('cancelled','cancelled_by_provider','cancelled_due_to_edit')),0),COALESCE(SUM(c.status='no_show'),0),COALESCE(SUM(CASE WHEN c.status='reserved' THEN c.quantity ELSE 0 END),0) FROM claims c JOIN posts p ON p.id=c.post_id WHERE p.seller_id=? AND p.pickup_start<? AND p.pickup_end>?`, seller, end, start).Scan(&out.Reserved, &out.Collected, &out.Cancelled, &out.Missed, &out.Packets)
	if e != nil {
		return out, marketInternal
	}
	return out, nil
}
