package golden

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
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

// Each file is read in full: 102 rows each, and the named checks all ran.
func TestEveryRowIsChecked(t *testing.T) {
	r, err := Run()
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]int{
		"Scoring: the named checks":  18,
		"v3 scores: every row (102)": 102,
		"v2 scores: every row (102)": 102,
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
