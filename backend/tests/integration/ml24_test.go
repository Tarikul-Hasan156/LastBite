package integration

import (
	"bytes"
	"context"
	"crypto/sha256"

	"fmt"
	"io"
	"lastbite/internal/jobs"
	"lastbite/internal/ml"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"lastbite/internal/storage"
	"net"
	"net/url"
	"os"
	"sync/atomic"
	"testing"
	"time"
)

type ml24Client struct {
	calls            atomic.Int32
	imageID          atomic.Uint64
	hash             atomic.Value
	err              error
	entered, release chan struct{}
}

func (c *ml24Client) Predict(ctx context.Context, r ml.Request) (*ml.Result, error) {
	c.calls.Add(1)
	c.imageID.Store(r.ImageID)
	c.hash.Store(sha256.Sum256(r.Image))
	if c.entered != nil {
		close(c.entered)
		select {
		case <-c.release:
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	if c.err != nil {
		return nil, c.err
	}
	return &ml.Result{ModelID: ml.ModelID, ModelVersion: ml.ModelID, Label: "rotten", PRotten: .7777188962166874, Confidence: .7777188962166874, Notice: ml.Notice}, nil
}

func ml24Fixture(t *testing.T) (*claimFixture, service.ML, *ml24Client) {
	t.Helper()
	f := claimsFixture(t, 5, 2, false)
	up(t, f.db, 21, 24)
	m := f.service.Market
	m.Config.MLEnabled = true
	m.Config.MLPostIDs = map[uint64]bool{f.post.ID: true}
	m.Config.MediaRoot = t.TempDir()
	m.Config.MaxImageBytes = 8 << 20
	m.Config.MaxImagePixels = 16000000
	m.Config.MaxImageSide = 1600
	m.Config.ThumbnailSide = 400
	disk := storage.NewDisk(m.Config)
	raw, e := os.ReadFile(os.Getenv("LASTBITE_ML_TEST_PRODUCE"))
	if e != nil {
		t.Fatal("authorized local supported-produce asset required", e)
	}
	asset, e := disk.Store(context.Background(), bytes.NewReader(raw))
	if e != nil {
		t.Fatal(e)
	}
	mustExec(t, f.db, `UPDATE posts SET food_category='fruit_vegetable' WHERE id=?`, f.post.ID)
	mustExec(t, f.db, `UPDATE post_images SET storage_key=?,thumbnail_storage_key=?,mime_type=?,size_bytes=?,width_px=?,height_px=?,sha256=? WHERE post_id=?`, asset.StorageKey, asset.ThumbnailKey, asset.MIME, asset.Size, asset.Width, asset.Height, asset.SHA256, f.post.ID)
	client := &ml24Client{}
	return f, service.ML{Market: m, Client: client, Storage: disk}, client
}
func TestML24DurabilityStaleAndRecovery(t *testing.T) {
	f, s, c := ml24Fixture(t)
	ctx := context.Background()
	post := f.post.ID
	v := f.post.Version
	if _, e := s.Request(ctx, 2, post, "banana", v); e == nil {
		t.Fatal("ownership bypass")
	}
	if _, e := s.Request(ctx, 1, post, "unknown", v); e == nil {
		t.Fatal("unsupported declaration")
	}
	id, e := s.Request(ctx, 1, post, "banana", v)
	if e != nil {
		t.Fatal(e)
	}
	paused := s
	paused.Market.Config.MLEnabled = false
	if e = paused.Process(ctx, id); e != nil || c.calls.Load() != 0 {
		t.Fatal("disabled pending dispatched", e)
	}
	again, e := s.Request(ctx, 1, post, "banana", v)
	if e != nil || again != id {
		t.Fatal("duplicate generation")
	}
	rows, e := (repository.MLReports{DB: f.db}).Due(ctx)
	if e != nil || len(rows) != 1 {
		t.Fatal("durable intent", e)
	}
	if e = s.Process(ctx, id); e != nil {
		t.Fatal(e)
	}
	if e = s.Process(ctx, id); e != nil || c.calls.Load() != 1 {
		t.Fatal("duplicate delivery", e)
	}
	reports, e := s.List(ctx, 1, post)
	if e != nil || len(reports) != 1 || reports[0].PRotten == nil || *reports[0].PRotten != .7777188962166874 || !reports[0].Current {
		t.Fatal("precise persistence", e)
	}
	var visible int
	f.db.QueryRow(`SELECT is_visible FROM ml_reports WHERE id=?`, id).Scan(&visible)
	if visible != 0 {
		t.Fatal("public exposure")
	}
	// Changing category invalidates within the existing edit transaction.
	categoryInput := f.input
	categoryInput.Version = v
	categoryInput.Category = "bakery"
	if _, e = s.Market.SavePost(ctx, 1, post, categoryInput); e != nil {
		t.Fatal(e)
	}
	reports, _ = s.List(ctx, 1, post)
	if reports[0].Current {
		t.Fatal("category invalidation")
	}
	categoryInput.Version = v + 1
	if _, err := s.Request(ctx, 1, post, "banana", v+1); err == nil {
		t.Fatal("bakery accepted")
	}
	categoryInput.Category = "fruit_vegetable"
	if _, e = s.Market.SavePost(ctx, 1, post, categoryInput); e != nil {
		t.Fatal(e)
	}
	v += 2
	// Real post edit hook invalidates prior generation; remote inference holds no lock.
	input := f.input
	input.Category = "fruit_vegetable"
	input.Version = v
	input.Description = "controlled banana edit"
	updated, e := s.Market.SavePost(ctx, 1, post, input)
	if e != nil {
		t.Fatal(e)
	}
	id, e = s.Request(ctx, 1, post, "banana", updated.Version)
	if e != nil {
		t.Fatal(e)
	}
	c.entered = make(chan struct{})
	c.release = make(chan struct{})
	done := make(chan error, 1)
	go func() { done <- s.Process(ctx, id) }()
	<-c.entered
	if e = s.Process(ctx, id); e != nil {
		t.Fatal("duplicate in-flight delivery", e)
	}
	if c.calls.Load() != 2 {
		t.Fatal("duplicate in-flight inference")
	}
	input.Version = updated.Version
	input.Description = "replacement while inference active"
	editCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	if _, e = s.Market.SavePost(editCtx, 1, post, input); e != nil {
		t.Fatal("inference held transaction", e)
	}
	close(c.release)
	if e = <-done; e != nil {
		t.Fatal(e)
	}
	reports, e = s.List(ctx, 1, post)
	if e != nil || reports[0].Current || reports[0].Status != "failed" {
		t.Fatal("stale result made current", e)
	}
	current, e := s.Market.GetPost(ctx, post, 1, false)
	if e != nil {
		t.Fatal(e)
	}
	id, e = s.Request(ctx, 1, post, "banana", current.Version)
	if e != nil {
		t.Fatal(e)
	}
	// Recover an expired lease (crash) and transient saturation with DB backoff.
	c.entered = nil
	c.err = ml.ErrSaturated
	mustExec(t, f.db, `UPDATE ml_reports SET lease_until=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE id=?`, id)
	if e = s.Process(ctx, id); e != nil {
		t.Fatal(e)
	}
	reports, _ = s.List(ctx, 1, post)
	if reports[0].Status != "pending" || reports[0].Attempts != 1 {
		t.Fatal("retry state")
	}
	calls := c.calls.Load()
	if e = s.Process(ctx, id); e != nil || c.calls.Load() != calls {
		t.Fatal("backoff ignored")
	}
	mustExec(t, f.db, `UPDATE ml_reports SET next_attempt_at=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE id=?`, id)
	c.err = ml.ErrInvalidImage
	if e = s.Process(ctx, id); e != nil {
		t.Fatal(e)
	}
	reports, _ = s.List(ctx, 1, post)
	if reports[0].Status != "failed" {
		t.Fatal("permanent error retried")
	}
	disabled := s
	disabled.Market.Config.MLEnabled = false
	calls = c.calls.Load()
	if e = disabled.Process(ctx, id); e != nil || c.calls.Load() != calls {
		t.Fatal("disabled dispatched")
	}
	if _, e = disabled.Request(ctx, 1, post, "banana", current.Version); e == nil {
		t.Fatal("disabled request")
	}
}

func TestML24AsynqReconciliation(t *testing.T) {
	f, s, c := ml24Fixture(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	id, e := s.Request(ctx, 1, f.post.ID, "banana", f.post.Version)
	if e != nil {
		t.Fatal(e)
	}
	redisURL := os.Getenv("LASTBITE_TEST_REDIS_URL")
	if redisURL == "" {
		t.Fatal("isolated Redis required")
	}
	queue := "ml24-" + fmt.Sprint(time.Now().UnixNano())
	// Interrupt only this worker's loopback connection, never the Redis server.
	u, err := url.Parse(redisURL)
	if err != nil || u.Hostname() != "127.0.0.1" || u.Path != "/2" {
		t.Fatal("isolated Redis DB 2 required")
	}
	target := u.Host
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	var online atomic.Bool
	var refused atomic.Int32
	go func() {
		for {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			if !online.Load() {
				refused.Add(1)
				conn.Close()
				continue
			}
			go func(src net.Conn) {
				defer src.Close()
				dst, err := net.DialTimeout("tcp", target, time.Second)
				if err != nil {
					return
				}
				defer dst.Close()
				go func() { io.Copy(dst, src); dst.Close() }()
				io.Copy(src, dst)
			}(conn)
		}
	}()
	u.Host = listener.Addr().String()
	redisURL = u.String()
	done, e := jobs.RunML(ctx, redisURL, s, queue)
	if e != nil {
		t.Fatal(e)
	}
	time.Sleep(1500 * time.Millisecond)
	due, err := (repository.MLReports{DB: f.db}).Due(ctx)
	if err != nil || len(due) != 1 || refused.Load() == 0 || c.calls.Load() != 0 {
		t.Fatal("intent lost during Redis interruption", err)
	}
	online.Store(true)
	deadline := time.Now().Add(15 * time.Second)
	for time.Now().Before(deadline) {
		var status string
		f.db.QueryRow(`SELECT status FROM ml_reports WHERE id=?`, id).Scan(&status)
		if status == "assessed" {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	cancel()
	<-done
	var status string
	if e = f.db.QueryRow(`SELECT status FROM ml_reports WHERE id=?`, id).Scan(&status); e != nil || status != "assessed" || c.calls.Load() != 1 {
		t.Fatal("queue reconciliation", status, e)
	}
	// Restart the worker: terminal generation must not infer again.
	ctx2, cancel2 := context.WithCancel(context.Background())
	done, e = jobs.RunML(ctx2, redisURL, s, queue)
	if e != nil {
		t.Fatal(e)
	}
	time.Sleep(time.Second)
	cancel2()
	<-done
	if c.calls.Load() != 1 {
		t.Fatal("restart duplicated terminal inference")
	}
}

func TestML24MigrationAndRetryBudget(t *testing.T) {
	f := claimsFixture(t, 5, 2, false)
	up(t, f.db, 21, 23)
	mustExec(t, f.db, "INSERT INTO ml_reports(post_id,image_id,status,is_visible) SELECT post_id,id,'pending',0 FROM post_images WHERE post_id=?", f.post.ID)
	up(t, f.db, 24, 24)
	var n int
	for _, q := range []string{
		"SELECT COUNT(*) FROM ml_reports WHERE generation IS NULL AND status='pending' AND is_current=0",
		"SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='ml_reports' AND index_name='uq_ml_generation' AND non_unique=0",
		"SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='ml_reports' AND index_name='idx_ml_dispatch'",
	} {
		if err := f.db.QueryRow(q).Scan(&n); err != nil || n != 1 {
			t.Fatal(q, n, err)
		}
	}
	rejectSQL(t, f.db, "UPDATE ml_reports SET p_rotten=1.1")
	rejectSQL(t, f.db, "UPDATE ml_reports SET raw_confidence=-0.01")
	fixture, s, c := ml24Fixture(t)
	ctx := context.Background()
	id, e := s.Request(ctx, 1, fixture.post.ID, "banana", fixture.post.Version)
	if e != nil {
		t.Fatal(e)
	}
	c.err = ml.ErrUnavailable
	for i := 0; i < 4; i++ {
		mustExec(t, fixture.db, "UPDATE ml_reports SET next_attempt_at=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE id=?", id)
		if e = s.Process(ctx, id); e != nil {
			t.Fatal(e)
		}
	}
	rows, e := s.List(ctx, 1, fixture.post.ID)
	if e != nil || len(rows) != 1 || rows[0].Status != "failed" || rows[0].Failure == nil || *rows[0].Failure != "retry_exhausted" || rows[0].PRotten != nil || c.calls.Load() != 3 {
		t.Fatal("retry budget", e)
	}
}

// Compile-time contracts for fixture helpers and the unchanged private client.
var _ ml.Client = (*ml24Client)(nil)
