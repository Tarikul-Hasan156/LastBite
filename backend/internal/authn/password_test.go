package authn

import (
	"strings"
	"testing"
)

func TestCommonPasswordPolicy(t *testing.T) {
	for _, p := range []string{"passwordpassword", "PASSWORD1234", "123456789012", "bangladesh123", "short", strings.Repeat("x", 73), strings.Repeat("界", 25)} {
		if ValidatePassword(p) == nil {
			t.Fatal("weak or invalid password accepted")
		}
	}
	for _, p := range []string{"a unique orchard passphrase", strings.Repeat("z", 12), strings.Repeat("z", 72), strings.Repeat("界", 4), strings.Repeat("界", 24)} {
		if ValidatePassword(p) != nil {
			t.Fatal("valid password rejected")
		}
	}
}
