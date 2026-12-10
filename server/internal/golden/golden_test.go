package golden

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// Every golden check is green. The golden-check page shows the same report.
func TestEveryGoldenCheckIsGreen(t *testing.T) {
	r, err := Run()
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range r.Sections {
		for _, c := range s.Checks {
			if !c.OK {
				t.Errorf("%s / %s: expected %q, got %q %s", s.Title, c.Name, c.Expected, c.Actual, c.Note)
			}
		}
	}
	passed, total := r.Counts()
	t.Logf("%d of %d golden checks green", passed, total)
}

// Each file is read in full and the named checks all ran: 102 rows in each
// scoring file, 12 timeline blocks (plus the empty ones), 128 log rows, and
// the queue, chapter and reveal checks (phases 4 and 5, no golden file).
func TestEveryRowIsChecked(t *testing.T) {
	r, err := Run()
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]int{
		"Scoring: the named checks":  18,
		"v3 scores: every row (102)": 102,
		"v2 scores: every row (102)": 102,

		"Journey: the named checks":                     33,
		"Journey timeline: every block (12) on day 150": 13,
		"Daily log: every row's journey day (128)":      128,

		"Queue: your real log":                       10,
		"Queue: worked examples (made-up books)":     19,
		"Chapters: worked examples (a made-up book)": 21,

		"Reveal: your real log":                     10,
		"Reveal: worked examples (a made-up world)": 31,
	}
	if len(r.Sections) != len(want) {
		t.Fatalf("%d sections, want %d", len(r.Sections), len(want))
	}
	for _, s := range r.Sections {
		if n, ok := want[s.Title]; !ok || len(s.Checks) != n {
			t.Errorf("section %q has %d checks, want %d", s.Title, len(s.Checks), n)
		}
	}
}

// The copies in files/ match docs/spec/golden/ (line endings aside: the
// laptop may hold the originals with CRLF).
func TestCopiesMatchTheSpec(t *testing.T) {
	entries, err := files.ReadDir("files")
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		copied, err := files.ReadFile("files/" + e.Name())
		if err != nil {
			t.Fatal(err)
		}
		original, err := os.ReadFile(filepath.Join("..", "..", "..", "docs", "spec", "golden", e.Name()))
		if err != nil {
			t.Fatal(err)
		}
		lf := bytes.ReplaceAll(original, []byte("\r\n"), []byte("\n"))
		if !bytes.Equal(copied, lf) {
			t.Errorf("files/%s differs from docs/spec/golden/%s: copy it again", e.Name(), e.Name())
		}
		if bytes.Contains(copied, []byte("\r")) {
			t.Errorf("files/%s has CRLF line endings", e.Name())
		}
	}
}

// The page's live line follows Sofia's midnight, not UTC's.
func TestTodayLine(t *testing.T) {
	tests := []struct{ utc, want string }{
		{"2026-12-09T10:00:00Z", "9 Dec 2026 · journey day 162"},
		{"2026-12-09T21:59:00Z", "9 Dec 2026 · journey day 162"},
		{"2026-12-09T22:00:00Z", "10 Dec 2026 · journey day 163"},
		{"2026-06-30T21:00:00Z", "1 Jul 2026 · journey day 1"},
	}
	for _, tt := range tests {
		now, err := time.Parse(time.RFC3339, tt.utc)
		if err != nil {
			t.Fatal(err)
		}
		if got := TodayLine(now); got != tt.want {
			t.Errorf("TodayLine(%s) = %q, want %q", tt.utc, got, tt.want)
		}
	}
}
