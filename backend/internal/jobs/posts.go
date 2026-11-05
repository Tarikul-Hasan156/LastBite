package jobs

import (
	"context"
	"github.com/hibiken/asynq"
	"lastbite/internal/service"
	"log"
	"time"
)

func RunPosts(ctx context.Context, redisURL string, market service.Market, claimServices ...service.Claims) (<-chan struct{}, error) {
	options, e := asynq.ParseRedisURI(redisURL)
	if e != nil {
		return nil, e
	}
	server := asynq.NewServer(options, asynq.Config{Concurrency: 2, Queues: map[string]int{"posts": 1}, Logger: safeLogger{}})
	mux := asynq.NewServeMux()
	mux.HandleFunc("posts:close", func(ctx context.Context, _ *asynq.Task) error {
		for i := 0; i < 10; i++ {
			n, e := market.CloseExpired(ctx, 100)
			if e != nil {
				return e
			}
			if n < 100 {
				break
			}
		}
		return nil
	})
	if len(claimServices) > 0 {
		claims := claimServices[0]
		mux.HandleFunc("claims:maintenance", func(ctx context.Context, _ *asynq.Task) error {
			for i := 0; i < 10; i++ {
				n, e := claims.NoShows(ctx, 100)
				if e != nil {
					return e
				}
				if n < 100 {
					break
				}
			}
			_, e := claims.Reminders(ctx, 100)
			return e
		})
	}
	if e = server.Start(mux); e != nil {
		return nil, e
	}
	scheduler := asynq.NewScheduler(options, &asynq.SchedulerOpts{Logger: safeLogger{}})
	if _, e = scheduler.Register("@every 1m", asynq.NewTask("posts:close", nil), asynq.Queue("posts"), asynq.Unique(45*time.Second)); e != nil {
		server.Shutdown()
		return nil, e
	}
	if len(claimServices) > 0 {
		if _, e = scheduler.Register("@every 1m", asynq.NewTask("claims:maintenance", nil), asynq.Queue("posts"), asynq.Unique(45*time.Second)); e != nil {
			server.Shutdown()
			return nil, e
		}
	}
	if e = scheduler.Start(); e != nil {
		server.Shutdown()
		return nil, e
	}
	done := make(chan struct{})
	go func() { defer close(done); <-ctx.Done(); scheduler.Shutdown(); server.Shutdown() }()
	return done, nil
}

// Task payloads contain no secrets; suppress framework error contents at the boundary.
type safeLogger struct{}

func (safeLogger) Debug(...interface{}) {}
func (safeLogger) Info(...interface{})  {}
func (safeLogger) Warn(...interface{})  { log.Print("Post worker warning; inspect service health") }
func (safeLogger) Error(...interface{}) {
	log.Print("Post worker error; retry will follow queue policy")
}
func (safeLogger) Fatal(...interface{}) { log.Print("Post worker startup failed") }
