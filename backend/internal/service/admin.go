package service

import (
	"context"
	"errors"
	"golang.org/x/crypto/bcrypt"
	"lastbite/internal/authn"
	"lastbite/internal/identity"
	"strings"
	"time"
)

func (a Authentication) ProvisionAdmin(ctx context.Context, name, email, password string) (bool, error) {
	e, err := identity.Email(email)
	if err != nil || e == "" || strings.TrimSpace(name) == "" || len(password) < 12 || len(password) > 72 {
		return false, errors.New("valid admin name, email and a password of 12 to 72 bytes are required")
	}
	tx, err := a.DBUsers.DB.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	var role string
	lookup := tx.QueryRowContext(ctx, `SELECT role FROM users WHERE email_normalized=? FOR UPDATE`, e).Scan(&role)
	if lookup == nil {
		if role != "admin" {
			return false, errors.New("email is already assigned to a non-admin account")
		}
		return false, nil
	}
	if err := authn.ValidatePassword(password); err != nil {
		return false, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		return false, err
	}
	r, err := tx.ExecContext(ctx, `INSERT INTO users(name,email,email_normalized,identity_normalized_at,password_hash,role) VALUES(?,?,?,UTC_TIMESTAMP(3),?,'admin')`, strings.TrimSpace(name), e, e, string(hash))
	if err != nil {
		return false, errors.New("admin provisioning failed")
	}
	id, err := r.LastInsertId()
	if err != nil {
		return false, err
	}
	raw := authn.Random()
	sealed, err := authn.Seal(a.Config.EmailKey, a.Config.Origin+"/verify-email#token="+raw)
	if err != nil {
		return false, err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO email_verification_tokens(user_id,token_hash,expires_at) VALUES(?,?,?)`, id, authn.Hash(raw), time.Now().UTC().Add(a.Config.VerificationTTL)); err != nil {
		return false, err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(?,'email',?,'email_verification',JSON_OBJECT('sealed',?),?)`, id, e, sealed, "verify:"+authn.Random()); err != nil {
		return false, err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO admin_audit_logs(admin_user_id,action,entity_type,entity_id,after_state,request_id) VALUES(?,'admin_provisioned','user',?,JSON_OBJECT('status','email_verification_pending'),?)`, id, id, authn.Family()); err != nil {
		return false, err
	}
	return true, tx.Commit()
}
