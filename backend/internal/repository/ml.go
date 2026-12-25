package repository

import (
	"context"
	"database/sql"
)

type MLReport struct {
	Produce    string   `json:"produce"`
	ID         uint64   `json:"id,string"`
	PostID     uint64   `json:"post_id,string"`
	ImageID    uint64   `json:"image_id,string"`
	Generation uint64   `json:"generation"`
	ModelID    string   `json:"model_id"`
	Status     string   `json:"status"`
	Current    bool     `json:"current"`
	PRotten    *float64 `json:"p_rotten"`
	Confidence *float64 `json:"confidence"`
	Label      *string  `json:"label"`
	Notice     *string  `json:"notice"`
	Failure    *string  `json:"failure_code"`
	Attempts   int      `json:"attempts"`
}
type MLReports struct{ DB *sql.DB }

func (r MLReports) List(ctx context.Context, post uint64) ([]MLReport, error) {
	rows, e := r.DB.QueryContext(ctx, `SELECT produce,id,post_id,image_id,generation,model_version,status,is_current,p_rotten,raw_confidence,label,notice,failure_code,attempts FROM ml_reports WHERE post_id=? AND generation IS NOT NULL ORDER BY id DESC LIMIT 20`, post)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []MLReport{}
	for rows.Next() {
		var v MLReport
		if e = rows.Scan(&v.Produce, &v.ID, &v.PostID, &v.ImageID, &v.Generation, &v.ModelID, &v.Status, &v.Current, &v.PRotten, &v.Confidence, &v.Label, &v.Notice, &v.Failure, &v.Attempts); e != nil {
			return nil, e
		}
		out = append(out, v)
	}
	return out, rows.Err()
}
func (r MLReports) Due(ctx context.Context) ([]uint64, error) {
	rows, e := r.DB.QueryContext(ctx, `SELECT id FROM ml_reports WHERE generation IS NOT NULL AND status='pending' AND is_current=1 AND next_attempt_at<=UTC_TIMESTAMP(3) AND (lease_until IS NULL OR lease_until<UTC_TIMESTAMP(3)) ORDER BY id LIMIT 50`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []uint64{}
	for rows.Next() {
		var id uint64
		if e = rows.Scan(&id); e != nil {
			return nil, e
		}
		out = append(out, id)
	}
	return out, rows.Err()
}
