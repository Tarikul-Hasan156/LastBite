package maildelivery

import (
	"bufio"
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"errors"
	"fmt"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"math/big"
	"net"
	"net/textproto"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

type smtpFixture struct {
	host     string
	port     int
	roots    *x509.CertPool
	auth     atomic.Int32
	messages atomic.Int32
	tls      atomic.Bool
}

func smtpServer(t *testing.T, advertiseTLS, failAuth, quitFailure bool) *smtpFixture {
	t.Helper()
	key, e := rsa.GenerateKey(rand.Reader, 2048)
	if e != nil {
		t.Fatal("test TLS key unavailable")
	}
	cert := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "isolated SMTP test"}, NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour), IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}, KeyUsage: x509.KeyUsageDigitalSignature | x509.KeyUsageKeyEncipherment, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}}
	der, e := x509.CreateCertificate(rand.Reader, cert, cert, &key.PublicKey, key)
	if e != nil {
		t.Fatal("test certificate unavailable")
	}
	parsed, _ := x509.ParseCertificate(der)
	roots := x509.NewCertPool()
	roots.AddCert(parsed)
	listener, e := net.Listen("tcp", "127.0.0.1:0")
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { listener.Close() })
	host, port, _ := net.SplitHostPort(listener.Addr().String())
	n, _ := strconv.Atoi(port)
	f := &smtpFixture{host: host, port: n, roots: roots}
	go func() {
		conn, e := listener.Accept()
		if e != nil {
			return
		}
		defer conn.Close()
		conn.SetDeadline(time.Now().Add(5 * time.Second))
		reader := textproto.NewReader(bufio.NewReader(conn))
		fmt.Fprint(conn, "220 isolated SMTP\r\n")
		for {
			line, e := reader.ReadLine()
			if e != nil {
				return
			}
			command := strings.SplitN(line, " ", 2)[0]
			switch command {
			case "EHLO", "HELO":
				if advertiseTLS && !f.tls.Load() {
					fmt.Fprint(conn, "250-localhost\r\n250-STARTTLS\r\n250 AUTH PLAIN\r\n")
				} else {
					fmt.Fprint(conn, "250-localhost\r\n250 AUTH PLAIN\r\n")
				}
			case "STARTTLS":
				fmt.Fprint(conn, "220 Ready\r\n")
				secured := tls.Server(conn, &tls.Config{MinVersion: tls.VersionTLS12, Certificates: []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: key}}})
				if secured.Handshake() != nil {
					return
				}
				conn = secured
				f.tls.Store(true)
				reader = textproto.NewReader(bufio.NewReader(conn))
			case "AUTH":
				f.auth.Add(1)
				if failAuth {
					fmt.Fprint(conn, "535 sensitive-provider-response\r\n")
				} else {
					fmt.Fprint(conn, "235 Authenticated\r\n")
				}
			case "MAIL", "RCPT":
				fmt.Fprint(conn, "250 OK\r\n")
			case "DATA":
				fmt.Fprint(conn, "354 Data\r\n")
				if _, e = reader.ReadDotBytes(); e != nil {
					return
				}
				f.messages.Add(1)
				fmt.Fprint(conn, "250 Accepted\r\n")
			case "QUIT":
				if !quitFailure {
					fmt.Fprint(conn, "221 Bye\r\n")
				}
				return
			default:
				fmt.Fprint(conn, "250 OK\r\n")
			}
		}
	}()
	return f
}
func smtpConfig(f *smtpFixture) config.AuthConfig {
	return config.AuthConfig{SMTPHost: f.host, SMTPPort: f.port, SMTPFrom: "sender@example.test", SMTPUser: "test-user", SMTPPassword: authn.Random(), Production: true, VerificationTTL: 30 * time.Minute}
}
func TestSMTPRequiresTLSBeforeCredentials(t *testing.T) {
	f := smtpServer(t, false, false, false)
	e := (SMTP{Config: smtpConfig(f)}).Send(context.Background(), "recipient@example.test", "https://localhost/verify-email#token=synthetic")
	var stage *DeliveryError
	if !errors.As(e, &stage) || stage.Code != "SMTP_TLS_REQUIRED" || f.auth.Load() != 0 || f.messages.Load() != 0 {
		t.Fatal("plaintext transport was not refused before authentication")
	}
}
func TestSMTPRejectsUntrustedCertificate(t *testing.T) {
	f := smtpServer(t, true, false, false)
	e := (SMTP{Config: smtpConfig(f)}).Send(context.Background(), "recipient@example.test", "synthetic-link")
	var stage *DeliveryError
	if !errors.As(e, &stage) || stage.Code != "SMTP_TLS_FAILED" || f.auth.Load() != 0 {
		t.Fatal("untrusted certificate was accepted")
	}
}
func TestSMTPAuthenticationFailureIsSafeAndNotRetried(t *testing.T) {
	f := smtpServer(t, true, true, false)
	e := (SMTP{Config: smtpConfig(f), roots: f.roots}).Send(context.Background(), "recipient@example.test", "synthetic-link")
	var stage *DeliveryError
	if !errors.As(e, &stage) || stage.Code != "SMTP_AUTH_FAILED" || strings.Contains(e.Error(), "sensitive-provider-response") || f.auth.Load() != 1 || f.messages.Load() != 0 || !f.tls.Load() {
		t.Fatal("authentication failure leaked or retried")
	}
}
func TestSMTPAcceptedDataDoesNotRetryAfterQuitFailure(t *testing.T) {
	f := smtpServer(t, true, false, true)
	e := (SMTP{Config: smtpConfig(f), roots: f.roots}).Send(context.Background(), "recipient@example.test", "synthetic-link")
	if e != nil || f.messages.Load() != 1 || f.auth.Load() != 1 || !f.tls.Load() {
		t.Fatal("accepted DATA was not recognized")
	}
}
func TestControlledSMTPRejectsUnapprovedScopeAndRecipients(t *testing.T) {
	const approvedGoogleSender = "sender@example.org"
	t.Setenv("SMTP_APPROVED_SENDER", approvedGoogleSender)
	c := config.AuthConfig{Origin: "https://localhost:3443", Production: true, JWTSecret: authn.Random(), EmailKey: make([]byte, 32), SMTPHost: "smtp.gmail.com", SMTPPort: 587, SMTPFrom: approvedGoogleSender, SMTPUser: approvedGoogleSender, SMTPPassword: authn.Random()[:16]}
	scope := config.Config{DBHost: "mysql", DBName: "lastbite_staging", DBUser: "lastbite_staging"}
	for _, mutation := range []func(*config.AuthConfig, *config.Config){func(c *config.AuthConfig, _ *config.Config) { c.SMTPPort = 25 }, func(c *config.AuthConfig, _ *config.Config) { c.SMTPHost = "unapproved.invalid" }, func(c *config.AuthConfig, _ *config.Config) { c.Production = false }, func(_ *config.AuthConfig, s *config.Config) { s.DBName = "lastbite" }, func(c *config.AuthConfig, _ *config.Config) { c.Origin = "https://unapproved.invalid" }} {
		changed, db := c, scope
		mutation(&changed, &db)
		if _, e := NewControlledSMTP(changed, db, "approved@example.org", true); e == nil {
			t.Fatal("unsafe controlled SMTP scope accepted")
		}
	}
	if _, e := NewControlledSMTP(c, scope, "approved@example.org", false); e == nil {
		t.Fatal("disabled mode accepted")
	}
	for _, wrong := range []string{"", "another@example.org"} {
		t.Setenv("SMTP_APPROVED_SENDER", wrong)
		if _, err := NewControlledSMTP(c, scope, "approved@example.org", true); err == nil {
			t.Fatal("missing or mismatched sender approval accepted")
		}
	}
	t.Setenv("SMTP_APPROVED_SENDER", approvedGoogleSender)
	sender, e := NewControlledSMTP(c, scope, "approved@example.org", true)
	if e != nil {
		t.Fatal("valid controlled configuration refused")
	}
	if e = sender.allowed("unapproved@example.org"); e == nil {
		t.Fatal("unapproved recipient accepted")
	}
	if e = sender.allowed("approved@example.org"); e != nil {
		t.Fatal("approved recipient refused")
	}
	if e = sender.allowed("approved@example.org"); e == nil {
		t.Fatal("duplicate attempt accepted")
	}
}

func TestSMTPCancellationClosesWaitingConnection(t *testing.T) {
	listener, e := net.Listen("tcp", "127.0.0.1:0")
	if e != nil {
		t.Fatal(e)
	}
	defer listener.Close()
	closed := make(chan struct{})
	go func() {
		defer close(closed)
		conn, e := listener.Accept()
		if e != nil {
			return
		}
		defer conn.Close()
		buffer := make([]byte, 1)
		conn.SetReadDeadline(time.Now().Add(time.Second))
		conn.Read(buffer)
	}()
	host, port, _ := net.SplitHostPort(listener.Addr().String())
	number, _ := strconv.Atoi(port)
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	before := time.Now()
	e = (SMTP{Config: config.AuthConfig{SMTPHost: host, SMTPPort: number, SMTPFrom: "sender@example.test", Production: true}}).Send(ctx, "recipient@example.test", "synthetic-link")
	if e == nil || time.Since(before) > time.Second {
		t.Fatal("SMTP context cancellation did not stop the connection")
	}
	<-closed
}
