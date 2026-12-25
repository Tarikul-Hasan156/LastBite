package router

import (
	"bytes"
	"github.com/gin-gonic/gin"
	"image"
	"image/jpeg"
	"image/png"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestPrivateDocumentFormatsAndContainment(t *testing.T) {
	gin.SetMode(gin.TestMode)
	root := t.TempDir()
	os.Mkdir(filepath.Join(root, "verification"), 0700)
	var p, j bytes.Buffer
	png.Encode(&p, image.NewRGBA(image.Rect(0, 0, 2, 2)))
	jpeg.Encode(&j, image.NewRGBA(image.Rect(0, 0, 2, 2)), nil)
	for _, tc := range []struct {
		name, mime, ext string
		data            []byte
	}{{"pdf", "application/pdf", "pdf", []byte("%PDF-1.4\nfixture\n%%EOF")}, {"jpeg", "image/jpeg", "jpg", j.Bytes()}, {"png", "image/png", "png", p.Bytes()}} {
		t.Run(tc.name, func(t *testing.T) {
			os.WriteFile(filepath.Join(root, "verification", tc.name), tc.data, 0600)
			for _, preview := range []bool{false, true} {
				url := "/documents/17"
				disposition := "attachment"
				if preview {
					url += "?preview=1"
					disposition = "inline"
				}
				r := gin.New()
				r.GET("/documents/:document", func(c *gin.Context) { servePrivate(c, root, "verification/"+tc.name, tc.mime) })
				w := httptest.NewRecorder()
				r.ServeHTTP(w, httptest.NewRequest("GET", url, nil))
				if w.Code != 200 || !bytes.Equal(w.Body.Bytes(), tc.data) {
					t.Fatal("document changed or rejected")
				}
				if w.Header().Get("Content-Disposition") != disposition+`; filename="verification-document-17.`+tc.ext+`"` {
					t.Fatal("incorrect filename")
				}
				if !strings.Contains(w.Header().Get("Cache-Control"), "no-store") || w.Header().Get("Content-Type") != tc.mime || !strings.Contains(w.Header().Get("Content-Security-Policy"), "sandbox") {
					t.Fatal("unsafe document headers")
				}
			}
		})
	}
	os.WriteFile(filepath.Join(root, "verification", "html"), []byte("<html><script>alert(1)</script></html>"), 0600)
	for _, tc := range []struct {
		key, mime string
		status    int
	}{{"verification/html", "application/pdf", 415}, {"verification/html", "text/html", 415}, {"verification/../../outside", "application/pdf", 404}, {"verification/missing", "application/pdf", 404}} {
		r := gin.New()
		r.GET("/documents/:document", func(c *gin.Context) { servePrivate(c, root, tc.key, tc.mime) })
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest("GET", "/documents/17", nil))
		if w.Code != tc.status {
			t.Fatal("unsafe path/type accepted")
		}
	}
}
