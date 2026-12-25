package ml

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestHTTPContract(t *testing.T) {
	token := strings.Repeat("x", 40)
	status := 200
	raw := []byte{}
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/internal/v1/predict" || r.Header.Get("Authorization") != "Bearer "+token {
			t.Error("private contract")
		}
		if e := r.ParseMultipartForm(1024); e != nil {
			t.Error(e)
		}
		defer r.MultipartForm.RemoveAll()
		f, _, e := r.FormFile("image")
		if e != nil {
			t.Error(e)
		} else {
			f.Close()
		}
		w.WriteHeader(status)
		w.Write(raw)
	}))
	defer s.Close()
	c, e := NewHTTPClient(s.URL, token, time.Second)
	if e != nil {
		t.Fatal(e)
	}
	result := map[string]any{"model_id": ModelID, "label": "rotten", "p_rotten": .7777188962166874, "confidence": .7777188962166874, "notice": Notice}
	raw, _ = json.Marshal(result)
	out, e := c.Predict(context.Background(), Request{Image: []byte("fixture")})
	if e != nil || out.PRotten != result["p_rotten"] {
		t.Fatal("precision", e)
	}
	for _, code := range []int{429, 503, 401, 422} {
		status = code
		_, e = c.Predict(context.Background(), Request{Image: []byte("fixture")})
		if e == nil {
			t.Fatal("accepted failure", code)
		}
	}
	status = 200
	for _, v := range []string{`{}`, `{"model_id":"wrong"}`, strings.Repeat("x", 4097)} {
		raw = []byte(v)
		if _, e = c.Predict(context.Background(), Request{Image: []byte("fixture")}); !errors.Is(e, ErrInvalidResponse) {
			t.Fatal("invalid response", e)
		}
	}
	if _, e = (NoopClient{}).Predict(context.Background(), Request{}); !errors.Is(e, ErrDisabled) {
		t.Fatal(e)
	}
	for _, endpoint := range []string{"https://example.com", "http://169.254.169.254", "http://localhost:18090", "http://127.0.0.1/path"} {
		if _, e = NewHTTPClient(endpoint, token, time.Second); e == nil {
			t.Fatal("unsafe configuration", endpoint)
		}
	}
}
