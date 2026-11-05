package integration

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"github.com/go-sql-driver/mysql"
	"lastbite/internal/authn"
	"lastbite/internal/maildelivery"
	"lastbite/internal/model"
	"lastbite/internal/service"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestPhaseSixBackupRestoreRehearsal(t *testing.T) {
	bin := os.Getenv("LASTBITE_TEST_MYSQL_BIN")
	dump := filepath.Join(bin, "mysqldump")
	client := filepath.Join(bin, "mysql")
	if os.PathSeparator == '\\' {
		dump += ".exe"
		client += ".exe"
	}
	if _, e := exec.LookPath(dump); e != nil {
		t.Skip("mysqldump unavailable; restore rehearsal requires LASTBITE_TEST_MYSQL_BIN")
	}
	f := claimsFixture(t, 5, 5, false)
	up(t, f.db, 21, 21)
	phaseFiveAdmin(t, f)
	ctx := context.Background()
	reserved := mustClaim(t, f, 2, 1, "restore-reserved")
	collected := mustClaim(t, f, 3, 1, "restore-collected")
	mustExec(t, f.db, `UPDATE claims SET status='collected',collected_at=UTC_TIMESTAMP(3) WHERE id=?`, collected.ID)
	if _, e := (service.Moderation{Market: f.service.Market}).CreateReview(ctx, 3, collected.ID, model.ReviewInput{Rating: 5, Body: "Recovery sample"}); e != nil {
		t.Fatal(e)
	}
	mustExec(t, f.db, `CREATE TABLE schema_migrations(version BIGINT NOT NULL PRIMARY KEY,dirty BOOLEAN NOT NULL);INSERT INTO schema_migrations VALUES(21,false)`)
	cfg, e := mysql.ParseDSN(os.Getenv("LASTBITE_TEST_DSN"))
	if e != nil {
		t.Fatal("invalid isolated config")
	}
	host, port, ok := strings.Cut(cfg.Addr, ":")
	if !ok {
		t.Fatal("invalid isolated address")
	}
	args := []string{"--host=" + host, "--port=" + port, "--user=" + cfg.User}
	childEnv := append(os.Environ(), "MYSQL_PWD="+cfg.Passwd)
	var source string
	f.db.QueryRow(`SELECT DATABASE()`).Scan(&source)
	if !strings.HasPrefix(source, "lastbite_schema_test_") {
		t.Fatal("refusing non-owned backup source")
	}
	cmd := exec.CommandContext(ctx, dump, append(args, "--single-transaction", "--routines", "--triggers", "--no-tablespaces", "--set-gtid-purged=OFF", source)...)
	cmd.Env = childEnv
	data, e := cmd.Output()
	if e != nil {
		t.Fatal("isolated backup failed")
	}
	if len(data) == 0 {
		t.Fatal("empty backup")
	}
	restored := testDB(t)
	var destination string
	restored.QueryRow(`SELECT DATABASE()`).Scan(&destination)
	if !strings.HasPrefix(destination, "lastbite_schema_test_") {
		t.Fatal("refusing non-owned restore destination")
	}
	cmd = exec.CommandContext(ctx, client, append(args, "--binary-mode", destination)...)
	cmd.Env = childEnv
	cmd.Stdin = bytes.NewReader(data)
	var diagnostic bytes.Buffer
	cmd.Stderr = &diagnostic
	if e = cmd.Run(); e != nil {
		t.Fatalf("isolated restore failed: %s", strings.Split(diagnostic.String(), "\n")[0])
	}
	var version int
	var dirty bool
	if e = restored.QueryRow(`SELECT version,dirty FROM schema_migrations`).Scan(&version, &dirty); e != nil || version != 21 || dirty {
		t.Fatal("restored migration metadata invalid")
	}
	s := f.service
	s.Market.Repo.DB = restored
	got, e := s.Get(ctx, reserved.ID, 2, false)
	if e != nil || got.OTP != reserved.OTP || string(got.Snapshot) != string(reserved.Snapshot) {
		t.Fatal("encrypted pickup/snapshot recovery failed")
	}
	reviews, e := (service.Moderation{Market: s.Market}).PublicReviews(ctx, 1, 1, 10)
	if e != nil || reviews.Total != 1 {
		t.Fatal("restored relational review data failed")
	}
	rejectSQL(t, restored, fmt.Sprintf(`UPDATE claims SET post_snapshot=JSON_OBJECT('tampered',true) WHERE id=%d`, reserved.ID))
	t.Logf("RESTORE_REHEARSAL sha256=%x bytes=%d version=%d encrypted_pickup_verified=true relational_integrity_verified=true", sha256.Sum256(data), len(data), version)

}

