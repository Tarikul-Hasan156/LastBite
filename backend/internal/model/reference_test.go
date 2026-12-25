package model

import "testing"

func TestRecordReferenceRoundTrip(t *testing.T) {
	for _, kind := range []string{"USR", "RES", "FOOD", "RPT", "SHOP"} {
		for _, id := range []uint64{1, 28, 123, 999999, 1000000, 18446744073709551615} {
			ref := RecordReference(kind, id)
			k, n, typed, valid := ParseReference(ref)
			if !typed || !valid || k != kind || n != id {
				t.Fatal("roundtrip", ref)
			}
		}
	}
	if RecordReference("RES", 0) != "" || RecordReference("SECRET", 1) != "" || RecordReference("USR", 31) == RecordReference("SHOP", 31) {
		t.Fatal("namespace/zero")
	}
	for _, bad := range []string{"RES-123", "FOOD--000001", "RPT-000000", "USR-000031-extra", "SHOP-18446744073709551616", "RES-2026-000123", "RES-000001 OR 1=1"} {
		_, _, typed, valid := ParseReference(bad)
		if !typed || valid {
			t.Fatal("accepted malformed", bad)
		}
	}
	_, _, typed, _ := ParseReference("Synthetic Shop")
	if typed {
		t.Fatal("ordinary text")
	}
}
