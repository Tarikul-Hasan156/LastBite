package handler

import "github.com/gin-gonic/gin"

func (h Market) PublicShop(c *gin.Context) {
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	shop, e := h.Service.PublicShop(c.Request.Context(), id)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(200, gin.H{"shop": shop})
}
