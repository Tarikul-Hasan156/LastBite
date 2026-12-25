package model

import (
	"encoding/json"
	"time"
)

type ClaimRecord struct {
	Reference                          string          `json:"reference"`
	ModerationCancelled                bool            `json:"moderation_cancelled"`
	ID                                 uint64          `json:"id,string"`
	PostID                             uint64          `json:"post_id,string"`
	ConsumerID                         uint64          `json:"-"`
	SellerID                           uint64          `json:"seller_id,string"`
	Quantity                           int64           `json:"quantity"`
	UnitPrice                          string          `json:"unit_price"`
	TotalPrice                         string          `json:"total_price"`
	Status                             string          `json:"status"`
	Snapshot                           json.RawMessage `json:"snapshot"`
	ReservedAt                         time.Time       `json:"reserved_at"`
	CollectedAt                        *time.Time      `json:"collected_at"`
	CancelledAt                        *time.Time      `json:"cancelled_at"`
	NoShowAt                           *time.Time      `json:"no_show_at"`
	StockRestoredAt                    *time.Time      `json:"-"`
	PickupStart                        *time.Time      `json:"pickup_start"`
	PickupEnd                          *time.Time      `json:"pickup_end"`
	CancelWithoutPenalty               bool            `json:"cancel_without_penalty"`
	MaterialVersion                    *uint32         `json:"material_change_post_version"`
	OTP                                string          `json:"pickup_code,omitempty"`
	QR                                 string          `json:"qr_value,omitempty"`
	Ciphertext                         []byte          `json:"-"`
	KeyVersion                         string          `json:"-"`
	OTPVerifier, QRVerifier, ProofHash []byte          `json:"-"`
	Attempts                           int             `json:"attempts,omitempty"`
	LockedUntil                        *time.Time      `json:"verification_locked_until,omitempty"`
	ProofExpires                       *time.Time      `json:"-"`
	ProofVersion                       *uint32         `json:"-"`
	IdempotencyKey                     string          `json:"-"`
	Fingerprint                        []byte          `json:"-"`
}
type ClaimInput struct {
	Quantity    int64  `json:"quantity"`
	PostVersion uint32 `json:"post_version"`
}
type PickupInput struct {
	OTP          string `json:"otp"`
	QR           string `json:"qr"`
	Confirmation string `json:"confirmation"`
}
type ClaimPage struct {
	Items       []ClaimRecord `json:"items"`
	Total       int64         `json:"total"`
	Page, Limit int
}

// ClaimSearch is accepted only on authenticated Seller-owned listings.
type ClaimSearch struct {
	Query    string
	Status   string
	From, To *time.Time
	Sort     string
}
