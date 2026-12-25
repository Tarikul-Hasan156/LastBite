package service

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"golang.org/x/crypto/bcrypt"
	"lastbite/internal/authn"
	"lastbite/internal/identity"
	"time"
)

var ErrResetInvalid = errors.New("The reset link is invalid or expired. Request a new link.")

func (a Authentication) RequestPasswordReset(ctx context.Context, email string) error {
	email, e := identity.Email(email)
	if e != nil || email == "" {
		return nil
	}
	tx, e := a.DBUsers.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	var id uint64
	var status, role string
	var verified sql.NullTime
	e = tx.QueryRowContext(ctx, `SELECT id,status,role,email_verified_at FROM users WHERE email_normalized=? FOR UPDATE`, email).Scan(&id, &status, &role, &verified)
	if errors.Is(e, sql.ErrNoRows) {
		return nil
	}
	if e != nil {
		return e
	}
	if status != "active" || !verified.Valid || (role != "consumer" && role != "seller") {
		return nil
	}
	raw := authn.Random()
	expiry := time.Now().UTC().Add(30 * time.Minute)
	payload, _ := json.Marshal(map[string]string{"subject": "Reset your LastBite password", "body": "A password reset was requested for your LastBite account. This link expires in 30 minutes and can be used once.\n\n" + a.Config.Origin + "/reset-password#token=" + raw + "\n\nIf you did not request this, you can ignore this email. Your password has not changed."})
	sealed, e := authn.Seal(a.Config.EmailKey, string(payload))
	if e != nil {
		return e
	}
	if _, e = tx.ExecContext(ctx, `UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP(3) WHERE user_id=? AND used_at IS NULL`, id); e != nil {
		return e
	}
	if _, e = tx.ExecContext(ctx, `INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES(?,?,?)`, id, authn.Hash(raw), expiry); e != nil {
		return e
	}
	if _, e = tx.ExecContext(ctx, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(?,'email',?,'password_reset',JSON_OBJECT('sealed',?),?)`, id, email, sealed, "password-reset:"+authn.Random()); e != nil {
		return e
	}
	return tx.Commit()
}
func (a Authentication) ConfirmPasswordReset(ctx context.Context, raw, password string) error {
	if len(raw) < 32 || len(raw) > 128 {
		return ErrResetInvalid
	}
	if e := authn.ValidatePassword(password); e != nil {
		return e
	}
	var user uint64
	if a.DBUsers.DB.QueryRowContext(ctx, `SELECT user_id FROM password_reset_tokens WHERE token_hash=?`, authn.Hash(raw)).Scan(&user) != nil {
		return ErrResetInvalid
	}
	hash, e := bcrypt.GenerateFromPassword([]byte(password), 12)
	if e != nil {
		return e
	}
	tx, e := a.DBUsers.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	var role, status string
	var verified sql.NullTime
	if tx.QueryRowContext(ctx, `SELECT role,status,email_verified_at FROM users WHERE id=? FOR UPDATE`, user).Scan(&role, &status, &verified) != nil || status != "active" || !verified.Valid || (role != "consumer" && role != "seller") {
		return ErrResetInvalid
	}
	var id uint64
	var expiry time.Time
	var used sql.NullTime
	if tx.QueryRowContext(ctx, `SELECT id,expires_at,used_at FROM password_reset_tokens WHERE token_hash=? AND user_id=? FOR UPDATE`, authn.Hash(raw), user).Scan(&id, &expiry, &used) != nil || used.Valid || !time.Now().UTC().Before(expiry) {
		return ErrResetInvalid
	}
	if _, e = tx.ExecContext(ctx, `UPDATE users SET password_hash=? WHERE id=?`, string(hash), user); e != nil {
		return e
	}
	if _, e = tx.ExecContext(ctx, `UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP(3) WHERE user_id=? AND used_at IS NULL`, user); e != nil {
		return e
	}
	if _, e = tx.ExecContext(ctx, `UPDATE refresh_tokens SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE user_id=?`, user); e != nil {
		return e
	}
	return tx.Commit()
}
