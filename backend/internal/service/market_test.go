package service

import (
	"lastbite/internal/model"
	"testing"
	"time"
)

func TestExactMoney(t *testing.T) {
	for input, want := range map[string]string{"1": "1.00", "20.1": "20.10", "99999999.99": "99999999.99"} {
		got, e := Money(input)
		if e != nil || got != want {
			t.Fatalf("money %q", input)
		}
	}
	for _, bad := range []string{"1.001", "-1", "1e3", "NaN", "100000000.00", "1.", " 1"} {
		if _, e := Money(bad); e == nil {
			t.Fatalf("invalid money %q", bad)
		}
	}
}
func TestRestorationEligibility(t *testing.T) {
	now := time.Now()
	if RestoredPostState("sold_out", 1, now.Add(time.Hour), now, true, false) != "live" {
		t.Fatal("not reopened")
	}
	for _, s := range []string{"closed", "cancelled", "hidden", "draft"} {
		if RestoredPostState(s, 1, now.Add(time.Hour), now, true, false) != s {
			t.Fatal("invalid reopen")
		}
	}
	if RestoredPostState("sold_out", 1, now.Add(-time.Second), now, true, false) != "sold_out" {
		t.Fatal("expired reopen")
	}
}

func TestPublicationValidation(t *testing.T) {
	now := time.Now().UTC()
	start, end := now.Add(time.Hour), now.Add(2*time.Hour)
	quantity := int64(5)
	price := "20.10"
	m := Market{Clock: func() time.Time { return now }}
	profile := model.SellerProfile{Status: "approved", Address: "Address", City: "Dhaka", Area: "Area"}
	valid := model.PostInput{Title: "Food", Category: "bakery", Type: "sell", UnitPrice: &price, Total: &quantity, PickupStart: &start, PickupEnd: &end, ConsumeHours: 12, Storage: "room_temp", Status: "live"}
	for _, category := range []string{"fruit_vegetable", "bakery", "packaged", "other", "cooked"} {
		in := valid
		in.Category = category
		in.CookedAt = &now
		if _, e := m.build(model.Post{Status: "draft", MaxPerUser: 1}, profile, in, false); e != nil {
			t.Fatalf("category %s: %v", category, e)
		}
	}
	for name, mutate := range map[string]func(*model.PostInput){"zero price": func(p *model.PostInput) { s := "0"; p.UnitPrice = &s }, "float precision": func(p *model.PostInput) { s := "1.001"; p.UnitPrice = &s }, "negative quantity": func(p *model.PostInput) { n := int64(-1); p.Total = &n }, "missing storage": func(p *model.PostInput) { p.Storage = "" }, "missing consume": func(p *model.PostInput) { p.ConsumeHours = 0 }, "cooked time": func(p *model.PostInput) { p.Category = "cooked" }, "invalid window": func(p *model.PostInput) { p.PickupEnd = &start }, "past window": func(p *model.PostInput) { past := now.Add(-time.Hour); p.PickupStart = &past }} {
		t.Run(name, func(t *testing.T) {
			in := valid
			mutate(&in)
			if _, e := m.build(model.Post{Status: "draft", MaxPerUser: 1}, profile, in, false); e == nil {
				t.Fatal("invalid publication accepted")
			}
		})
	}
	in := valid
	in.Type = "free"
	in.UnitPrice = nil
	p, e := m.build(model.Post{Status: "draft", MaxPerUser: 1}, profile, in, false)
	if e != nil || p.UnitPrice != nil || p.MaxPerUser != 1 {
		t.Fatal("free default invalid")
	}
	prepared := now.Add(-5 * time.Hour)
	p = model.Post{Category: "cooked", Storage: "room_temp", CookedAt: &prepared}
	m.warnings(&p)
	if len(p.Warnings) != 1 {
		t.Fatal("approved safety warning missing")
	}
}
