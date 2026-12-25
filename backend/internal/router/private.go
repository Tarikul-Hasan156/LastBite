package router

import (
	"fmt"
	"github.com/gin-gonic/gin"
	"io"
	"lastbite/internal/middleware"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

func servePrivate(c *gin.Context, root, key, storedMIME string) {
	c.Header("Cache-Control", "private, no-store, max-age=0")
	c.Header("Pragma", "no-cache")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Referrer-Policy", "no-referrer")
	if !strings.HasPrefix(key, "verification/") || strings.Contains(key, "..") || strings.ContainsAny(key, ":\\") {
		privateMissing(c)
		return
	}
	base, e := filepath.Abs(root)
	if e != nil {
		privateMissing(c)
		return
	}
	resolved, e := filepath.EvalSymlinks(filepath.Join(base, filepath.FromSlash(key)))
	if e != nil || !strings.HasPrefix(resolved, base+string(os.PathSeparator)) {
		privateMissing(c)
		return
	}
	file, e := os.Open(resolved)
	if e != nil {
		privateMissing(c)
		return
	}
	defer file.Close()
	info, e := file.Stat()
	if e != nil || !info.Mode().IsRegular() || info.Size() > 5<<20 {
		privateMissing(c)
		return
	}
	data, e := io.ReadAll(io.LimitReader(file, (5<<20)+1))
	if e != nil || len(data) == 0 || len(data) > 5<<20 {
		privateMissing(c)
		return
	}
	ext := map[string]string{"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png"}[storedMIME]
	if ext == "" || http.DetectContentType(data) != storedMIME {
		middleware.Error(c, 415, "UNSUPPORTED_DOCUMENT", "This document is not a supported PDF, JPEG or PNG file.")
		return
	}
	disposition := "attachment"
	if c.Query("preview") == "1" {
		disposition = "inline"
	} else if c.Query("preview") != "" {
		middleware.Error(c, 400, "INVALID_INPUT", "Invalid document preview request.")
		return
	}
	// Binary content is fetched into a canvas/image viewer, never framed as active content.
	c.Header("Content-Security-Policy", "default-src 'none'; sandbox; frame-ancestors 'none'")
	c.Header("X-Frame-Options", "DENY")
	c.Header("Content-Disposition", fmt.Sprintf("%s; filename=\"verification-document-%s.%s\"", disposition, c.Param("document"), ext))
	c.Data(200, storedMIME, data)
}
func privateMissing(c *gin.Context) { middleware.Error(c, 404, "NOT_FOUND", "Document not found.") }
