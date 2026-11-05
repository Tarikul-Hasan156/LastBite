package ml

import (
	"context"
	"errors"
)

var ErrDisabled = errors.New("ML prediction is disabled")

type Request struct {
	PostID, ImageID      uint64
	Category, StorageKey string
}
type Result struct {
	Label        string
	Confidence   string
	ModelVersion string
}
type Client interface {
	Predict(context.Context, Request) (*Result, error)
}
type NoopClient struct{}

func (NoopClient) Predict(context.Context, Request) (*Result, error) { return nil, ErrDisabled }
