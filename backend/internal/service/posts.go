package service

import (
	"context"
	"database/sql"

	"errors"
	"fmt"
	"lastbite/internal/model"
	"reflect"
	"strings"
	"time"
)

var lockSetChanged = errors.New("reservation lock set changed")

type claimCommitment struct {
	ID, Consumer uint64
	Status       string
	Quantity     int64
}
type postTx struct {
	Post    model.Post
	Profile model.SellerProfile
	Claims  []claimCommitment
}

func (m Market) withPost(ctx context.Context, seller, id uint64, fn func(*sql.Tx, *postTx) error, administrators ...uint64) error {
	return m.transaction(ctx, func(tx *sql.Tx) error {
		if len(administrators) > 0 {
			if e := m.actor(ctx, tx, administrators[0], model.Admin); e != nil {
				return e
			}
		}
		var owner uint64
		if e := m.Repo.DB.QueryRowContext(ctx, `SELECT seller_id FROM posts WHERE id=?`, id).Scan(&owner); e != nil {
			return e
		}
		if owner != seller {
			return marketMissing
		}
		ids, e := m.Repo.ReservedConsumers(ctx, id)
		if e != nil {
			return e
		}
		locked := map[uint64]bool{}
		for _, user := range ids {
			var found uint64
			if e = tx.QueryRowContext(ctx, `SELECT id FROM users WHERE id=? FOR UPDATE`, user).Scan(&found); e != nil {
				return e
			}
			locked[user] = true
		}
		if len(administrators) == 0 {
			if e = m.actor(ctx, tx, seller, model.Seller); e != nil {
				return e
			}
		} else {
			var lockedSeller uint64
			if e = tx.QueryRowContext(ctx, `SELECT id FROM users WHERE id=? FOR UPDATE`, seller).Scan(&lockedSeller); e != nil {
				return e
			}
		}
		profile, e := m.Repo.Profile(ctx, tx, seller, true)
		if e != nil {
			return e
		}
		var found uint64
		if e = tx.QueryRowContext(ctx, `SELECT id FROM posts WHERE id=? AND seller_id=? FOR UPDATE`, id, seller).Scan(&found); e != nil {
			return e
		}
		p, e := m.Repo.Post(ctx, tx, id, false)
		if e != nil {
			return e
		}
		if p.DeletedAt != nil {
			return marketMissing
		}
		rows, e := tx.QueryContext(ctx, `SELECT id,consumer_id,status,quantity FROM claims WHERE post_id=? ORDER BY id FOR UPDATE`, id)
		if e != nil {
			return e
		}
		claims := []claimCommitment{}
		for rows.Next() {
			var c claimCommitment
			if e = rows.Scan(&c.ID, &c.Consumer, &c.Status, &c.Quantity); e != nil {
				rows.Close()
				return e
			}
			if c.Status == "reserved" && !locked[c.Consumer] {
				rows.Close()
				return lockSetChanged
			}
			claims = append(claims, c)
		}
		e = rows.Err()
		rows.Close()
		if e != nil {
			return e
		}
		if e := fn(tx, &postTx{Post: p, Profile: profile, Claims: claims}); e != nil {
			return e
		}
		return m.invalidateML(ctx, tx, id)
	})
}
func (m Market) build(old model.Post, profile model.SellerProfile, in model.PostInput, create bool) (model.Post, error) {
	p := old
	p.Title = strings.TrimSpace(in.Title)
	p.Description = strings.TrimSpace(in.Description)
	p.Category = in.Category
	p.Type = in.Type
	p.Storage = in.Storage
	p.Ingredients = strings.TrimSpace(in.Ingredients)
	p.Allergens = in.Allergens
	if p.Allergens == nil {
		p.Allergens = []string{}
	}
	p.PickupStart = utc(in.PickupStart)
	p.PickupEnd = utc(in.PickupEnd)
	p.CookedAt = utc(in.CookedAt)
	p.ConsumeHours = in.ConsumeHours
	if in.ConsumeBy != nil && (in.ClearConsumeBy || in.ConsumeBy.UTC().Year() < 1000 || in.ConsumeBy.UTC().Year() > 9999) {
		return p, invalid("Provide a valid explicit consume-within deadline.")
	}
	if in.ConsumeBy != nil {
		p.ConsumeBy = utc(in.ConsumeBy)
	} else if in.ClearConsumeBy {
		p.ConsumeBy = nil
	}
	if create {
		p.Status = "draft"
		p.MaxPerUser = 1
		p.Address = profile.Address
		p.City = profile.City
		p.Area = profile.Area
	}
	if create || old.Status == "draft" {
		p.Address = profile.Address
		p.City = profile.City
		p.Area = profile.Area
	}
	if in.Status != "" {
		if old.Status != "draft" && !create && in.Status != old.Status {
			return p, invalid("Use the post lifecycle actions to change its status.")
		}
		if in.Status != "draft" && in.Status != "live" && in.Status != old.Status {
			return p, invalid("Invalid post status.")
		}
		p.Status = in.Status
	}
	if in.Total != nil {
		if *in.Total < 0 || *in.Total > 4294967295 {
			return p, invalid("Quantity must be a valid nonnegative whole number.")
		}
		p.Total = *in.Total
		p.Remaining = old.Remaining + (p.Total - old.Total)
	}
	if in.MaxPerUser != nil {
		p.MaxPerUser = *in.MaxPerUser
	}
	if p.MaxPerUser < 1 || p.MaxPerUser > 4294967295 {
		return p, invalid("Maximum per consumer must be a positive whole number.")
	}
	if len([]rune(p.Title)) > 160 || len(p.Description) > 20000 || len(p.Ingredients) > 10000 || len(p.Allergens) > 30 {
		return p, invalid("Food details exceed the field limits.")
	}
	for _, a := range p.Allergens {
		if len([]rune(a)) > 200 {
			return p, invalid("An allergen entry is too long.")
		}
	}
	if p.Category != "" && !oneOf(p.Category, "fruit_vegetable", "cooked", "bakery", "packaged", "other") {
		return p, invalid("Select a supported food category.")
	}
	if p.Type != "" && !oneOf(p.Type, "sell", "free") {
		return p, invalid("Select Sell or Free.")
	}
	p.UnitPrice = nil
	if in.UnitPrice != nil {
		if p.Type == "free" {
			return p, invalid("Free posts must not have a price.")
		}
		price, e := Money(*in.UnitPrice)
		if e != nil {
			return p, e
		}
		if price == "0.00" {
			return p, invalid("Sell posts require a positive price.")
		}
		p.UnitPrice = &price
	}
	if p.Storage != "" && !oneOf(p.Storage, "room_temp", "refrigerated", "hot_held", "frozen") {
		return p, invalid("Select a supported storage method.")
	}
	if p.ConsumeHours < 0 || p.ConsumeHours > 65535 {
		return p, invalid("Consume-within duration is invalid.")
	}
	if p.PickupStart != nil && p.PickupEnd != nil && !p.PickupEnd.After(*p.PickupStart) {
		return p, invalid("Pickup end must be later than pickup start.")
	}
	if p.Status == "live" || p.Status == "sold_out" {
		if profile.Status != "approved" {
			return p, &MarketError{403, "SELLER_APPROVAL_REQUIRED", "Your shop must be approved before publishing."}
		}
		if p.Title == "" || p.Category == "" || p.Type == "" || p.Total < 1 || p.Storage == "" || p.ConsumeHours < 1 || p.PickupStart == nil || p.PickupEnd == nil || p.Address == "" || p.City == "" || p.Area == "" {
			return p, invalid("Complete food, quantity, pickup, shop location, storage and consume-within information before publishing.")
		}
		if p.Type == "sell" && p.UnitPrice == nil {
			return p, invalid("Sell posts require a positive unit price.")
		}
		if p.Category == "cooked" && p.CookedAt == nil {
			return p, invalid("Cooked food requires a preparation time.")
		}
		if (create || old.Status == "draft") && !p.PickupStart.After(m.now()) {
			return p, invalid("The pickup window must start in the future when publishing.")
		}
		if !p.PickupEnd.After(m.now()) {
			return p, invalid("The pickup window has ended.")
		}
	}
	if in.Address != "" && in.Address != p.Address || in.City != "" && in.City != p.City || in.Area != "" && in.Area != p.Area {
		return p, invalid("Pickup location is captured from the shop profile. Location changes on existing posts require a reviewed policy.")
	}
	return p, nil
}
func utc(t *time.Time) *time.Time {
	if t == nil {
		return nil
	}
	v := t.UTC().Truncate(time.Millisecond)
	return &v
}
func oneOf(s string, values ...string) bool {
	for _, v := range values {
		if s == v {
			return true
		}
	}
	return false
}
func postChanges(old, p model.Post) []model.AuditChange {
	result := []model.AuditChange{}
	if !reflect.DeepEqual(old.ConsumeBy, p.ConsumeBy) {
		result = append(result, change("consume_by", old.ConsumeBy, p.ConsumeBy, 3))
	}
	items := []struct {
		name string
		a, b any
		tier int
	}{{"title", old.Title, p.Title, 1}, {"description", old.Description, p.Description, 1}, {"unit_price", old.UnitPrice, p.UnitPrice, 1}, {"max_per_user", old.MaxPerUser, p.MaxPerUser, 1}, {"pickup_start", old.PickupStart, p.PickupStart, 2}, {"pickup_end", old.PickupEnd, p.PickupEnd, 2}, {"total_quantity", old.Total, p.Total, 1}, {"food_category", old.Category, p.Category, 3}, {"post_type", old.Type, p.Type, 1}, {"storage_type", old.Storage, p.Storage, 3}, {"ingredients", old.Ingredients, p.Ingredients, 3}, {"allergens", old.Allergens, p.Allergens, 3}, {"cooked_at", old.CookedAt, p.CookedAt, 3}, {"consume_within_hours", old.ConsumeHours, p.ConsumeHours, 3}, {"status", old.Status, p.Status, 1}}
	for _, item := range items {
		if reflect.DeepEqual(item.a, item.b) {
			continue
		}
		if item.name == "total_quantity" && p.Total < old.Total {
			item.tier = 2
		}
		result = append(result, change(item.name, item.a, item.b, item.tier))
	}
	return result
}
func (m Market) material(ctx context.Context, tx *sql.Tx, p *model.Post, old model.Post, changes []model.AuditChange, claims []claimCommitment) error {
	tier := 1
	for _, c := range changes {
		if c.Tier > tier {
			tier = c.Tier
		}
	}
	if tier == 3 && old.Status != "draft" && old.PickupStart != nil && !m.now().Before(old.PickupStart.Add(-30*time.Minute)) {
		return &MarketError{409, "SAFETY_EDIT_LOCKED", "Safety information cannot change starting 30 minutes before pickup."}
	}
	// Reserved customers must retain their existing pickup opportunity. Claims are locked by withPost.
	for _, claim := range claims {
		if claim.Status == "reserved" && ((old.PickupStart != nil && p.PickupStart != nil && p.PickupStart.Before(*old.PickupStart)) || (old.PickupEnd != nil && p.PickupEnd != nil && p.PickupEnd.Before(*old.PickupEnd))) {
			return &MarketError{409, "PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN", "This pickup time cannot be moved earlier because customers have already reserved this food."}
		}
	}
	if tier < 2 || old.Status == "draft" {
		return nil
	}
	now := m.now()
	p.MaterialEditedAt = &now
	consumers := map[uint64]bool{}
	for _, c := range claims {
		if c.Status != "reserved" {
			continue
		}
		if _, e := tx.ExecContext(ctx, `UPDATE claims SET cancel_without_penalty=TRUE,material_change_post_version=? WHERE id=? AND status='reserved'`, p.Version, c.ID); e != nil {
			return e
		}
		consumers[c.Consumer] = true
	}
	for id := range consumers {
		if e := m.notify(ctx, tx, id, fmt.Sprintf("post-edit:%d:%d:%d", p.ID, p.Version, id), "Your reserved food information changed", "A food post linked to your reservation changed. Your original order details are preserved. This reservation is eligible for cancellation without penalty.", "post_material_edit"); e != nil {
			return e
		}
	}
	return nil
}
func (m Market) CreatePost(ctx context.Context, seller uint64, in model.PostInput) (model.Post, error) {
	var p model.Post
	e := m.transaction(ctx, func(tx *sql.Tx) error {
		if e := m.actor(ctx, tx, seller, model.Seller); e != nil {
			return e
		}
		profile, e := m.Repo.Profile(ctx, tx, seller, true)
		if e != nil {
			return e
		}
		old := model.Post{Status: "draft", Version: 1, MaxPerUser: 1, Allergens: []string{}}
		p, e = m.build(old, profile, in, true)
		if e != nil {
			return e
		}
		if p.Status == "live" {
			return invalid("Create a draft and upload at least one image before publishing.")
		}
		id, e := m.Repo.InsertPost(ctx, tx, seller)
		if e != nil {
			return e
		}
		p.ID, p.SellerID = id, seller
		p.Version = 2
		if e = m.Repo.WritePost(ctx, tx, p, 1); e != nil {
			return e
		}
		return m.Repo.Audit(ctx, tx, p, &seller, []model.AuditChange{change("created", nil, map[string]string{"status": "draft"}, 1)})
	})
	if e != nil {
		return p, e
	}
	return m.GetPost(ctx, p.ID, seller, false)
}
func (m Market) SavePost(ctx context.Context, seller, id uint64, in model.PostInput) (model.Post, error) {
	e := m.withPost(ctx, seller, id, func(tx *sql.Tx, state *postTx) error {
		old := state.Post
		if in.Version != old.Version {
			return marketConflict
		}
		p, e := m.build(old, state.Profile, in, false)
		if e != nil {
			return e
		}
		if in.PrepareReport && m.Config.PublicReports && old.Status == "draft" {
			check := in
			check.Status = "live"
			if _, e = m.build(old, state.Profile, check, false); e != nil {
				return e
			}
			if in.Produce == nil || !SupportedProduce(*in.Produce) {
				return invalid("Select a supported produce type.")
			}
		}
		committed := int64(0)
		perUser := map[uint64]int64{}
		for _, c := range state.Claims {
			if c.Status == "reserved" || c.Status == "collected" {
				committed += c.Quantity
				perUser[c.Consumer] += c.Quantity
			}
		}
		if p.Total < committed || p.Remaining < 0 {
			return invalid("Quantity cannot be reduced below reserved or collected commitments.")
		}
		for _, n := range perUser {
			if p.MaxPerUser < n {
				return invalid("The per-consumer limit cannot be lower than an existing quantity commitment.")
			}
		}
		if old.Type != p.Type && len(state.Claims) > 0 {
			return invalid("Sell or Free cannot change after the first reservation.")
		}
		if p.Status == "live" || p.Status == "sold_out" {
			if p.Remaining == 0 {
				p.Status = "sold_out"
			} else if old.Status == "sold_out" && p.PickupEnd.After(m.now()) {
				p.Status = "live"
			}
		}
		images, e := m.Repo.Images(ctx, tx, []uint64{id})
		if e != nil {
			return e
		}
		p.SellerVerified = true
		if (in.PrepareReport || p.Status == "live" || p.Status == "sold_out") && len(images[id]) == 0 {
			return invalid("Upload at least one food image before publishing.")
		}
		changes := postChanges(old, p)
		if len(in.ImageOrder) > 0 {
			current := images[id]
			if len(in.ImageOrder) != len(current) {
				return invalid("Image order must include every active image once.")
			}
			valid := map[uint64]bool{}
			var before []uint64
			for _, img := range current {
				valid[img.ID] = true
				before = append(before, img.ID)
			}
			for i, img := range in.ImageOrder {
				if !valid[img] {
					return invalid("Invalid or duplicate image in the image order.")
				}
				delete(valid, img)
				if _, e = tx.ExecContext(ctx, `UPDATE post_images SET sort_order=? WHERE id=? AND post_id=? AND archived_at IS NULL`, i, img, id); e != nil {
					return e
				}
			}
			if !reflect.DeepEqual(before, in.ImageOrder) {
				changes = append(changes, change("image_order", before, in.ImageOrder, 1))
			}
		}
		if e = m.freshnessSave(ctx, tx, p, old, in, &changes); e != nil {
			return e
		}
		if len(changes) == 0 {
			return nil
		}
		p.Version = old.Version + 1
		if e = m.material(ctx, tx, &p, old, changes, state.Claims); e != nil {
			return e
		}
		if e = m.Repo.WritePost(ctx, tx, p, old.Version); e != nil {
			return e
		}
		return m.Repo.Audit(ctx, tx, p, &seller, changes)
	})
	if e != nil {
		return model.Post{}, e
	}
	return m.GetPost(ctx, id, seller, false)
}
func (m Market) GetPost(ctx context.Context, id, viewer uint64, public bool) (model.Post, error) {
	p, e := m.Repo.Post(ctx, m.Repo.DB, id, false)
	if e != nil || p.DeletedAt != nil {
		return p, marketMissing
	}
	if public {
		if p.Status == "draft" || p.Status == "hidden" {
			return p, marketMissing
		}
		var eligible int
		if m.Repo.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM users u JOIN seller_profiles s ON s.user_id=u.id WHERE u.id=? AND u.status='active' AND u.email_verified_at IS NOT NULL AND s.verification_status='approved'`, p.SellerID).Scan(&eligible) != nil || eligible != 1 {
			return p, marketMissing
		}
		if (p.Status == "live" || p.Status == "sold_out") && p.PickupEnd != nil && !p.PickupEnd.After(m.now()) {
			p.Status = "closed"
		}
	} else if p.SellerID != viewer {
		return p, marketMissing
	}
	images, e := m.Repo.Images(ctx, m.Repo.DB, []uint64{id})
	if e != nil {
		return p, marketInternal
	}
	p.Images = images[id]
	if p.Images == nil {
		p.Images = []model.FoodImage{}
	}
	if e = m.freshnessRead(ctx, &p, public); e != nil {
		return p, marketInternal
	}
	m.warnings(&p)
	return p, nil
}
func (m Market) warnings(p *model.Post) {
	p.Warnings = []string{}
	if p.ConsumeBy != nil {
		now := m.now()
		if !now.Before(*p.ConsumeBy) {
			p.Warnings = append(p.Warnings, "The Seller-declared consume-within deadline has passed. This listing is not a food safety assessment.")
		} else if !now.Before(p.ConsumeBy.Add(-time.Hour)) {
			p.Warnings = append(p.Warnings, "The Seller-declared consume-within deadline is within one hour. This does not verify food safety.")
		}
	}
	if p.Category == "cooked" && p.Storage == "room_temp" && p.CookedAt != nil && m.now().Sub(*p.CookedAt) > 4*time.Hour {
		p.Warnings = append(p.Warnings, "The seller declares cooked food at room temperature for more than 4 hours. Check the food before collecting.")
	}
}
func (m Market) ListPosts(ctx context.Context, f model.PostFilter) (model.PostPage, error) {
	if (f.Storage != "" && !oneOf(f.Storage, "room_temp", "refrigerated", "frozen", "hot_held")) || f.ConsumeWithin < 0 || f.ConsumeWithin > 65535 {
		return model.PostPage{}, invalid("Invalid storage or consume-within filter.")
	}

	if (f.PickupFrom == nil) != (f.PickupTo == nil) || (f.PickupFrom != nil && !f.PickupTo.After(*f.PickupFrom)) {
		return model.PostPage{}, invalid("Provide a valid pickup range with an end after its start.")
	}
	if f.PickupFrom != nil && (f.PickupFrom.UTC().Year() < 1000 || f.PickupFrom.UTC().Year() > 9999 || f.PickupTo.UTC().Year() < 1000 || f.PickupTo.UTC().Year() > 9999) {
		return model.PostPage{}, invalid("Pickup filters exceed the supported calendar range.")
	}
	if f.EndingWithinMinutes < 0 || f.EndingWithinMinutes > 120 || len([]rune(f.City)) > 120 || len([]rune(f.Area)) > 120 || (f.Sort != "" && !oneOf(f.Sort, "pickup", "price")) {
		return model.PostPage{}, invalid("Invalid discovery filters.")
	}
	if f.Page < 1 {
		f.Page = 1
	}
	if f.Limit < 1 {
		f.Limit = 20
	}
	if f.Page > 10000 || f.Limit > 50 || len(f.Search) > 160 {
		return model.PostPage{}, invalid("Listing filters exceed the limits.")
	}
	if f.Category != "" && !oneOf(f.Category, "fruit_vegetable", "cooked", "bakery", "packaged", "other") {
		return model.PostPage{}, invalid("Invalid food category.")
	}
	if f.Type != "" && !oneOf(f.Type, "sell", "free") {
		return model.PostPage{}, invalid("Invalid post type.")
	}
	if f.Status != "" && !oneOf(f.Status, "draft", "live", "sold_out", "closed", "cancelled", "hidden") {
		return model.PostPage{}, invalid("Invalid post status.")
	}
	if f.MaxPrice != "" {
		price, e := Money(f.MaxPrice)
		if e != nil {
			return model.PostPage{}, e
		}
		f.MaxPrice = price
	}
	result, e := m.browsePage(ctx, f)
	if e != nil {
		return result, marketInternal
	}
	for i := range result.Items {
		if f.Public {
			result.Items[i].SellerVerified = true
		}
		m.warnings(&result.Items[i])
	}
	return result, nil
}
