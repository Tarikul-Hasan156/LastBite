package handler

import (
	"encoding/json"
	"github.com/gin-gonic/gin"
	"io"
	"lastbite/internal/authn"
	"lastbite/internal/identity"
	"lastbite/internal/middleware"
	"lastbite/internal/model"
	"lastbite/internal/ratelimit"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type Authentication struct {
	Service service.Authentication
	Limiter ratelimit.Limiter
}

const genericRegistration = "If these details can be registered, a verification email will arrive shortly."

func cookie(c *gin.Context, name, value string, maxAge int) {
	http.SetCookie(c.Writer, &http.Cookie{Name: name, Value: value, Path: "/", MaxAge: maxAge, HttpOnly: true, Secure: true, SameSite: http.SameSiteStrictMode})
}
func (h Authentication) limit(c *gin.Context, key string, n int, d time.Duration) bool {
	ok, e := h.Limiter.Allow(c.Request.Context(), key, n, d)
	if e != nil {
		middleware.Error(c, 503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable.")
		return false
	}
	if !ok {
		c.Header("Retry-After", "60")
		middleware.Error(c, 429, "RATE_LIMITED", "Too many attempts. Please try again later.")
		return false
	}
	return true
}
func (h Authentication) CSRF(c *gin.Context) {
	if origin := c.GetHeader("Origin"); (origin != "" && origin != h.Service.Config.Origin) || c.GetHeader("Sec-Fetch-Site") == "cross-site" {
		middleware.Error(c, 403, "FORBIDDEN", "Origin is not allowed.")
		return
	}
	raw := authn.Random()
	cookie(c, "__Host-lastbite_csrf", raw, 86400)
	c.Header("Cache-Control", "no-store")
	c.JSON(200, gin.H{"csrf_token": raw})
}
func decode(c *gin.Context, dst any) bool {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 6<<20)
	decoder := json.NewDecoder(c.Request.Body)
	decoder.DisallowUnknownFields()
	if decoder.Decode(dst) != nil {
		middleware.Error(c, 400, "INVALID_INPUT", "Check the submitted fields.")
		return false
	}
	var extra any
	if decoder.Decode(&extra) != io.EOF {
		middleware.Error(c, 400, "INVALID_INPUT", "Submit one JSON object.")
		return false
	}
	return true
}
func (h Authentication) Register(role model.Role) gin.HandlerFunc {
	return func(c *gin.Context) {
		if !h.limit(c, "register:"+c.ClientIP(), 10, time.Hour) {
			return
		}
		var data struct {
			Name     string `json:"name"`
			Email    string `json:"email"`
			Phone    string `json:"phone"`
			Password string `json:"password"`
			ShopName string `json:"shop_name"`
			Address  string `json:"address"`
		}
		in := repository.PublicUserInput{Role: role}
		var saved string
		if role == model.Seller {
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 6<<20)
			if c.Request.ParseMultipartForm(5<<20) != nil {
				middleware.Error(c, 400, "INVALID_INPUT", "Submit a verification document up to 5 MB.")
				return
			}
			defer c.Request.MultipartForm.RemoveAll()
			data.Name = c.PostForm("name")
			data.Email = c.PostForm("email")
			data.Phone = c.PostForm("phone")
			data.Password = c.PostForm("password")
			data.ShopName = c.PostForm("shop_name")
			data.Address = c.PostForm("address")
			kind := c.PostForm("document_type")
			if kind != "trade_license" && kind != "nid" {
				middleware.Error(c, 400, "INVALID_INPUT", "Choose a verification document type.")
				return
			}
			file, header, e := c.Request.FormFile("document")
			if e != nil {
				middleware.Error(c, 400, "INVALID_INPUT", "A verification document is required.")
				return
			}
			defer file.Close()
			if header.Size > 5<<20 {
				middleware.Error(c, 400, "INVALID_INPUT", "Choose a document up to 5 MB.")
				return
			}
			bytes, e := io.ReadAll(io.LimitReader(file, 5<<20+1))
			if e != nil || len(bytes) == 0 || len(bytes) > 5<<20 {
				middleware.Error(c, 400, "INVALID_INPUT", "Invalid document.")
				return
			}
			mime := http.DetectContentType(bytes)
			ext := ""
			switch mime {
			case "image/jpeg":
				ext = ".jpg"
			case "image/png":
				ext = ".png"
			case "application/pdf":
				ext = ".pdf"
			default:
				middleware.Error(c, 400, "INVALID_INPUT", "Use a PDF, JPEG or PNG document.")
				return
			}
			key := "verification/" + authn.Random() + ext
			root := h.Service.Config.PrivateRoot
			if os.MkdirAll(filepath.Join(root, "verification"), 0700) != nil {
				middleware.Error(c, 503, "AUTH_UNAVAILABLE", "Registration is temporarily unavailable.")
				return
			}
			saved = filepath.Join(root, filepath.FromSlash(key))
			if os.WriteFile(saved, bytes, 0600) != nil {
				middleware.Error(c, 503, "AUTH_UNAVAILABLE", "Registration is temporarily unavailable.")
				return
			}
			in.DocumentKey, in.DocumentMIME, in.DocumentType, in.DocumentSize = key, mime, kind, int64(len(bytes))
		} else {
			if !decode(c, &data) {
				return
			}
		}
		in.Name, in.Email, in.Phone, in.ShopName, in.Address = data.Name, data.Email, data.Phone, data.ShopName, data.Address
		if (role == model.Seller && (strings.TrimSpace(data.ShopName) == "" || strings.TrimSpace(data.Address) == "")) || strings.TrimSpace(data.Name) == "" || len([]rune(data.Name)) > 120 || len(data.Password) < 12 || len(data.Password) > 72 || len(data.ShopName) > 160 || len(data.Address) > 500 {
			if saved != "" {
				os.Remove(saved)
			}
			middleware.Error(c, 400, "INVALID_INPUT", "Provide a name and a password of 12 to 72 bytes, with valid account details.")
			return
		}
		if err := authn.ValidatePassword(data.Password); err != nil {
			if saved != "" {
				os.Remove(saved)
			}
			middleware.Error(c, 400, "INVALID_PASSWORD", err.Error())
			return
		}
		email, err := identity.Email(data.Email)
		_, phoneErr := identity.Phone(data.Phone)
		if err != nil || email == "" || phoneErr != nil {
			if saved != "" {
				os.Remove(saved)
			}
			middleware.Error(c, 400, "INVALID_INPUT", "Enter a valid email and optional phone number.")
			return
		}
		err = h.Service.Register(c.Request.Context(), in, data.Password)
		if saved != "" {
			var n int
			h.Service.DBUsers.DB.QueryRowContext(c.Request.Context(), `SELECT COUNT(*) FROM seller_verification_documents WHERE private_storage_key=?`, in.DocumentKey).Scan(&n)
			if err != nil || n == 0 {
				os.Remove(saved)
			}
		}
		if err != nil {
			middleware.Error(c, 503, "REGISTRATION_UNAVAILABLE", "Registration is temporarily unavailable. Please try again.")
			return
		}
		c.JSON(202, gin.H{"message": genericRegistration})
	}
}
func (h Authentication) Verify(c *gin.Context) {
	if !h.limit(c, "verify:"+c.ClientIP(), 30, time.Minute) {
		return
	}
	var data struct {
		Token string `json:"token"`
	}
	if !decode(c, &data) {
		return
	}
	if len(data.Token) != 43 || h.Service.DBUsers.VerifyEmail(c.Request.Context(), authn.Hash(data.Token)) != nil {
		middleware.Error(c, 400, "VERIFICATION_INVALID", "This verification link is invalid, expired or already used.")
		return
	}
	c.JSON(200, gin.H{"message": "Email verified. You can now sign in."})
}
func (h Authentication) Resend(c *gin.Context) {
	var data struct {
		Email string `json:"email"`
	}
	if !decode(c, &data) {
		return
	}
	if !h.limit(c, "resend-ip:"+c.ClientIP(), 10, time.Hour) || !h.limit(c, "resend-email:"+strings.ToLower(strings.TrimSpace(data.Email)), 3, time.Hour) {
		return
	}
	if h.Service.Resend(c.Request.Context(), data.Email) != nil {
		middleware.Error(c, 503, "EMAIL_UNAVAILABLE", "Email delivery is temporarily unavailable.")
		return
	}
	c.JSON(202, gin.H{"message": "If this account needs verification, an email will arrive shortly."})
}
func (h Authentication) Login(admin bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		var data struct {
			Identifier string `json:"identifier"`
			Password   string `json:"password"`
		}
		if !decode(c, &data) {
			return
		}
		normalized, _, _ := identity.Login(data.Identifier)
		if !h.limit(c, "login-ip:"+c.ClientIP(), 30, 15*time.Minute) || !h.limit(c, "login-identifier:"+normalized, 5, 15*time.Minute) {
			return
		}
		access, refresh, user, err := h.Service.Login(c.Request.Context(), data.Identifier, data.Password, admin)
		if err != nil {
			middleware.Error(c, 401, "INVALID_CREDENTIALS", "Unable to sign in. Check your credentials, verify your email and try again.")
			return
		}
		cookie(c, "__Host-lastbite_access", access, 900)
		cookie(c, "__Host-lastbite_refresh", refresh, 30*86400)
		c.JSON(200, gin.H{"user": user})
	}
}
func (h Authentication) Refresh(c *gin.Context) {
	if !h.limit(c, "refresh:"+c.ClientIP(), 60, time.Minute) {
		return
	}
	raw, _ := c.Cookie("__Host-lastbite_refresh")
	access, refresh, user, err := h.Service.Refresh(c.Request.Context(), raw)
	if err != nil {
		cookie(c, "__Host-lastbite_access", "", -1)
		cookie(c, "__Host-lastbite_refresh", "", -1)
		middleware.Error(c, 401, "UNAUTHENTICATED", "Please sign in.")
		return
	}
	cookie(c, "__Host-lastbite_access", access, 900)
	cookie(c, "__Host-lastbite_refresh", refresh, 30*86400)
	c.JSON(200, gin.H{"user": user})
}
func (h Authentication) Logout(c *gin.Context) {
	raw, _ := c.Cookie("__Host-lastbite_refresh")
	if raw != "" {
		if err := h.Service.Sessions.Revoke(c.Request.Context(), authn.Hash(raw)); err != nil {
			middleware.Error(c, 503, "LOGOUT_UNAVAILABLE", "Could not sign out. Please try again.")
			return
		}
	}
	cookie(c, "__Host-lastbite_access", "", -1)
	cookie(c, "__Host-lastbite_refresh", "", -1)
	c.JSON(200, gin.H{"message": "Signed out."})
}
func (h Authentication) Me(c *gin.Context) {
	u, e := h.Service.Public(c.Request.Context(), middleware.Account(c))
	if e != nil {
		middleware.Error(c, 401, "UNAUTHENTICATED", "Please sign in.")
		return
	}
	c.JSON(200, gin.H{"user": u})
}
