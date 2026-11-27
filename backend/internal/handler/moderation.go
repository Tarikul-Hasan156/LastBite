package handler

import (
	"fmt"
	"github.com/gin-gonic/gin"
	"lastbite/internal/middleware"
	"lastbite/internal/model"
	"lastbite/internal/ratelimit"
	"lastbite/internal/service"
	"time"
)

type Moderation struct {
	Service service.Moderation
	Limiter ratelimit.Limiter
}

func (h Moderation) Operations(c *gin.Context) {
	v, e := h.Service.Operations(c.Request.Context(), middleware.Account(c).ID)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, v)
}

func (h Moderation) PublicReviews(c *gin.Context) {
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	p, l, ok := pagination(c)
	if !ok {
		return
	}
	v, e := h.Service.PublicReviews(c.Request.Context(), id, p, l)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, v)
}
func (h Moderation) HideReview(c *gin.Context) {
	if !h.limit(c, "hide-review", 20) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var input model.ModerationInput
	if !decode(c, &input) {
		return
	}
	if e := h.Service.HideReview(c.Request.Context(), middleware.Account(c).ID, id, input); e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"message": "Review hidden. The public rating has been updated."})
}
func (h Moderation) CreateReport(c *gin.Context) {
	if !h.limit(c, "report", 10) {
		return
	}
	var input service.ReportInput
	if !decode(c, &input) {
		return
	}
	id, e := h.Service.CreateReport(c.Request.Context(), middleware.Account(c).ID, input)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(201, gin.H{"id": fmt.Sprint(id), "reference": model.RecordReference("RPT", id), "status": "open", "message": "Your report has been submitted and will be reviewed by our team."})
}

func (h Moderation) limit(c *gin.Context, action string, n int) bool {
	ok, e := h.Limiter.Allow(c.Request.Context(), fmt.Sprintf("moderation:%s:%d", action, middleware.Account(c).ID), n, time.Minute)
	if e != nil {
		middleware.Error(c, 503, "MODERATION_UNAVAILABLE", "This request is temporarily unavailable.")
		return false
	}
	if !ok {
		middleware.Error(c, 429, "RATE_LIMITED", "Too many requests. Try again shortly.")
		return false
	}
	return true
}
func (h Moderation) CreateReview(c *gin.Context) {
	if !h.limit(c, "review", 20) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var input model.ReviewInput
	if !decode(c, &input) {
		return
	}
	v, e := h.Service.CreateReview(c.Request.Context(), middleware.Account(c).ID, id, input)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(201, gin.H{"review": v})
}
func (h Moderation) OwnReview(c *gin.Context) {
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	v, eligible, e := h.Service.OwnReview(c.Request.Context(), middleware.Account(c).ID, id)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"review": v, "eligible": eligible})
}
func (h Moderation) Users(c *gin.Context) {
	p, l, ok := pagination(c)
	if !ok {
		return
	}
	role, status := c.Query("role"), c.Query("status")
	if (role != "" && role != "consumer" && role != "seller") || (status != "" && status != "active" && status != "suspended") {
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid account filters.")
		return
	}
	items, total, e := h.Service.Users(c.Request.Context(), middleware.Account(c).ID, role, status, p, l, c.Query("search"), c.Query("verification"))
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"items": items, "total": total, "page": p, "limit": l})
}
func (h Moderation) Warn(c *gin.Context) {
	if !h.limit(c, "warn", 20) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var input model.ModerationInput
	if !decode(c, &input) {
		return
	}
	if e := h.Service.Warn(c.Request.Context(), middleware.Account(c).ID, id, input); e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"message": "Warning recorded. The account status is unchanged."})
}

