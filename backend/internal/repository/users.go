package repository

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/go-sql-driver/mysql"
	"lastbite/internal/identity"
	"lastbite/internal/model"
)

var ErrDuplicateIdentifier = errors.New("email or phone is already registered")
var ErrInvalidAccount = errors.New("invalid account details")
var ErrIdentityBackfillRequired = errors.New("legacy identity backfill required before registration")
var ErrNotFound = errors.New("account not found")

type Users struct{ DB *sql.DB }
type PublicUserInput struct {
	VerificationHash                                                   []byte
	VerificationExpires                                                time.Time
	EmailPayload, EmailDedupe, DocumentType, DocumentKey, DocumentMIME string
	DocumentSize                                                       int64
	Name, Email, Phone, PasswordHash                                   string
	Role                                                               model.Role
	ShopName, Address                                                  string
}

func nullable(s string) any {
	if s == "" {
		return nil
	}
	return s
}
func (r Users) CreatePublic(ctx context.Context, in PublicUserInput) (uint64, error) {
	if in.Role != model.Consumer && in.Role != model.Seller {
		return 0, ErrInvalidAccount
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" || len([]rune(in.Name)) > 120 || in.PasswordHash == "" {
		return 0, ErrInvalidAccount
	}
	if in.Role == model.Seller && (strings.TrimSpace(in.ShopName) == "" || strings.TrimSpace(in.Address) == "") {
		return 0, ErrInvalidAccount
	}
	e, p, err := identity.Contacts(in.Email, in.Phone)
	if err != nil {
		return 0, err
	}
	if e == "" {
		return 0, identity.ErrContactRequired
	}
	tx, err := r.DB.BeginTx(ctx, nil)
	if err != nil {
		return 0, errors.New("account transaction unavailable")
	}
	defer tx.Rollback()
	var legacy bool
	if err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE identity_normalized_at IS NULL)`).Scan(&legacy); err != nil {
		return 0, errors.New("identity readiness check failed")
	}
	if legacy {
		return 0, ErrIdentityBackfillRequired
	}
	result, err := tx.ExecContext(ctx, `INSERT INTO users (name,email,phone,email_normalized,phone_normalized,identity_normalized_at,password_hash,role,preferred_language) VALUES (?,?,?,?,?,UTC_TIMESTAMP(3),?,?,'en')`, in.Name, nullable(e), nullable(p), nullable(e), nullable(p), in.PasswordHash, in.Role)
	if err != nil {
		var m *mysql.MySQLError
		if errors.As(err, &m) && m.Number == 1062 {
			return 0, ErrDuplicateIdentifier
		}
		return 0, errors.New("could not create account")
	}
	id, err := result.LastInsertId()
	if err != nil {
		return 0, errors.New("could not read account identifier")
	}
	if in.Role == model.Seller {
		if _, err = tx.ExecContext(ctx, `INSERT INTO seller_profiles (user_id,shop_name,address) VALUES (?,?,?)`, id, strings.TrimSpace(in.ShopName), strings.TrimSpace(in.Address)); err != nil {
			return 0, errors.New("could not create seller profile")
		}
	}
	if len(in.VerificationHash) > 0 {
		if _, err = tx.ExecContext(ctx, `INSERT INTO email_verification_tokens(user_id,token_hash,expires_at) VALUES(?,?,?)`, id, in.VerificationHash, in.VerificationExpires.UTC()); err != nil {
			return 0, errors.New("could not prepare email verification")
		}
		if _, err = tx.ExecContext(ctx, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(?,'email',?,'email_verification',JSON_OBJECT('sealed',?),?)`, id, e, in.EmailPayload, in.EmailDedupe); err != nil {
			return 0, errors.New("could not queue email verification")
		}
	}
	if in.Role == model.Seller && in.DocumentKey != "" {
		if _, err = tx.ExecContext(ctx, `INSERT INTO seller_verification_documents(seller_user_id,document_type,private_storage_key,mime_type,size_bytes) VALUES(?,?,?,?,?)`, id, in.DocumentType, in.DocumentKey, in.DocumentMIME, in.DocumentSize); err != nil {
			return 0, errors.New("could not store private verification document")
		}
	}
	if err = tx.Commit(); err != nil {
		return 0, errors.New("could not commit account")
	}
	return uint64(id), nil
}
func (r Users) FindForLogin(ctx context.Context, identifier string) (model.User, error) {
	value, email, err := identity.Login(identifier)
	if err != nil {
		return model.User{}, err
	}
	column := "phone_normalized"
	if email {
		column = "email_normalized"
	}
	// Column is selected from a fixed allowlist; identifier is always parameterized.
	var u model.User
	var e, p sql.NullString
	err = r.DB.QueryRowContext(ctx, `SELECT id,name,email_normalized,phone_normalized,password_hash,role,status,preferred_language,created_at,email_verified_at FROM users WHERE `+column+`=?`, value).Scan(&u.ID, &u.Name, &e, &p, &u.PasswordHash, &u.Role, &u.Status, &u.PreferredLanguage, &u.CreatedAt, &u.EmailVerifiedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return u, ErrNotFound
	}
	if err != nil {
		return u, errors.New("account lookup unavailable")
	}
	if e.Valid {
		u.Email = &e.String
	}
	if p.Valid {
		u.Phone = &p.String
	}
	return u, nil
}
