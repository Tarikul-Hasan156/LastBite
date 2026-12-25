package middleware

import (
	"github.com/gin-gonic/gin"
	"lastbite/internal/authn"
	"log/slog"
	"time"
)

// Route templates and a server-generated ID avoid logging query strings, raw
// resource paths, credentials, bodies, private filenames or forwarding headers.
func Observability() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		id := authn.Family()
		c.Header("X-Request-ID", id)
		c.Set("request_id", id)
		defer func() {
			if recover() != nil {
				Error(c, 500, "INTERNAL_ERROR", "The request could not be completed.")
			}
			route := c.FullPath()
			if route == "" {
				route = "unmatched"
			}
			slog.Info("http_request", "request_id", id, "method", c.Request.Method, "route", route, "status", c.Writer.Status(), "duration_ms", time.Since(start).Milliseconds())
		}()
		c.Header("Cache-Control", "no-store")
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Referrer-Policy", "no-referrer")
		c.Header("X-Frame-Options", "DENY")
		c.Header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		c.Next()
	}
}
