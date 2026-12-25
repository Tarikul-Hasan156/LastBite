package maildelivery

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"database/sql"
	"encoding/json"
	"errors"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"log"
	"net"
	"net/mail"
	"net/smtp"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type Mailer interface {
	Send(context.Context, string, string) error
}
type SMTP struct {
	Config config.AuthConfig
	// Test-local roots are intentionally unavailable outside this package.
	roots *x509.CertPool
}

// DeliveryError exposes a safe stage code, never a provider response or secret.
type DeliveryError struct {
	Code  string
	cause error
}

func (e *DeliveryError) Error() string             { return e.Code }
func (e *DeliveryError) Unwrap() error             { return e.cause }
func deliveryError(code string, cause error) error { return &DeliveryError{Code: code, cause: cause} }

func (s SMTP) send(ctx context.Context, to, subject, body string) error {
	c := s.Config
	from, e := mail.ParseAddress(c.SMTPFrom)
	if e != nil || strings.ContainsAny(to, "\r\n") || strings.ContainsAny(subject, "\r\n") {
		return errors.New("invalid envelope")
	}
	recipient, parseError := mail.ParseAddress(to)
	if parseError != nil || recipient.Address != to {
		return errors.New("invalid recipient")
	}
	d := net.Dialer{Timeout: 5 * time.Second}
	conn, e := d.DialContext(ctx, "tcp", net.JoinHostPort(c.SMTPHost, strconv.Itoa(c.SMTPPort)))
	if e != nil {
		return deliveryError("SMTP_CONNECT_FAILED", e)
	}
	defer conn.Close()
	stop := context.AfterFunc(ctx, func() { conn.Close() })
	defer stop()
	deadline := time.Now().Add(10 * time.Second)
	if until, ok := ctx.Deadline(); ok && until.Before(deadline) {
		deadline = until
	}
	conn.SetDeadline(deadline)
	client, e := smtp.NewClient(conn, c.SMTPHost)
	if e != nil {
		return deliveryError("SMTP_GREETING_FAILED", e)
	}
	defer client.Close()
	local := c.SMTPHost == "localhost" || c.SMTPHost == "127.0.0.1" || c.SMTPHost == "::1"
	if ok, _ := client.Extension("STARTTLS"); ok {
		if e = client.StartTLS(&tls.Config{ServerName: c.SMTPHost, MinVersion: tls.VersionTLS12, RootCAs: s.roots}); e != nil {
			return deliveryError("SMTP_TLS_FAILED", e)
		}
	} else if c.Production || !local {
		return deliveryError("SMTP_TLS_REQUIRED", errors.New("TLS unavailable"))
	}
	if c.SMTPUser != "" {
		if e = client.Auth(smtp.PlainAuth("", c.SMTPUser, c.SMTPPassword, c.SMTPHost)); e != nil {
			return deliveryError("SMTP_AUTH_FAILED", e)
		}
	}
	if e = client.Mail(from.Address); e != nil {
		return deliveryError("SMTP_SENDER_REJECTED", e)
	}
	if e = client.Rcpt(to); e != nil {
		return deliveryError("SMTP_RECIPIENT_REJECTED", e)
	}
	w, e := client.Data()
	if e != nil {
		return deliveryError("SMTP_DATA_FAILED", e)
	}
	message := "From: " + c.SMTPFrom + "\r\nTo: " + to + "\r\nSubject: " + subject + "\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" + body + "\r\n"
	if _, e = w.Write([]byte(message)); e != nil {
		return deliveryError("SMTP_WRITE_FAILED", e)
	}
	if e = w.Close(); e != nil {
		return deliveryError("SMTP_ACCEPTANCE_UNCERTAIN", e)
	}
	// DATA acceptance is authoritative. A failed QUIT must not cause an automatic
	// duplicate of an already accepted message.
	_ = client.Quit()
	return nil
}

func (s SMTP) Send(ctx context.Context, to, link string) error {
	return s.send(ctx, to, "Verify your LastBite email", "Verify your email address\r\n\r\nOpen this link and select Verify email to finish registration:\r\n"+link+"\r\n\r\nThis link expires in "+strconv.Itoa(int(s.Config.VerificationTTL.Minutes()))+" minutes and can be used once. If you did not request this email, ignore it.")
}
func (s SMTP) SendNotification(ctx context.Context, to, subject, body string) error {
	return s.send(ctx, to, subject, body)
}

type NotificationMailer interface {
	SendNotification(context.Context, string, string, string) error
}
type Outbox struct {
	DB       *sql.DB
	Key      []byte
	Mailer   Mailer
	External Mailer
	Policy   *DeliveryPolicy
}

func (o Outbox) DeliverOne(ctx context.Context) (bool, error) {
	return o.deliver(ctx, 0, "", time.Time{})
}

