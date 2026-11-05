package middleware

import (
	"github.com/gin-gonic/gin"
	"lastbite/internal/authn"
	"lastbite/internal/model"
	"lastbite/internal/service"
	"net/http"
	"strconv"
	"time"
)

func Error(c *gin.Context, status int, code, message string) {
	c.AbortWithStatusJSON(status, gin.H{"error": gin.H{"code": code, "message": message, "details": gin.H{}}})
}
func Current(a service.Authentication, c *gin.Context) (model.User, bool) {
	raw, err := c.Cookie("__Host-lastbite_access")
	if err != nil {
		return model.User{}, false
	}
	claims, err := authn.Parse(a.Config.JWTSecret, raw, time.Now())
	if err != nil {
		return model.User{}, false
	}
	id, _ := strconv.ParseUint(claims.Subject, 10, 64)
	u, err := a.DBUsers.ByID(c.Request.Context(), id)
	if err != nil || u.Status != "active" || u.EmailVerifiedAt == nil || string(u.Role) != claims.Role || !a.Sessions.Active(c.Request.Context(), id, claims.Family) {
		return model.User{}, false
	}
	return u, true
}
func Authenticate(a service.Authentication) gin.HandlerFunc {
	return func(c *gin.Context) {
		u, ok := Current(a, c)
		if !ok {
			Error(c, 401, "UNAUTHENTICATED", "Please sign in.")
			return
		}
		c.Set("account", u)
		c.Next()
	}
}
func Account(c *gin.Context) model.User { u, _ := c.Get("account"); return u.(model.User) }
func Role(roles ...model.Role) gin.HandlerFunc {
	return func(c *gin.Context) {
		u := Account(c)
		for _, r := range roles {
			if u.Role == r {
				c.Next()
				return
			}
		}
		Error(c, http.StatusForbidden, "FORBIDDEN", "You do not have access to this resource.")
	}
}
func ApprovedSeller(a service.Authentication) gin.HandlerFunc {
	return func(c *gin.Context) {
		u := Account(c)
		p, err := a.Public(c.Request.Context(), u)
		if err != nil || u.Role != model.Seller || p.SellerVerification != "approved" {
			Error(c, 403, "SELLER_APPROVAL_REQUIRED", "Your shop must be approved before publishing.")
			return
		}
		c.Next()
	}
}
func CSRF(origin string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.Method == "GET" || c.Request.Method == "HEAD" || c.Request.Method == "OPTIONS" {
			c.Next()
			return
		}
		token, e := c.Cookie("__Host-lastbite_csrf")
		if e != nil || len(token) < 32 || !authn.Equal(token, c.GetHeader("X-CSRF-Token")) || c.GetHeader("Origin") != origin || c.GetHeader("Sec-Fetch-Site") == "cross-site" {
			Error(c, 403, "CSRF_REJECTED", "Refresh the page and try again.")
			return
		}
		c.Next()
	}
}
