package integration

import (
	"fmt"
	"io"
	"lastbite/internal/config"
	"lastbite/internal/router"

	"net/http/httptest"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestPhaseSixBoundedReadLoadAndLastItem(t *testing.T) {
	f := claimsFixture(t, 1, 1, false)
	f.db.SetMaxOpenConns(25)
	f.db.SetMaxIdleConns(10)
	cfg := config.AuthConfig{Origin: "http://localhost:3001", JWTSecret: strings.Repeat("j", 40), EmailKey: []byte(strings.Repeat("e", 32))}
	api := httptest.NewServer(router.WithAuthentication(f.db, cfg, &testLimiter{counts: map[string]int{}}))
	defer api.Close()
	paths := []string{"/api/v1/posts?limit=20", fmt.Sprintf("/api/v1/posts/%d", f.post.ID), "/api/v1/sellers/1/reviews"}
	latencies := make(chan time.Duration, 72)
	failures := make(chan error, 72)
	var wg sync.WaitGroup
	start := time.Now()
	for worker := 0; worker < 8; worker++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < 9; i++ {
				before := time.Now()
				r, e := api.Client().Get(api.URL + paths[i%3])
				if e != nil {
					failures <- fmt.Errorf("request failed")
					continue
				}
				io.Copy(io.Discard, r.Body)
				r.Body.Close()
				latencies <- time.Since(before)
				if r.StatusCode != 200 {
					failures <- fmt.Errorf("unexpected status %d", r.StatusCode)
				}
			}
		}()
	}
	wg.Wait()
	close(latencies)
	close(failures)
	for e := range failures {
		t.Error(e)
	}
	samples := []time.Duration{}
	for d := range latencies {
		samples = append(samples, d)
	}
	sort.Slice(samples, func(i, j int) bool { return samples[i] < samples[j] })
	if len(samples) != 72 {
		t.Fatal("missing samples")
	}
	stats := f.db.Stats()
	t.Logf("BOUNDED_READ_LOAD requests=72 concurrency=8 dataset_posts=1 p50_ms=%.3f p95_ms=%.3f max_ms=%.3f elapsed_ms=%d db_open=%d db_wait_count=%d errors=%t", float64(samples[36].Microseconds())/1000, float64(samples[68].Microseconds())/1000, float64(samples[71].Microseconds())/1000, time.Since(start).Milliseconds(), stats.OpenConnections, stats.WaitCount, t.Failed())
	outcomes := make(chan error, 16)
	gate := make(chan struct{})
	for i := 0; i < 16; i++ {
		go func(user uint64) {
			<-gate
			_, _, e := f.create(user, 1, fmt.Sprintf("bounded-final-%d", user))
			outcomes <- e
		}(uint64(i + 2))
	}
	close(gate)
	success := 0
	for i := 0; i < 16; i++ {
		e := <-outcomes
		if e == nil {
			success++
		} else if code := domainCode(e); code != "POST_UNAVAILABLE" && code != "VERSION_CONFLICT" {
			t.Fatal(e)
		}
	}
	var remaining, reserved int
	f.db.QueryRow(`SELECT remaining_quantity FROM posts WHERE id=?`, f.post.ID).Scan(&remaining)
	f.db.QueryRow(`SELECT COUNT(*) FROM claims WHERE status='reserved'`).Scan(&reserved)
	if success != 1 || remaining != 0 || reserved != 1 {
		t.Fatal("last item invariant failed")
	}

	t.Log("LAST_ITEM_CONTENTION consumers=16 successes=1 oversold=false")
}
