package handler

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/gin-gonic/gin"
	"lastbite/internal/middleware"
	"lastbite/internal/model"
	"lastbite/internal/ratelimit"
	"lastbite/internal/service"
	"lastbite/internal/storage"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type Market struct {
	Service service.Market
	Auth    service.Authentication
	Storage storage.Images
	Limiter ratelimit.Limiter
}

func marketFailure(c *gin.Context, e error) {
	var domain *service.MarketError
	if errors.As(e, &domain) {
		middleware.Error(c, domain.Status, domain.Code, domain.Message)
		return
	}
	if errors.Is(e, storage.ErrImage) {
		middleware.Error(c, 400, "INVALID_IMAGE", e.Error())
		return
	}
	middleware.Error(c, 503, "MARKET_UNAVAILABLE", "The request could not be completed. Please try again.")
}
func resourceID(c *gin.Context, name string) (uint64, bool) {
	id, e := strconv.ParseUint(c.Param(name), 10, 64)
	if e != nil || id == 0 {
		middleware.Error(c, 404, "NOT_FOUND", "Resource not found.")
		return 0, false
	}
	return id, true
}
func (h Market) limit(c *gin.Context, name string, n int) bool {
	u := middleware.Account(c)
	ok, e := h.Limiter.Allow(c.Request.Context(), fmt.Sprintf("market:%s:%d", name, u.ID), n, time.Minute)
	if e != nil {
		middleware.Error(c, 503, "MARKET_UNAVAILABLE", "The request is temporarily unavailable.")
		return false
	}
	if !ok {
		middleware.Error(c, 429, "RATE_LIMITED", "Too many requests. Try again shortly.")
		return false
	}
	return true
}
func (h Market) Profile(c *gin.Context) {
	p, e := h.Service.Profile(c.Request.Context(), middleware.Account(c).ID)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"profile": p})
}
func (h Market) UpdateProfile(c *gin.Context) {
	if !h.limit(c, "profile", 20) {
		return
	}
	var in model.ProfileInput
	if !decode(c, &in) {
		return
	}
	p, e := h.Service.UpdateProfile(c.Request.Context(), middleware.Account(c).ID, in)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"profile": p})
}
func pagination(c *gin.Context) (int, int, bool) {
	page, limit := 1, 20
	var e error
	if c.Query("page") != "" {
		page, e = strconv.Atoi(c.Query("page"))
		if e != nil {
			middleware.Error(c, 400, "INVALID_INPUT", "Invalid page.")
			return 0, 0, false
		}
	}
	if c.Query("limit") != "" {
		limit, e = strconv.Atoi(c.Query("limit"))
		if e != nil {
			middleware.Error(c, 400, "INVALID_INPUT", "Invalid page size.")
			return 0, 0, false
		}
	}
	if page < 1 || page > 10000 || limit < 1 || limit > 50 {
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid pagination limits.")
		return 0, 0, false
	}
	return page, limit, true
}
func (h Market) Applications(c *gin.Context) {
	status := c.DefaultQuery("status", "pending")
	if status != "pending" && status != "approved" && status != "rejected" {
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid verification status.")
		return
	}
	p, l, ok := pagination(c)
	if !ok {
		return
	}
	items, total, e := h.Service.Repo.Applications(c.Request.Context(), status, p, l)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"items": items, "total": total, "page": p, "limit": l})
}
func (h Market) Application(c *gin.Context) {
	id, ok := resourceID(c, "seller")
	if !ok {
		return
	}
	a, e := h.Service.Repo.Application(c.Request.Context(), id)
	if e != nil {
		middleware.Error(c, 404, "NOT_FOUND", "Application not found.")
		return
	}
	c.JSON(200, gin.H{"application": a})
}
func (h Market) Decide(target string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if !h.limit(c, "verification", 30) {
			return
		}
		id, ok := resourceID(c, "seller")
		if !ok {
			return
		}
		var in struct {
			Reason string `json:"reason"`
		}
		if !decode(c, &in) {
			return
		}
		if e := h.Service.Decide(c.Request.Context(), middleware.Account(c).ID, id, target, in.Reason); e != nil {
			marketFailure(c, e)
			return
		}
		c.JSON(200, gin.H{"message": "Verification decision saved. Notification queued."})
	}
}

