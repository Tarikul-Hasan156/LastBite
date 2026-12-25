package integration

import (
	"context"
	"github.com/redis/go-redis/v9"
	"lastbite/internal/authn"
	"lastbite/internal/ratelimit"
	"os"
	"testing"
	"time"
)

func TestRedisSharedRateLimit(t *testing.T) {
	if os.Getenv("LASTBITE_TEST_DSN") == "" {
		t.Skip("integration environment required")
	}
	ctx := context.Background()
	client := redis.NewClient(&redis.Options{Addr: "127.0.0.1:6379", DB: 1})
	defer client.Close()
	if client.Ping(ctx).Err() != nil {
		t.Skip("development Redis is not available")
	}
	first, second := ratelimit.Redis{Client: client}, ratelimit.Redis{Client: client}
	key := "test:" + authn.Random()
	ok, e := first.Allow(ctx, key, 1, time.Second)
	if e != nil || !ok {
		t.Fatal("Redis limiter did not allow first attempt")
	}
	ok, e = second.Allow(ctx, key, 1, time.Second)
	if e != nil || ok {
		t.Fatal("Redis limiter was not shared across instances")
	}
}
