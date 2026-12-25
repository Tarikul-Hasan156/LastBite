package model

import (
	"encoding/json"
	"time"
)

type SellerProfile struct {
	Reference       string     `json:"reference"`
	UserID          uint64     `json:"user_id,string"`
	ShopName        string     `json:"shop_name"`
	Address         string     `json:"address"`
	City            string     `json:"city"`
	Area            string     `json:"area"`
	ShopPhone       string     `json:"shop_phone"`
	Status          string     `json:"verification_status"`
	RejectionReason string     `json:"rejection_reason,omitempty"`
	VerifiedAt      *time.Time `json:"verified_at,omitempty"`
	UpdatedAt       time.Time  `json:"updated_at"`
}
type VerificationApplication struct {
	SellerProfile
	Name      string            `json:"name"`
	Email     string            `json:"email"`
	Documents []DocumentSummary `json:"documents"`
}
type DocumentSummary struct {
	ID          uint64    `json:"id,string"`
	Type        string    `json:"document_type"`
	MIME        string    `json:"mime_type"`
	Size        int64     `json:"size_bytes"`
	SubmittedAt time.Time `json:"submitted_at"`
	URL         string    `json:"download_url"`
}
type FoodImage struct {
	ID           uint64     `json:"id,string"`
	PostID       uint64     `json:"post_id,string"`
	StorageKey   string     `json:"-"`
	ThumbnailKey string     `json:"-"`
	URL          string     `json:"url"`
	ThumbnailURL string     `json:"thumbnail_url"`
	MIME         string     `json:"mime_type"`
	Size         int64      `json:"size_bytes"`
	Width        int        `json:"width"`
	Height       int        `json:"height"`
	SortOrder    int        `json:"sort_order"`
	ArchivedAt   *time.Time `json:"archived_at,omitempty"`
	SHA256       []byte     `json:"-"`
}
type Freshness struct {
	Produce string  `json:"produce"`
	Label   string  `json:"label"`
	Score   float64 `json:"confidence"`
	Notice  string  `json:"notice"`
}
type Post struct {
	Produce          string      `json:"produce,omitempty"`
	Freshness        *Freshness  `json:"freshness,omitempty"`
	Reference        string      `json:"reference"`
	SellerVerified   bool        `json:"seller_verified"`
	ConsumeBy        *time.Time  `json:"consume_by,omitempty"`
	ID               uint64      `json:"id,string"`
	SellerID         uint64      `json:"seller_id,string"`
	Title            string      `json:"title"`
	Description      string      `json:"description"`
	Category         string      `json:"category"`
	Type             string      `json:"post_type"`
	UnitPrice        *string     `json:"unit_price"`
	Total            int64       `json:"total_quantity"`
	Remaining        int64       `json:"remaining_quantity"`
	MaxPerUser       int64       `json:"max_per_user"`
	PickupStart      *time.Time  `json:"pickup_start"`
	PickupEnd        *time.Time  `json:"pickup_end"`
	CookedAt         *time.Time  `json:"cooked_at"`
	ConsumeHours     int64       `json:"consume_within_hours"`
	Storage          string      `json:"storage_type"`
	Ingredients      string      `json:"ingredients"`
	Allergens        []string    `json:"allergens"`
	Status           string      `json:"status"`
	Version          uint32      `json:"version"`
	Address          string      `json:"pickup_address"`
	City             string      `json:"city"`
	Area             string      `json:"area"`
	MaterialEditedAt *time.Time  `json:"material_edited_at"`
	DeletedAt        *time.Time  `json:"-"`
	CreatedAt        time.Time   `json:"created_at"`
	UpdatedAt        time.Time   `json:"updated_at"`
	ShopName         string      `json:"shop_name"`
	ReviewCount      int64       `json:"review_count"`
	Rating           *string     `json:"rating"`
	Images           []FoodImage `json:"images"`
	Warnings         []string    `json:"warnings"`
}
type PostInput struct {
	PrepareReport  bool       `json:"prepare_report"`
	Produce        *string    `json:"produce"`
	Reviewed       string     `json:"reviewed_assessment_id"`
	ConsumeBy      *time.Time `json:"consume_by"`
	ClearConsumeBy bool       `json:"clear_consume_by"`
	Title          string     `json:"title"`
	Description    string     `json:"description"`
	Category       string     `json:"category"`
	Type           string     `json:"post_type"`
	UnitPrice      *string    `json:"unit_price"`
	Total          *int64     `json:"total_quantity"`
	MaxPerUser     *int64     `json:"max_per_user"`
	PickupStart    *time.Time `json:"pickup_start"`
	PickupEnd      *time.Time `json:"pickup_end"`
	CookedAt       *time.Time `json:"cooked_at"`
	ConsumeHours   int64      `json:"consume_within_hours"`
	Storage        string     `json:"storage_type"`
	Ingredients    string     `json:"ingredients"`
	Allergens      []string   `json:"allergens"`
	Status         string     `json:"status"`
	Version        uint32     `json:"version"`
	Address        string     `json:"pickup_address"`
	City           string     `json:"city"`
	Area           string     `json:"area"`
	ImageOrder     []uint64   `json:"image_order"`
}
type ProfileInput struct {
	ShopName  string `json:"shop_name"`
	Address   string `json:"address"`
	City      string `json:"city"`
	Area      string `json:"area"`
	ShopPhone string `json:"shop_phone"`
}
type PostFilter struct {
	Storage                                                    string
	ConsumeWithin                                              int
	Admin                                                      bool
	SellerID                                                   uint64
	Public                                                     bool
	Search, Category, Type, City, Area, Sort, MaxPrice, Status string
	Page, Limit                                                int
	PickupFrom, PickupTo                                       *time.Time
	EndingWithinMinutes                                        int
}
type PostPage struct {
	Items []Post `json:"items"`
	Total int64  `json:"total"`
	Page  int    `json:"page"`
	Limit int    `json:"limit"`
}
type AuditChange struct {
	Field         string
	Before, After json.RawMessage
	Tier          int
}
