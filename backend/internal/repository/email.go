package repository

import (
	"context"
	"database/sql"
	"errors"
	"lastbite/internal/model"
	"time"
)

func (r Users) ByID(ctx context.Context, id uint64) (model.User, error) {
	var u model.User
	var e, p sql.NullString
	err := r.DB.QueryRowContext(ctx, `SELECT id,name,email_normalized,phone_normalized,password_hash,role,status,preferred_language,created_at,email_verified_at FROM users WHERE id=?`, id).Scan(&u.ID, &u.Name, &e, &p, &u.PasswordHash, &u.Role, &u.Status, &u.PreferredLanguage, &u.CreatedAt, &u.EmailVerifiedAt)
	if err != nil {
		return u, ErrNotFound
	}
	if e.Valid {
		u.Email = &e.String
	}
	if p.Valid {
		u.Phone = &p.String
	}
	return u, nil
}
func (r Users) VerifyEmail(ctx context.Context, hash []byte) error {
	var owner uint64
	if r.DB.QueryRowContext(ctx, `SELECT user_id FROM email_verification_tokens WHERE token_hash=?`, hash).Scan(&owner) != nil {
		return ErrNotFound
	}
	tx, e := r.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	var status string
	var verified sql.NullTime
	if tx.QueryRowContext(ctx, `SELECT status,email_verified_at FROM users WHERE id=? FOR UPDATE`, owner).Scan(&status, &verified) != nil || status != "active" || verified.Valid {
		return ErrNotFound
	}
	var tokenID uint64
	var expires, now time.Time
	var used sql.NullTime
	if tx.QueryRowContext(ctx, `SELECT id,expires_at,used_at,UTC_TIMESTAMP(3) FROM email_verification_tokens WHERE token_hash=? AND user_id=? FOR UPDATE`, hash, owner).Scan(&tokenID, &expires, &used, &now) != nil || used.Valid || !expires.After(now) {
		return ErrNotFound
	}
	if _, e = tx.ExecContext(ctx, `UPDATE users SET email_verified_at=UTC_TIMESTAMP(3) WHERE id=?`, owner); e != nil {
		return e
	}
	if _, e = tx.ExecContext(ctx, `UPDATE email_verification_tokens SET used_at=UTC_TIMESTAMP(3) WHERE user_id=? AND used_at IS NULL`, owner); e != nil {
		return e
	}
	return tx.Commit()
}
func (r Users) QueueVerification(ctx context.Context, user uint64, hash []byte, expires time.Time, payload, dedupe string) error {
	tx, e := r.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	var verified sql.NullTime
	var email, status string
	if tx.QueryRowContext(ctx, `SELECT email_normalized,email_verified_at,status FROM users WHERE id=? FOR UPDATE`, user).Scan(&email, &verified, &status) != nil || verified.Valid || status != "active" {
		return ErrNotFound
	}
	var recent int
	if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM email_verification_tokens WHERE user_id=? AND created_at>UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE`, user).Scan(&recent) != nil || recent > 0 {
		return nil
	}
	if _, e = tx.ExecContext(ctx, `UPDATE email_verification_tokens SET used_at=COALESCE(used_at,UTC_TIMESTAMP(3)) WHERE user_id=?`, user); e != nil {
		return e
	}
	if _, e = tx.ExecContext(ctx, `INSERT INTO email_verification_tokens(user_id,token_hash,expires_at) VALUES(?,?,?)`, user, hash, expires); e != nil {
		return e
	}
	if _, e = tx.ExecContext(ctx, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(?,'email',?,'email_verification',JSON_OBJECT('sealed',?),?)`, user, email, payload, dedupe); e != nil {
		return e
	}
	return tx.Commit()
}
func (r RefreshTokens) Owner(ctx context.Context, hash []byte) (uint64, string, time.Time, error) {
	var id uint64
	var family string
	var expiry time.Time
	e := r.DB.QueryRowContext(ctx, `SELECT user_id,family_id,expires_at FROM refresh_tokens WHERE token_hash=?`, hash).Scan(&id, &family, &expiry)
	return id, family, expiry, e
}
func (r RefreshTokens) Active(ctx context.Context, user uint64, family string) bool {
	var n int
	return r.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM refresh_tokens WHERE user_id=? AND family_id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(3)`, user, family).Scan(&n) == nil && n > 0
}
func (r RefreshTokens) Revoke(ctx context.Context, rawHash []byte) error {
	_, e := r.DB.ExecContext(ctx, `UPDATE refresh_tokens t JOIN (SELECT user_id,family_id FROM (SELECT user_id,family_id FROM refresh_tokens WHERE token_hash=?) AS target) f ON f.user_id=t.user_id AND f.family_id=t.family_id SET t.revoked_at=COALESCE(t.revoked_at,UTC_TIMESTAMP(3))`, rawHash)
	if e != nil {
		return errors.New("could not revoke session")
	}
	return nil
}
