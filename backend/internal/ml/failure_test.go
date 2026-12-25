package ml

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestML24TimeoutSaturationAndAuthentication(t *testing.T) {
	status := 429
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if status == 0 {
			select {
			case <-r.Context().Done():
			case <-time.After(200 * time.Millisecond):
			}
			return
		}
		w.WriteHeader(status)
	}))
	defer server.Close()
	c, e := NewHTTPClient(server.URL, strings.Repeat("test-only-", 5), time.Second)
	if e != nil {
		t.Fatal(e)
	}
	_, e = c.Predict(context.Background(), Request{Image: []byte("fixture")})
	if !errors.Is(e, ErrSaturated) {
		t.Fatal("saturation mapping", e)
	}
	status = 401
	_, e = c.Predict(context.Background(), Request{Image: []byte("fixture")})
	if !errors.Is(e, ErrUnavailable) {
		t.Fatal("service authentication failure", e)
	}
	status = 0
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Millisecond)
	defer cancel()
	_, e = c.Predict(ctx, Request{Image: []byte("fixture")})
	if !errors.Is(e, ErrTimeout) {
		t.Fatal("deadline mapping", e)
	}
}
