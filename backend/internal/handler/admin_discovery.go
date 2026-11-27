package handler

import (
	"github.com/gin-gonic/gin"
	"lastbite/internal/middleware"
)

func (h Moderation) SearchPosts(c *gin.Context) {
	p, _, ok := pagination(c)
	if !ok {
		return
	}
	v, e := h.Service.SearchPosts(c.Request.Context(), middleware.Account(c).ID, c.Query("search"), p)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	c.JSON(200, v)
}
func (h Moderation) AuditSearch(c *gin.Context) {
	p, _, ok := pagination(c)
	if !ok {
		return
	}
	items, total, e := h.Service.AuditSearch(c.Request.Context(), middleware.Account(c).ID, c.Query("action"), c.Query("entity"), p)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	c.JSON(200, gin.H{"items": items, "total": total, "page": p})
}
