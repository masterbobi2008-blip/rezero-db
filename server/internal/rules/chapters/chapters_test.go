package chapters

import (
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// Test data uses made-up works only (server/CLAUDE.md). Every expected
// value is worked out by hand from 03 in the comments.

var start = calendar.MustParse("2026-07-01")

func on(n int) calendar.Date { return journey.DateOf(start, n) }

func sess(day int, kind journey.Kind, from, to int) journey.Session {
	return journey.Session{Date: on(day), Work: "cedar", Kind: kind, From: from, To: to}
}

// cedar is a made-up book: pages 1–120, text from page 5 (116 text pages).
var cedar = journey.Work{ID: "cedar", Kind: journey.Mainline, LastPage: 120, FirstTextPage: 5}

// cedarParts: Prologue 5–14 (10), Chapter 1 15–39 (25), Chapter 2 40–61
// (22), Interlude 1 62–69 (8), Chapter 3 70–94 (25), Interlude 2 95–109
// (15), Epilogue 110–120 (11). 10 + 25 + 22 + 8 + 25 + 15 + 11 = 116.
func cedarParts() []Part {
	return []Part{
		{Kind: Prologue, Start: 5},
		{Kind: Chapter, Number: 1, Start: 15},
		{Kind: Chapter, Number: 2, Start: 40},
		{Kind: Interlude, Start: 62},
		{Kind: Chapter, Number: 3, Start: 70},
		{Kind: Interlude, Start: 95},
		{Kind: Epilogue, Start: 110},
	}
}

// cedarLog: four reading days, plus a re-read that must not count.
func cedarLog() []journey.Session {
	return []journey.Session{
		sess(10, journey.Mainline, 5, 20),  // Prologue 10, Chapter 1 6
		sess(11, journey.Mainline, 21, 45), // Chapter 1 19, Chapter 2 6
		sess(13, journey.Mainline, 46, 61), // Chapter 2 16
		sess(14, journey.Mainline, 62, 75), // Interlude 1 8, Chapter 3 6
		sess(15, journey.ReRead, 76, 94),   // a re-read: never counts
	}
}

func TestEndsAndNames(t *testing.T) {
	m := Build(cedar, cedarParts())
	want := []struct {
		name       string
		end, pages int
	}{
		{"Prologue", 14, 10}, {"Chapter 1", 39, 25}, {"Chapter 2", 61, 22}, {"Interlude 1", 69, 8},
		{"Chapter 3", 94, 25}, {"Interlude 2", 109, 15}, {"Epilogue", 120, 11},
	}
	total := 0
	for i, w := range want {
		p := m.Parts[i]
		if p.Name != w.name || p.End != w.end || p.Size() != w.pages {
			t.Errorf("part %d: %s to %d, %d pages; want %s to %d, %d", i, p.Name, p.End, p.Size(), w.name, w.end, w.pages)
		}
		total += p.Size()
	}
	if total != 116 || m.State != Complete || len(m.Problems) != 0 {
		t.Errorf("%d pages, %s, %d problems; want 116, Complete, 0", total, m.State, len(m.Problems))
	}

	// A label that appears more than once gets a count; once, it doesn't.
	got := Build(cedar, []Part{
		{Kind: Other, Label: "Bonus Notes", Start: 5}, {Kind: Prologue, Start: 6},
		{Kind: Other, Label: "Bonus Notes", Start: 7}, {Kind: Other, Start: 8},
	})
	var names []string
	for _, p := range got.Parts {
		names = append(names, p.Name)
	}
	if w := []string{"Bonus Notes 1", "Prologue", "Bonus Notes 2", "Other"}; !slices.Equal(names, w) {
		t.Errorf("names %v, want %v", names, w)
	}
}

func TestProblems(t *testing.T) {
	tests := []struct {
		name  string
		parts []Part
		kind  ProblemKind
		text  string
	}{
		{"a gap before the first part", []Part{{Kind: Prologue, Start: 8}, {Kind: Chapter, Number: 1, Start: 15}},
			GapBeforeFirst, "Prologue starts on p. 8, but the text starts on p. 5: start it on p. 5, or add a part before it."},
		{"a start before the first text page", []Part{{Kind: Prologue, Start: 3}},
			BeforeText, "Prologue starts on p. 3, before the text starts on p. 5: start it on p. 5 or later."},
		{"a start past the last page", []Part{{Kind: Prologue, Start: 5}, {Kind: Epilogue, Start: 130}},
			PastLastPage, "Epilogue starts on p. 130, past the book's last page (p. 120): start it on p. 120 or earlier."},
		{"out of order", []Part{{Kind: Chapter, Number: 1, Start: 5}, {Kind: Chapter, Number: 2, Start: 40}, {Kind: Chapter, Number: 3, Start: 35}},
			NotAfterPrevious, "Chapter 3 starts on p. 35, not after Chapter 2 (p. 40): start it after p. 40, or put the parts in order."},
		{"an overlap: the same start twice", []Part{{Kind: Chapter, Number: 1, Start: 5}, {Kind: Interlude, Start: 5}},
			NotAfterPrevious, "Interlude starts on p. 5, not after Chapter 1 (p. 5): start it after p. 5, or put the parts in order."},
		// A missing start is skipped: the next start is compared with the
		// last one typed.
		{"out of order across a missing start", []Part{{Kind: Chapter, Number: 1, Start: 50}, {Kind: Chapter, Number: 2}, {Kind: Chapter, Number: 3, Start: 30}},
			GapBeforeFirst, ""},
	}
	for _, tt := range tests {
		m := Build(cedar, tt.parts)
		if m.State != Problems || len(m.Problems) == 0 || m.Problems[0].Kind != tt.kind {
			t.Errorf("%s: %s %+v; want the problem %q", tt.name, m.State, m.Problems, tt.kind)
			continue
		}
		if tt.text != "" && m.Problems[0].Text != tt.text {
			t.Errorf("%s:\n got %q\nwant %q", tt.name, m.Problems[0].Text, tt.text)
		}
	}
	across := Build(cedar, tests[5].parts)
	if len(across.Problems) != 2 || across.Problems[1].Kind != NotAfterPrevious {
		t.Errorf("across a missing start: %+v", across.Problems)
	}
}

func TestStates(t *testing.T) {
	if s := Build(cedar, nil).State; s != Empty {
		t.Errorf("no parts: %s, want Empty", s)
	}
	parts := cedarParts()
	parts[2].Start = 0 // Chapter 2 not typed yet
	m := Build(cedar, parts)
	if m.State != PagesToFill {
		t.Errorf("a missing start: %s, want Pages to fill", m.State)
	}
	// Chapter 1 and Chapter 2 have no known end now; the rest do.
	if m.Parts[1].Known() || m.Parts[2].Known() || !m.Parts[3].Known() {
		t.Error("a missing start leaves its part and the one before it unknown")
	}
	if m.RibbonMarks() != nil {
		t.Error("ribbon marks only once the map is complete")
	}
	// The last part needs the book's last page.
	noLast := Build(journey.Work{ID: "x", Kind: journey.Mainline, FirstTextPage: 5}, cedarParts())
	if noLast.State != Complete || noLast.Parts[6].Known() || noLast.RibbonMarks() != nil {
		t.Errorf("unknown last page: %s, last part known %v", noLast.State, noLast.Parts[6].Known())
	}
}

func TestRead(t *testing.T) {
	m := Build(cedar, cedarParts())
	got := m.Read(start, cedarLog())
	want := []struct {
		pages    int
		days     string // day:share, shares rounded to 3 decimals
		finished int
		done     int
		pace     string
	}{
		{10, "10:0.625", 10, 10, "16.0"},          // 10 ÷ 0.625
		{25, "10:0.375 11:0.760", 11, 25, "22.0"}, // 6/16, 19/25; 25 ÷ 1.135 = 22.03
		{22, "11:0.240 13:1.000", 13, 22, "17.7"}, // 6/25, 16/16; 22 ÷ 1.24 = 17.74
		{8, "14:0.571", 14, 8, "14.0"},            // 8/14
		{6, "14:0.429", 0, 6, "14.0"},             // 6/14; not finished, the re-read doesn't count
		{0, "", 0, 0, ""}, {0, "", 0, 0, ""},      // not reached
	}
	total := rounding.MustParse("0")
	for i, w := range want {
		r := got[i]
		var days []string
		for _, d := range r.Days {
			days = append(days, strconv.Itoa(d.Day)+":"+rounding.Fixed(d.Share, 3))
		}
		pace := ""
		if r.Pace.Valid {
			pace = rounding.Fixed(r.Pace.Decimal, 1)
		}
		if r.PagesRead != w.pages || strings.Join(days, " ") != w.days || r.FinishedDay != w.finished ||
			r.PagesDone != w.done || pace != w.pace {
			t.Errorf("%s: %d pages, days %q, finished %d, done %d, pace %q; want %d, %q, %d, %d, %q", m.Parts[i].Name,
				r.PagesRead, strings.Join(days, " "), r.FinishedDay, r.PagesDone, pace, w.pages, w.days, w.finished, w.done, w.pace)
		}
		total = total.Add(r.DayShare)
	}
	// The parts' shares add up to the book's 4 reading days.
	if !total.Equal(rounding.MustParse("4")) {
		t.Errorf("shares add up to %s, want 4", total)
	}
}

// Finished day = a session spanning the end page first, else any past it.
func TestFinishedDay(t *testing.T) {
	m := Build(cedar, cedarParts())
	skipped := []journey.Session{
		sess(20, journey.Mainline, 5, 29),  // Chapter 1 to page 29
		sess(21, journey.Mainline, 46, 60), // pages 30–45 never logged: past Chapter 1's end (39)
		sess(22, journey.Mainline, 30, 45), // logged later: spans page 39, and wins
	}
	r := m.Read(start, skipped[:2])[1]
	if r.FinishedDay != 21 || r.PagesRead != 15 || r.PagesDone != 25 {
		t.Errorf("past the end: finished %d, %d read, %d done; want 21, 15, 25", r.FinishedDay, r.PagesRead, r.PagesDone)
	}
	r = m.Read(start, skipped)[1]
	if r.FinishedDay != 22 {
		t.Errorf("spanning beats past: finished %d, want 22", r.FinishedDay)
	}
	// Side content sessions don't move a volume's map.
	side := []journey.Session{{Date: on(5), Work: "cedar", Kind: journey.SideContent, From: 5, To: 120}}
	if r := m.Read(start, side)[0]; r.PagesRead != 0 || r.Finished() {
		t.Error("a volume's map counts Mainline sessions only")
	}
}

func TestCurrent(t *testing.T) {
	m := Build(cedar, cedarParts())
	tests := []struct {
		next int
		want string
	}{
		{76, "Chapter 3 of 3 · 19 pages to its end"}, // 94 − 76 + 1
		{40, "Chapter 2 of 3 · 22 pages to its end"},
		{5, "Prologue · 10 pages to its end"}, // before any session: the first text page
		{14, "Prologue · 1 page to its end"},
		{100, "Interlude 2 · 10 pages to its end"},
		{121, ""}, // read to the end
	}
	for _, tt := range tests {
		if got := m.CurrentText(tt.next); got != tt.want {
			t.Errorf("next page %d: %q, want %q", tt.next, got, tt.want)
		}
	}
}

func TestSessionParts(t *testing.T) {
	m := Build(cedar, cedarParts())
	tests := []struct {
		from, to int
		want     string
	}{
		{5, 20, "Prologue, Chapter 1 · finished Prologue"},
		{21, 45, "Chapter 1, Chapter 2 · finished Chapter 1"},
		{46, 61, "Chapter 2 · finished Chapter 2"},
		{62, 75, "Interlude 1, Chapter 3 · finished Interlude 1"},
		{30, 30, "Chapter 1"},
	}
	for _, tt := range tests {
		if got := m.SessionText(tt.from, tt.to); got != tt.want {
			t.Errorf("pages %d–%d: %q, want %q", tt.from, tt.to, got, tt.want)
		}
	}
}

// Where each part after the first starts, as a % of the 116 text pages:
// 10, 35, 57, 65, 90, 105 ÷ 116.
func TestRibbonMarks(t *testing.T) {
	var got []string
	for _, d := range Build(cedar, cedarParts()).RibbonMarks() {
		got = append(got, rounding.Fixed(d, 1))
	}
	if w := []string{"8.6", "30.2", "49.1", "56.0", "77.6", "90.5"}; !slices.Equal(got, w) {
		t.Errorf("marks %v, want %v", got, w)
	}
}

// The Daily Log's wording since phase 28 (Bobi's picks): a run of numbered
// chapters is "Chapter 2–3", "finishes" is in the present tense, and parts
// that are not all one run stay as names with commas.
func TestSessionLine(t *testing.T) {
	m := Build(cedar, cedarParts())
	tests := []struct {
		from, to int
		want     string
	}{
		{5, 20, "Prologue, Chapter 1 · finishes Prologue"},
		{21, 45, "Chapter 1–2 · finishes Chapter 1"},
		{46, 61, "Chapter 2 · finishes Chapter 2"},
		{62, 75, "Interlude 1, Chapter 3 · finishes Interlude 1"},
		{30, 30, "Chapter 1"},
		{21, 75, "Chapter 1, Chapter 2, Interlude 1, Chapter 3 · finishes Chapter 1, Chapter 2, Interlude 1"}, // a mixed list stays as names
	}
	for _, tt := range tests {
		if got := m.SessionLine(tt.from, tt.to); got != tt.want {
			t.Errorf("pages %d–%d: %q, want %q", tt.from, tt.to, got, tt.want)
		}
	}
	if got := (Map{}).SessionLine(1, 5); got != "" {
		t.Errorf("a map with no parts: %q", got)
	}
}
