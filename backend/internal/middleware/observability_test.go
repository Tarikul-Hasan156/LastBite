package middleware

import (
	"bytes"
	"github.com/gin-gonic/gin"
	"log/slog"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestObservabilityRedactsAndRecovers(t *testing.T) {
	var output bytes.Buffer
	old := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&output, nil)))
	defer slog.SetDefault(old)
	r := gin.New()
	r.Use(Observability())
	r.GET("/private/:id", func(c *gin.Context) { panic("secret-panic-content") })
	w := httptest.NewRecorder()
	q := httptest.NewRequest("GET", "/private/secret-resource?token=secret-query", nil)
	q.Header.Set("Authorization", "secret-header")
	r.ServeHTTP(w, q)
	if w.Code != 500 || len(w.Header().Get("X-Request-ID")) != 36 {
		t.Fatal("safe recovery/request id failed")
	}
	for _, secret := range []string{"secret-panic-content", "secret-resource", "secret-query", "secret-header"} {
		if strings.Contains(output.String()+w.Body.String(), secret) {
			t.Fatal("sensitive request data leaked")
		}
	}
	if !strings.Contains(output.String(), "/private/:id") {
		t.Fatal("route template missing")
	}
}
