package integration

import (
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestHistoricalMigrationsUnchanged(t *testing.T) {
	manifest, err := os.ReadFile("../../docs/migration-history.sha256")
	if err != nil {
		t.Fatal(err)
	}
	count := 0
	for _, line := range strings.Split(string(manifest), "\n") {
		fields := strings.Fields(line)
		if len(fields) == 0 {
			continue
		}
		if len(fields) != 2 {
			t.Fatal("invalid checksum manifest")
		}
		data, err := os.ReadFile(filepath.Join("../../migrations", fields[1]))
		if err != nil {
			t.Fatal(err)
		}
		sum := sha256.Sum256(data)
		if !strings.EqualFold(fmt.Sprintf("%x", sum), fields[0]) {
			t.Fatalf("historical migration changed: %s", fields[1])
		}
		count++
	}
	if count != 14 {
		t.Fatal("historical inventory incomplete")
	}
}
