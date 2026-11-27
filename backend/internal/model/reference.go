package model

import (
	"fmt"
	"strconv"
	"strings"
)

// RecordReference is a display identifier, never an authorization/pickup token.
func RecordReference(kind string, id uint64) string {
	if id == 0 {
		return ""
	}
	switch kind {
	case "USR", "RES", "FOOD", "RPT", "SHOP":
		return fmt.Sprintf("%s-%06d", kind, id)
	}
	return ""
}

// ParseReference distinguishes malformed typed references from ordinary search text.
func ParseReference(raw string) (kind string, id uint64, typed bool, valid bool) {
	value := strings.ToUpper(strings.TrimSpace(raw))
	parts := strings.SplitN(value, "-", 2)
	if len(parts) != 2 {
		return "", 0, false, false
	}
	switch parts[0] {
	case "USR", "RES", "FOOD", "RPT", "SHOP":
	default:
		return "", 0, false, false
	}
	id, e := strconv.ParseUint(parts[1], 10, 64)
	if e != nil || id == 0 || RecordReference(parts[0], id) != value {
		return parts[0], 0, true, false
	}
	return parts[0], id, true, true
}
