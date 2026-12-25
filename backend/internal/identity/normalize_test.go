package identity

import "testing"

func TestContacts(t *testing.T) {
	tests := []struct {
		email, phone, wantE, wantP string
		bad                        bool
	}{
		{" Example@EXAMPLE.COM ", "", "example@example.com", "", false},
		{"", "01712-345678", "", "+8801712345678", false},
		{"a@example.com", "008801712345678", "a@example.com", "+8801712345678", false},
		{"", "+1 (212) 555-0123", "", "+12125550123", false},
		{"", "", "", "", true}, {"Name <a@example.com>", "", "", "", true}, {"x@@example.com", "", "", "", true}, {"", "01712abc678", "", "", true}, {"", "+0001712345678", "", "", true},
	}
	for _, tt := range tests {
		e, p, err := Contacts(tt.email, tt.phone)
		if (err != nil) != tt.bad || !tt.bad && (e != tt.wantE || p != tt.wantP) {
			t.Errorf("normalization case failed (bad=%v)", tt.bad)
		}
	}
}
