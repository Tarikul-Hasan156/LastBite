package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/redis/go-redis/v9"
	"lastbite/internal/model"
	"strings"
	"sync"
	"time"
)

// Bounded direct-mapped cache: at most 256 small entries per database/server.
// DB content stamps validate before AND after a hit. Mutations need not depend
// on Redis availability, so an outage cannot strand stale invalidation tokens.
type PublicBrowseCache struct {
	Client *redis.Client
	Scope  string
}

var browseLocks [256]sync.Mutex

type browseEnvelope struct {
	Query    string         `json:"query"`
	Revision string         `json:"revision"`
	Data     model.PostPage `json:"data"`
}

func (m Market) publicRevision(ctx context.Context) (string, error) {
	rows, e := m.Repo.DB.QueryContext(ctx, `SELECT p.id,p.version,p.remaining_quantity,p.pickup_end,p.updated_at,s.updated_at,u.updated_at,COALESCE(r.id,0),COALESCE(r.status,''),COALESCE(r.rating,0),COALESCE(c.status,'') FROM posts p JOIN users u ON u.id=p.seller_id JOIN seller_profiles s ON s.user_id=u.id LEFT JOIN reviews r ON r.seller_user_id=u.id LEFT JOIN claims c ON c.id=r.claim_id WHERE p.deleted_at IS NULL AND p.status='live' AND p.remaining_quantity>0 AND p.pickup_end>UTC_TIMESTAMP(3) AND u.status='active' AND u.email_verified_at IS NOT NULL AND s.verification_status='approved' ORDER BY p.id,r.id LIMIT 10001`)
	if e != nil {
		return "", e
	}
	defer rows.Close()
	hash := sha256.New()
	n := 0
	for rows.Next() {
		n++
		if n > 10000 {
			return "", fmt.Errorf("cache state exceeds bounded scope")
		}
		var id, version, stock, review, rating int64
		var end, updated, profile, user time.Time
		var status, claim string
		if e = rows.Scan(&id, &version, &stock, &end, &updated, &profile, &user, &review, &status, &rating, &claim); e != nil {
			return "", e
		}
		fmt.Fprintf(hash, "%d/%d/%d/%s/%s/%s/%s/%d/%s/%d/%s;", id, version, stock, end.UTC().Format(time.RFC3339Nano), updated.UTC().Format(time.RFC3339Nano), profile.UTC().Format(time.RFC3339Nano), user.UTC().Format(time.RFC3339Nano), review, status, rating, claim)
	}
	if e = rows.Err(); e != nil {
		return "", e
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}
func (m Market) browsePage(ctx context.Context, f model.PostFilter) (model.PostPage, error) {
	cache := m.PublicCache
	if !f.Public || cache == nil || cache.Client == nil || cache.Scope == "" || f.EndingWithinMinutes > 0 || f.Page > 5 {
		return m.Repo.List(ctx, f)
	}
	raw, _ := json.Marshal(f)
	query := fmt.Sprintf("%x", sha256.Sum256(raw))
	bucket := int(sha256.Sum256(raw)[0])
	browseLocks[bucket].Lock()
	defer browseLocks[bucket].Unlock()
	revision, e := m.publicRevision(ctx)
	if e != nil {
		return m.Repo.List(ctx, f)
	}
	key := "lastbite:public:browse:" + cache.Scope + ":" + fmt.Sprint(bucket)
	timeout, cancel := context.WithTimeout(ctx, 150*time.Millisecond)
	value, e := cache.Client.Get(timeout, key).Bytes()
	cancel()
	if e == nil && len(value) <= 262144 {
		var envelope browseEnvelope
		if json.Unmarshal(value, &envelope) == nil && envelope.Query == query && envelope.Revision == revision {
			latest, err := m.publicRevision(ctx)
			if err == nil && latest == revision {
				return envelope.Data, nil
			}
		}
	}
	result, e := m.Repo.List(ctx, f)
	if e != nil {
		return result, e
	}
	latest, err := m.publicRevision(ctx)
	if err == nil && latest == revision {
		payload, _ := json.Marshal(browseEnvelope{Query: query, Revision: revision, Data: result})
		if len(payload) <= 262144 {
			timeout, cancel := context.WithTimeout(ctx, 150*time.Millisecond)
			_ = cache.Client.Set(timeout, key, payload, 15*time.Second).Err()
			cancel()
		}
	}
	return result, nil
}

// Scope is an opaque hash; private database/server identity is not exposed.
func PublicCacheScope(database, server string) string {
	return fmt.Sprintf("%x", sha256.Sum256([]byte(strings.Join([]string{database, server}, "\x00"))))
}
