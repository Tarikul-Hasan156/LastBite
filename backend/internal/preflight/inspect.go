package preflight

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"lastbite/internal/identity"
)

type Report struct {
	ServerVersion            string   `json:"server_version"`
	SessionTimeZone          string   `json:"session_time_zone"`
	MigrationVersion         *uint64  `json:"migration_version"`
	MigrationDirty           *bool    `json:"migration_dirty"`
	UserRows                 int      `json:"user_rows"`
	InvalidContacts          int      `json:"invalid_contacts"`
	EmailCollisions          int      `json:"normalized_email_collisions"`
	PhoneCollisions          int      `json:"normalized_phone_collisions"`
	LegacyIdentityRows       int      `json:"legacy_identity_rows"`
	LegacySensitiveProfiles  int      `json:"legacy_sensitive_profiles"`
	Tables                   []string `json:"tables"`
	ReadyForIdentityBackfill bool     `json:"ready_for_identity_backfill"`
}

// Inspect uses a read-only transaction and never includes identifiers or credentials in its report.
func Inspect(ctx context.Context, db *sql.DB) (Report, error) {
	var report Report
	tx, err := db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return report, errors.New("preflight read-only transaction unavailable")
	}
	defer tx.Rollback()
	if err = tx.QueryRowContext(ctx, `SELECT VERSION(),@@session.time_zone`).Scan(&report.ServerVersion, &report.SessionTimeZone); err != nil {
		return report, errors.New("preflight server inspection failed")
	}
	rows, err := tx.QueryContext(ctx, `SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() ORDER BY table_name`)
	if err != nil {
		return report, errors.New("preflight table inspection failed")
	}
	tableSet := map[string]bool{}
	for rows.Next() {
		var name string
		if err = rows.Scan(&name); err != nil {
			rows.Close()
			return report, errors.New("preflight table scan failed")
		}
		report.Tables = append(report.Tables, name)
		tableSet[name] = true
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return report, errors.New("preflight table scan failed")
	}
	if tableSet["schema_migrations"] {
		var v uint64
		var d bool
		if tx.QueryRowContext(ctx, `SELECT version,dirty FROM schema_migrations`).Scan(&v, &d) != nil {
			return report, errors.New("migration version is missing or unreadable")
		}
		report.MigrationVersion = &v
		report.MigrationDirty = &d
	}
	if tableSet["users"] {
		rows, err = tx.QueryContext(ctx, `SELECT email,phone FROM users`)
		if err != nil {
			return report, errors.New("preflight identity inspection failed")
		}
		emails, phones := map[string]bool{}, map[string]bool{}
		for rows.Next() {
			var e, p sql.NullString
			if rows.Scan(&e, &p) != nil {
				rows.Close()
				return report, errors.New("preflight identity scan failed")
			}
			report.UserRows++
			ne, np, err := identity.Contacts(e.String, p.String)
			if err != nil || (e.Valid && strings.TrimSpace(e.String) == "") || (p.Valid && strings.TrimSpace(p.String) == "") {
				report.InvalidContacts++
				continue
			}
			if ne != "" {
				if emails[ne] {
					report.EmailCollisions++
				}
				emails[ne] = true
			}
			if np != "" {
				if phones[np] {
					report.PhoneCollisions++
				}
				phones[np] = true
			}
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return report, errors.New("preflight identity scan failed")
		}
		var canonicalColumns int
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='users' AND column_name='identity_normalized_at'`).Scan(&canonicalColumns) != nil {
			return report, errors.New("preflight metadata failed")
		}
		if canonicalColumns == 1 {
			if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM users WHERE identity_normalized_at IS NULL`).Scan(&report.LegacyIdentityRows) != nil {
				return report, errors.New("preflight identity count failed")
			}
		} else {
			report.LegacyIdentityRows = report.UserRows
		}
	}
	if tableSet["seller_profiles"] {
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM seller_profiles WHERE nid IS NOT NULL OR license_no IS NOT NULL`).Scan(&report.LegacySensitiveProfiles) != nil {
			return report, errors.New("preflight private data inspection failed")
		}
	}
	report.ReadyForIdentityBackfill = tableSet["users"] && report.MigrationVersion != nil && report.MigrationDirty != nil && !*report.MigrationDirty && report.InvalidContacts == 0 && report.EmailCollisions == 0 && report.PhoneCollisions == 0
	if tx.Commit() != nil {
		return report, errors.New("preflight transaction failed")
	}
	return report, nil
}
