package jobs

import (
	"context"
	"encoding/json"
	"github.com/hibiken/asynq"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"time"
)

// DB rows are the durable dispatch intent; Redis loss/enqueue failure is repaired
// by the next reconciliation. Disabled workers never enqueue or infer.
func RunML(ctx context.Context, redisURL string, s service.ML, queue string) (<-chan struct{}, error) {
	done := make(chan struct{})
	if !s.Market.Config.MLEnabled {
		close(done)
		return done, nil
	}
	opt, e := asynq.ParseRedisURI(redisURL)
	if e != nil {
		return nil, e
	}
	server := asynq.NewServer(opt, asynq.Config{Concurrency: 1, Queues: map[string]int{queue: 1}, Logger: safeLogger{}})
	mux := asynq.NewServeMux()
	mux.HandleFunc("ml:assess", func(ctx context.Context, t *asynq.Task) error {
		var id uint64
		if json.Unmarshal(t.Payload(), &id) != nil {
			return nil
		}
		return s.Process(ctx, id)
	})
	if e = server.Start(mux); e != nil {
		return nil, e
	}
	client := asynq.NewClient(opt)
	go func() {
		defer close(done)
		defer server.Shutdown()
		defer client.Close()
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			ids, e := (repository.MLReports{DB: s.Market.Repo.DB}).Due(ctx)
			if e == nil {
				for _, id := range ids {
					payload, _ := json.Marshal(id)
					_, _ = client.EnqueueContext(ctx, asynq.NewTask("ml:assess", payload), asynq.Queue(queue), asynq.MaxRetry(0), asynq.Unique(3*time.Second), asynq.Timeout(45*time.Second))
				}
			}
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
	return done, nil
}
