package maildelivery

import (
	"context"
	"errors"
	"lastbite/internal/config"
	"net/mail"
	"os"
	"strings"
	"sync"
)

// ControlledSMTP is staging-only and permits one attempt to one approved inbox.
// The normal Mailpit worker never receives its credentials or egress network.
type ControlledSMTP struct {
	base      SMTP
	recipient string
	mu        sync.Mutex
	used      bool
}

func NewControlledSMTP(c config.AuthConfig, scope config.Config, recipient string, enabled bool) (*ControlledSMTP, error) {
	if e := c.Validate(); e != nil {
		return nil, errors.New("SMTP_TEST_CONFIGURATION_REJECTED")
	}
	parsed, e := mail.ParseAddress(recipient)
	if !enabled || !c.Production || scope.DBName != "lastbite_staging" || scope.DBHost != "mysql" || scope.DBUser != "lastbite_staging" || c.Origin != "https://localhost:3443" || e != nil || parsed.Address != recipient || strings.ContainsAny(recipient, "\r\n") || strings.HasSuffix(strings.ToLower(recipient), ".test") || strings.HasSuffix(strings.ToLower(recipient), ".invalid") {
		return nil, errors.New("SMTP_TEST_SCOPE_REJECTED")
	}
	approvedGoogleSender := os.Getenv("SMTP_APPROVED_SENDER")
	address, err := mail.ParseAddress(approvedGoogleSender)
	if err != nil || address.Address != approvedGoogleSender || strings.ContainsAny(approvedGoogleSender, "\r\n") {
		return nil, errors.New("SMTP_TEST_CONFIGURATION_REJECTED")
	}
	if c.SMTPHost != "smtp.gmail.com" || c.SMTPPort != 587 || c.SMTPFrom != approvedGoogleSender || c.SMTPUser != approvedGoogleSender || len(c.SMTPPassword) != 16 || strings.ContainsAny(c.SMTPPassword, " \r\n\t") {
		return nil, errors.New("SMTP_TEST_CONFIGURATION_REJECTED")
	}
	return &ControlledSMTP{base: SMTP{Config: c}, recipient: recipient}, nil
}
func (s *ControlledSMTP) allowed(to string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if to != s.recipient || s.used {
		return errors.New("SMTP_TEST_RECIPIENT_OR_ATTEMPT_REJECTED")
	}
	s.used = true
	return nil
}
func (s *ControlledSMTP) Send(ctx context.Context, to, link string) error {
	if e := s.allowed(to); e != nil {
		return e
	}
	return s.base.Send(ctx, to, link)
}
func (s *ControlledSMTP) SendNotification(ctx context.Context, to, subject, body string) error {
	if e := s.allowed(to); e != nil {
		return e
	}
	return s.base.SendNotification(ctx, to, subject, body)
}
