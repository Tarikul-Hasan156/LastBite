package ratelimit

import (
	"context"
	"crypto/sha256"
	"fmt"
	"github.com/redis/go-redis/v9"
	"time"
)

type Limiter interface {
	Allow(context.Context, string, int, time.Duration) (bool, error)
}
type Redis struct {
	Client    *redis.Client
	Namespace string
}

var script = redis.NewScript(`local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end;return n`)

func (r Redis) Allow(ctx context.Context, key string, limit int, window time.Duration) (bool, error) {
	if r.Namespace != "" {
		key = r.Namespace + ":" + key
	}
	sum := sha256.Sum256([]byte(key))
	n, err := script.Run(ctx, r.Client, []string{fmt.Sprintf("lastbite:auth:limit:%x", sum)}, window.Milliseconds()).Int64()
	return n <= int64(limit), err
}
