package handler

import (
	"github.com/gin-gonic/gin"
	"lastbite/internal/middleware"
	"strconv"
	"time"
)

func (h Authentication) Updates(c *gin.Context) {
	page := 1
	if raw := c.Query("page"); raw != "" {
		v, e := strconv.Atoi(raw)
		if e != nil || v < 1 || v > 1000 {
			middleware.Error(c, 400, "INVALID_INPUT", "Invalid notification page.")
			return
		}
		page = v
	}
	category := c.Query("category")
	if category != "" && category != "reservations" && category != "account" && category != "moderation" {
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid notification category.")
		return
	}
	items, unread, e := h.Service.AccountUpdates(c.Request.Context(), middleware.Account(c).ID, page, category)
	if e != nil {
		middleware.Error(c, 503, "UNAVAILABLE", "Notifications are temporarily unavailable.")
		return
	}
	c.Header("Cache-Control", "private, no-store")
	c.JSON(200, gin.H{"items": items, "unread": unread, "page": page})
}
func (h Authentication) ReadUpdate(c *gin.Context) {
	id, e := strconv.ParseUint(c.Param("id"), 10, 64)
	if e != nil || id == 0 {
		middleware.Error(c, 404, "NOT_FOUND", "Notification not found.")
		return
	}
	if h.Service.ReadUpdate(c.Request.Context(), middleware.Account(c).ID, id) != nil {
		middleware.Error(c, 404, "NOT_FOUND", "Notification not found.")
		return
	}
	c.JSON(200, gin.H{"message": "Notification marked as read."})
}

func (h Authentication) ReadAllUpdates(c *gin.Context) {
	if !h.limit(c, "notifications-read-all:"+strconv.FormatUint(middleware.Account(c).ID, 10), 20, time.Minute) {
		return
	}
	if h.Service.ReadAllUpdates(c.Request.Context(), middleware.Account(c).ID) != nil {
		middleware.Error(c, 503, "UNAVAILABLE", "Notifications are temporarily unavailable.")
		return
	}
	c.JSON(200, gin.H{"message": "All notifications marked as read."})
}
