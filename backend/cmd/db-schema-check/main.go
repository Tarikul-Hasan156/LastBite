// db-schema-check reads metadata and counts only. It never mutates schema or business data.
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"os"
	"strings"
	"time"
)

type Table struct {
	Name        string `json:"name"`
	Rows        int64  `json:"rows"`
	Indexes     int    `json:"indexes"`
	ForeignKeys int    `json:"foreign_keys"`
	Checks      int    `json:"checks"`
}

var names = []string{"users", "seller_profiles", "seller_verification_documents", "refresh_tokens", "posts", "post_images", "claims", "post_edit_logs", "ml_reports", "reviews", "reports", "notifications", "admin_audit_logs", "user_suspensions", "email_verification_tokens", "claim_events"}
var requiredIndexes = map[string][]string{
	"users": {"uq_users_email_normalized", "uq_users_phone_normalized"}, "seller_profiles": {"uq_seller_user", "idx_seller_verification"}, "seller_verification_documents": {"uq_verification_storage", "idx_verification_seller"}, "refresh_tokens": {"uq_refresh_hash", "idx_refresh_user_family", "idx_refresh_expiry"}, "posts": {"idx_posts_browse", "idx_posts_location_browse", "idx_posts_seller_created", "idx_posts_expiry"}, "post_images": {"uq_images_thumbnail_storage", "uq_images_id_post", "idx_images_gallery"}, "claims": {"uq_claims_idempotency", "idx_claims_consumer_post", "idx_claims_expiry", "idx_claims_reminders"}, "post_edit_logs": {"idx_edit_logs_post"}, "reviews": {"uq_reviews_claim", "idx_reviews_seller"}, "reports": {"idx_reports_queue", "uq_reports_unresolved"}, "notifications": {"uq_notifications_dedupe", "idx_notifications_retry"}, "admin_audit_logs": {"idx_admin_audit_entity"}, "user_suspensions": {"idx_suspensions_user"}, "ml_reports": {"idx_ml_visible_version"}}

func init() { requiredIndexes["claim_events"] = []string{"uq_claim_event", "idx_claim_events_history"} }

var requiredFK = map[string]string{"fk_claim_event_claim": "claims", "fk_claim_event_actor": "users", "fk_email_verification_user": "users", "fk_seller_user_retained": "users", "fk_seller_verifier": "users", "fk_verification_seller": "seller_profiles", "fk_refresh_user": "users", "fk_refresh_replacement": "refresh_tokens", "fk_posts_seller_profile": "seller_profiles", "fk_images_post_retained": "posts", "fk_claims_post": "posts", "fk_claims_consumer": "users", "fk_edit_logs_post_retained": "posts", "fk_edit_logs_user": "users", "fk_ml_post_retained": "posts", "fk_ml_image_post": "post_images", "fk_reviews_claim_consumer": "claims", "fk_reviews_consumer": "users", "fk_reviews_seller": "seller_profiles", "fk_reports_reporter": "users", "fk_reports_post": "posts", "fk_reports_user": "users", "fk_reports_resolver": "users", "fk_notifications_user": "users", "fk_admin_audit_actor": "users", "fk_suspensions_user": "users", "fk_suspensions_admin": "users"}
var requiredChecks = []string{"chk_claims_verifiers", "chk_claims_handover", "chk_images_thumbnail", "chk_claims_material_version", "chk_edit_actor", "chk_email_verification_expiry", "chk_users_contact", "chk_users_contact_nonblank", "chk_users_canonical_contact", "chk_verification_key", "chk_verification_size", "chk_verification_archive", "chk_refresh_expiry", "chk_posts_qty", "chk_posts_price_v11", "chk_posts_window_v11", "chk_posts_publish_v11", "chk_posts_limit_v11", "chk_posts_stock_status_v11", "chk_images_reference", "chk_images_storage", "chk_images_size", "chk_images_dimensions", "chk_images_archive", "chk_claims_qty", "chk_claims_money", "chk_claims_snapshot", "chk_claims_code_storage", "chk_claims_code_attempts", "chk_claims_idempotency", "chk_claims_restoration", "chk_claims_collected", "chk_edit_tier", "chk_edit_version", "chk_notifications_payload", "chk_notifications_recipient", "chk_notifications_sent", "chk_reviews_rating", "chk_reports_target", "chk_reports_resolution", "chk_suspensions_window", "chk_suspensions_lifted", "chk_ml_confidence", "chk_ml_result"}