func (h Moderation) Reports(c *gin.Context) {
	p, l, ok := pagination(c)
	if !ok {
		return
	}
	status, target := c.Query("status"), c.Query("target_type")
	if (status != "" && status != "open" && status != "in_review" && status != "resolved" && status != "dismissed") || (target != "" && target != "post" && target != "user") {
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid report filters.")
		return
	}
	items, total, e := h.Service.Reports(c.Request.Context(), middleware.Account(c).ID, status, target, p, l, c.Query("search"))
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"items": items, "total": total, "page": p, "limit": l})
}
func (h Moderation) Report(c *gin.Context) {
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	v, e := h.Service.Report(c.Request.Context(), middleware.Account(c).ID, id)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"report": v})
}
func (h Moderation) History(entity string) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, ok := resourceID(c, "id")
		if !ok {
			return
		}
		p, l, ok := pagination(c)
		if !ok {
			return
		}
		items, total, e := h.Service.History(c.Request.Context(), middleware.Account(c).ID, entity, id, p, l)
		if e != nil {
			marketFailure(c, e)
			return
		}
		c.JSON(200, gin.H{"items": items, "total": total, "page": p, "limit": l})
	}
}
func (h Moderation) InspectPost(c *gin.Context) {
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	p, e := h.Service.InspectPost(c.Request.Context(), middleware.Account(c).ID, id)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"post": p})
}

func (h Moderation) Reactivate(c *gin.Context) {
	if !h.limit(c, "reactivate", 20) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var input model.ModerationInput
	if !decode(c, &input) {
		return
	}
	if input.ReportID != nil {
		middleware.Error(c, 400, "INVALID_INPUT", "Submit a reason for account reactivation.")
		return
	}
	if e := h.Service.Reactivate(c.Request.Context(), middleware.Account(c).ID, id, input); e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"message": "Account reactivated. Verification requirements remain unchanged."})
}

func (h Moderation) User(c *gin.Context) {
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	u, e := h.Service.User(c.Request.Context(), middleware.Account(c).ID, id)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"user": u})
}

func (h Moderation) Notices(c *gin.Context) {
	p, l, ok := pagination(c)
	if !ok {
		return
	}
	items, total, e := h.Service.Notices(c.Request.Context(), middleware.Account(c).ID, p, l)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"items": items, "total": total, "page": p, "limit": l})
}

func (h Moderation) Suspend(c *gin.Context) {
	if !h.limit(c, "suspend", 20) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var input model.ModerationInput
	if !decode(c, &input) {
		return
	}
	if e := h.Service.Suspend(c.Request.Context(), middleware.Account(c).ID, id, input); e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"message": "Account suspended. Existing sessions have been revoked."})
}
func (h Moderation) HidePost(c *gin.Context) {
	if !h.limit(c, "hide", 20) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var input model.ModerationInput
	if !decode(c, &input) {
		return
	}
	if e := h.Service.HidePost(c.Request.Context(), middleware.Account(c).ID, id, input); e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"message": "Post hidden. Historical records are preserved."})
}

func (h Moderation) BeginReportReview(c *gin.Context) {
	if !h.limit(c, "report-review", 20) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var input struct{}
	if !decode(c, &input) {
		return
	}
	if e := h.Service.BeginReportReview(c.Request.Context(), middleware.Account(c).ID, id); e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"message": "Report is in review."})
}
func (h Moderation) ResolveReport(c *gin.Context) {
	if !h.limit(c, "report-resolve", 20) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var input struct {
		Status string `json:"status"`
		Reason string `json:"reason"`
	}
	if !decode(c, &input) {
		return
	}
	if e := h.Service.ResolveReport(c.Request.Context(), middleware.Account(c).ID, id, input.Status, input.Reason); e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"message": "Report resolution recorded."})
}

func (h Moderation) Reviews(c *gin.Context) {
	p, l, ok := pagination(c)
	if !ok {
		return
	}
	items, total, e := h.Service.Reviews(c.Request.Context(), middleware.Account(c).ID, c.Query("status"), p, l, c.Query("search"), c.Query("rating"), c.Query("sort"))
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"items": items, "total": total, "page": p, "limit": l})
}
