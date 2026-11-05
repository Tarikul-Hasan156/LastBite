package service

import (
	"context"
	"errors"

	"golang.org/x/crypto/bcrypt"
	"lastbite/internal/model"
	"lastbite/internal/repository"
)

var ErrCredentials = errors.New("invalid credentials or account unavailable")

// Equal-cost dummy hash prevents a fast missing-account password path.
var dummyPasswordHash, _ = bcrypt.GenerateFromPassword([]byte("non-secret-timing-placeholder"), 12)

type Auth struct{ Users repository.Users }

func (a Auth) Register(ctx context.Context, in repository.PublicUserInput, password string) (uint64, error) {
	if len(password) < 12 || len(password) > 72 {
		return 0, errors.New("password must contain 12 to 72 bytes")
	}
	if in.Role != model.Consumer && in.Role != model.Seller {
		return 0, repository.ErrInvalidAccount
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		return 0, errors.New("could not protect password")
	}
	in.PasswordHash = string(hash)
	return a.Users.CreatePublic(ctx, in)
}

// Authenticate returns a domain user only; HTTP session/token delivery is a later batch.
func (a Auth) Authenticate(ctx context.Context, identifier, password string, adminLogin bool) (model.User, error) {
	u, err := a.Users.FindForLogin(ctx, identifier)
	if err != nil {
		_ = bcrypt.CompareHashAndPassword(dummyPasswordHash, []byte(password))
		return model.User{}, ErrCredentials
	}
	if bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password)) != nil || u.Status != "active" || u.EmailVerifiedAt == nil || (u.Role == model.Admin) != adminLogin {
		return model.User{}, ErrCredentials
	}
	return u, nil
}
