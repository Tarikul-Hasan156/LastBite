package ml

import (
	"context"
	"errors"
)

var ErrDisabled = errors.New("ML prediction is disabled")

type Request struct {
	PostID, ImageID      uint64
	Category, StorageKey string
	Image                []byte
}
type Result struct {
	Label        string  `json:"label"`
	Confidence   float64 `json:"confidence"`
	ModelVersion string  `json:"-"`
	ModelID      string  `json:"model_id"`
	PRotten      float64 `json:"p_rotten"`
	Notice       string  `json:"notice"`
}
type Client interface {
	Predict(context.Context, Request) (*Result, error)
}
type NoopClient struct{}

func (NoopClient) Predict(context.Context, Request) (*Result, error) { return nil, ErrDisabled }
