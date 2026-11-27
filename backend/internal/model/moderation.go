package model

import (
	"encoding/json"
	"time"
)

type Review struct {
	ID        uint64    `json:"id,string"`
	ClaimID   uint64    `json:"claim_id,string"`
	SellerID  uint64    `json:"seller_id,string"`
	Rating    int       `json:"rating"`
	Body      string    `json:"body"`
	Status    string    `json:"status,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}
type ReviewInput struct {
	Rating int    `json:"rating"`
	Body   string `json:"body"`
}
type ManagedUser struct {
	ID                 uint64    `json:"id,string"`
	Name               string    `json:"name"`
	Email              string    `json:"email"`
	Role               string    `json:"role"`
	Status             string    `json:"status"`
	EmailVerified      bool      `json:"email_verified"`
	SellerVerification *string   `json:"seller_verification,omitempty"`
	CreatedAt          time.Time `json:"created_at"`
}
type ModerationInput struct {
	Reason   string  `json:"reason"`
	ReportID *uint64 `json:"report_id,string,omitempty"`
}

type Report struct {
	Reference   string     `json:"reference"`
	ID          uint64     `json:"id,string"`
	ReporterID  uint64     `json:"reporter_id,string"`
	TargetType  string     `json:"target_type"`
	PostID      *uint64    `json:"post_id,string"`
	UserID      *uint64    `json:"user_id,string"`
	Reason      string     `json:"reason"`
	Description string     `json:"description"`
	Status      string     `json:"status"`
	ResolvedBy  *uint64    `json:"resolved_by,string"`
	Resolution  string     `json:"resolution_notes"`
	ResolvedAt  *time.Time `json:"resolved_at"`
	CreatedAt   time.Time  `json:"created_at"`
}
type ModerationAudit struct {
	ID         uint64          `json:"id,string"`
	AdminID    uint64          `json:"admin_id,string"`
	Action     string          `json:"action"`
	EntityType string          `json:"entity_type"`
	EntityID   uint64          `json:"entity_id,string"`
	Before     json.RawMessage `json:"before"`
	After      json.RawMessage `json:"after"`
	CreatedAt  time.Time       `json:"created_at"`
}