func TestPhaseSixOutboxFailureRecovery(t *testing.T) {
	f := claimsFixture(t, 5, 5, false)
	c := mustClaim(t, f, 2, 1, "smtp-failure-case")
	ctx := context.Background()
	sender := &phaseSixMailer{fail: true}
	o := maildelivery.Outbox{DB: f.db, Key: f.service.Market.EmailKey, Mailer: sender}
	if attempted, e := o.DeliverOne(ctx); e != nil || !attempted {
		t.Fatal("failure was not durably recorded")
	}
	var failed int
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE status='failed' AND last_error_code='EMAIL_DELIVERY_FAILED'`).Scan(&failed)
	if failed != 1 {
		t.Fatal("failure not recorded")
	}
	got, e := f.service.Get(ctx, c.ID, 2, false)
	if e != nil || got.Status != "reserved" {
		t.Fatal("SMTP failure changed committed reservation")
	}
	sender.fail = false
	mustExec(t, f.db, `UPDATE notifications SET next_attempt_at=UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE WHERE status='failed'`)
	for i := 0; i < 3; i++ {
		if _, e = o.DeliverOne(ctx); e != nil {
			t.Fatal(e)
		}
	}
	var n int
	f.db.QueryRow(`SELECT COUNT(*) FROM notifications WHERE status='sent'`).Scan(&n)
	if n != 2 || sender.sent != 2 {
		t.Fatal("notification recovery/duplicate handling failed")
	}
}

type phaseSixMailer struct {
	fail bool
	sent int
}

func (m *phaseSixMailer) Send(context.Context, string, string) error {
	if m.fail {
		return errors.New("isolated SMTP failure")
	}
	m.sent++
	return nil
}
func (m *phaseSixMailer) SendNotification(context.Context, string, string, string) error {
	if m.fail {
		return errors.New("isolated SMTP failure")
	}
	m.sent++
	return nil
}

func TestPhaseSixPrivateAdminCLI(t *testing.T) {
	h := newAuthHarness(t)
	h.call(t, "GET", "/admin/operations", nil, 401)
	cfg, e := mysql.ParseDSN(os.Getenv("LASTBITE_TEST_DSN"))
	if e != nil {
		t.Fatal("invalid isolated DSN")
	}
	var target string
	h.dbUser.DB.QueryRow(`SELECT DATABASE()`).Scan(&target)
	if !strings.HasPrefix(target, "lastbite_schema_test_") {
		t.Fatal("refusing non-isolated Admin provisioning")
	}
	host, port, _ := strings.Cut(cfg.Addr, ":")
	password := authn.Random()
	email := "phase6-cli@example.test"
	childEnv := append(os.Environ(), "APP_ENV=test", "APP_ORIGIN="+h.cfg.Origin, "JWT_SECRET="+h.cfg.JWTSecret, "AUTH_EMAIL_KEY="+base64.StdEncoding.EncodeToString(h.cfg.EmailKey), "DB_HOST="+host, "DB_PORT="+port, "DB_USER="+cfg.User, "DB_PASSWORD="+cfg.Passwd, "DB_NAME="+target, "ADMIN_NAME=Isolated CLI Administrator", "ADMIN_EMAIL="+email, "ADMIN_PASSWORD="+password)
	for pass := 0; pass < 2; pass++ {
		cmd := exec.Command("go", "run", "../../cmd/seed-admin")
		cmd.Env = childEnv
		output, e := cmd.Output()
		if e != nil {
			t.Fatal("isolated private CLI failed")
		}
		expected := "admin_created=true"
		if pass == 1 {
			expected = "admin_created=false"
		}
		if !strings.Contains(string(output), expected) {
			t.Fatal("CLI idempotency result incorrect")
		}
		if strings.Contains(string(output), password) {
			t.Fatal("CLI disclosed password")
		}
	}
	h.call(t, "POST", "/admin/auth/login", map[string]string{"identifier": email, "password": password}, 401)
	h.verify(t, email)
	h.call(t, "POST", "/admin/auth/login", map[string]string{"identifier": email, "password": password}, 200)
	metrics := h.call(t, "GET", "/admin/operations", nil, 200)
	if metrics["outbox_exhausted"] == nil || metrics["worker_processing"] != "not_measured" {
		t.Fatal("private operational counters missing")
	}
	if strings.Contains(fmt.Sprint(metrics), "recipient") || strings.Contains(fmt.Sprint(metrics), "payload") {
		t.Fatal("private operational response exposed message details")
	}
	var audits int
	h.dbUser.DB.QueryRow(`SELECT COUNT(*) FROM admin_audit_logs WHERE action='admin_provisioned'`).Scan(&audits)
	if audits != 1 {
		t.Fatal("provisioning audit duplicated or absent")
	}
	t.Log("PRIVATE_ADMIN_CLI created_once=true idempotent=true email_verification_required=true credentials_not_logged=true")
}
