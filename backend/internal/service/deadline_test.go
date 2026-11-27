package service

import (
	"lastbite/internal/model"
	"strings"
	"testing"
	"time"
)

func TestDeclaredConsumeWarningBoundaries(t *testing.T) {
	deadline := time.Date(2026, 11, 8, 0, 30, 0, 0, time.FixedZone("Dhaka", 21600)).UTC()
	for _, test := range []struct {
		offset time.Duration
		want   string
	}{{-time.Hour - time.Millisecond, ""}, {-time.Hour, "within one hour"}, {-time.Millisecond, "within one hour"}, {0, "has passed"}, {time.Hour, "has passed"}} {
		m := Market{Clock: func() time.Time { return deadline.Add(test.offset) }}
		p := model.Post{ConsumeBy: &deadline}
		m.warnings(&p)
		if test.want == "" {
			if len(p.Warnings) != 0 {
				t.Fatal("warning started early")
			}
		} else if len(p.Warnings) != 1 || !strings.Contains(p.Warnings[0], test.want) {
			t.Fatal("incorrect deadline boundary")
		}
	}
	m := Market{Clock: func() time.Time { return deadline }}
	p := model.Post{ConsumeHours: 1}
	m.warnings(&p)
	if len(p.Warnings) != 0 {
		t.Fatal("inferred deadline from legacy duration")
	}
	cooked := deadline.Add(-5 * time.Hour)
	p = model.Post{ConsumeBy: &deadline, Category: "cooked", Storage: "room_temp", CookedAt: &cooked}
	m.warnings(&p)
	if len(p.Warnings) != 2 {
		t.Fatal("existing room-temperature warning lost")
	}
}
