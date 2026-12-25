package integration

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

func TestPhase8HNotificationCategoriesAndOwnerScopedReadAll(t *testing.T) {
	h := newAuthHarness(t)
	up(t, h.dbUser.DB, 20, 23)
	h.call(t, "GET", "/me/notifications", nil, 401)
	h.register(t, "phase8h-first@example.test", "")
	h.verify(t, "phase8h-first@example.test")
	h.register(t, "phase8h-second@example.test", "")
	h.verify(t, "phase8h-second@example.test")
	var first, second uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM users WHERE email_normalized='phase8h-first@example.test'`).Scan(&first)
	h.dbUser.DB.QueryRow(`SELECT id FROM users WHERE email_normalized='phase8h-second@example.test'`).Scan(&second)
	for _, user := range []uint64{first, second} {
		for _, key := range []string{"claim_reserved", "moderation_warning", "seller_verification", "password_reset", "email_verification"} {
			mustExec(t, h.dbUser.DB, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(?,'email','synthetic@example.test',?,JSON_OBJECT('sealed','private-do-not-project'),?)`, user, key, fmt.Sprintf("phase8h-%d-%s", user, key))
		}
	}
	h.login(t, "phase8h-first@example.test")
	for _, category := range []string{"reservations", "account", "moderation"} {
		out := h.call(t, "GET", "/me/notifications?category="+category, nil, 200)
		items := out["items"].([]any)
		if len(items) != 1 || items[0].(map[string]any)["category"] != category {
			t.Fatal("category or ownership invalid")
		}
		raw, _ := json.Marshal(out)
		if strings.Contains(string(raw), "private-do-not-project") || strings.Contains(string(raw), "recipient") || strings.Contains(string(raw), "password_reset") {
			t.Fatal("private notification metadata leaked")
		}
	}
	h.call(t, "GET", "/me/notifications?category=promotions", nil, 400)
	var other uint64
	h.dbUser.DB.QueryRow(`SELECT id FROM notifications WHERE user_id=? AND template_key='claim_reserved'`, second).Scan(&other)
	h.call(t, "POST", fmt.Sprintf("/me/notifications/%d/read", other), map[string]any{}, 404)
	h.call(t, "POST", "/me/notifications/read-all", map[string]any{}, 200)
	h.call(t, "POST", "/me/notifications/read-all", map[string]any{}, 200)
	var readOwn, readOther, readPrivate int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM notifications WHERE user_id=? AND read_at IS NOT NULL`, first).Scan(&readOwn)
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM notifications WHERE user_id=? AND read_at IS NOT NULL`, second).Scan(&readOther)
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM notifications WHERE user_id=? AND template_key IN ('password_reset','email_verification') AND read_at IS NOT NULL`, first).Scan(&readPrivate)
	if readOwn != 3 || readOther != 0 || readPrivate != 0 {
		t.Fatal("read-all changed another owner or private security records")
	}
	out := h.call(t, "GET", "/me/notifications", nil, 200)
	if out["unread"] != float64(0) {
		t.Fatal("unread did not persist")
	}
}
