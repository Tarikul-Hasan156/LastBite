package maildelivery

import (
	"context"
	"crypto/tls"
	"database/sql"
	"encoding/json"
	"errors"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"log"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"time"
)

type Mailer interface {
	Send(context.Context, string, string) error
}
type SMTP struct{ Config config.AuthConfig }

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
		return e
	}
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(10 * time.Second))
	client, e := smtp.NewClient(conn, c.SMTPHost)
	if e != nil {
		return e
	}
	defer client.Close()
	local := c.SMTPHost == "localhost" || c.SMTPHost == "127.0.0.1" || c.SMTPHost == "::1"
	if ok, _ := client.Extension("STARTTLS"); ok {
		if e = client.StartTLS(&tls.Config{ServerName: c.SMTPHost, MinVersion: tls.VersionTLS12}); e != nil {
			return e
		}
	} else if c.Production || !local {
		return errors.New("SMTP requires TLS")
	}
	if c.SMTPUser != "" {
		if e = client.Auth(smtp.PlainAuth("", c.SMTPUser, c.SMTPPassword, c.SMTPHost)); e != nil {
			return e
		}
	}
	if e = client.Mail(from.Address); e != nil {
		return e
	}
	if e = client.Rcpt(to); e != nil {
		return e
	}
	w, e := client.Data()
	if e != nil {
		return e
	}
	message := "From: " + c.SMTPFrom + "\r\nTo: " + to + "\r\nSubject: " + subject + "\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" + body + "\r\n"
	if _, e = w.Write([]byte(message)); e != nil {
		return e
	}
	if e = w.Close(); e != nil {
		return e
	}
	return client.Quit()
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
	DB     *sql.DB
	Key    []byte
	Mailer Mailer
}

func (o Outbox) DeliverOne(ctx context.Context) (bool, error) {
	tx, e := o.DB.BeginTx(ctx, nil)
	if e != nil {
		return false, e
	}
	defer tx.Rollback()
	var id uint64
	var to, sealed, template string
	e = tx.QueryRowContext(ctx, `SELECT id,recipient,JSON_UNQUOTE(JSON_EXTRACT(payload,'$.sealed')),template_key FROM notifications WHERE template_key IN ('email_verification','seller_verification','post_material_edit','post_cancelled','claim_reserved','claim_cancelled','claim_status','claim_reminder','moderation_warning','moderation_reactivated','moderation_suspended','report_submitted','report_reviewed','moderation_cancelled','moderation_post_hidden') AND attempts<8 AND ((status IN ('queued','failed') AND (next_attempt_at IS NULL OR next_attempt_at<=UTC_TIMESTAMP(3))) OR (status='sending' AND updated_at<UTC_TIMESTAMP(3)-INTERVAL 5 MINUTE)) ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`).Scan(&id, &to, &sealed, &template)
	if errors.Is(e, sql.ErrNoRows) {
		return false, nil
	}
	if e != nil {
		return false, e
	}
	if _, e = tx.ExecContext(ctx, `UPDATE notifications SET status='sending',attempts=attempts+1 WHERE id=?`, id); e != nil {
		return false, e
	}
	if e = tx.Commit(); e != nil {
		return false, e
	}
	link, e := authn.Open(o.Key, sealed)
	if e == nil {
		if template == "email_verification" {
			e = o.Mailer.Send(ctx, to, link)
		} else {
			var message struct {
				Subject string `json:"subject"`
				Body    string `json:"body"`
			}
			e = json.Unmarshal([]byte(link), &message)
			sender, ok := o.Mailer.(NotificationMailer)
			if e == nil && ok {
				e = sender.SendNotification(ctx, to, message.Subject, message.Body)
			} else if e == nil {
				e = errors.New("notification provider unavailable")
			}
		}
	}
	if e != nil {
		log.Print("Email delivery failed; outbox retry scheduled")
		_, save := o.DB.ExecContext(ctx, `UPDATE notifications SET status='failed',last_error_code='EMAIL_DELIVERY_FAILED',next_attempt_at=UTC_TIMESTAMP(3)+INTERVAL 1 MINUTE WHERE id=?`, id)
		return true, save
	}
	_, e = o.DB.ExecContext(ctx, `UPDATE notifications SET status='sent',sent_at=UTC_TIMESTAMP(3),last_error_code=NULL WHERE id=?`, id)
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