func main() {
	expected := flag.String("expected-server-uuid", "", "optional expected server identity")
	inventory := flag.Bool("inventory-only", false, "report existing rows without requiring the completed schema")
	flag.Parse()
	if err := run(*expected, *inventory); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
func run(expected string, inventory bool) error {
	cfg := config.Load()
	db, err := database.NewMySQL(cfg)
	if err != nil {
		return err
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	tx, err := db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return errors.New("read-only schema inspection unavailable")
	}
	defer tx.Rollback()
	var uuid, server, selected, zone string
	if tx.QueryRowContext(ctx, `SELECT @@server_uuid,VERSION(),DATABASE(),@@session.time_zone`).Scan(&uuid, &server, &selected, &zone) != nil {
		return errors.New("server metadata unavailable")
	}
	if expected != "" && uuid != expected {
		return errors.New("server identity mismatch")
	}
	var version uint64
	var dirty bool
	if tx.QueryRowContext(ctx, `SELECT version,dirty FROM schema_migrations`).Scan(&version, &dirty) != nil || dirty {
		return errors.New("migration history unreadable or dirty")
	}
	if !inventory && version != 21 && version != 22 && version != 23 && version != 24 && version != 25 {
		return errors.New("expected completed migration version 21, 22, 23, 24 or 25")
	}
	if !inventory && version >= 24 {
		var columns, indexes, checks int
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='ml_reports' AND column_name IN ('generation','produce','image_sha','is_current','p_rotten','raw_confidence','notice','attempts','next_attempt_at','lease_until','work_token')`).Scan(&columns) != nil || columns != 11 {
			return errors.New("private ML schema incomplete")
		}
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='ml_reports' AND column_name IN ('p_rotten','raw_confidence') AND data_type='double'`).Scan(&columns) != nil || columns != 2 {
			return errors.New("private ML precision columns incompatible")
		}
		if tx.QueryRowContext(ctx, `SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='ml_reports' AND index_name IN ('uq_ml_generation','idx_ml_dispatch')`).Scan(&indexes) != nil || indexes != 2 {
			return errors.New("private ML indexes missing")
		}
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND table_name='ml_reports' AND constraint_name IN ('chk_ml_probability','chk_ml_raw_confidence') AND constraint_type='CHECK' AND enforced='YES'`).Scan(&checks) != nil || checks != 2 {
			return errors.New("private ML constraints missing")
		}
	}
	if !inventory && version >= 22 {
		var valid int
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='posts' AND column_name='consume_by' AND data_type='datetime' AND is_nullable='YES' AND datetime_precision=3`).Scan(&valid) != nil || valid != 1 {
			return errors.New("declared deadline column is missing or incompatible")
		}
	}

	if !inventory && version >= 23 {
		var columns, indexes, relationships int
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND ((table_name='notifications' AND column_name='read_at' AND data_type='datetime' AND is_nullable='YES') OR (table_name='password_reset_tokens' AND column_name='token_hash' AND data_type='binary' AND character_maximum_length=32))`).Scan(&columns) != nil || columns != 2 {
			return errors.New("account recovery schema is incompatible")
		}
		if tx.QueryRowContext(ctx, `SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='password_reset_tokens' AND index_name IN ('uq_password_reset_hash','idx_password_reset_user')`).Scan(&indexes) != nil || indexes != 2 {
			return errors.New("account recovery indexes missing")
		}
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.referential_constraints WHERE constraint_schema=DATABASE() AND constraint_name='fk_password_reset_user' AND referenced_table_name='users' AND delete_rule='RESTRICT'`).Scan(&relationships) != nil || relationships != 1 {
			return errors.New("account recovery relationship missing")
		}
	}
	if !inventory && version >= 25 {
		var n int
		if tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND ((table_name='posts' AND column_name='ml_produce') OR (table_name='ml_reports' AND column_name='publication_granted'))").Scan(&n) != nil || n != 2 {
			return errors.New("freshness schema missing")
		}
	}
	var tables []Table
	for _, name := range names {
		var engine, collation string
		err = tx.QueryRowContext(ctx, `SELECT engine,table_collation FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?`, name).Scan(&engine, &collation)
		if errors.Is(err, sql.ErrNoRows) && inventory {
			continue
		}
		if err != nil || engine != "InnoDB" || !strings.HasPrefix(collation, "utf8mb4") {
			return fmt.Errorf("missing or invalid table: %s", name)
		}
		row := Table{Name: name}
		if tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM `"+name+"`").Scan(&row.Rows) != nil {
			return errors.New("row count unavailable")
		}
		if tx.QueryRowContext(ctx, `SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name=?`, name).Scan(&row.Indexes) != nil {
			return errors.New("index inventory unavailable")
		}
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND table_name=? AND constraint_type='FOREIGN KEY'`, name).Scan(&row.ForeignKeys) != nil {
			return errors.New("FK inventory unavailable")
		}
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND table_name=? AND constraint_type='CHECK'`, name).Scan(&row.Checks) != nil {
			return errors.New("CHECK inventory unavailable")
		}
		tables = append(tables, row)
		if !inventory {
			for _, index := range requiredIndexes[name] {
				var n int
				if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name=? AND index_name=?`, name, index).Scan(&n) != nil || n == 0 {
					return fmt.Errorf("missing index: %s.%s", name, index)
				}
			}
		}
	}
	if !inventory {
		for name, reference := range requiredFK {
			var target, rule string
			if tx.QueryRowContext(ctx, `SELECT referenced_table_name,delete_rule FROM information_schema.referential_constraints WHERE constraint_schema=DATABASE() AND constraint_name=?`, name).Scan(&target, &rule) != nil || target != reference || rule == "CASCADE" {
				return fmt.Errorf("invalid relationship: %s", name)
			}
		}
		for _, name := range requiredChecks {
			var n int
			if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND constraint_name=? AND constraint_type='CHECK' AND enforced='YES'`, name).Scan(&n) != nil || n != 1 {
				return fmt.Errorf("missing enforced CHECK: %s", name)
			}
		}
		for _, name := range []string{"claims_idempotency_immutable", "claims_snapshot_immutable", "users_email_required", "users_role_immutable", "claims_secure_insert", "post_edit_logs_no_update", "post_edit_logs_no_delete", "admin_audit_logs_no_update", "admin_audit_logs_no_delete", "reviews_collected_only", "reviews_identity_immutable"} {
			var n int
			if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema=DATABASE() AND trigger_name=?`, name).Scan(&n) != nil || n != 1 {
				return fmt.Errorf("missing integrity trigger: %s", name)
			}
		}
	}
	if tx.Commit() != nil {
		return errors.New("read-only schema check failed")
	}
	return json.NewEncoder(os.Stdout).Encode(struct {
		Database, ServerVersion, ServerUUID, SessionTimeZone string
		MigrationVersion                                     uint64
		Dirty                                                bool
		Verified                                             bool
		Tables                                               []Table
	}{selected, server, uuid, zone, version, dirty, !inventory, tables})
}
