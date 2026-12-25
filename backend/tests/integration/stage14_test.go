package integration

import (
	"context"
	"fmt"
	"lastbite/internal/ml"
	"testing"
	"time"
)

func TestStage14(t *testing.T) {
	f, s, c := ml24Fixture(t)
	ctx := context.Background()
	up(t, f.db, 25, 25)
	s.Market.Config.PublicReports = true
	m := s.Market
	old, e := m.GetPost(ctx, f.post.ID, 0, true)
	if e != nil || old.Freshness != nil {
		t.Fatal("historical exposure", e)
	}
	in := f.input
	in.Category = "fruit_vegetable"
	in.Status = "draft"
	p, e := m.CreatePost(ctx, 1, in)
	if e != nil {
		t.Fatal(e)
	}
	m.Config.MLPostIDs[p.ID] = true
	mustExec(t, f.db, "INSERT INTO post_images(post_id,storage_key,thumbnail_storage_key,mime_type,size_bytes,width_px,height_px,sha256,sort_order) SELECT ?,CONCAT('posts/test-',id,'.jpg'),CONCAT('posts/test-thumb-',id,'.jpg'),mime_type,size_bytes,width_px,height_px,sha256,0 FROM post_images WHERE post_id=?", p.ID, old.ID)
	in.Version = p.Version
	in.Status = "live"
	if _, e = m.SavePost(ctx, 1, p.ID, in); e == nil {
		t.Fatal("undeclared publication")
	}
	typ := "banana"
	in.Produce = &typ
	in.Status = "draft"
	p, e = m.SavePost(ctx, 1, p.ID, in)
	if e != nil {
		t.Fatal(e)
	}
	in.Version = p.Version
	in.Status = "live"
	if _, e = m.SavePost(ctx, 1, p.ID, in); e == nil {
		t.Fatal("missing assessment")
	}
	id, e := s.Request(ctx, 1, p.ID, typ, p.Version)
	if e != nil {
		t.Fatal(e)
	}
	in.Reviewed = fmt.Sprint(id)
	if _, e = m.SavePost(ctx, 1, p.ID, in); e == nil {
		t.Fatal("pending published")
	}
	if _, e = m.GetPost(ctx, p.ID, 0, true); e == nil {
		t.Fatal("draft visible")
	}
	mustExec(t, f.db, "UPDATE ml_reports SET status='assessed',label='rotten',p_rotten=.9,raw_confidence=.9,confidence=.9,notice=?,assessed_at=NOW() WHERE id=?", ml.Notice, id)
	in.Status = "draft"
	in.Description = "unrelated edit"
	in.Reviewed = ""
	p, e = m.SavePost(ctx, 1, p.ID, in)
	if e != nil {
		t.Fatal(e)
	}
	if next, e := s.Request(ctx, 1, p.ID, typ, p.Version); e != nil || next != id {
		t.Fatal("lost valid report", e)
	}
	in.Status = "live"
	in.Version = p.Version
	in.Reviewed = fmt.Sprint(id)
	// A concurrent double publish must have exactly one winner.
	concurrent := make(chan error, 2)
	for range 2 {
		go func() { _, err := m.SavePost(ctx, 1, p.ID, in); concurrent <- err }()
	}
	a, b := <-concurrent, <-concurrent
	if (a == nil) == (b == nil) {
		t.Fatal("expected one publisher", a, b)
	}
	p, e = m.GetPost(ctx, p.ID, 1, false)
	if e != nil {
		t.Fatal(e)
	}
	in.Version = p.Version
	p, e = m.SavePost(ctx, 1, p.ID, in)
	if e != nil {
		t.Fatal(e)
	}
	pub, e := m.GetPost(ctx, p.ID, 0, true)
	if e != nil || pub.Freshness == nil || pub.Freshness.Label != "rotten" || pub.Freshness.Score != .9 || c.calls.Load() != 0 {
		t.Fatal("public mismatch", e)
	}
	in.Version = p.Version
	typ = "tomato"
	in.Reviewed = ""
	p, e = m.SavePost(ctx, 1, p.ID, in)
	if e != nil {
		t.Fatal(e)
	}
	pub, e = m.GetPost(ctx, p.ID, 0, true)
	if e != nil || pub.Freshness != nil {
		t.Fatal("produce stale", e)
	}
	mustExec(t, f.db, "UPDATE posts SET status='hidden' WHERE id=?", p.ID)
	if _, e = m.GetPost(ctx, p.ID, 0, true); e == nil {
		t.Fatal("hidden")
	}
}

func TestStage14StaleAndRetry(t *testing.T) {
	f, s, c := ml24Fixture(t)
	up(t, f.db, 25, 25)
	s.Market.Config.PublicReports = true
	ctx := context.Background()
	p := f.post
	choice := "banana"
	in := f.input
	in.Version = p.Version
	in.Category = "fruit_vegetable"
	in.Produce = &choice
	p, e := s.Market.SavePost(ctx, 1, p.ID, in)
	if e != nil {
		t.Fatal(e)
	}
	id, e := s.Request(ctx, 1, p.ID, choice, p.Version)
	if e != nil {
		t.Fatal(e)
	}
	c.err = ml.ErrInvalidImage
	if e = s.Process(ctx, id); e != nil {
		t.Fatal(e)
	}
	c.err = nil
	again, e := s.Request(ctx, 1, p.ID, choice, p.Version, fmt.Sprint(id))
	if e != nil || again != id {
		t.Fatal(e)
	}
	c.entered = make(chan struct{})
	c.release = make(chan struct{})
	done := make(chan error, 1)
	go func() { done <- s.Process(ctx, id) }()
	select {
	case <-c.entered:
	case <-time.After(5 * time.Second):
		t.Fatal("retry not dispatched")
	}
	in.Version = p.Version
	choice = "orange"
	_, e = s.Market.SavePost(ctx, 1, p.ID, in)
	close(c.release)
	if err := <-done; err != nil || e != nil {
		t.Fatal(err, e)
	}
	rows, e := s.List(ctx, 1, p.ID)
	if e != nil || len(rows) != 1 || rows[0].Current || rows[0].PRotten != nil {
		t.Fatal("late overwrite", e)
	}
}
