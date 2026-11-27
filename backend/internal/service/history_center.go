package service

import (
	"context"
	"lastbite/internal/identity"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"strings"
)

func (s Moderation) HistoryCenter(ctx context.Context, admin uint64, f repository.HistoryFilter) (repository.HistoryPage, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return repository.HistoryPage{}, e
	}
	f.Search = strings.TrimSpace(f.Search)
	_, _, typed, valid := model.ParseReference(f.Search)
	if typed && !valid {
		return repository.HistoryPage{}, invalid("Invalid record reference. Use USR-, RES-, FOOD-, RPT- or SHOP- followed by the displayed digits.")
	}
	if strings.Contains(f.Search, "@") {
		email, e := identity.Email(f.Search)
		if e != nil || email == "" {
			return repository.HistoryPage{}, invalid("Enter a complete valid account email.")
		}
		f.Search = email
	} else if len([]rune(f.Search)) > 120 {
		return repository.HistoryPage{}, invalid("History search exceeds 120 characters.")
	}
	return s.repo().HistoryCenter(ctx, f)
}
