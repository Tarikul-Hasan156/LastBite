package integration

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/go-sql-driver/mysql"
	"lastbite/internal/config"
	"lastbite/internal/database"
	"lastbite/internal/identity"
	"lastbite/internal/model"
	"lastbite/internal/preflight"
	"lastbite/internal/repository"
	"lastbite/internal/service"
)

func testDB(t *testing.T) *sql.DB {
	t.Helper()
	dsn := os.Getenv("LASTBITE_TEST_DSN")
	if dsn == "" {
		t.Skip("set LASTBITE_TEST_DSN to the isolated MySQL test database")
	}
	c, err := mysql.ParseDSN(dsn)
	if err != nil {
		t.Fatal("invalid test DSN")
	}
	if c.DBName != "lastbite_schema_test" || (!strings.HasPrefix(c.Addr, "127.0.0.1:") && !strings.HasPrefix(c.Addr, "localhost:")) {
		t.Fatal("refusing non-isolated database target")
	}
	c.MultiStatements = true
	c.ParseTime = true
	c.Loc = time.UTC
	c.Params = map[string]string{"time_zone": "'+00:00'"}
	base, err := sql.Open("mysql", c.FormatDSN())
	if err != nil {
		t.Fatal("test database unavailable")
	}
	schema := fmt.Sprintf("lastbite_schema_test_%d", time.Now().UnixNano())
	if _, err = base.Exec("CREATE DATABASE `" + schema + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"); err != nil {
		base.Close()
		t.Fatal(err)
	}
	c.DBName = schema
	db, err := sql.Open("mysql", c.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		db.Close()
		if _, err := base.Exec("DROP DATABASE `" + schema + "`"); err != nil {
			t.Error(err)
		}
		base.Close()
	})
	return db
}
func migration(t *testing.T, db *sql.DB, id int, dir string) error {
	t.Helper()
	paths, err := filepath.Glob(fmt.Sprintf("../../migrations/%06d_*.%s.sql", id, dir))
	if err != nil || len(paths) != 1 {
		t.Fatalf("migration %d missing", id)
	}
	body, err := os.ReadFile(paths[0])
	if err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec(string(body))
	return err
}
func up(t *testing.T, db *sql.DB, from, to int) {
	t.Helper()
	for i := from; i <= to; i++ {
		if err := migration(t, db, i, "up"); err != nil {
			t.Fatalf("migration %d: %v", i, err)
		}
	}
}
func TestFreshMigrationRoundTrip(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 10)
	for i := 10; i >= 8; i-- {
		if err := migration(t, db, i, "down"); err != nil {
			t.Fatalf("down %d: %v", i, err)
		}
	}
	up(t, db, 8, 10)
}
func TestLegacyUpgradePreservesRows(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 7)
	_, err := db.Exec(`INSERT INTO users(name,email,password_hash,role) VALUES ('Legacy Seller',' Legacy@Example.com ','test-only','seller');INSERT INTO seller_profiles(user_id,shop_name,address,nid) VALUES (1,'Legacy shop','Sample address','SAMPLE-NOT-REAL');CREATE TABLE schema_migrations(version BIGINT NOT NULL PRIMARY KEY,dirty BOOLEAN NOT NULL);INSERT INTO schema_migrations VALUES (7,false)`)
	if err != nil {
		t.Fatal(err)
	}
	before, err := preflight.Inspect(context.Background(), db)
	if err != nil {
		t.Fatal(err)
	}
	if before.UserRows != 1 || before.LegacySensitiveProfiles != 1 || !before.ReadyForIdentityBackfill {
		t.Fatal("unexpected legacy preflight")
	}
	up(t, db, 8, 10)
	var email, nid string
	var canonical sql.NullString
	if err = db.QueryRow(`SELECT email,email_normalized,nid FROM users JOIN seller_profiles ON users.id=seller_profiles.user_id`).Scan(&email, &canonical, &nid); err != nil {
		t.Fatal(err)
	}
	if email != " Legacy@Example.com " || nid != "SAMPLE-NOT-REAL" || canonical.Valid {
		t.Fatal("legacy values were rewritten")
	}
	body, _ := json.Marshal(before)
	if strings.Contains(string(body), "Legacy@") || strings.Contains(string(body), "SAMPLE-NOT-REAL") {
		t.Fatal("preflight leaked private values")
	}
}
func TestIdentityAndAuthentication(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 10)
	auth := service.Auth{Users: repository.Users{DB: db}}
	ctx := context.Background()
	inputs := []repository.PublicUserInput{{Name: "Email", Email: " User@Example.com ", Role: model.Consumer}, {Name: "Phone", Email: "phone@example.com", Phone: "01712-345678", Role: model.Consumer}, {Name: "Both", Email: "both@example.com", Phone: "+8801812345678", Role: model.Seller, ShopName: "Sample shop", Address: "Sample address"}}
	for _, in := range inputs {
		if _, err := auth.Register(ctx, in, "test-password-strong"); err != nil {
			t.Fatal(err)
		}
	}
	if _, e := db.Exec(`UPDATE users SET email_verified_at=UTC_TIMESTAMP(3)`); e != nil {
		t.Fatal(e)
	}
	for _, identifier := range []string{"USER@example.com", "+8801712345678", "01812-345678", "both@example.com"} {
		if _, err := auth.Authenticate(ctx, identifier, "test-password-strong", false); err != nil {
			t.Fatal("dual identifier authentication failed", err)
		}
	}
	if _, err := auth.Register(ctx, repository.PublicUserInput{Name: "Duplicate", Email: "duplicate@example.com", Phone: "+8801712345678", Role: model.Consumer}, "test-password-strong"); !errors.Is(err, repository.ErrDuplicateIdentifier) {
		t.Fatal("duplicate canonical phone accepted")
	}
	if _, err := auth.Register(ctx, repository.PublicUserInput{Name: "Admin", Email: "admin@example.com", Role: model.Admin}, "test-password-strong"); err == nil {
		t.Fatal("public admin accepted")
	}
	if _, err := auth.Register(ctx, repository.PublicUserInput{Name: "Missing", Role: model.Consumer}, "test-password-strong"); err == nil {
		t.Fatal("missing contact accepted")
	}
	if _, err := db.Exec(`UPDATE users SET status='suspended' WHERE email_normalized='user@example.com'`); err != nil {
		t.Fatal(err)
	}
	if _, err := auth.Authenticate(ctx, "user@example.com", "test-password-strong", false); err == nil {
		t.Fatal("suspended account authenticated")
	}
	var pending string
	if db.QueryRow(`SELECT verification_status FROM seller_profiles`).Scan(&pending) != nil || pending != "pending" {
		t.Fatal("new seller was not pending")
	}
	if err := migration(t, db, 8, "down"); err == nil {
		t.Fatal("unsafe identity downgrade accepted")
	}
}
func TestPrivateDocumentsAndTokenRotation(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 10)
	users := repository.Users{DB: db}
	id, err := users.CreatePublic(context.Background(), repository.PublicUserInput{Name: "Shop", Email: "shop@example.com", PasswordHash: "test-only", Role: model.Seller, ShopName: "Test", Address: "Test"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO seller_verification_documents(seller_user_id,document_type,private_storage_key,mime_type,size_bytes) VALUES (?,'nid','https://example.test/public/nid','image/jpeg',100)`, id); err == nil {
		t.Fatal("public verification URL accepted")
	}
	if _, err = db.Exec(`INSERT INTO seller_verification_documents(seller_user_id,document_type,private_storage_key,mime_type,size_bytes) VALUES (?,'nid','verification/test-proof','image/jpeg',100)`, id); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`DELETE FROM users WHERE id=?`, id); err == nil {
		t.Fatal("private evidence cascade allowed")
	}
	if err = migration(t, db, 10, "down"); err == nil {
		t.Fatal("populated document table dropped")
	}
	if _, e := db.Exec(`UPDATE users SET email_verified_at=UTC_TIMESTAMP(3)`); e != nil {
		t.Fatal(e)
	}
	tokens := repository.RefreshTokens{DB: db}
	old, next := make([]byte, 32), make([]byte, 32)
	rand.Read(old)
	rand.Read(next)
	family := "00000000-0000-4000-8000-000000000001"
	if err = tokens.Issue(context.Background(), id, family, old, time.Now().Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err = tokens.Rotate(context.Background(), old, next, time.Now().Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err = tokens.Rotate(context.Background(), old, make([]byte, 32), time.Now().Add(time.Hour)); !errors.Is(err, repository.ErrTokenReused) {
		t.Fatal("token reuse not detected")
	}
	var active int
	if db.QueryRow(`SELECT COUNT(*) FROM refresh_tokens WHERE revoked_at IS NULL`).Scan(&active) != nil || active != 0 {
		t.Fatal("reuse did not revoke family")
	}
	if err = migration(t, db, 9, "down"); err == nil {
		t.Fatal("populated refresh table dropped")
	}
}
func TestUTCEveryConnection(t *testing.T) {
	dsn := os.Getenv("LASTBITE_TEST_DSN")
	if dsn == "" {
		t.Skip("isolated DSN required")
	}
	c, err := mysql.ParseDSN(dsn)
	if err != nil || c.DBName != "lastbite_schema_test" || !strings.HasPrefix(c.Addr, "127.0.0.1:") {
		t.Fatal("refusing non-isolated database")
	}
	parts := strings.Split(c.Addr, ":")
	db, err := database.NewMySQL(config.Config{DBHost: parts[0], DBPort: parts[1], DBUser: c.User, DBPassword: c.Passwd, DBName: c.DBName})
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	var wg sync.WaitGroup
	for i := 0; i < 5; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			conn, err := db.Conn(context.Background())
			if err != nil {
				t.Error(err)
				return
			}
			defer conn.Close()
			var zone string
			if err = conn.QueryRowContext(context.Background(), `SELECT @@session.time_zone`).Scan(&zone); err != nil || zone != "+00:00" {
				t.Error("connection did not use UTC")
			}
		}()
	}
	wg.Wait()
}

func TestBackfillDryRunConflictsAndWrite(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 7)
	if _, err := db.Exec(`INSERT INTO users(name,email,phone,password_hash,role) VALUES ('Legacy',' Legacy@Example.com ','01712-345678','test-only','consumer');CREATE TABLE schema_migrations(version BIGINT PRIMARY KEY,dirty BOOLEAN NOT NULL);INSERT INTO schema_migrations VALUES (10,false)`); err != nil {
		t.Fatal(err)
	}
	up(t, db, 8, 10)
	ctx := context.Background()
	if _, err := (repository.Users{DB: db}).CreatePublic(ctx, repository.PublicUserInput{Name: "New", Email: "new@example.com", PasswordHash: "test-only", Role: model.Consumer}); !errors.Is(err, repository.ErrIdentityBackfillRequired) {
		t.Fatal("new registration allowed before legacy backfill")
	}
	if n, err := identity.Backfill(ctx, db, false); err != nil || n != 1 {
		t.Fatal("dry-run failed", err)
	}
	var count int
	db.QueryRow(`SELECT COUNT(*) FROM users WHERE identity_normalized_at IS NOT NULL`).Scan(&count)
	if count != 0 {
		t.Fatal("dry-run changed rows")
	}
	if _, err := db.Exec(`INSERT INTO users(name,email,password_hash,role) VALUES ('Collision','legacy@example.com','test-only','consumer')`); err != nil {
		t.Fatal(err)
	}
	if _, err := identity.Backfill(ctx, db, true); !errors.Is(err, identity.ErrBackfillConflict) {
		t.Fatal("normalization collision was not blocked")
	}
	if _, err := db.Exec(`UPDATE users SET email='different@example.com' WHERE name='Collision'`); err != nil {
		t.Fatal(err)
	}
	if n, err := identity.Backfill(ctx, db, true); err != nil || n != 2 {
		t.Fatal("backfill failed", err)
	}
	if _, err := (repository.Users{DB: db}).FindForLogin(ctx, "+8801712345678"); err != nil {
		t.Fatal("legacy phone login lookup failed")
	}
	var original string
	if db.QueryRow(`SELECT email FROM users WHERE name='Legacy'`).Scan(&original) != nil || original != " Legacy@Example.com " {
		t.Fatal("display identifier was modified")
	}
	if n, err := identity.Backfill(ctx, db, true); err != nil || n != 0 {
		t.Fatal("backfill retry not idempotent")
	}
}
func TestConcurrentRefreshReuse(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 10)
	users := repository.Users{DB: db}
	id, err := users.CreatePublic(context.Background(), repository.PublicUserInput{Name: "Session", Email: "session@example.com", PasswordHash: "test-only", Role: model.Consumer})
	if err != nil {
		t.Fatal(err)
	}
	if _, e := db.Exec(`UPDATE users SET email_verified_at=UTC_TIMESTAMP(3)`); e != nil {
		t.Fatal(e)
	}
	tokens := repository.RefreshTokens{DB: db}
	old := make([]byte, 32)
	if _, err = rand.Read(old); err != nil {
		t.Fatal(err)
	}
	if err = tokens.Issue(context.Background(), id, "00000000-0000-4000-8000-000000000002", old, time.Now().Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	results := make(chan error, 2)
	var wg sync.WaitGroup
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			next := make([]byte, 32)
			rand.Read(next)
			results <- tokens.Rotate(context.Background(), old, next, time.Now().Add(time.Hour))
		}()
	}
	wg.Wait()
	close(results)
	success, reuse := 0, 0
	for err := range results {
		if err == nil {
			success++
		} else if errors.Is(err, repository.ErrTokenReused) {
			reuse++
		} else {
			t.Fatal(err)
		}
	}
	if success != 1 || reuse != 1 {
		t.Fatal("concurrent rotation did not serialize")
	}
	var active int
	db.QueryRow(`SELECT COUNT(*) FROM refresh_tokens WHERE revoked_at IS NULL`).Scan(&active)
	if active != 0 {
		t.Fatal("replay failed to revoke the replacement")
	}
}

func TestPreflightRejectsBlankLegacyContact(t *testing.T) {
	db := testDB(t)
	up(t, db, 1, 7)
	if _, err := db.Exec(`INSERT INTO users(name,email,phone,password_hash,role) VALUES ('Blank','   ','01712345678','test-only','consumer')`); err != nil {
		t.Fatal(err)
	}
	report, err := preflight.Inspect(context.Background(), db)
	if err != nil {
		t.Fatal(err)
	}
	if report.InvalidContacts != 1 {
		t.Fatal("blank optional legacy contact not reported")
	}
	if err = migration(t, db, 8, "up"); err == nil {
		t.Fatal("blank legacy contact passed migration check")
	}
}
