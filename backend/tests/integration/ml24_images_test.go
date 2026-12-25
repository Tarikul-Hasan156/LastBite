package integration

import (
	"bytes"
	"context"
	"crypto/sha256"
	"lastbite/internal/ml"
	"lastbite/internal/model"
	"os"
	"testing"
	"time"
)

func TestML24PrimaryArchiveAndUnavailablePublication(t *testing.T) {
	f, s, c := ml24Fixture(t)
	ctx := context.Background()
	c.err = ml.ErrUnavailable
	input := f.input
	input.Status = "draft"
	input.Category = "fruit_vegetable"
	input.Title = "Controlled banana prototype"
	input.ImageOrder = nil
	p, e := s.Market.CreatePost(ctx, 1, input)
	if e != nil {
		t.Fatal(e)
	}
	s.Market.Config.MLPostIDs[p.ID] = true
	raw, e := os.ReadFile(os.Getenv("LASTBITE_ML_TEST_PRODUCE"))
	if e != nil {
		t.Fatal(e)
	}
	assets := []model.FoodImage{}
	for i := 0; i < 2; i++ {
		asset, e := s.Storage.Store(ctx, bytes.NewReader(raw))
		if e != nil {
			t.Fatal(e)
		}
		assets = append(assets, asset)
		p, e = s.Market.AddImage(ctx, 1, p.ID, p.Version, asset)
		if e != nil {
			t.Fatal(e)
		}
	}
	input.Status = "live"
	input.Version = p.Version
	p, e = s.Market.SavePost(ctx, 1, p.ID, input)
	if e != nil {
		t.Fatal("publication depended on inference", e)
	}
	if c.calls.Load() != 0 {
		t.Fatal("publication called inference")
	}
	id, e := s.Request(ctx, 1, p.ID, "banana", p.Version)
	if e != nil {
		t.Fatal(e)
	}
	c.err = nil
	if e = s.Process(ctx, id); e != nil {
		t.Fatal(e)
	}
	if c.imageID.Load() != p.Images[0].ID {
		t.Fatal("did not select primary image")
	}
	full, e := s.Storage.Open(assets[0].StorageKey)
	if e != nil {
		t.Fatal(e)
	}
	stored, e := os.ReadFile(full)
	if e != nil {
		t.Fatal(e)
	}
	if c.hash.Load().([32]byte) != sha256.Sum256(stored) {
		t.Fatal("did not assess full-size bytes")
	}
	input.Version = p.Version
	input.ImageOrder = []uint64{p.Images[1].ID, p.Images[0].ID}
	p, e = s.Market.SavePost(ctx, 1, p.ID, input)
	if e != nil {
		t.Fatal(e)
	}
	reports, _ := s.List(ctx, 1, p.ID)
	if reports[0].Current {
		t.Fatal("reordered result stayed current")
	}
	id, e = s.Request(ctx, 1, p.ID, "banana", p.Version)
	if e != nil {
		t.Fatal(e)
	}
	c.entered = make(chan struct{})
	c.release = make(chan struct{})
	done := make(chan error, 1)
	go func() { done <- s.Process(ctx, id) }()
	select {
	case <-c.entered:
	case <-time.After(5 * time.Second):
		t.Fatal("worker did not start")
	}
	edit, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	p, e = s.Market.RemoveImage(edit, 1, p.ID, p.Images[0].ID, p.Version)
	close(c.release)
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if e != nil {
		t.Fatal(e)
	}
	calls := c.calls.Load()
	reports, e = s.List(ctx, 1, p.ID)
	if e != nil || reports[0].Current || reports[0].PRotten != nil || reports[0].Status != "failed" {
		t.Fatal("obsolete cover result persisted", e)
	}
	if e = s.Process(ctx, id); e != nil || c.calls.Load() != calls {
		t.Fatal("archived image inferred", e)
	}
	mustExec(t, f.db, `UPDATE post_images SET mime_type='image/webp' WHERE post_id=? AND archived_at IS NULL`, p.ID)
	if _, e = s.Request(ctx, 1, p.ID, "banana", p.Version); e == nil {
		t.Fatal("unsupported stored format accepted")
	}
}
