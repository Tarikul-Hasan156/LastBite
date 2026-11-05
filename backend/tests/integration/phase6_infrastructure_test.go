package integration

import (
	"context"
	"github.com/gin-gonic/gin"
	"github.com/hibiken/asynq"
	"github.com/redis/go-redis/v9"
	"lastbite/internal/authn"
	"lastbite/internal/handler"
	"lastbite/internal/jobs"
	"lastbite/internal/ratelimit"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func TestPhaseSixRedisFailureAndReadiness(t *testing.T) {
	address := os.Getenv("LASTBITE_TEST_REDIS_URL")
	if address == "" {
		t.Skip("set isolated LASTBITE_TEST_REDIS_URL")
	}
	options, e := redis.ParseURL(address)
	if e != nil || options.DB != 2 || (!strings.HasPrefix(options.Addr, "127.0.0.1:") && !strings.HasPrefix(options.Addr, "localhost:")) {
		t.Fatal("refusing non-isolated Redis target")
	}
	client := redis.NewClient(options)
	defer client.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	limit := ratelimit.Redis{Client: client}
	key := "phase6:" + authn.Random()
	for i := 0; i < 3; i++ {
		allowed, e := limit.Allow(ctx, key, 2, time.Minute)
		if e != nil || allowed != (i < 2) {
			t.Fatal("real Redis rate limiter failed")
		}
	}
	dead := redis.NewClient(&redis.Options{Addr: "127.0.0.1:1", MaxRetries: -1, DialTimeout: 100 * time.Millisecond})
	defer dead.Close()
	if _, e = (ratelimit.Redis{Client: dead}).Allow(ctx, key, 2, time.Minute); e == nil {
		t.Fatal("Redis failure bypassed limiter")
	}
	f := claimsFixture(t, 2, 2, false)
	health := handler.HealthHandler{DB: f.db, RedisCheck: func(c context.Context) error { return dead.Ping(c).Err() }}
	r := gin.New()
	r.GET("/live", health.Live)
	r.GET("/ready", health.Ready)
	for path, want := range map[string]int{"/live": 200, "/ready": 503} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != want {
			t.Fatal("dependency readiness/liveness separation failed")
		}
	}
	health.RedisCheck = func(c context.Context) error { return client.Ping(c).Err() }
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest("GET", "/ready", nil))
	if w.Code != 200 {
		t.Fatal("dependency recovery not detected")
	}
	f.db.Close()
	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest("GET", "/ready", nil))
	if w.Code != 503 {
		t.Fatal("database failure not detected")
	}
}

func TestPhaseSixWorkerRestartReplay(t *testing.T) {
	address := os.Getenv("LASTBITE_TEST_REDIS_URL")
	options, e := redis.ParseURL(address)
	if e != nil || options.DB != 2 || !strings.HasPrefix(options.Addr, "127.0.0.1:") {
		t.Skip("requires loopback isolated Redis DB 2")
	}
	f := claimsFixture(t, 3, 3, false)
	c := mustClaim(t, f, 2, 1, "worker-restart-reservation")
	f.now = f.now.Add(5 * time.Hour)
	redisOptions, e := asynq.ParseRedisURI(address)
	if e != nil {
		t.Fatal(e)
	}
	client := asynq.NewClient(redisOptions)
	defer client.Close()
	inspector := asynq.NewInspector(redisOptions)
	defer inspector.Close()
	for pass := 0; pass < 2; pass++ {
		ctx, cancel := context.WithCancel(context.Background())
		done, e := jobs.RunPosts(ctx, address, f.service.Market, f.service)
		if e != nil {
			cancel()
			t.Fatal(e)
		}
		info, e := client.Enqueue(asynq.NewTask("claims:maintenance", nil), asynq.Queue("posts"), asynq.Retention(time.Minute))
		if e != nil {
			cancel()
			<-done
			t.Fatal(e)
		}
		deadline := time.Now().Add(10 * time.Second)
		completed := false
		for time.Now().Before(deadline) {
			task, e := inspector.GetTaskInfo("posts", info.ID)
			if e == nil && task.State == asynq.TaskStateCompleted {
				completed = true
				break
			}
			time.Sleep(100 * time.Millisecond)
		}
		cancel()
		select {
		case <-done:
		case <-time.After(12 * time.Second):
			t.Fatal("worker did not shut down gracefully")
		}
		if !completed {
			t.Fatal("worker completion not observed")
		}
	}
	var events int
	f.db.QueryRow(`SELECT COUNT(*) FROM claim_events WHERE claim_id=? AND event_type='no_show'`, c.ID).Scan(&events)
	got, e := f.service.Get(context.Background(), c.ID, 2, false)
	if e != nil || got.Status != "no_show" || events != 1 {
		t.Fatal("worker restart duplicated/lost no-show mutation")
	}
	t.Log("WORKER_RESTART passes=2 completed_tasks=2 no_show_events=1 graceful_shutdown=true")
}
