package service

import "testing"

func TestClaimMoneyAndTransitions(t *testing.T) {
	for _, tc := range []struct {
		p    string
		q    int64
		want string
	}{{"20.10", 3, "60.30"}, {"0", 4294967295, "0.00"}, {"0.01", 3, "0.03"}} {
		got, e := ClaimTotal(tc.p, tc.q)
		if e != nil || got != tc.want {
			t.Fatal("exact total invalid")
		}
	}
	for _, q := range []int64{0, -1, 4294967295} {
		if _, e := ClaimTotal("99999999.99", q); e == nil {
			t.Fatal("overflow accepted")
		}
	}
	for _, s := range []string{"collected", "cancelled", "expired", "no_show", "cancelled_by_provider", "cancelled_due_to_edit"} {
		if ClaimTransition(s, "collected") || ClaimTransition(s, "cancelled") {
			t.Fatal("terminal transition accepted")
		}
	}
	if ClaimTransition("reserved", "expired") {
		t.Fatal("unapproved expiry timer")
	}
}
