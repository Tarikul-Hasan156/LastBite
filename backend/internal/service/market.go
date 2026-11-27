package service

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/go-sql-driver/mysql"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"lastbite/internal/identity"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"strconv"
	"strings"
	"time"
)

type MarketError struct {
	Status        int
	Code, Message string
}

func (e *MarketError) Error() string { return e.Message }
func invalid(s string) error         { return &MarketError{400, "INVALID_INPUT", s} }

var marketMissing = &MarketError{404, "NOT_FOUND", "Resource not found."}
var marketForbidden = &MarketError{403, "FORBIDDEN", "You do not have access to this resource."}
var marketConflict = &MarketError{409, "VERSION_CONFLICT", "This record changed. Reload it before saving."}
var marketInternal = &MarketError{503, "MARKET_UNAVAILABLE", "The request could not be completed. Please try again."}

type Market struct {
	PublicCache *PublicBrowseCache
	Repo        repository.Market
	Config      config.MarketConfig
	EmailKey    []byte
	Clock       func() time.Time
}

func (m Market) now() time.Time {
	if m.Clock != nil {
		return m.Clock().UTC()
	}
	return time.Now().UTC()
}
func Money(raw string) (string, error) {
	if len(raw) == 0 || len(raw) > 12 {
		return "", invalid("Enter a valid price with up to two decimal places.")
	}
	parts := strings.Split(raw, ".")
	if len(parts) > 2 || len(parts[0]) == 0 || len(parts[0]) > 8 {
		return "", invalid("Enter a valid price.")
	}
	for _, p := range parts {
		for _, r := range p {
			if r < '0' || r > '9' {
				return "", invalid("Enter a valid price.")
			}
		}
	}
	fraction := "00"
	if len(parts) == 2 {
		if len(parts[1]) < 1 || len(parts[1]) > 2 {
			return "", invalid("Use up to two decimal places.")
		}
		fraction = parts[1] + strings.Repeat("0", 2-len(parts[1]))
	}
	whole, e := strconv.ParseInt(parts[0], 10, 64)
	if e != nil {
		return "", invalid("Enter a valid price.")
	}
	cents, _ := strconv.ParseInt(fraction, 10, 64)
	return fmt.Sprintf("%d.%02d", whole, cents), nil
}
func (m Market) transaction(ctx context.Context, fn func(*sql.Tx) error) error {
	for attempt := 0; attempt < 3; attempt++ {
		tx, e := m.Repo.DB.BeginTx(ctx, nil)
		if e != nil {
			return marketInternal
		}
		e = fn(tx)
		if e == nil {
			e = tx.Commit()
		}
		_ = tx.Rollback()
		if e == nil {
			return nil
		}
		var domain *MarketError
		if errors.As(e, &domain) {
			return e
		}
		var dbErr *mysql.MySQLError
		if errors.Is(e, lockSetChanged) || (errors.As(e, &dbErr) && (dbErr.Number == 1213 || dbErr.Number == 1205)) {
			select {
			case <-ctx.Done():
				return marketInternal
			case <-time.After(time.Duration(attempt+1) * 15 * time.Millisecond):
			}
			continue
		}
		if errors.Is(e, sql.ErrNoRows) {
			return marketMissing
		}
		return marketInternal
	}
	return marketConflict
}
func (m Market) actor(ctx context.Context, tx *sql.Tx, id uint64, role model.Role) error {
	var actual, status string
	var verified sql.NullTime
	if e := tx.QueryRowContext(ctx, `SELECT role,status,email_verified_at FROM users WHERE id=? FOR UPDATE`, id).Scan(&actual, &status, &verified); e != nil {
		return e
	}
	if actual != string(role) || status != "active" || !verified.Valid {
		return marketForbidden
	}
	return nil
}
func change(field string, before, after any, tier int) model.AuditChange {
	b, _ := json.Marshal(before)
	a, _ := json.Marshal(after)
	return model.AuditChange{Field: field, Before: b, After: a, Tier: tier}
}
func (m Market) notify(ctx context.Context, tx *sql.Tx, user uint64, key, subject, body, template string) error {
	var email sql.NullString
	if e := tx.QueryRowContext(ctx, `SELECT email_normalized FROM users WHERE id=?`, user).Scan(&email); e != nil {
		return e
	}
	if !email.Valid {
		return nil
	}
	message, _ := json.Marshal(map[string]string{"subject": subject, "body": body})
	sealed, e := authn.Seal(m.EmailKey, string(message))
	if e != nil {
		return e
	}
	_, e = tx.ExecContext(ctx, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(?,'email',?,?,JSON_OBJECT('sealed',?),?) ON DUPLICATE KEY UPDATE id=id`, user, email.String, template, sealed, key)
	return e
}
func (m Market) Profile(ctx context.Context, seller uint64) (model.SellerProfile, error) {
	p, e := m.Repo.Profile(ctx, m.Repo.DB, seller, false)
	if e != nil {
		return p, marketMissing
	}
	return p, nil
}
func (m Market) UpdateProfile(ctx context.Context, seller uint64, input model.ProfileInput) (model.SellerProfile, error) {
	var result model.SellerProfile
	input.ShopName = strings.TrimSpace(input.ShopName)
	input.Address = strings.TrimSpace(input.Address)
	input.City = strings.TrimSpace(input.City)
	input.Area = strings.TrimSpace(input.Area)
	phone, e := identity.Phone(input.ShopPhone)
	if e != nil {
		return result, invalid("Enter a valid shop phone number.")
	}
	input.ShopPhone = phone
	if input.ShopName == "" || input.Address == "" || len([]rune(input.ShopName)) > 160 || len([]rune(input.Address)) > 500 || len([]rune(input.City)) > 120 || len([]rune(input.Area)) > 120 {
		return result, invalid("Provide a shop name and address within the field limits.")
	}
	e = m.transaction(ctx, func(tx *sql.Tx) error {
		if e := m.actor(ctx, tx, seller, model.Seller); e != nil {
			return e
		}
		old, e := m.Repo.Profile(ctx, tx, seller, true)
		if e != nil {
			return e
		}
		if old.Status == "approved" && (old.ShopName != input.ShopName || old.Address != input.Address) {
			return &MarketError{409, "IDENTITY_POLICY_REQUIRED", "Approved shop identity fields are locked until a re-verification policy is approved."}
		}
		_, e = tx.ExecContext(ctx, `UPDATE seller_profiles SET shop_name=?,address=?,city=?,area=?,shop_phone=? WHERE user_id=?`, input.ShopName, input.Address, nullableText(input.City), nullableText(input.Area), nullableText(input.ShopPhone), seller)
		if e != nil {
			return e
		}
		result, e = m.Repo.Profile(ctx, tx, seller, false)
		return e
	})
	return result, e
}
func nullableText(s string) any {
	if s == "" {
		return nil
	}
	return s
}
func (m Market) Decide(ctx context.Context, admin, seller uint64, target, reason string) error {
	if target != "approved" && target != "rejected" {
		return invalid("Invalid verification decision.")
	}
	reason = strings.TrimSpace(reason)
	if target == "rejected" && (reason == "" || len([]rune(reason)) > 500) {
		return invalid("A rejection reason of up to 500 characters is required.")
	}
	return m.transaction(ctx, func(tx *sql.Tx) error {
		if e := m.actor(ctx, tx, admin, model.Admin); e != nil {
			return e
		}
		var role, status string
		if e := tx.QueryRowContext(ctx, `SELECT role,status FROM users WHERE id=? FOR UPDATE`, seller).Scan(&role, &status); e != nil {
			return e
		}
		if role != "seller" || status != "active" {
			return marketForbidden
		}
		p, e := m.Repo.Profile(ctx, tx, seller, true)
		if e != nil {
			return e
		}
		if p.Status == target {
			return nil
		}
		if p.Status != "pending" {
			return &MarketError{409, "VERIFICATION_STATE_CONFLICT", "Only pending applications can be decided. Reapplication is not available."}
		}
		var docs int
		if e = tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM seller_verification_documents WHERE seller_user_id=? AND archived_at IS NULL`, seller).Scan(&docs); e != nil {
			return e
		}
		if docs == 0 {
			return invalid("The application has no active verification document.")
		}
		var rejection any
		if target == "rejected" {
			rejection = reason
		}
		if _, e = tx.ExecContext(ctx, `UPDATE seller_profiles SET verification_status=?,rejection_reason=?,verified_by=?,verified_at=UTC_TIMESTAMP(3) WHERE user_id=?`, target, rejection, admin, seller); e != nil {
			return e
		}
		before, _ := json.Marshal(map[string]string{"verification_status": p.Status})
		after, _ := json.Marshal(map[string]string{"verification_status": target})
		if _, e = tx.ExecContext(ctx, `INSERT INTO admin_audit_logs(admin_user_id,action,entity_type,entity_id,before_state,after_state,request_id) VALUES(?,'seller_verification','seller',?,?,?,?)`, admin, seller, before, after, authn.Random()); e != nil {
			return e
		}
		return m.notify(ctx, tx, seller, fmt.Sprintf("seller-verification:%d:%s", seller, target), "Your LastBite shop verification", "Your shop application is "+target+". Sign in to view the decision and any rejection reason.", "seller_verification")
	})
}
