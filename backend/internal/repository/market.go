package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"lastbite/internal/model"
	"strconv"
	"strings"
)

type Market struct{ DB *sql.DB }
type Queryer interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
}
type scanner interface{ Scan(...any) error }

const postColumns = `p.id,p.seller_id,COALESCE(p.title,''),COALESCE(p.description,''),COALESCE(p.food_category,''),COALESCE(p.post_type,''),p.unit_price,COALESCE(p.total_quantity,0),COALESCE(p.remaining_quantity,0),p.max_per_user,p.pickup_start,p.pickup_end,p.cooked_at,COALESCE(p.consume_within_hours,0),COALESCE(p.storage_type,''),COALESCE(p.ingredients,''),COALESCE(p.allergens,JSON_ARRAY()),p.status,p.version,COALESCE(p.pickup_address,''),COALESCE(p.city,''),COALESCE(p.area,''),p.material_edited_at,p.deleted_at,p.created_at,p.updated_at,s.shop_name`

func scanPost(s scanner, deadline ...bool) (model.Post, error) {
	var p model.Post
	var price sql.NullString
	var allergens []byte
	args := []any{&p.ID, &p.SellerID, &p.Title, &p.Description, &p.Category, &p.Type, &price, &p.Total, &p.Remaining, &p.MaxPerUser, &p.PickupStart, &p.PickupEnd, &p.CookedAt, &p.ConsumeHours, &p.Storage, &p.Ingredients, &allergens, &p.Status, &p.Version, &p.Address, &p.City, &p.Area, &p.MaterialEditedAt, &p.DeletedAt, &p.CreatedAt, &p.UpdatedAt, &p.ShopName}
	if len(deadline) > 0 && deadline[0] {
		args = append(args, &p.ConsumeBy)
	}
	e := s.Scan(args...)
	if e != nil {
		return p, e
	}
	if price.Valid {
		p.UnitPrice = &price.String
	}
	if e = json.Unmarshal(allergens, &p.Allergens); e != nil {
		return p, e
	}
	if p.Allergens == nil {
		p.Allergens = []string{}
	}
	p.Images = []model.FoodImage{}
	p.Warnings = []string{}
	p.Reference = model.RecordReference("FOOD", p.ID)
	return p, nil
}
func (r Market) Post(ctx context.Context, q Queryer, id uint64, lock bool) (model.Post, error) {
	columns, deadline := r.columns(ctx, q)
	suffix := ""
	if lock {
		suffix = " FOR UPDATE"
	}
	p, e := scanPost(q.QueryRowContext(ctx, `SELECT `+columns+` FROM posts p JOIN seller_profiles s ON s.user_id=p.seller_id WHERE p.id=?`+suffix, id), deadline)
	if e != nil {
		return p, e
	}
	ratings, e := r.Ratings(ctx, q, []uint64{p.SellerID})
	if e != nil {
		return p, e
	}
	v := ratings[p.SellerID]
	p.Rating = v.Average
	p.ReviewCount = v.Count
	return p, nil
}
func (r Market) Images(ctx context.Context, q Queryer, ids []uint64, locking ...bool) (map[uint64][]model.FoodImage, error) {
	result := map[uint64][]model.FoodImage{}
	if len(ids) == 0 {
		return result, nil
	}
	args := make([]any, len(ids))
	marks := make([]string, len(ids))
	for i, id := range ids {
		args[i] = id
		marks[i] = "?"
	}
	suffix := ""
	if len(locking) > 0 && locking[0] {
		suffix = " FOR UPDATE"
	}
	rows, e := q.QueryContext(ctx, `SELECT id,post_id,COALESCE(storage_key,''),COALESCE(thumbnail_storage_key,''),COALESCE(image_url,''),COALESCE(mime_type,''),COALESCE(size_bytes,0),COALESCE(width_px,0),COALESCE(height_px,0),sort_order FROM post_images WHERE post_id IN (`+strings.Join(marks, ",")+`) AND archived_at IS NULL ORDER BY post_id,sort_order,id`+suffix, args...)
	if e != nil {
		return result, e
	}
	defer rows.Close()
	for rows.Next() {
		var image model.FoodImage
		if e = rows.Scan(&image.ID, &image.PostID, &image.StorageKey, &image.ThumbnailKey, &image.URL, &image.MIME, &image.Size, &image.Width, &image.Height, &image.SortOrder); e != nil {
			return result, e
		}
		if image.StorageKey != "" {
			image.URL = "/api/v1/media/" + image.StorageKey
		}
		image.ThumbnailURL = image.URL
		if image.ThumbnailKey != "" {
			image.ThumbnailURL = "/api/v1/media/" + image.ThumbnailKey
		}
		result[image.PostID] = append(result[image.PostID], image)
	}
	return result, rows.Err()
}
func (r Market) Profile(ctx context.Context, q Queryer, id uint64, lock bool) (model.SellerProfile, error) {
	suffix := ""
	if lock {
		suffix = " FOR UPDATE"
	}
	var p model.SellerProfile
	e := q.QueryRowContext(ctx, `SELECT user_id,shop_name,address,COALESCE(city,''),COALESCE(area,''),COALESCE(shop_phone,''),verification_status,COALESCE(rejection_reason,''),verified_at,updated_at FROM seller_profiles WHERE user_id=?`+suffix, id).Scan(&p.UserID, &p.ShopName, &p.Address, &p.City, &p.Area, &p.ShopPhone, &p.Status, &p.RejectionReason, &p.VerifiedAt, &p.UpdatedAt)
	p.Reference = model.RecordReference("SHOP", p.UserID)
	return p, e
}
func (r Market) Application(ctx context.Context, id uint64) (model.VerificationApplication, error) {
	var a model.VerificationApplication
	p, e := r.Profile(ctx, r.DB, id, false)
	if e != nil {
		return a, e
	}
	a.SellerProfile = p
	if e = r.DB.QueryRowContext(ctx, `SELECT name,COALESCE(email_normalized,'') FROM users WHERE id=? AND role='seller'`, id).Scan(&a.Name, &a.Email); e != nil {
		return a, e
	}
	a.Documents = []model.DocumentSummary{}
	rows, e := r.DB.QueryContext(ctx, `SELECT id,document_type,mime_type,size_bytes,submitted_at FROM seller_verification_documents WHERE seller_user_id=? AND archived_at IS NULL ORDER BY submitted_at,id`, id)
	if e != nil {
		return a, e
	}
	defer rows.Close()
	for rows.Next() {
		var d model.DocumentSummary
		if e = rows.Scan(&d.ID, &d.Type, &d.MIME, &d.Size, &d.SubmittedAt); e != nil {
			return a, e
		}
		d.URL = fmt.Sprintf("/api/v1/admin/sellers/%d/documents/%d", id, d.ID)
		a.Documents = append(a.Documents, d)
	}
	return a, rows.Err()
}
func (r Market) Applications(ctx context.Context, status string, page, limit int) ([]model.VerificationApplication, int64, error) {
	var total int64
	if e := r.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM seller_profiles WHERE verification_status=?`, status).Scan(&total); e != nil {
		return nil, 0, e
	}
	rows, e := r.DB.QueryContext(ctx, `SELECT s.user_id,s.shop_name,s.address,COALESCE(s.city,''),COALESCE(s.area,''),COALESCE(s.shop_phone,''),s.verification_status,COALESCE(s.rejection_reason,''),s.verified_at,s.updated_at,u.name,COALESCE(u.email_normalized,'') FROM seller_profiles s JOIN users u ON u.id=s.user_id WHERE s.verification_status=? ORDER BY s.created_at,s.user_id LIMIT ? OFFSET ?`, status, limit, (page-1)*limit)
	if e != nil {
		return nil, 0, e
	}
	defer rows.Close()
	items := []model.VerificationApplication{}
	for rows.Next() {
		var a model.VerificationApplication
		p := &a.SellerProfile
		if e = rows.Scan(&p.UserID, &p.ShopName, &p.Address, &p.City, &p.Area, &p.ShopPhone, &p.Status, &p.RejectionReason, &p.VerifiedAt, &p.UpdatedAt, &a.Name, &a.Email); e != nil {
			return nil, 0, e
		}
		a.Documents = []model.DocumentSummary{}
		items = append(items, a)
	}
	return items, total, rows.Err()
}
func (r Market) List(ctx context.Context, f model.PostFilter) (model.PostPage, error) {
	columns, deadline := r.columns(ctx, r.DB)
	where := []string{"p.deleted_at IS NULL"}
	args := []any{}
	if f.Public {
		where = append(where, `p.status='live' AND p.remaining_quantity>0 AND p.pickup_end>UTC_TIMESTAMP(3) AND u.status='active' AND u.email_verified_at IS NOT NULL AND s.verification_status='approved'`)
	} else if !f.Admin {
		where = append(where, "p.seller_id=?")
		args = append(args, f.SellerID)
	}
	for _, v := range []struct{ field, value string }{{"p.food_category", f.Category}, {"p.post_type", f.Type}, {"p.city", f.City}, {"p.area", f.Area}, {"p.status", f.Status}} {
		if v.value != "" {
			where = append(where, v.field+"=?")
			args = append(args, v.value)
		}
	}
	if f.Search != "" {
		term := strings.NewReplacer("=", "==", "%", "=%", "_", "=_").Replace(f.Search)
		where = append(where, `(p.title LIKE ? ESCAPE '=' OR s.shop_name LIKE ? ESCAPE '=')`)
		args = append(args, "%"+term+"%", "%"+term+"%")
	}
	if f.Storage != "" {
		where = append(where, "p.storage_type=?")
		args = append(args, f.Storage)
	}
	if f.ConsumeWithin > 0 {
		where = append(where, "p.consume_within_hours<=?")
		args = append(args, f.ConsumeWithin)
	}
	if f.MaxPrice != "" {
		where = append(where, "COALESCE(p.unit_price,0)<=CAST(? AS DECIMAL(10,2))")
		args = append(args, f.MaxPrice)
	}
	if f.Public && f.SellerID != 0 {
		where = append(where, "p.seller_id=?")
		args = append(args, f.SellerID)
	}
	if f.PickupFrom != nil && f.PickupTo != nil {
		where = append(where, "p.pickup_start<? AND p.pickup_end>?")
		args = append(args, *f.PickupTo, *f.PickupFrom)
	}
	if f.EndingWithinMinutes > 0 {
		where = append(where, "p.pickup_end<=UTC_TIMESTAMP(3)+INTERVAL ? MINUTE")
		args = append(args, f.EndingWithinMinutes)
	}
	joins := ` FROM posts p JOIN seller_profiles s ON s.user_id=p.seller_id JOIN users u ON u.id=p.seller_id WHERE ` + strings.Join(where, " AND ")
	var total int64
	if e := r.DB.QueryRowContext(ctx, `SELECT COUNT(*)`+joins, args...).Scan(&total); e != nil {
		return model.PostPage{}, e
	}
	order := "p.created_at DESC,p.id DESC"
	if f.Sort == "pickup" {
		order = "p.pickup_end,p.id"
	}
	if f.Sort == "price" {
		order = "COALESCE(p.unit_price,0),p.id"
	}
	listArgs := append(append([]any{}, args...), f.Limit, (f.Page-1)*f.Limit)
	rows, e := r.DB.QueryContext(ctx, `SELECT `+columns+joins+` ORDER BY `+order+` LIMIT ? OFFSET ?`, listArgs...)
	if e != nil {
		return model.PostPage{}, e
	}
	items := []model.Post{}
	var ids []uint64
	for rows.Next() {
		p, e := scanPost(rows, deadline)
		if e != nil {
			rows.Close()
			return model.PostPage{}, e
		}
		items = append(items, p)
		ids = append(ids, p.ID)
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return model.PostPage{}, e
	}
	images, e := r.Images(ctx, r.DB, ids)
	if e != nil {
		return model.PostPage{}, e
	}
	sellerIDs := []uint64{}
	seen := map[uint64]bool{}
	for _, p := range items {
		if !seen[p.SellerID] {
			seen[p.SellerID] = true
			sellerIDs = append(sellerIDs, p.SellerID)
		}
	}
	ratings, e := r.Ratings(ctx, r.DB, sellerIDs)
	if e != nil {
		return model.PostPage{}, e
	}
	for i := range items {
		v := ratings[items[i].SellerID]
		items[i].Rating = v.Average
		items[i].ReviewCount = v.Count
		items[i].Images = images[items[i].ID]
		if items[i].Images == nil {
			items[i].Images = []model.FoodImage{}
		}
	}
	return model.PostPage{Items: items, Total: total, Page: f.Page, Limit: f.Limit}, nil
}
func (r Market) InsertPost(ctx context.Context, tx *sql.Tx, seller uint64) (uint64, error) {
	res, e := tx.ExecContext(ctx, `INSERT INTO posts(seller_id) VALUES(?)`, seller)
	if e != nil {
		return 0, e
	}
	id, e := res.LastInsertId()
	return uint64(id), e
}
func nullableMarket(s string) any {
	if s == "" {
		return nil
	}
	return s
}
func (r Market) WritePost(ctx context.Context, tx *sql.Tx, p model.Post, expected uint32) error {
	allergens, e := json.Marshal(p.Allergens)
	if e != nil {
		return e
	}
	res, e := tx.ExecContext(ctx, `UPDATE posts SET title=?,description=?,food_category=?,post_type=?,unit_price=?,total_quantity=?,remaining_quantity=?,max_per_user=?,pickup_start=?,pickup_end=?,cooked_at=?,consume_within_hours=?,storage_type=?,ingredients=?,allergens=?,status=?,version=?,pickup_address=?,city=?,area=?,material_edited_at=?,deleted_at=? WHERE id=? AND seller_id=? AND version=?`, nullableMarket(p.Title), nullableMarket(p.Description), nullableMarket(p.Category), nullableMarket(p.Type), p.UnitPrice, p.Total, p.Remaining, p.MaxPerUser, p.PickupStart, p.PickupEnd, p.CookedAt, nullablePositive(p.ConsumeHours), nullableMarket(p.Storage), nullableMarket(p.Ingredients), allergens, p.Status, p.Version, nullableMarket(p.Address), nullableMarket(p.City), nullableMarket(p.Area), p.MaterialEditedAt, p.DeletedAt, p.ID, p.SellerID, expected)
	if e != nil {
		return e
	}
	n, e := res.RowsAffected()
	if e != nil {
		return e
	}
	if n != 1 {
		return sql.ErrNoRows
	}
	_, deadline := r.columns(ctx, tx)
	if deadline {
		if _, e = tx.ExecContext(ctx, `UPDATE posts SET consume_by=? WHERE id=?`, p.ConsumeBy, p.ID); e != nil {
			return e
		}
	} else if p.ConsumeBy != nil {
		return fmt.Errorf("declared deadline requires migration 22")
	}
	return nil
}

// Reads remain backward compatible while the nullable forward migration is staged.
func (r Market) columns(ctx context.Context, q Queryer) (string, bool) {
	var n int
	if q.QueryRowContext(ctx, `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='posts' AND column_name='consume_by'`).Scan(&n) == nil && n == 1 {
		return postColumns + ",p.consume_by", true
	}
	return postColumns, false
}
func nullablePositive(n int64) any {
	if n == 0 {
		return nil
	}
	return n
}
func (r Market) Audit(ctx context.Context, tx *sql.Tx, p model.Post, actor *uint64, changes []model.AuditChange) error {
	kind := "user"
	if actor == nil {
		kind = "system"
	}
	for _, c := range changes {
		if _, e := tx.ExecContext(ctx, `INSERT INTO post_edit_logs(post_id,edited_by,actor_kind,field_name,old_value_json,new_value_json,edit_tier,is_material,post_version_after) VALUES(?,?,?,?,?,?,?,?,?)`, p.ID, actor, kind, c.Field, []byte(c.Before), []byte(c.After), c.Tier, c.Tier >= 2, p.Version); e != nil {
			return e
		}
	}
	return nil
}
func (r Market) ReservedConsumers(ctx context.Context, post uint64) ([]uint64, error) {
	rows, e := r.DB.QueryContext(ctx, `SELECT DISTINCT consumer_id FROM claims WHERE post_id=? AND status='reserved' ORDER BY consumer_id`, post)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	var ids []uint64
	for rows.Next() {
		var id uint64
		if e = rows.Scan(&id); e != nil {
			return nil, e
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
func IDsKey(ids []uint64) string {
	var s []string
	for _, id := range ids {
		s = append(s, strconv.FormatUint(id, 10))
	}
	return strings.Join(s, ",")
}

// Ratings aggregates each Seller once for a result page, without per-post reads.
func (r Market) Ratings(ctx context.Context, q Queryer, ids []uint64) (map[uint64]struct {
	Average *string
	Count   int64
}, error) {
	result := map[uint64]struct {
		Average *string
		Count   int64
	}{}
	if len(ids) == 0 {
		return result, nil
	}
	marks := make([]string, len(ids))
	args := make([]any, len(ids))
	for i, id := range ids {
		marks[i] = "?"
		args[i] = id
	}
	rows, e := q.QueryContext(ctx, `SELECT r.seller_user_id,CAST(ROUND(AVG(r.rating),1) AS CHAR),COUNT(*) FROM reviews r JOIN claims c ON c.id=r.claim_id WHERE r.status='visible' AND c.status='collected' AND r.seller_user_id IN (`+strings.Join(marks, ",")+`) GROUP BY r.seller_user_id`, args...)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	for rows.Next() {
		var id uint64
		var v struct {
			Average *string
			Count   int64
		}
		if e = rows.Scan(&id, &v.Average, &v.Count); e != nil {
			return nil, e
		}
		result[id] = v
	}
	return result, rows.Err()
}
