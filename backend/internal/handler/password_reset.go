package handler

import (
	"fmt"
	"github.com/gin-gonic/gin"
	"lastbite/internal/authn"
	"lastbite/internal/middleware"
	"strings"
	"time"
)

const resetGeneric = "If this account is eligible, a password reset link will arrive shortly. You can also return to sign in."

func (h Authentication) RequestReset(c *gin.Context) {
	if !h.limit(c, "reset-ip:"+c.ClientIP(), 5, time.Hour) {
		return
	}
	var in struct {
		Email string `json:"email"`
	}
	if !decode(c, &in) {
		return
	}
	if !h.limit(c, "reset-email:"+stringHash(strings.ToLower(strings.TrimSpace(in.Email))), 3, time.Hour) {
		return
	}
	if e := h.Service.RequestPasswordReset(c.Request.Context(), in.Email); e != nil {
		middleware.Error(c, 503, "AUTH_UNAVAILABLE", "Password recovery is temporarily unavailable.")
		return
	}
	c.JSON(202, gin.H{"message": resetGeneric})
}
func stringHash(s string) string { return fmt.Sprintf("%x", authn.Hash(s)) }
func (h Authentication) ConfirmReset(c *gin.Context) {
	if !h.limit(c, "reset-confirm:"+c.ClientIP(), 10, time.Hour) {
		return
	}
	var in struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if !decode(c, &in) {
		return
	}
	if e := authn.ValidatePassword(in.Password); e != nil {
		middleware.Error(c, 400, "INVALID_PASSWORD", e.Error())
		return
	}
	if e := h.Service.ConfirmPasswordReset(c.Request.Context(), in.Token, in.Password); e != nil {
		middleware.Error(c, 400, "RESET_INVALID", "This reset link is invalid or expired. Request a new link.")
		return
	}
	c.JSON(200, gin.H{"message": "Password updated. Sign in again on your devices."})
}