// DeliverVerification never scans unrelated queued mail. It is a one-shot tool
// primitive; normal background delivery keeps its original query and behavior.
func (o Outbox) DeliverVerification(ctx context.Context, id uint64, recipient string, notBefore time.Time) (bool, error) {
	if id == 0 || recipient == "" || notBefore.IsZero() {
		return false, errors.New("SMTP_TEST_NOTIFICATION_SCOPE_REJECTED")
	}
	return o.deliver(ctx, id, recipient, notBefore)
}
func (o Outbox) deliver(ctx context.Context, selected uint64, recipient string, notBefore time.Time) (bool, error) {
	conn, e := o.DB.Conn(ctx)
	if e != nil {
		return false, e
	}
	defer conn.Close()
	locked := false
	defer func() {
		if locked {
			release, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			conn.ExecContext(release, `SELECT RELEASE_LOCK('lastbite:restricted-email')`)
		}
	}()
	tx, e := conn.BeginTx(ctx, nil)
	if e != nil {
		return false, e
	}
	defer tx.Rollback()
	var id uint64
	var to, sealed, template string
	var user uint64
	var created, now time.Time
	var phase, previousPolicy string
	query := `SELECT id,recipient,JSON_UNQUOTE(JSON_EXTRACT(payload,'$.sealed')),template_key,COALESCE(user_id,0),created_at,UTC_TIMESTAMP(3),COALESCE(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.delivery.phase')),''),COALESCE(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.delivery.policy')),'') FROM notifications WHERE channel='email' AND template_key IN ('password_reset','email_verification','seller_verification','post_material_edit','post_cancelled','claim_reserved','claim_cancelled','claim_status','claim_reminder','moderation_warning','moderation_reactivated','moderation_suspended','report_submitted','report_reviewed','moderation_cancelled','moderation_post_hidden') AND COALESCE(last_error_code,'') NOT IN ('EMAIL_DELIVERY_REVIEW_REQUIRED','SMTP_AUTH_FAILED') AND attempts<8 AND ((status IN ('queued','failed') AND (next_attempt_at IS NULL OR next_attempt_at<=UTC_TIMESTAMP(3))) OR (status='sending' AND updated_at<UTC_TIMESTAMP(3)-INTERVAL 5 MINUTE))`
	var args []any
	if selected > 0 {
		query += ` AND id=? AND recipient=? AND template_key='email_verification' AND created_at>=? AND user_id IN (SELECT id FROM users WHERE email_normalized=? AND role='consumer' AND status='active' AND email_verified_at IS NULL AND created_at>=?)`
		args = []any{selected, recipient, notBefore, recipient, notBefore}
	}
	e = tx.QueryRowContext(ctx, query+` ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`, args...).Scan(&id, &to, &sealed, &template, &user, &created, &now, &phase, &previousPolicy)
	if errors.Is(e, sql.ErrNoRows) {
		return false, nil
	}
	if e != nil {
		return false, e
	}
	if phase == "prepared" || phase == "uncertain" || phase == "accepted" {
		_, e = tx.ExecContext(ctx, `UPDATE notifications SET status='failed',last_error_code='EMAIL_DELIVERY_REVIEW_REQUIRED',next_attempt_at=NULL WHERE id=?`, id)
		if e != nil {
			return false, e
		}
		return true, tx.Commit()
	}
	mailer := o.Mailer
	external := false
	policyHash := ""
	if selected == 0 && o.Policy != nil && o.External != nil {
		var role, registered, status string
		var verified sql.NullTime
		if tx.QueryRowContext(ctx, `SELECT role,COALESCE(email_normalized,''),status,email_verified_at FROM users WHERE id=?`, user).Scan(&role, &registered, &status, &verified) == nil && o.Policy.Eligible(id, to, template, role, registered, created, now, verified.Valid, status == "active") {
			var acquired int
			if tx.QueryRowContext(ctx, `SELECT GET_LOCK('lastbite:restricted-email',0)`).Scan(&acquired) != nil || acquired != 1 {
				return false, nil
			}
			locked = true
			policyHash = o.Policy.Fingerprint()
			var server string
			if tx.QueryRowContext(ctx, `SELECT @@server_uuid`).Scan(&server) != nil || server != o.Policy.ServerUUID {
				return false, errors.New("restricted delivery server identity mismatch")
			}
			var blocked uint64
			blockError := tx.QueryRowContext(ctx, `SELECT id FROM notifications WHERE id>? AND id<=? AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.delivery.policy'))=? AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.delivery.phase'))='auth_blocked' LIMIT 1 FOR UPDATE`, o.Policy.AfterID, o.Policy.LastID, policyHash).Scan(&blocked)
			if blockError != nil && !errors.Is(blockError, sql.ErrNoRows) {
				return false, blockError
			}
			if blockError == nil {
				_, e = tx.ExecContext(ctx, `UPDATE notifications SET status='failed',last_error_code='SMTP_AUTH_FAILED',next_attempt_at=NULL WHERE id=?`, id)
				if e != nil {
					return false, e
				}
				return true, tx.Commit()
			}
			external = true
			mailer = o.External
		}
	}
	var link string
	if selected > 0 || external && template == "email_verification" {
		link, e = authn.Open(o.Key, sealed)
		if e != nil {
			return false, errors.New("SMTP_TEST_PAYLOAD_REJECTED")
		}
		u, parseError := url.Parse(link)
		if parseError != nil || u.Scheme != "https" || u.Host != "localhost:3443" || u.Path != "/verify-email" || u.RawQuery != "" || u.User != nil {
			return false, errors.New("SMTP_TEST_LINK_REJECTED")
		}
		fragment, parseError := url.ParseQuery(u.Fragment)
		if parseError != nil || fragment.Get("token") == "" {
			return false, errors.New("SMTP_TEST_LINK_REJECTED")
		}
		var valid int
		if tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM email_verification_tokens v JOIN notifications n ON n.user_id=v.user_id WHERE n.id=? AND v.token_hash=? AND v.used_at IS NULL AND v.expires_at>UTC_TIMESTAMP(3)`, id, authn.Hash(fragment.Get("token"))).Scan(&valid) != nil || valid != 1 {
			if selected > 0 {
				return false, errors.New("SMTP_TEST_TOKEN_UNAVAILABLE")
			}
			// A superseded/expired link may still be captured locally, never sent externally.
			external = false
			mailer = o.Mailer
		}
	}
	if external {
		_, e = tx.ExecContext(ctx, `UPDATE notifications SET payload=JSON_SET(payload,'$.delivery',JSON_OBJECT('policy',?,'phase','prepared','transport','restricted_google')) WHERE id=?`, policyHash, id)
		if e != nil {
			return false, e
		}
	}
	if _, e = tx.ExecContext(ctx, `UPDATE notifications SET status='sending',attempts=attempts+1 WHERE id=?`, id); e != nil {
		return false, e
	}
	if e = tx.Commit(); e != nil {
		return false, e
	}
	if selected == 0 && link == "" {
		link, e = authn.Open(o.Key, sealed)
	}
	if e == nil {
		if template == "email_verification" {
			e = mailer.Send(ctx, to, link)
		} else {
			var message struct {
				Subject string `json:"subject"`
				Body    string `json:"body"`
			}
			e = json.Unmarshal([]byte(link), &message)
			sender, ok := mailer.(NotificationMailer)
			if e == nil && ok {
				e = sender.SendNotification(ctx, to, message.Subject, message.Body)
			} else if e == nil {
				e = errors.New("notification provider unavailable")
			}
		}
	}
	if e != nil {
		code := "EMAIL_DELIVERY_FAILED"
		outcome := "retry_allowed"
		var stage *DeliveryError
		if external {
			if errors.As(e, &stage) && stage.Code == "SMTP_AUTH_FAILED" {
				code = "SMTP_AUTH_FAILED"
				outcome = "auth_blocked"
			} else if !errors.As(e, &stage) || stage.Code == "SMTP_WRITE_FAILED" || stage.Code == "SMTP_ACCEPTANCE_UNCERTAIN" {
				code = "EMAIL_DELIVERY_REVIEW_REQUIRED"
				outcome = "uncertain"
			}
		}
		if external && outcome != "retry_allowed" {
			log.Print("Email delivery stopped; private operator review required")
		} else {
			log.Print("Email delivery failed; outbox retry scheduled")
		}
		var save error
		if external {
			_, save = conn.ExecContext(ctx, `UPDATE notifications SET status='failed',last_error_code=?,next_attempt_at=IF(?='retry_allowed',UTC_TIMESTAMP(3)+INTERVAL 1 MINUTE,NULL),payload=JSON_SET(payload,'$.delivery.phase',?) WHERE id=?`, code, outcome, outcome, id)
		} else {
			_, save = conn.ExecContext(ctx, `UPDATE notifications SET status='failed',last_error_code='EMAIL_DELIVERY_FAILED',next_attempt_at=UTC_TIMESTAMP(3)+INTERVAL 1 MINUTE WHERE id=?`, id)
		}
		if selected > 0 && save == nil {
			return true, e
		}
		return true, save
	}
	if external {
		_, e = conn.ExecContext(ctx, `UPDATE notifications SET status='sent',sent_at=UTC_TIMESTAMP(3),last_error_code=NULL,payload=JSON_SET(payload,'$.delivery.phase','accepted') WHERE id=?`, id)
	} else {
		_, e = conn.ExecContext(ctx, `UPDATE notifications SET status='sent',sent_at=UTC_TIMESTAMP(3),last_error_code=NULL WHERE id=?`, id)
	}
	return true, e
}
func (o Outbox) Run(ctx context.Context) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			for i := 0; i < 10; i++ {
				sent, err := o.DeliverOne(ctx)
				if err != nil {
					log.Print("Outbox processing error; inspect private operational status")
				}
				if err != nil || !sent {
					break
				}
			}
		}
	}
}
