package ml

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"math"
	"mime/multipart"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const ModelID = "lastbite-resnet18-epoch9-87c86425789b"
const Notice = "Visual estimate only. This model cannot determine whether food is safe to eat."

var ErrUnavailable = errors.New("ML unavailable")
var ErrTimeout = errors.New("ML request timed out")
var ErrInvalidImage = errors.New("invalid ML image")
var ErrSaturated = errors.New("ML saturated")
var ErrInvalidResponse = errors.New("invalid ML response")

type HTTPClient struct {
	endpoint, token string
	client          *http.Client
}

// Only literal loopback/private IP endpoints are accepted: no DNS rebinding,
// redirects, environment proxies, caller URLs or browser credentials.
func NewHTTPClient(endpoint, token string, timeout time.Duration) (*HTTPClient, error) {
	u, e := url.Parse(endpoint)
	if e != nil || u.Scheme != "http" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Path != "" && u.Path != "/") || len(token) < 32 || len(token) > 256 || strings.ContainsAny(token, "\r\n") || timeout < time.Second || timeout > 30*time.Second {
		return nil, errors.New("invalid private ML configuration")
	}
	ip := net.ParseIP(u.Hostname())
	if ip == nil || (!ip.IsLoopback() && !ip.IsPrivate()) {
		return nil, errors.New("literal private ML address required")
	}
	tr := &http.Transport{Proxy: nil, DialContext: (&net.Dialer{Timeout: 2 * time.Second}).DialContext, MaxConnsPerHost: 1, MaxIdleConnsPerHost: 1, IdleConnTimeout: 30 * time.Second, ResponseHeaderTimeout: timeout, DisableCompression: true}
	return &HTTPClient{strings.TrimRight(endpoint, "/") + "/internal/v1/predict", token, &http.Client{Transport: tr, Timeout: timeout, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}, nil
}

func (c *HTTPClient) Predict(ctx context.Context, in Request) (*Result, error) {
	if len(in.Image) == 0 || len(in.Image) > 8<<20 {
		return nil, ErrInvalidImage
	}
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	part, e := w.CreateFormFile("image", "image")
	if e != nil {
		return nil, ErrInvalidImage
	}
	if _, e = part.Write(in.Image); e != nil {
		return nil, ErrInvalidImage
	}
	if e = w.Close(); e != nil {
		return nil, ErrInvalidImage
	}
	req, e := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, &body)
	if e != nil {
		return nil, ErrUnavailable
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Content-Type", w.FormDataContentType())
	response, e := c.client.Do(req)
	if e != nil {
		var networkError net.Error
		if errors.Is(e, context.DeadlineExceeded) || (errors.As(e, &networkError) && networkError.Timeout()) {
			return nil, ErrTimeout
		}
		return nil, ErrUnavailable
	}
	defer response.Body.Close()
	switch response.StatusCode {
	case 200:
	case 429:
		return nil, ErrSaturated
	case 400, 413, 415, 422:
		return nil, ErrInvalidImage
	default:
		return nil, ErrUnavailable
	}
	raw, e := io.ReadAll(io.LimitReader(response.Body, 4097))
	if e != nil || len(raw) > 4096 {
		return nil, ErrInvalidResponse
	}
	// encoding/json otherwise accepts repeated keys with last-value semantics.
	keys := json.NewDecoder(bytes.NewReader(raw))
	start, e := keys.Token()
	if e != nil || start != json.Delim('{') {
		return nil, ErrInvalidResponse
	}
	seen := map[string]bool{}
	for keys.More() {
		key, e := keys.Token()
		name, ok := key.(string)
		if e != nil || !ok || seen[name] {
			return nil, ErrInvalidResponse
		}
		seen[name] = true
		var value json.RawMessage
		if keys.Decode(&value) != nil {
			return nil, ErrInvalidResponse
		}
	}
	if _, e = keys.Token(); e != nil {
		return nil, ErrInvalidResponse
	}
	var wire struct {
		ModelID    *string  `json:"model_id"`
		Label      *string  `json:"label"`
		P          *float64 `json:"p_rotten"`
		Confidence *float64 `json:"confidence"`
		Notice     *string  `json:"notice"`
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&wire) != nil || wire.ModelID == nil || wire.Label == nil || wire.P == nil || wire.Confidence == nil || wire.Notice == nil {
		return nil, ErrInvalidResponse
	}
	var extra any
	if decoder.Decode(&extra) != io.EOF {
		return nil, ErrInvalidResponse
	}
	p := *wire.P
	label := "fresh"
	if p >= .5 {
		label = "rotten"
	}
	if math.IsNaN(p) || math.IsInf(p, 0) || p < 0 || p > 1 || *wire.ModelID != ModelID || *wire.Label != label || *wire.Notice != Notice || *wire.Confidence != math.Max(p, 1-p) {
		return nil, ErrInvalidResponse
	}
	return &Result{Label: *wire.Label, Confidence: *wire.Confidence, PRotten: p, ModelID: *wire.ModelID, ModelVersion: *wire.ModelID, Notice: *wire.Notice}, nil
}
