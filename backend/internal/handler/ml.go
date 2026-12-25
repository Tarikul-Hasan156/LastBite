package handler

import (
	"github.com/gin-gonic/gin"
	"lastbite/internal/middleware"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"strconv"
)

func (h Market) MLRequest(s service.ML) gin.HandlerFunc {
	return func(c *gin.Context) {
		if !h.limit(c, "ml-request", 10) {
			return
		}
		post, ok := resourceID(c, "id")
		if !ok {
			return
		}
		var input struct {
			Retry   string `json:"retry_id"`
			Produce string `json:"produce"`
			Version uint32 `json:"post_version"`
		}
		if !decode(c, &input) {

			return
		}
		id, e := s.Request(c.Request.Context(), middleware.Account(c).ID, post, input.Produce, input.Version, input.Retry)
		if e != nil {
			marketFailure(c, e)
			return
		}
		c.JSON(202, gin.H{"assessment_id": strconv.FormatUint(id, 10)})
	}
}
func (h Market) MLStatus(s service.ML) gin.HandlerFunc {
	return func(c *gin.Context) {
		if !h.limit(c, "ml-status", 60) {
			return
		}
		id, ok := resourceID(c, "id")
		if !ok {
			return
		}
		rows, e := s.List(c.Request.Context(), middleware.Account(c).ID, id)
		if e != nil {
			marketFailure(c, e)
			return
		}
		eligible, e := s.Eligible(c.Request.Context(), middleware.Account(c).ID, id)
		if e != nil {
			marketFailure(c, e)
			return
		}
		if !eligible {
			rows = []repository.MLReport{}
		}
		c.Header("Cache-Control", "private, no-store")
		post, err := s.Market.GetPost(c.Request.Context(), id, middleware.Account(c).ID, false)
		if err != nil {
			marketFailure(c, err)
			return
		}
		visible := false
		if s.Market.Config.PublicReports && eligible && post.Status != "draft" {
			if pub, err := s.Market.GetPost(c.Request.Context(), id, 0, true); err == nil {
				visible = pub.Freshness != nil
			}
		}
		c.JSON(200, gin.H{"post_version": post.Version, "items": rows, "eligible": eligible, "public_visibility": visible})
	}
}
