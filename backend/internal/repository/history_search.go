package repository

import (
	"lastbite/internal/model"
	"strings"
)

// Search predicates use typed relationships, not coincident numeric IDs. They
// never project account emails, reporter identity, recipients or private KYC data.
func historyAccountRelation(id string, shop bool) string {
	claimConsumer, reviewConsumer := "", ""
	if !shop {
		claimConsumer = ` OR hc.consumer_id=` + id
		reviewConsumer = ` OR hr.consumer_user_id=` + id
	}
	report := `(r.target_user_id=` + id + ` OR EXISTS(SELECT 1 FROM posts rp WHERE rp.id=r.target_post_id AND rp.seller_id=` + id + `))`
	if !shop {
		report = `(r.reporter_user_id=` + id + ` OR ` + report + `)`
	}
	return `(h.actor_id=` + id + ` OR (h.target_type IN ('user','seller') AND h.target_id=` + id + `) OR
 (h.target_type='post' AND EXISTS(SELECT 1 FROM posts hp WHERE hp.id=h.target_id AND hp.seller_id=` + id + `)) OR
 (h.target_type='claim' AND EXISTS(SELECT 1 FROM claims hc JOIN posts hp ON hp.id=hc.post_id WHERE hc.id=h.target_id AND (hp.seller_id=` + id + claimConsumer + `))) OR
 (h.target_type='review' AND EXISTS(SELECT 1 FROM reviews hr WHERE hr.id=h.target_id AND (hr.seller_user_id=` + id + reviewConsumer + `))) OR
 (h.target_type='report' AND EXISTS(SELECT 1 FROM reports r WHERE r.id=h.target_id AND ` + report + `)))`
}

func historySearch(search string) (string, []any) {
	kind, id, typed, valid := model.ParseReference(search)
	if typed {
		if !valid {
			return ` AND 1=0`, nil
		}
		switch kind {
		case "RES", "FOOD", "RPT":
			target := map[string]string{"RES": "claim", "FOOD": "post", "RPT": "report"}[kind]
			return ` AND h.target_type=? AND h.target_id=?`, []any{target, id}
		case "USR":
			return ` AND EXISTS(SELECT 1 FROM users hm WHERE hm.id=? AND ` + historyAccountRelation("hm.id", false) + `)`, []any{id}
		case "SHOP":
			return ` AND EXISTS(SELECT 1 FROM seller_profiles hs WHERE hs.user_id=? AND ` + historyAccountRelation("hs.user_id", true) + `)`, []any{id}
		}
	}
	if strings.Contains(search, "@") {
		return ` AND EXISTS(SELECT 1 FROM users hm WHERE hm.email_normalized=? AND ` + historyAccountRelation("hm.id", false) + `)`, []any{strings.ToLower(search)}
	}
	literal := "%" + strings.NewReplacer("!", "!!", "%", "!%", "_", "!_").Replace(search) + "%"
	return ` AND (h.summary LIKE ? ESCAPE '!' OR h.id=? OR CAST(h.target_id AS CHAR)=? OR CAST(h.actor_id AS CHAR)=? OR EXISTS(SELECT 1 FROM seller_profiles hs WHERE hs.shop_name LIKE ? ESCAPE '!' AND ` + historyAccountRelation("hs.user_id", true) + `))`, []any{literal, search, search, search, literal}
}
