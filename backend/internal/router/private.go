package router

import (
	"github.com/gin-gonic/gin"
	"lastbite/internal/middleware"
	"os"
	"path/filepath"
	"strings"
)

func servePrivate(c *gin.Context, root, key, mime string) {
	if !strings.HasPrefix(key, "verification/") || strings.Contains(key, "..") || strings.ContainsAny(key, ":\\") {
		middleware.Error(c, 404, "NOT_FOUND", "Document not found.")
		return
	}
	base, e := filepath.Abs(root)
	if e != nil {
		middleware.Error(c, 404, "NOT_FOUND", "Document not found.")
		return
	}
	path := filepath.Join(base, filepath.FromSlash(key))
	resolved, e := filepath.EvalSymlinks(path)
	if e != nil || !strings.HasPrefix(resolved, base+string(os.PathSeparator)) {
		middleware.Error(c, 404, "NOT_FOUND", "Document not found.")
		return
	}
	c.Header("Content-Type", mime)
	c.Header("Content-Disposition", "attachment; filename=verification-document")
	c.Header("Content-Security-Policy", "sandbox")
	c.File(resolved)
}
