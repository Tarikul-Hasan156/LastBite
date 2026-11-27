package handler

import (
	"fmt"
	"github.com/gin-gonic/gin"
	"lastbite/internal/middleware"
	"lastbite/internal/model"
	"lastbite/internal/ratelimit"
	"lastbite/internal/service"
	"strconv"
	"strings"
	"time"
)

type Claims struct {
	Service service.Claims
	Limiter ratelimit.Limiter
}

func (h Claims) limit(c *gin.Context, action string, n int) bool {
	ok, e := h.Limiter.Allow(c.Request.Context(), fmt.Sprintf("claims:%s:%d", action, middleware.Account(c).ID), n, time.Minute)
	if e != nil {
		middleware.Error(c, 503, "CLAIM_UNAVAILABLE", "This request is temporarily unavailable.")
		return false
	}
	if !ok {
		middleware.Error(c, 429, "RATE_LIMITED", "Too many requests. Try again shortly.")
		return false
	}
	return true
}
func (h Claims) Create(c *gin.Context) {
	if !h.limit(c, "create", 30) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var in model.ClaimInput
	if !decode(c, &in) {
		return
	}
	record, replay, e := h.Service.Create(c.Request.Context(), middleware.Account(c).ID, id, in, c.GetHeader("Idempotency-Key"))
	if e != nil {
		marketFailure(c, e)
		return
	}
	status := 201
	if replay {
		status = 200
	}
	c.JSON(status, gin.H{"claim": record, "replayed": replay})
}
func (h Claims) List(seller bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		p, l, ok := pagination(c)
		if !ok {
			return
		}
		filter := c.Query("filter")
		if filter != "" && filter != "active" && filter != "history" && !(seller && filter == "today") {
			middleware.Error(c, 400, "INVALID_INPUT", "Invalid reservation filter.")
			return
		}
		var options []model.ClaimSearch
		if seller {
			f := model.ClaimSearch{Query: strings.TrimSpace(c.Query("search")), Status: c.Query("status"), Sort: c.Query("sort")}
			if c.Query("pickup_from") != "" || c.Query("pickup_to") != "" {
				from, e1 := time.Parse(time.RFC3339, c.Query("pickup_from"))
				to, e2 := time.Parse(time.RFC3339, c.Query("pickup_to"))
				if e1 != nil || e2 != nil {
					middleware.Error(c, 400, "INVALID_INPUT", "Provide valid pickup range timestamps.")
					return
				}
				f.From = &from
				f.To = &to
			}
			options = append(options, f)
		}
		result, e := h.Service.List(c.Request.Context(), middleware.Account(c).ID, seller, filter, p, l, options...)
		if e != nil {
			marketFailure(c, e)
			return
		}
		c.JSON(200, gin.H{"items": result.Items, "total": result.Total, "page": p, "limit": l})
	}
}
func (h Claims) Get(seller bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, ok := resourceID(c, "id")
		if !ok {
			return
		}
		record, e := h.Service.Get(c.Request.Context(), id, middleware.Account(c).ID, seller)
		if e != nil {
			marketFailure(c, e)
			return
		}
		c.JSON(200, gin.H{"claim": record})
	}
}
func (h Claims) Cancel(c *gin.Context) {
	if !h.limit(c, "cancel", 30) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var in struct{}
	if !decode(c, &in) {
		return
	}
	record, e := h.Service.Cancel(c.Request.Context(), middleware.Account(c).ID, id)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"claim": record})
}
func (h Claims) Verify(c *gin.Context) {
	if !h.limit(c, "pickup", 30) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	if _, e := h.Service.Get(c.Request.Context(), id, middleware.Account(c).ID, true); e != nil {
		marketFailure(c, e)
		return
	}
	allowed, e := h.Limiter.Allow(c.Request.Context(), "pickup-claim:"+strconv.FormatUint(id, 10), 15, time.Minute)
	if e != nil || !allowed {
		middleware.Error(c, 429, "RATE_LIMITED", "Pickup verification is temporarily limited.")
		return
	}
	var in model.PickupInput
	if !decode(c, &in) {
		return
	}
	if in.Confirmation != "" {
		middleware.Error(c, 400, "INVALID_INPUT", "Submit a pickup code or QR credential.")
		return
	}
	record, proof, expires, e := h.Service.VerifyPickup(c.Request.Context(), middleware.Account(c).ID, id, in)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"claim": record, "confirmation_token": proof, "confirmation_expires_at": expires})
}
func (h Claims) Collect(c *gin.Context) {
	if !h.limit(c, "collect", 30) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var in model.PickupInput
	if !decode(c, &in) {
		return
	}
	if in.OTP != "" || in.QR != "" {
		middleware.Error(c, 400, "HANDOVER_CONFIRMATION_REQUIRED", "Verify first, then explicitly confirm handover.")
		return
	}
	record, e := h.Service.Collect(c.Request.Context(), middleware.Account(c).ID, id, in.Confirmation)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"claim": record})
}
