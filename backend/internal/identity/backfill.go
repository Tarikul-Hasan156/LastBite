package identity

import (
	"context"
	"database/sql"
	"errors"
)

var ErrBackfillConflict = errors.New("identity backfill stopped: resolve invalid or colliding identifiers first")

// Backfill requires a maintenance window with all other identity writers stopped.
// It preserves original display identifiers and reports counts, never private values.
func Backfill(ctx context.Context, db *sql.DB, apply bool) (int, error) {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return 0, errors.New("identity backfill transaction unavailable")
	}
	defer tx.Rollback()
	var version uint64
	var dirty bool
	if tx.QueryRowContext(ctx, `SELECT version,dirty FROM schema_migrations`).Scan(&version, &dirty) != nil || dirty || version < 8 {
		return 0, errors.New("identity migration must be clean and at least version 8")
	}
	rows, err := tx.QueryContext(ctx, `SELECT id,email,phone,identity_normalized_at FROM users ORDER BY id FOR UPDATE`)
	if err != nil {
		return 0, errors.New("identity backfill inspection failed")
	}
	type record struct {
		id           uint64
		email, phone string
	}
	var pending []record
	emails, phones := map[string]bool{}, map[string]bool{}
	for rows.Next() {
		var id uint64
		var e, p sql.NullString
		var normalized sql.NullTime
		if rows.Scan(&id, &e, &p, &normalized) != nil {
			rows.Close()
			return 0, errors.New("identity backfill scan failed")
		}
		ne, np, err := Contacts(e.String, p.String)
		if err != nil || (ne != "" && emails[ne]) || (np != "" && phones[np]) {
			rows.Close()
			return 0, ErrBackfillConflict
		}
		if ne != "" {
			emails[ne] = true
		}
		if np != "" {
			phones[np] = true
		}
		if !normalized.Valid {
			pending = append(pending, record{id, ne, np})
		}
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return 0, errors.New("identity backfill scan failed")
	}
	if !apply {
		return len(pending), nil
	}
	optional := func(s string) any {
		if s == "" {
			return nil
		}
		return s
	}
	for _, r := range pending {
		if _, err = tx.ExecContext(ctx, `UPDATE users SET email_normalized=?,phone_normalized=?,identity_normalized_at=UTC_TIMESTAMP(3) WHERE id=? AND identity_normalized_at IS NULL`, optional(r.email), optional(r.phone), r.id); err != nil {
			return 0, errors.New("identity backfill write failed; no identifiers changed")
		}
	}
	if tx.Commit() != nil {
		return 0, errors.New("identity backfill commit failed; inspect state before retry")
	}
	return len(pending), nil
}
