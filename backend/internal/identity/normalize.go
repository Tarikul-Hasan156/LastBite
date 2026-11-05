package identity

import (
	"errors"
	"net/mail"
	"regexp"
	"strings"
	"unicode"
)

var ErrInvalidIdentifier = errors.New("invalid login identifier")
var ErrContactRequired = errors.New("email or phone is required")
var e164 = regexp.MustCompile(`^\+[1-9][0-9]{7,14}$`)
var bdMobile = regexp.MustCompile(`^01[3-9][0-9]{8}$`)

func Email(raw string) (string, error) {
	value := strings.ToLower(strings.TrimSpace(raw))
	if value == "" {
		return "", nil
	}
	if len(value) > 255 || strings.IndexFunc(value, func(r rune) bool { return r > 127 || unicode.IsSpace(r) }) >= 0 {
		return "", ErrInvalidIdentifier
	}
	parsed, err := mail.ParseAddress(value)
	if err != nil || parsed.Address != value || parsed.Name != "" || strings.Count(value, "@") != 1 {
		return "", ErrInvalidIdentifier
	}
	return value, nil
}
func Phone(raw string) (string, error) {
	if strings.TrimSpace(raw) == "" {
		return "", nil
	}
	var b strings.Builder
	for _, r := range strings.TrimSpace(raw) {
		if r == ' ' || r == '-' || r == '(' || r == ')' {
			continue
		}
		if (r < '0' || r > '9') && r != '+' {
			return "", ErrInvalidIdentifier
		}
		b.WriteRune(r)
	}
	value := b.String()
	if bdMobile.MatchString(value) {
		value = "+880" + value[1:]
	} else if strings.HasPrefix(value, "00880") {
		value = "+" + value[2:]
	} else if strings.HasPrefix(value, "880") {
		value = "+" + value
	}
	if !e164.MatchString(value) {
		return "", ErrInvalidIdentifier
	}
	return value, nil
}
func Contacts(email, phone string) (string, string, error) {
	e, err := Email(email)
	if err != nil {
		return "", "", err
	}
	p, err := Phone(phone)
	if err != nil {
		return "", "", err
	}
	if e == "" && p == "" {
		return "", "", ErrContactRequired
	}
	return e, p, nil
}
func Login(raw string) (string, bool, error) {
	if strings.Contains(raw, "@") {
		v, err := Email(raw)
		return v, true, err
	}
	v, err := Phone(raw)
	if v == "" && err == nil {
		err = ErrInvalidIdentifier
	}
	return v, false, err
}
