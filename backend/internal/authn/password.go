package authn

import (
	_ "embed"
	"errors"
	"strings"
)

// Offline, curated denylist. Review additions in source control; no network lookups.
//
//go:embed common-passwords.txt
var commonPasswords string

func ValidatePassword(password string) error {
	if len(password) < 12 || len(password) > 72 {
		return errors.New("Use a password containing 12 to 72 bytes.")
	}
	candidate := strings.ToLower(strings.TrimSpace(password))
	for _, v := range strings.Split(commonPasswords, "\n") {
		if v != "" && candidate == v {
			return errors.New("Choose a less common password or a unique passphrase.")
		}
	}
	return nil
}
