package service

import (
	"context"
	"database/sql"
	"fmt"
	"lastbite/internal/model"
	"time"
)

func (s Claims) effectiveSQL(field string) string {
	if s.Config.WindowPolicy == "snapshot" {
		return `CAST(REPLACE(REPLACE(JSON_UNQUOTE(JSON_EXTRACT(c.post_snapshot,'$.` + field + `')),'T',' '),'Z','') AS DATETIME(3))`
	}
	return "p." + field
}
func (s Claims) NoShows(ctx context.Context, limit int) (int, error) {
	if e := s.ready(); e != nil {
		return 0, e
	}
	if limit < 1 || limit > 1000 {
		return 0, invalid("Invalid job batch size.")
	}
	rows, e := s.Market.Repo.DB.QueryContext(ctx, `SELECT c.id FROM claims c JOIN posts p ON p.id=c.post_id WHERE c.status='reserved' AND `+s.effectiveSQL("pickup_end")+`<=? ORDER BY c.id LIMIT ?`, s.Market.now(), limit)
	if e != nil {
		return 0, e
	}
	ids := []uint64{}
	for rows.Next() {
		var id uint64
		if e = rows.Scan(&id); e != nil {
			rows.Close()
			return 0, e
		}
		ids = append(ids, id)
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return 0, e
	}
	count := 0
	for _, id := range ids {
		processed := false
		e = s.locked(ctx, id, 0, "system", func(tx *sql.Tx, c *model.ClaimRecord, p *model.Post, _ model.SellerProfile) error {
			processed = false
			if c.Status != "reserved" || c.PickupEnd == nil || c.PickupEnd.After(s.Market.now()) {
				return nil
			}
			if e := s.restore(ctx, tx, c, p, false, "no_show", nil); e != nil {
				return e
			}
			if e := s.Market.notify(ctx, tx, c.ConsumerID, fmt.Sprintf("claim:%d:no_show:consumer", id), "Pickup window ended", "Your LastBite reservation was marked Missed Pickup after its pickup window ended. This does not automatically suspend your account.", "claim_status"); e != nil {
				return e
			}
			if e := s.Market.notify(ctx, tx, c.SellerID, fmt.Sprintf("claim:%d:no_show:seller", id), "A reservation missed pickup", "A reserved order was marked Missed Pickup. No food handover was recorded.", "claim_status"); e != nil {
				return e
			}
			processed = true
			return nil
		})
		if e != nil {
			return count, e
		}
		if processed {
			count++
		}
	}
	return count, nil
}
func (s Claims) Reminders(ctx context.Context, limit int) (int, error) {
	if e := s.ready(); e != nil {
		return 0, e
	}
	if limit < 1 || limit > 1000 {
		return 0, invalid("Invalid job batch size.")
	}
	start := s.effectiveSQL("pickup_start")
	end := s.effectiveSQL("pickup_end")
	rows, e := s.Market.Repo.DB.QueryContext(ctx, `SELECT c.id FROM claims c JOIN posts p ON p.id=c.post_id WHERE c.status='reserved' AND `+start+`>? AND `+start+`<=?+INTERVAL 1 HOUR AND `+end+`>? AND c.reserved_at<=`+start+`-INTERVAL 1 HOUR AND NOT EXISTS(SELECT 1 FROM claim_events e WHERE e.claim_id=c.id AND e.event_type=CONCAT('reminder:',DATE_FORMAT(`+start+`,'%Y%m%d%H%i%s.%f'))) ORDER BY c.id LIMIT ?`, s.Market.now(), s.Market.now(), s.Market.now(), limit)
	if e != nil {
		return 0, e
	}
	ids := []uint64{}
	for rows.Next() {
		var id uint64
		if e = rows.Scan(&id); e != nil {
			rows.Close()
			return 0, e
		}
		ids = append(ids, id)
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return 0, e
	}
	count := 0
	for _, id := range ids {
		processed := false
		e = s.locked(ctx, id, 0, "system", func(tx *sql.Tx, c *model.ClaimRecord, _ *model.Post, _ model.SellerProfile) error {
			processed = false
			now := s.Market.now()
			if c.Status != "reserved" || c.PickupStart == nil || !c.PickupStart.After(now) || c.PickupStart.After(now.Add(time.Hour)) || c.ReservedAt.After(c.PickupStart.Add(-time.Hour)) {
				return nil
			}
			eventKey := "reminder:" + c.PickupStart.UTC().Format("20060102150405.000000")
			var existing int
			if e := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM claim_events WHERE claim_id=? AND event_type=?`, id, eventKey).Scan(&existing); e != nil {
				return e
			}
			if existing > 0 {
				return nil
			}
			if e := s.repo().Event(ctx, tx, id, eventKey, nil, "reserved", "reserved"); e != nil {
				return e
			}
			if e := s.Market.notify(ctx, tx, c.ConsumerID, fmt.Sprintf("claim:%d:%s", id, eventKey), "Your LastBite pickup starts soon", "Your pickup window starts in about one hour. Open your Pickup Ticket in LastBite for the current pickup time and location.", "claim_reminder"); e != nil {
				return e
			}
			processed = true
			return nil
		})
		if e != nil {
			return count, e
		}
		if processed {
			count++
		}
	}
	return count, nil
}
