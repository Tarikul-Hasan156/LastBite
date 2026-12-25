package service

import (
	"context"
	"errors"
	"golang.org/x/crypto/bcrypt"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"lastbite/internal/identity"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"net/url"
	"time"
)

type Authentication struct {
	Clock    func() time.Time
	DBUsers  repository.Users
	Sessions repository.RefreshTokens
	Config   config.AuthConfig
}
type SessionUser struct {
	Reference          string     `json:"reference"`
	Email              string     `json:"email"`
	ID                 uint64     `json:"id"`
	Name               string     `json:"name"`
	Role               model.Role `json:"role"`
	EmailVerified      bool       `json:"email_verified"`
	SellerVerification string     `json:"seller_verification,omitempty"`
	Verified           bool       `json:"verified"`
}

func (a Authentication) Public(ctx context.Context, u model.User) (SessionUser, error) {
	email := ""
	if u.Email != nil {
		email = *u.Email
	}
	p := SessionUser{Email: email, ID: u.ID, Name: u.Name, Role: u.Role, EmailVerified: u.EmailVerifiedAt != nil, Verified: u.EmailVerifiedAt != nil}
	p.Reference = model.RecordReference("USR", u.ID)
	if u.Role == model.Seller {
		p.Verified = false
		if a.DBUsers.DB.QueryRowContext(ctx, `SELECT verification_status FROM seller_profiles WHERE user_id=?`, u.ID).Scan(&p.SellerVerification) != nil {
			return p, ErrCredentials
		}
		p.Verified = p.SellerVerification == "approved"
	}
	return p, nil
}
func (a Authentication) Register(ctx context.Context, in repository.PublicUserInput, password string) error {
	if err := authn.ValidatePassword(password); err != nil {
		return err
	}
	e, p, err := identity.Contacts(in.Email, in.Phone)
	if err != nil || e == "" {
		return errors.New("a valid email and optional valid phone number are required")
	}
	in.Email, in.Phone = e, p
	if in.Role != model.Consumer && in.Role != model.Seller {
		return repository.ErrInvalidAccount
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		return err
	}
	in.PasswordHash = string(hash)
	raw := authn.Random()
	in.VerificationHash = authn.Hash(raw)
	in.VerificationExpires = time.Now().UTC().Add(a.Config.VerificationTTL)
	in.EmailPayload, err = authn.Seal(a.Config.EmailKey, a.Config.Origin+"/verify-email#token="+url.QueryEscape(raw))
	if err != nil {
		return err
	}
	in.EmailDedupe = "verify:" + authn.Random()
	_, err = a.DBUsers.CreatePublic(ctx, in)
	if errors.Is(err, repository.ErrDuplicateIdentifier) {
		return nil
	}
	return err
}
func (a Authentication) Resend(ctx context.Context, email string) error {
	e, err := identity.Email(email)
	if err != nil || e == "" {
		return nil
	}
	u, err := a.DBUsers.FindForLogin(ctx, e)
	if err != nil || u.EmailVerifiedAt != nil || u.Status != "active" {
		return nil
	}
	raw := authn.Random()
	sealed, err := authn.Seal(a.Config.EmailKey, a.Config.Origin+"/verify-email#token="+url.QueryEscape(raw))
	if err != nil {
		return err
	}
	err = a.DBUsers.QueueVerification(ctx, u.ID, authn.Hash(raw), time.Now().UTC().Add(a.Config.VerificationTTL), sealed, "verify:"+authn.Random())
	if errors.Is(err, repository.ErrNotFound) {
		return nil
	}
	return err
}
func (a Authentication) Login(ctx context.Context, identifier, password string, admin bool) (string, string, SessionUser, error) {
	u, err := (Auth{Users: a.DBUsers}).Authenticate(ctx, identifier, password, admin)
	if err != nil {
		return "", "", SessionUser{}, ErrCredentials
	}
	raw, family := authn.Random(), authn.Family()
	if err = a.Sessions.Issue(ctx, u.ID, family, []byte(raw), time.Now().UTC().Add(30*24*time.Hour)); err != nil {
		return "", "", SessionUser{}, err
	}
	access, err := authn.Sign(a.Config.JWTSecret, u.ID, string(u.Role), family, time.Now())
	if err != nil {
		return "", "", SessionUser{}, err
	}
	pub, err := a.Public(ctx, u)
	return access, raw, pub, err
}
func (a Authentication) Refresh(ctx context.Context, raw string) (string, string, SessionUser, error) {
	id, family, expiry, err := a.Sessions.Owner(ctx, authn.Hash(raw))
	if err != nil {
		return "", "", SessionUser{}, ErrCredentials
	}
	u, err := a.DBUsers.ByID(ctx, id)
	if err != nil || u.EmailVerifiedAt == nil || u.Status != "active" {
		return "", "", SessionUser{}, ErrCredentials
	}
	next := authn.Random()
	if err = a.Sessions.Rotate(ctx, []byte(raw), []byte(next), expiry); err != nil {
		return "", "", SessionUser{}, ErrCredentials
	}
	access, err := authn.Sign(a.Config.JWTSecret, u.ID, string(u.Role), family, time.Now())
	pub, e := a.Public(ctx, u)
	if err != nil {
		return "", "", pub, err
	}
	return access, next, pub, e
}
