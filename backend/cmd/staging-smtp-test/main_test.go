package main

import (
	"os"
	"sync"
	"sync/atomic"
	"testing"
)

func temporaryState(t *testing.T) {
	t.Helper()
	before := stateDir
	stateDir = t.TempDir()
	t.Cleanup(func() { stateDir = before })
}
func TestOneAttemptJournalIsAtomicAndPreservesEvidence(t *testing.T) {
	temporaryState(t)
	var successes atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if claim("basic-attempt") == nil {
				successes.Add(1)
			}
		}()
	}
	wg.Wait()
	if successes.Load() != 1 {
		t.Fatal("multiple test attempts claimed")
	}
	before, e := os.ReadFile(state("basic-attempt"))
	if e != nil {
		t.Fatal(e)
	}
	if claim("basic-attempt") == nil {
		t.Fatal("repeated test attempt allowed")
	}
	after, e := os.ReadFile(state("basic-attempt"))
	if e != nil || string(before) != string(after) {
		t.Fatal("attempt evidence overwritten")
	}
}
func TestBasicAcceptanceIsBoundToApprovedInbox(t *testing.T) {
	temporaryState(t)
	if accepted("approved@example.org") {
		t.Fatal("missing acceptance trusted")
	}
	if e := save("basic-accepted.json", digest("approved@example.org")); e != nil {
		t.Fatal(e)
	}
	if !accepted("approved@example.org") || accepted("other@example.org") {
		t.Fatal("acceptance not bound to approved inbox")
	}
}
