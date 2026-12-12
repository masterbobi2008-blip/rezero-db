package whatsnew

import (
	"bytes"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
)

const sample = `# Phase 3.2: made-up phase

Finished: 9 Dec 2026. Version 0.3.2.

## What it built
- **A bold start:** then plain, ` + "`code with ** and *`" + `, and *italic* text.
  - A nested line that
    wraps onto a second line.
    1. A numbered line deeper still.
    2. Another one.
- Back to the top.

## Changed during phase 3.2
- One change.

## Left over
This line is not shown, and may be anything.

## What to check
` + "```" + `
not shown either
` + "```" + `
`

func TestParseReadsTheShownSections(t *testing.T) {
	p, err := Parse("3.2.md", sample)
	if err != nil {
		t.Fatal(err)
	}
	if p.Number != "3.2" || p.Title != "Made-up phase" || p.Finished != "2026-12-09" || p.Version != "0.3.2" {
		t.Errorf("head: %+v", p)
	}
	if len(p.Sections) != 2 || p.Sections[0].Title != "What it built" || p.Sections[1].Title != "Changed during phase 3.2" {
		t.Fatalf("sections: %+v", p.Sections)
	}
	got, _ := json.Marshal(p.Sections[0].Items)
	want := `[{"level":0,"number":0,"spans":[{"text":"A bold start:","style":"bold"},{"text":" then plain, ","style":"plain"},{"text":"code with ** and *","style":"code"},{"text":", and ","style":"plain"},{"text":"italic","style":"italic"},{"text":" text.","style":"plain"}]},` +
		`{"level":1,"number":0,"spans":[{"text":"A nested line that wraps onto a second line.","style":"plain"}]},` +
		`{"level":2,"number":1,"spans":[{"text":"A numbered line deeper still.","style":"plain"}]},` +
		`{"level":2,"number":2,"spans":[{"text":"Another one.","style":"plain"}]},` +
		`{"level":0,"number":0,"spans":[{"text":"Back to the top.","style":"plain"}]}]`
	if string(got) != want {
		t.Errorf("items:\n got %s\nwant %s", got, want)
	}
}

func TestParseRefusesWhatItCannotShow(t *testing.T) {
	head := "# Phase 4: x\n\nFinished: 9 Dec 2026. Version 0.4.\n\n"
	for name, tc := range map[string]struct{ file, md, why string }{
		"a code block":       {"4.md", head + "## What it built\n```\nx\n```\n", "code blocks"},
		"a paragraph":        {"4.md", head + "## What it built\nJust words.\n", "bullet"},
		"a table":            {"4.md", head + "## What it built\n| a | b |\n", "tables"},
		"too deep":           {"4.md", head + "## What it built\n" + deep(7), "nest"},
		"no built section":   {"4.md", head + "## Changed during phase 4\n- x\n", "What it built"},
		"an empty section":   {"4.md", head + "## What it built\n\n## Left over\n- x\n", "no lines"},
		"another number":     {"5.md", head + "## What it built\n- x\n", "says phase 4"},
		"a file name":        {"notes.md", head + "## What it built\n- x\n", "file name"},
		"no finished line":   {"4.md", "# Phase 4: x\n\n## What it built\n- x\n", "Finished"},
		"no heading":         {"4.md", "Finished: 9 Dec 2026. Version 0.4.\n## What it built\n- x\n", "first line"},
		"an unreadable date": {"4.md", "# Phase 4: x\n\nFinished: 9 Dec. Version 0.4.\n\n## What it built\n- x\n", "Finished"},
	} {
		t.Run(name, func(t *testing.T) {
			_, err := Parse(tc.file, tc.md)
			if err == nil || !strings.Contains(err.Error(), tc.why) {
				t.Errorf("error %v, want one that says %q", err, tc.why)
			}
		})
	}
}

func deep(levels int) string {
	var b strings.Builder
	for i := 0; i < levels; i++ {
		b.WriteString(strings.Repeat("  ", i) + "- x\n")
	}
	return b.String()
}

func TestInlineKeepsUnmatchedMarksAsText(t *testing.T) {
	for in, want := range map[string]string{
		"2 * 3 and 4 * 5":      `[{"text":"2 * 3 and 4 * 5","style":"plain"}]`,
		"a ` alone":            `[{"text":"a ` + "`" + ` alone","style":"plain"}]`,
		"**unclosed bold":      `[{"text":"**unclosed bold","style":"plain"}]`,
		"**bold `code`** end":  `[{"text":"bold ","style":"bold"},{"text":"code","style":"code"},{"text":" end","style":"plain"}]`,
		"café — naïve **ünï**": `[{"text":"café — naïve ","style":"plain"},{"text":"ünï","style":"bold"}]`,
	} {
		got, _ := json.Marshal(inline(in, false))
		if string(got) != want {
			t.Errorf("inline(%q):\n got %s\nwant %s", in, got, want)
		}
	}
}

func TestPhaseNumbersSortByTheirParts(t *testing.T) {
	order := []string{"1", "1.1", "2", "9", "10", "12.1", "12.2", "100"}
	for i := range order {
		for j := range order {
			got := compareNumbers(order[i], order[j])
			if (i < j && got >= 0) || (i == j && got != 0) || (i > j && got <= 0) {
				t.Errorf("compareNumbers(%s, %s) = %d", order[i], order[j], got)
			}
		}
	}
}

// TestTheEmbeddedFileIsUpToDate: notes.gen.json is made from the notes in
// docs/phase-notes/ by `go run ./server/cmd/whatsnew`; a phase merged
// without running it would be missing from "What's new".
func TestTheEmbeddedFileIsUpToDate(t *testing.T) {
	want, err := Generate("../../../docs/phase-notes")
	if err != nil {
		t.Fatal(err)
	}
	have, err := os.ReadFile("notes.gen.json")
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(have, want) {
		t.Error("notes.gen.json is out of date: run  go run ./server/cmd/whatsnew  from the repository's root folder")
	}
	if !bytes.Equal(JSON(), have) {
		t.Error("the embedded file isn't the file on disk: rebuild")
	}
}

// TestTheNewestPhaseIsTheAppsVersion: the app's version is the last finished
// phase (D12 S4), so the newest notes must say the version the program has.
func TestTheNewestPhaseIsTheAppsVersion(t *testing.T) {
	var w struct{ Phases []Phase }
	if err := json.Unmarshal(JSON(), &w); err != nil || len(w.Phases) == 0 {
		t.Fatalf("the file doesn't read: %v", err)
	}
	if got := w.Phases[0].Version; got != buildinfo.Version {
		t.Errorf("the newest notes (phase %s) say version %s, the program says %s: write the phase's notes, or bump the version",
			w.Phases[0].Number, got, buildinfo.Version)
	}
	seen := map[string]bool{}
	for i, p := range w.Phases {
		if seen[p.Number] {
			t.Errorf("phase %s is listed twice", p.Number)
		}
		seen[p.Number] = true
		if i > 0 && compareNumbers(w.Phases[i-1].Number, p.Number) <= 0 {
			t.Errorf("phase %s is listed after %s: newest first", p.Number, w.Phases[i-1].Number)
		}
	}
	for _, n := range []string{"1", "1.1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"} {
		if !seen[n] {
			t.Errorf("phase %s is missing", n)
		}
	}
}