// PostOptions exposes only non-sensitive processing limits to authenticated Sellers.
func (h Market) PostOptions(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	c.JSON(200, gin.H{"freshness_reports": h.Service.Config.PublicReports, "max_image_bytes": h.Service.Config.MaxImageBytes, "max_images": h.Service.Config.MaxImages, "image_types": []string{"image/jpeg", "image/png", "image/webp"}})
}
func (h Market) Create(c *gin.Context) {
	if !h.limit(c, "create", 20) {
		return
	}
	var in model.PostInput
	if !decode(c, &in) {
		return
	}
	p, e := h.Service.CreatePost(c.Request.Context(), middleware.Account(c).ID, in)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(201, gin.H{"post": p})
}
func (h Market) Save(c *gin.Context) {
	if !h.limit(c, "save", 60) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	var in model.PostInput
	if !decode(c, &in) {
		return
	}
	p, e := h.Service.SavePost(c.Request.Context(), middleware.Account(c).ID, id, in)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"post": p})
}
func (h Market) Get(public bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, ok := resourceID(c, "id")
		if !ok {
			return
		}
		var viewer uint64
		if !public {
			viewer = middleware.Account(c).ID
		}
		c.Header("Cache-Control", "private, no-store")
		p, e := h.Service.GetPost(c.Request.Context(), id, viewer, public)
		if e != nil {
			marketFailure(c, e)
			return
		}
		c.JSON(200, gin.H{"post": p})
	}
}
func (h Market) List(public bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		p, l, ok := pagination(c)
		if !ok {
			return
		}
		filter := model.PostFilter{Public: public, Page: p, Limit: l, Search: c.Query("search"), Category: c.Query("category"), Type: c.Query("post_type"), City: c.Query("city"), Area: c.Query("area"), Sort: c.Query("sort"), MaxPrice: c.Query("max_price")}
		for _, v := range []struct {
			key string
			dst **time.Time
		}{{"pickup_from", &filter.PickupFrom}, {"pickup_to", &filter.PickupTo}} {
			if raw := c.Query(v.key); raw != "" {
				t, e := time.Parse(time.RFC3339Nano, raw)
				if e != nil {
					middleware.Error(c, 400, "INVALID_INPUT", "Pickup filters require timestamps with an explicit timezone.")
					return
				}
				t = t.UTC()
				*v.dst = &t
			}
		}
		filter.Storage = c.Query("storage_type")
		if raw := c.Query("consume_within"); raw != "" {
			n, e := strconv.Atoi(raw)
			if e != nil || n < 1 || n > 65535 {
				middleware.Error(c, 400, "INVALID_INPUT", "Invalid consume-within filter.")
				return
			}
			filter.ConsumeWithin = n
		}
		if raw := c.Query("ending_within_minutes"); raw != "" {
			n, e := strconv.Atoi(raw)
			if e != nil || n < 1 || n > 120 {
				middleware.Error(c, 400, "INVALID_INPUT", "Invalid ending window.")
				return
			}
			filter.EndingWithinMinutes = n
		}
		if raw := c.Query("seller_id"); public && raw != "" {
			id, e := strconv.ParseUint(raw, 10, 64)
			if e != nil || id == 0 {
				middleware.Error(c, 400, "INVALID_INPUT", "Invalid seller filter.")
				return
			}
			filter.SellerID = id
		}
		if !public {
			filter.SellerID = middleware.Account(c).ID
			filter.Status = c.Query("status")
		}
		items, e := h.Service.ListPosts(c.Request.Context(), filter)
		if e != nil {
			marketFailure(c, e)
			return
		}
		c.JSON(200, items)
	}
}
func versionValue(c *gin.Context, raw string) (uint32, bool) {
	v, e := strconv.ParseUint(strings.Trim(raw, "\""), 10, 32)
	if e != nil || v < 1 {
		middleware.Error(c, 400, "VERSION_REQUIRED", "Provide the current post version.")
		return 0, false
	}
	return uint32(v), true
}
func (h Market) Cancel(delete bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		if !h.limit(c, "cancel", 30) {
			return
		}
		id, ok := resourceID(c, "id")
		if !ok {
			return
		}
		raw := c.Query("version")
		if !delete {
			var in struct {
				Version uint32 `json:"version"`
			}
			if !decode(c, &in) {
				return
			}
			raw = strconv.FormatUint(uint64(in.Version), 10)
		}
		v, ok := versionValue(c, raw)
		if !ok {
			return
		}
		if e := h.Service.CancelPost(c.Request.Context(), middleware.Account(c).ID, id, v, delete); e != nil {
			marketFailure(c, e)
			return
		}
		c.JSON(200, gin.H{"message": "Post cancelled or archived. Existing records are preserved."})
	}
}
func (h Market) Upload(c *gin.Context) {
	if !h.limit(c, "image", 30) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	u := middleware.Account(c)
	if _, e := h.Service.GetPost(c.Request.Context(), id, u.ID, false); e != nil {
		marketFailure(c, e)
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, h.Service.Config.MaxImageBytes+(1<<20))
	if c.Request.ParseMultipartForm(h.Service.Config.MaxImageBytes) != nil {
		middleware.Error(c, 400, "INVALID_IMAGE", "The image exceeds the configured upload limit.")
		return
	}
	defer c.Request.MultipartForm.RemoveAll()
	if len(c.Request.MultipartForm.File) != 1 || len(c.Request.MultipartForm.File["image"]) != 1 {
		middleware.Error(c, 400, "INVALID_IMAGE", "Upload one image at a time.")
		return
	}
	v, ok := versionValue(c, c.PostForm("version"))
	if !ok {
		return
	}
	file, _, e := c.Request.FormFile("image")
	if e != nil {
		middleware.Error(c, 400, "INVALID_IMAGE", "A food image is required.")
		return
	}
	defer file.Close()
	asset, e := h.Storage.Store(c.Request.Context(), file)
	if e != nil {
		marketFailure(c, e)
		return
	}
	p, e := h.Service.AddImage(c.Request.Context(), u.ID, id, v, asset)
	if e != nil {
		h.Storage.Discard(asset)
		marketFailure(c, e)
		return
	}
	c.JSON(201, gin.H{"post": p})
}
func (h Market) RemoveImage(c *gin.Context) {
	if !h.limit(c, "image", 30) {
		return
	}
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	image, ok := resourceID(c, "image")
	if !ok {
		return
	}
	v, ok := versionValue(c, c.Query("version"))
	if !ok {
		return
	}
	p, e := h.Service.RemoveImage(c.Request.Context(), middleware.Account(c).ID, id, image, v)
	if e != nil {
		marketFailure(c, e)
		return
	}
	c.JSON(200, gin.H{"post": p})
}
func (h Market) Media(c *gin.Context) {
	name := c.Param("name")
	if name == "" || strings.ContainsAny(name, "/\\:") || strings.Contains(name, "..") {
		c.Status(404)
		return
	}
	key := "posts/" + name
	var seller, imageID, postID uint64
	var status, account, approval, mime string
	var deleted, archived, verified bool
	if e := h.Service.Repo.DB.QueryRowContext(c.Request.Context(), `SELECT p.seller_id,i.id,p.id,p.status,p.deleted_at IS NOT NULL,i.archived_at IS NOT NULL,u.email_verified_at IS NOT NULL,u.status,s.verification_status,COALESCE(i.mime_type,'image/jpeg') FROM post_images i JOIN posts p ON p.id=i.post_id JOIN users u ON u.id=p.seller_id JOIN seller_profiles s ON s.user_id=p.seller_id WHERE i.storage_key=? OR i.thumbnail_storage_key=?`, key, key).Scan(&seller, &imageID, &postID, &status, &deleted, &archived, &verified, &account, &approval, &mime); e != nil {
		c.Status(404)
		return
	}
	public := status != "draft" && status != "hidden" && !deleted && !archived && verified && account == "active" && approval == "approved"
	if !public {
		viewer, ok := middleware.Current(h.Auth, c)
		allowed := ok && (viewer.Role == model.Admin || viewer.ID == seller)
		if ok && !allowed && viewer.Role == model.Consumer {
			var found int
			allowed = h.Service.Repo.DB.QueryRowContext(c.Request.Context(), `SELECT 1 FROM claims WHERE consumer_id=? AND post_id=? AND JSON_CONTAINS(JSON_EXTRACT(post_snapshot,'$.images'),JSON_OBJECT('id',?)) LIMIT 1`, viewer.ID, postID, strconv.FormatUint(imageID, 10)).Scan(&found) == nil
		}
		if !allowed {
			c.Status(404)
			return
		}
	}
	path, e := h.Storage.Open(key)
	if e != nil {
		c.Status(404)
		return
	}
	if public {
		c.Header("Cache-Control", "public,max-age=300")
	} else {
		c.Header("Cache-Control", "private,no-store")
	}
	c.Header("Content-Type", mime)
	c.Header("Content-Security-Policy", "default-src 'none'")
	c.File(path)
}
func (h Market) Audit(c *gin.Context) {
	id, ok := resourceID(c, "id")
	if !ok {
		return
	}
	rows, e := h.Service.Repo.DB.QueryContext(c.Request.Context(), `SELECT field_name,COALESCE(edit_tier,0),actor_kind,COALESCE(post_version_after,0),created_at,COALESCE(old_value_json,JSON_QUOTE(old_value)),COALESCE(new_value_json,JSON_QUOTE(new_value)),is_material,edited_by FROM post_edit_logs WHERE post_id=? ORDER BY id DESC LIMIT 200`, id)
	if e != nil {
		marketFailure(c, e)
		return
	}
	defer rows.Close()
	items := []gin.H{}
	for rows.Next() {
		var field, kind string
		var tier, version uint32
		var at time.Time
		var before, after []byte
		var material bool
		var actor sql.NullInt64
		if rows.Scan(&field, &tier, &kind, &version, &at, &before, &after, &material, &actor) != nil {
			marketFailure(c, fmt.Errorf("audit unavailable"))
			return
		}
		items = append(items, gin.H{"field": field, "tier": tier, "actor_kind": kind, "version": version, "created_at": at, "old_value": json.RawMessage(before), "new_value": json.RawMessage(after), "is_material": material, "actor_id": func() any {
			if actor.Valid {
				return strconv.FormatInt(actor.Int64, 10)
			}
			return nil
		}()})
	}
	if rows.Err() != nil {
		marketFailure(c, fmt.Errorf("audit unavailable"))
		return
	}
	c.JSON(200, gin.H{"items": items})
}
