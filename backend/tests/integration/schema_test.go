package integration

import (
	"context"
	"database/sql"
	"fmt"
	"lastbite/internal/model"
	"lastbite/internal/repository"
	"lastbite/internal/service"
	"strings"
	"testing"
)

func fullSchema(t *testing.T) *sql.DB { t.Helper(); db := testDB(t); up(t, db, 1, 16); return db }
func mustExec(t *testing.T, db *sql.DB, q string, args ...any) sql.Result {
	t.Helper()
	r, e := db.Exec(q, args...)
	if e != nil {
		t.Fatal(e)
	}
	return r
}
func rejectSQL(t *testing.T, db *sql.DB, q string, args ...any) {
	t.Helper()
	if _, err := db.Exec(q, args...); err == nil {
		t.Fatalf("invalid operation accepted: %s", q)
	}
}
func TestCompleteSchemaRoundTrip(t *testing.T) {
	db := fullSchema(t)
	for i := 16; i >= 11; i-- {
		if err := migration(t, db, i, "down"); err != nil {
			t.Fatalf("down %d: %v", i, err)
		}
	}
	up(t, db, 11, 16)
}
func TestFullSchemaConstraintsAndRetention(t *testing.T) {
	db := fullSchema(t)
	mustExec(t, db, `INSERT INTO users(id,name,email,email_normalized,identity_normalized_at,password_hash,role) VALUES (1,'Shop','shop@example.test','shop@example.test',UTC_TIMESTAMP(3),'test','seller'),(2,'Buyer','buyer@example.test','buyer@example.test',UTC_TIMESTAMP(3),'test','consumer'),(3,'Admin','admin@example.test','admin@example.test',UTC_TIMESTAMP(3),'test','admin');INSERT INTO seller_profiles(user_id,shop_name,address,verification_status) VALUES(1,'Shop','Address','approved')`)
	mustExec(t, db, `INSERT INTO posts(id,seller_id) VALUES(1,1)`)
	rejectSQL(t, db, `UPDATE posts SET status='live' WHERE id=1`)
	mustExec(t, db, `UPDATE posts SET title='Test food',food_category='bakery',post_type='free',total_quantity=2,remaining_quantity=2,pickup_start=UTC_TIMESTAMP(3)+INTERVAL 1 HOUR,pickup_end=UTC_TIMESTAMP(3)+INTERVAL 2 HOUR,storage_type='room_temp',consume_within_hours=4,pickup_address='Sample address',city='Dhaka',area='Dhanmondi',status='live' WHERE id=1`)
	var max int
	if db.QueryRow(`SELECT max_per_user FROM posts WHERE id=1`).Scan(&max) != nil || max != 1 {
		t.Fatal("free listing default incorrect")
	}
	rejectSQL(t, db, `UPDATE posts SET unit_price=10 WHERE id=1`)
	rejectSQL(t, db, `UPDATE posts SET food_category='cooked' WHERE id=1`)
	rejectSQL(t, db, `UPDATE posts SET remaining_quantity=3 WHERE id=1`)
	rejectSQL(t, db, `INSERT INTO posts(seller_id) VALUES(2)`)
	mustExec(t, db, `INSERT INTO post_images(id,post_id,storage_key,mime_type,size_bytes,width_px,height_px) VALUES(1,1,'posts/test.jpg','image/jpeg',100,200,200)`)
	rejectSQL(t, db, `INSERT INTO post_images(post_id,storage_key) VALUES(1,'verification/private')`)
	rejectSQL(t, db, `INSERT INTO post_images(post_id,storage_key,width_px,height_px) VALUES(1,'posts/invalid.jpg',0,0)`)
	mustExec(t, db, `INSERT INTO claims(id,post_id,consumer_id,quantity,unit_price_snapshot,total_price,post_snapshot,pickup_code_ciphertext,pickup_code_key_version,idempotency_key,request_fingerprint,expires_at) VALUES(1,1,2,1,0,0,JSON_OBJECT('price',0),REPEAT('x',34),'test-v1','one',UNHEX(SHA2('request',256)),UTC_TIMESTAMP(3)+INTERVAL 2 HOUR)`)
	rejectSQL(t, db, `INSERT INTO claims(post_id,consumer_id,quantity,unit_price_snapshot,total_price,post_snapshot,pickup_code) VALUES(1,2,1,10,5,JSON_OBJECT(),'123456')`)
	rejectSQL(t, db, `INSERT INTO claims(post_id,consumer_id,quantity,post_snapshot,pickup_code_ciphertext,pickup_code_key_version,idempotency_key,request_fingerprint) VALUES(1,2,1,JSON_OBJECT(),REPEAT('x',34),'test-v1','one',UNHEX(SHA2('request',256)))`)
	rejectSQL(t, db, `UPDATE claims SET unit_price_snapshot=10,total_price=10 WHERE id=1`)
	rejectSQL(t, db, `UPDATE claims SET post_snapshot=JSON_OBJECT('changed',true) WHERE id=1`)
	rejectSQL(t, db, `UPDATE claims SET pickup_code_attempts=6 WHERE id=1`)
	rejectSQL(t, db, `UPDATE claims SET stock_restored_at=UTC_TIMESTAMP(3) WHERE id=1`)
	rejectSQL(t, db, `INSERT INTO reviews(claim_id,consumer_user_id,seller_user_id,rating) VALUES(1,2,1,5)`)
	mustExec(t, db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=1`)
	rejectSQL(t, db, `UPDATE claims SET status='reserved' WHERE id=1`)
	mustExec(t, db, `INSERT INTO reviews(claim_id,consumer_user_id,seller_user_id,rating) VALUES(1,2,1,5)`)
	rejectSQL(t, db, `INSERT INTO reviews(claim_id,consumer_user_id,seller_user_id,rating) VALUES(1,2,1,4)`)
	rejectSQL(t, db, `INSERT INTO reports(reporter_user_id,target_type,target_post_id,target_user_id,reason) VALUES(2,'post',1,1,'invalid target')`)
	mustExec(t, db, `INSERT INTO reports(reporter_user_id,target_type,target_post_id,reason) VALUES(2,'post',1,'sample')`)
	rejectSQL(t, db, `UPDATE reports SET status='resolved' WHERE id=1`)
	mustExec(t, db, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(2,'email','test@example.test','claim',JSON_OBJECT(),'event-1')`)
	rejectSQL(t, db, `INSERT INTO notifications(user_id,channel,recipient,template_key,payload,dedupe_key) VALUES(2,'email','test@example.test','claim',JSON_OBJECT(),'event-1')`)
	mustExec(t, db, `INSERT INTO admin_audit_logs(admin_user_id,action,entity_type,entity_id) VALUES(3,'review','post',1);INSERT INTO post_edit_logs(post_id,edited_by,field_name,edit_tier,post_version_after) VALUES(1,1,'title',1,2)`)
	rejectSQL(t, db, `UPDATE admin_audit_logs SET action='changed' WHERE id=1`)
	rejectSQL(t, db, `DELETE FROM post_edit_logs WHERE post_id=1`)
	rejectSQL(t, db, `DELETE FROM posts WHERE id=1`)
	rejectSQL(t, db, `INSERT INTO ml_reports(post_id,image_id,confidence) VALUES(1,1,1.1)`)
	mustExec(t, db, `INSERT INTO posts(id,seller_id) VALUES(2,1);INSERT INTO post_images(id,post_id,storage_key) VALUES(2,2,'posts/other.jpg')`)
	rejectSQL(t, db, `INSERT INTO ml_reports(post_id,image_id) VALUES(1,2)`)
	var count int
	db.QueryRow(`SELECT COUNT(*) FROM ml_reports`).Scan(&count)
	if count != 0 {
		t.Fatal("disabled ML generated reports")
	}
	if err := migration(t, db, 15, "down"); err == nil {
		t.Fatal("downgrade discarded populated moderation tables")
	}
}
func TestVersionTenUpgradePreservesLegacyRecords(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 10)
	mustExec(t, db, `INSERT INTO users(id,name,email,password_hash,role) VALUES(1,'Legacy','legacy@example.test','test','seller');INSERT INTO seller_profiles(user_id,shop_name,address) VALUES(1,'Legacy','Address');INSERT INTO posts(id,seller_id,title,food_category,post_type,total_quantity,remaining_quantity,pickup_start,pickup_end,storage_type,status) VALUES(1,1,'Draft','bakery','free',1,1,UTC_TIMESTAMP()+INTERVAL 1 HOUR,UTC_TIMESTAMP()+INTERVAL 2 HOUR,'room_temp','draft');INSERT INTO post_images(post_id,image_url) VALUES(1,'/legacy.jpg');INSERT INTO claims(post_id,consumer_id,quantity,pickup_code,post_snapshot) VALUES(1,1,1,'123456',JSON_OBJECT('legacy',true));INSERT INTO post_edit_logs(post_id,edited_by,field_name,old_value,new_value) VALUES(1,1,'title','old text','new text')`)
	up(t, db, 11, 16)
	var image, code, old string
	if db.QueryRow(`SELECT image_url FROM post_images WHERE post_id=1`).Scan(&image) != nil || image != "/legacy.jpg" {
		t.Fatal("legacy media changed")
	}
	if db.QueryRow(`SELECT pickup_code FROM claims WHERE post_id=1`).Scan(&code) != nil || code != "123456" {
		t.Fatal("legacy code discarded")
	}
	if db.QueryRow(`SELECT old_value FROM post_edit_logs WHERE post_id=1`).Scan(&old) != nil || old != "old text" {
		t.Fatal("legacy history changed")
	}
}
func TestAuthenticationOnCompletedSchema(t *testing.T) {
	db := fullSchema(t)
	auth := service.Auth{Users: repository.Users{DB: db}}
	ctx := context.Background()
	id, err := auth.Register(ctx, repository.PublicUserInput{Name: "Ready", Email: "ready@example.test", Phone: "01712345678", Role: model.Consumer}, "test-password-strong")
	if err != nil {
		t.Fatal(err)
	}
	if _, e := db.Exec(`UPDATE users SET email_verified_at=UTC_TIMESTAMP(3)`); e != nil {
		t.Fatal(e)
	}
	u, err := auth.Authenticate(ctx, "+8801712345678", "test-password-strong", false)
	if err != nil || u.ID != id {
		t.Fatal("authentication foundation failed on completed schema")
	}
}
func TestSchemaInventory(t *testing.T) {
	db := fullSchema(t)
	expected := []string{"users", "seller_profiles", "seller_verification_documents", "refresh_tokens", "posts", "post_images", "claims", "post_edit_logs", "ml_reports", "reviews", "reports", "notifications", "admin_audit_logs", "user_suspensions"}
	for _, table := range expected {
		var engine, collation string
		if db.QueryRow(`SELECT engine,table_collation FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?`, table).Scan(&engine, &collation) != nil || engine != "InnoDB" || !strings.HasPrefix(collation, "utf8mb4") {
			t.Fatalf("table definition invalid: %s", table)
		}
	}
	for table, index := range map[string]string{"users": "uq_users_email_normalized", "claims": "uq_claims_idempotency", "posts": "idx_posts_location_browse", "post_images": "idx_images_gallery", "notifications": "uq_notifications_dedupe", "reviews": "uq_reviews_claim", "reports": "idx_reports_queue", "admin_audit_logs": "idx_admin_audit_entity", "ml_reports": "idx_ml_visible_version"} {
		var n int
		db.QueryRow(`SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name=? AND index_name=?`, table, index).Scan(&n)
		if n == 0 {
			t.Fatal(fmt.Sprintf("missing %s.%s", table, index))
		}
	}
}
