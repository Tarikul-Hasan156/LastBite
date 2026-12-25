package handler

import (
	"github.com/gin-gonic/gin"
	"lastbite/internal/middleware"
	"lastbite/internal/repository"
	"slices"
	"strings"
	"time"
)

func (h Moderation) HistoryCenter(c *gin.Context) {
	page, _, ok := pagination(c)
	if !ok {
		return
	}
	f := repository.HistoryFilter{Page: page, Category: c.Query("category"), Search: strings.TrimSpace(c.Query("search")), Status: c.Query("status"), Role: c.Query("role"), ID: c.Query("id"), Action: c.Query("action")}
	valid := func(v string, allowed string) bool { return v == "" || slices.Contains(strings.Split(allowed, "|"), v) }
	searchLimit := 120
	if strings.Contains(f.Search, "@") {
		searchLimit = 320
	}
	if !valid(f.Category, "reservations|notifications|account|posts|reports|reviews|kyc|audit") || !valid(f.Role, "consumer|seller|admin") || len([]rune(f.Search)) > searchLimit || len(f.Status) > 40 || len(f.ID) > 80 || len(f.Action) > 80 {
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid history filters.")
		return
	}
	now := time.Now().UTC()
	switch c.DefaultQuery("range", "30") {
	case "30", "90", "365":
		days := 30
		if c.Query("range") == "90" {
			days = 90
		}
		if c.Query("range") == "365" {
			days = 365
		}
		at := now.Add(-time.Duration(days) * 24 * time.Hour)
		f.From = &at
	case "all":
	default:
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid history date range.")
		return
	}
	data, e := h.Service.HistoryCenter(c.Request.Context(), middleware.Account(c).ID, f)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	c.JSON(200, data)
}

func (h Moderation) HistoryEntry(c *gin.Context) {
	id := c.Query("id")
	if len(id) < 3 || len(id) > 80 {
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid history reference.")
		return
	}
	ctx := c.Request.Context()
	admin := middleware.Account(c).ID
	data, e := h.Service.HistoryCenter(ctx, admin, repository.HistoryFilter{Page: 1, ID: id})
	if e != nil {
		marketFailure(c, e)
		return
	}
	if len(data.Items) == 0 {
		middleware.Error(c, 404, "NOT_FOUND", "History record not found.")
		return
	}
	record := data.Items[0]
	related, e := h.Service.HistoryCenter(ctx, admin, repository.HistoryFilter{Page: 1, TargetType: record.TargetType, TargetID: record.TargetID})
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	c.JSON(200, gin.H{"record": record, "timeline": related.Items, "total": related.Total})
}
