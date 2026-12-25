package router

import (
	"context"
	"database/sql"
	"github.com/gin-gonic/gin"
	"lastbite/internal/config"
	"lastbite/internal/handler"
	"lastbite/internal/middleware"
	"lastbite/internal/ml"
	"lastbite/internal/model"
	"lastbite/internal/ratelimit"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"lastbite/internal/storage"
	"net/http"
	"strconv"
	"strings"
	"time"
)

func New(db *sql.DB) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	r.GET("/health", (&handler.HealthHandler{DB: db}).Check)
	return r
}
func WithAuthentication(db *sql.DB, cfg config.AuthConfig, limiter ratelimit.Limiter, marketOptions ...config.MarketConfig) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	_, proxies, runtimeError := config.Runtime()
	if runtimeError != nil {
		panic("invalid runtime configuration")
	}
	if e := r.SetTrustedProxies(proxies); e != nil {
		panic("invalid proxy configuration")
	}
	r.Use(middleware.Observability())
	// A test runner must verify the actual SQL/Redis scope before mutating data.
	// This generic marker reveals no database identity and is never emitted by
	// native/production scope; it is not an authentication credential.
	var actualDatabase string
	if e := db.QueryRow(`SELECT DATABASE()`).Scan(&actualDatabase); e == nil && (actualDatabase == "lastbite_schema_test" || strings.HasPrefix(actualDatabase, "lastbite_schema_test_")) && cfg.Origin == "http://localhost:3001" {
		if redisLimiter, ok := limiter.(ratelimit.Redis); ok && (redisLimiter.Client.Options().DB == 1 || redisLimiter.Client.Options().DB == 2) {
			r.Use(func(c *gin.Context) {
				if c.Request.URL.Path == "/api/v1/auth/csrf" {
					c.Header("X-LastBite-Test-Isolation", "v1")
				}
				c.Next()
			})
		}
	}
	health := &handler.HealthHandler{DB: db}
	if redisLimiter, ok := limiter.(ratelimit.Redis); ok {
		health.RedisCheck = func(ctx context.Context) error { return redisLimiter.Client.Ping(ctx).Err() }
	}
	r.GET("/live", health.Live)
	r.GET("/ready", health.Ready)
	r.GET("/health", (&handler.HealthHandler{DB: db}).Check)
	auth := service.Authentication{DBUsers: repository.Users{DB: db}, Sessions: repository.RefreshTokens{DB: db}, Config: cfg}
	h := handler.Authentication{Service: auth, Limiter: limiter}
	marketConfig, e := config.LoadMarket()
	if e != nil {
		panic("invalid market configuration")
	}
	if len(marketOptions) > 0 {
		marketConfig = marketOptions[0]
	}
	marketService := service.Market{Repo: repository.Market{DB: db}, Config: marketConfig, EmailKey: cfg.EmailKey}
	if rl, ok := limiter.(ratelimit.Redis); ok {
		var database, server string
		if db.QueryRow("SELECT DATABASE(),@@server_uuid").Scan(&database, &server) == nil {
			marketService.PublicCache = &service.PublicBrowseCache{Client: rl.Client, Scope: service.PublicCacheScope(database, server)}
		}
	}
	market := handler.Market{Service: marketService, Auth: auth, Storage: storage.NewDisk(marketConfig), Limiter: limiter}
	claimConfig, err := config.LoadClaims()
	if err != nil {
		panic("invalid pickup configuration")
	}
	claims := handler.Claims{Service: service.Claims{Market: marketService, Config: claimConfig}, Limiter: limiter}
	moderation := handler.Moderation{Service: service.Moderation{Market: marketService}, Limiter: limiter}
	api := r.Group("/api/v1")
	api.GET("/sellers/:id/reviews", moderation.PublicReviews)
	api.GET("/sellers/:id/shop", market.PublicShop)
	api.Use(middleware.CSRF(cfg.Origin))
	api.GET("/posts/locations", func(c *gin.Context) {
		v, e := marketService.Locations(c.Request.Context())
		if e != nil {
			c.JSON(503, gin.H{"error": gin.H{"code": "LOCATIONS_UNAVAILABLE", "message": "Locations are temporarily unavailable.", "details": gin.H{}}})
			return
		}
		c.JSON(200, gin.H{"items": v})
	})
	api.GET("/posts", market.List(true))
	api.GET("/posts/:id", market.Get(true))
	api.GET("/media/posts/:name", market.Media)
	api.GET("/auth/csrf", h.CSRF)
	api.POST("/auth/register/consumer", h.Register(model.Consumer))
	api.POST("/auth/register/seller", h.Register(model.Seller))
	api.POST("/auth/login", h.Login(false))
	api.POST("/admin/auth/login", h.Login(true))
	api.POST("/auth/email/verify", h.Verify)
	api.POST("/auth/email/resend-verification", h.Resend)
	api.POST("/auth/refresh", h.Refresh)
	api.POST("/auth/logout", h.Logout)
	api.POST("/auth/password/reset-request", h.RequestReset)
	api.POST("/auth/password/reset", h.ConfirmReset)
	secured := api.Group("")
	secured.Use(middleware.Authenticate(auth))
	secured.GET("/me", h.Me)
	secured.GET("/me/notifications", h.Updates)
	secured.POST("/me/notifications/read-all", h.ReadAllUpdates)
	secured.POST("/me/notifications/:id/read", h.ReadUpdate)
	secured.POST("/reports", moderation.CreateReport)
	secured.GET("/me/moderation-notices", moderation.Notices)
	consumer := secured.Group("/consumer")
	consumer.Use(middleware.Role(model.Consumer))
	consumer.POST("/claims/:id/review", moderation.CreateReview)
	consumer.GET("/claims/:id/review", moderation.OwnReview)
	consumer.GET("/claims", claims.List(false))
	consumer.GET("/claims/:id", claims.Get(false))
	consumer.POST("/claims/:id/cancel", claims.Cancel)
	secured.POST("/posts/:id/claims", middleware.Role(model.Consumer), claims.Create)
	var mlClient ml.Client = ml.NoopClient{}
	if marketConfig.MLEnabled {
		mlClient, _ = ml.NewHTTPClient(marketConfig.MLAddress, marketConfig.MLToken, 15*time.Second)
	}
	mlService := service.ML{Market: marketService, Client: mlClient, Storage: storage.NewDisk(marketConfig)}
	seller := secured.Group("/seller")
	seller.Use(middleware.Role(model.Seller))
	seller.POST("/posts/:id/assessments", market.MLRequest(mlService))
	seller.GET("/posts/:id/assessments", market.MLStatus(mlService))
	seller.GET("/today", func(c *gin.Context) {
		v, e := marketService.SellerToday(c.Request.Context(), middleware.Account(c).ID)
		if e != nil {
			middleware.Error(c, 503, "MARKET_UNAVAILABLE", "Today's summary is temporarily unavailable.")
			return
		}
		c.JSON(200, v)
	})
	seller.GET("/claims", claims.List(true))
	seller.GET("/claims/:id", claims.Get(true))
	seller.POST("/claims/:id/verify", claims.Verify)
	seller.POST("/claims/:id/collect", claims.Collect)
	seller.GET("/profile", market.Profile)
	seller.GET("/post-options", market.PostOptions)
	seller.PUT("/profile", market.UpdateProfile)
	seller.POST("/posts", market.Create)
	seller.GET("/posts", market.List(false))
	seller.GET("/posts/:id", market.Get(false))
	seller.PUT("/posts/:id", market.Save)
	seller.DELETE("/posts/:id", market.Cancel(true))
	seller.POST("/posts/:id/cancel", market.Cancel(false))
	seller.POST("/posts/:id/images", market.Upload)
	seller.DELETE("/posts/:id/images/:image", market.RemoveImage)
	admin := secured.Group("/admin")
	admin.Use(middleware.Role(model.Admin))
	admin.GET("/operations", moderation.Operations)
	admin.GET("/reviews", moderation.Reviews)
	admin.POST("/reviews/:id/hide", moderation.HideReview)
	admin.GET("/reviews/:id/history", moderation.History("review"))
	admin.POST("/posts/:id/hide", moderation.HidePost)
	admin.POST("/users/:id/suspend", moderation.Suspend)
	admin.POST("/reports/:id/review", moderation.BeginReportReview)
	admin.POST("/reports/:id/resolve", moderation.ResolveReport)
	admin.GET("/reports", moderation.Reports)
	admin.GET("/reports/:id", moderation.Report)
	admin.GET("/reports/:id/history", moderation.History("report"))
	admin.GET("/users/:id/history", moderation.History("user"))
	admin.GET("/posts", moderation.SearchPosts)
	admin.GET("/audit-history", moderation.AuditSearch)
	admin.GET("/history", moderation.HistoryCenter)
	admin.GET("/history-entry", moderation.HistoryEntry)
	admin.GET("/posts/:id", moderation.InspectPost)
	admin.GET("/posts/:id/moderation-history", moderation.History("post"))
	admin.GET("/users/:id", moderation.User)
	admin.GET("/users", moderation.Users)
	admin.POST("/users/:id/reactivate", moderation.Reactivate)
	admin.POST("/users/:id/warn", moderation.Warn)
	admin.GET("/sellers", market.Applications)
	admin.GET("/sellers/:seller", market.Application)
	admin.POST("/sellers/:seller/approve", market.Decide("approved"))
	admin.POST("/sellers/:seller/reject", market.Decide("rejected"))
	admin.GET("/posts/:id/edit-logs", market.Audit)
	admin.GET("/overview", func(c *gin.Context) { c.JSON(200, gin.H{"status": "authorized"}) })
	admin.GET("/sellers/:seller/documents/:document", func(c *gin.Context) {
		sid, e1 := strconv.ParseUint(c.Param("seller"), 10, 64)
		did, e2 := strconv.ParseUint(c.Param("document"), 10, 64)
		if e1 != nil || e2 != nil || sid == 0 || did == 0 {
			middleware.Error(c, 404, "NOT_FOUND", "Document not found.")
			return
		}
		var key, mime string
		if db.QueryRowContext(c.Request.Context(), `SELECT private_storage_key,mime_type FROM seller_verification_documents WHERE id=? AND seller_user_id=?`, did, sid).Scan(&key, &mime) != nil {
			middleware.Error(c, 404, "NOT_FOUND", "Document not found.")
			return
		}
		servePrivate(c, cfg.PrivateRoot, key, mime)
	})
	r.NoRoute(func(c *gin.Context) { middleware.Error(c, http.StatusNotFound, "NOT_FOUND", "Resource not found.") })
	return r
}
