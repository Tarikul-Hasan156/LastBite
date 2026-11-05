package model

import "time"

type Role string

const (
	Consumer Role = "consumer"
	Seller   Role = "seller"
	Admin    Role = "admin"
)

// PasswordHash and private identifiers must never be serialized by domain models.
type User struct {
	EmailVerifiedAt   *time.Time `json:"-"`
	ID                uint64     `json:"id"`
	Name              string     `json:"name"`
	Email             *string    `json:"-"`
	Phone             *string    `json:"-"`
	PasswordHash      string     `json:"-"`
	Role              Role       `json:"role"`
	Status            string     `json:"status"`
	PreferredLanguage string     `json:"preferred_language"`
	CreatedAt         time.Time  `json:"created_at"`
}
type VerificationDocument struct {
	ID                uint64     `json:"id"`
	SellerUserID      uint64     `json:"seller_user_id"`
	DocumentType      string     `json:"document_type"`
	PrivateStorageKey string     `json:"-"`
	MIMEType          string     `json:"-"`
	SizeBytes         uint64     `json:"-"`
	SubmittedAt       time.Time  `json:"submitted_at"`
	ArchivedAt        *time.Time `json:"archived_at,omitempty"`
}
