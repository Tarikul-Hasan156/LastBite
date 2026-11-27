package service

import (
	"context"
	"database/sql"
	"errors"
	"lastbite/internal/model"
)

// PublicShop deliberately excludes applicant identity, phone, documents and notes.
type PublicShop struct {
	Reference string `json:"reference"`
	ID        uint64 `json:"id,string"`
	Name      string `json:"shop_name"`
	Address   string `json:"address"`
	City      string `json:"city"`
	Area      string `json:"area"`
	Verified  bool   `json:"verified"`
}

func (m Market) PublicShop(ctx context.Context, id uint64) (PublicShop, error) {
	var out PublicShop
	e := m.Repo.DB.QueryRowContext(ctx, `SELECT s.user_id,s.shop_name,s.address,COALESCE(s.city,''),COALESCE(s.area,'') FROM seller_profiles s JOIN users u ON u.id=s.user_id WHERE s.user_id=? AND u.status='active' AND u.email_verified_at IS NOT NULL AND s.verification_status='approved'`, id).Scan(&out.ID, &out.Name, &out.Address, &out.City, &out.Area)
	if errors.Is(e, sql.ErrNoRows) {
		return PublicShop{}, marketMissing
	}
	if e != nil {
		return PublicShop{}, marketInternal
	}
	out.Verified = true
	out.Reference = model.RecordReference("SHOP", out.ID)
	return out, nil
}
