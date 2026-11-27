package service

import (
	"context"
	"lastbite/internal/model"
	"strings"
)

func (s Moderation) SearchPosts(ctx context.Context, admin uint64, q string, page int) (model.PostPage, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return model.PostPage{}, e
	}
	q = strings.TrimSpace(q)
	if len([]rune(q)) > 120 {
		return model.PostPage{}, invalid("Search must be at most 120 characters.")
	}
	return s.Market.Repo.List(ctx, model.PostFilter{Admin: true, Search: q, Page: page, Limit: 20})
}
func (s Moderation) AuditSearch(ctx context.Context, admin uint64, action, entity string, page int) ([]model.ModerationAudit, int64, error) {
	if e := s.requireAdmin(ctx, admin); e != nil {
		return nil, 0, e
	}
	if len(action) > 80 || (entity != "" && entity != "user" && entity != "post" && entity != "report" && entity != "review" && entity != "seller") {
		return nil, 0, invalid("Invalid audit filters.")
	}
	return s.repo().AuditSearch(ctx, action, entity, page)
}
