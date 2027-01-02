package reference

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

func hiddenName(text, class string) views.GuardName { return views.GuardName{Text: text, Class: class} }

func TestLeakSearchFindsAHiddenNameInAValueNotInAKey(t *testing.T) {
	sets := views.NameSets{
		Shown: []views.GuardName{hiddenName("Mira Vale", "entity"), hiddenName("Shared Word", "alias")},
		Hidden: []views.GuardName{
			hiddenName(cn("Later Person"), "entity"),
			hiddenName(cn("Later Title"), "title"),
			hiddenName("Shared Word", "entity"), // also shown: left out, as the guard does
			hiddenName("Ab", "alias"),           // shorter than 3 letters: left out
			hiddenName("status", "entity"),      // only ever appears as a key below
		},
	}
	answers := []views.ViewAnswer{
		{Route: "GET /views/home", JSON: []byte(`{"status":"ok","name":"Mira Vale","note":"` + cn("Later Person") + ` appears"}`)},
		{Route: "GET /views/side-content", JSON: []byte(`{"rows":[{"title":"Shared Word","aliases":["Ab"]}]}`)},
		{Route: "POST /previews/pages", JSON: []byte(`{"chapters":["` + strings.ToUpper(cn("Later Title")) + `"]}`)},
	}
	rep, err := Search(sets, answers, 6)
	if err != nil {
		t.Fatal(err)
	}
	if rep.Answers != 3 || rep.Phrases != 3 || rep.Dropped != 2 {
		t.Errorf("report = %+v", rep)
	}
	want := []LeakHit{
		{Route: "GET /views/home", Field: "note", Class: "entity", Words: 4, Letters: 17},
		{Route: "POST /previews/pages", Field: "chapters[]", Class: "title", Words: 4, Letters: 16},
	}
	if len(rep.Hits) != 2 || rep.Hits[0] != want[0] || rep.Hits[1] != want[1] || rep.Failures() != 2 {
		t.Errorf("hits = %+v, want %+v", rep.Hits, want)
	}
	// The report names routes and kinds, never the text.
	for _, line := range rep.Lines() {
		if strings.Contains(line, Canary) || strings.Contains(strings.ToLower(line), "later person") || strings.Contains(strings.ToLower(line), "later title") {
			t.Errorf("the report quotes a name: %q", line)
		}
	}
}

// The library's hidden notes, credits and Drive IDs (phase 39.2) are searched
// for too; a text under 12 letters could be an ordinary word, so it is left out.
func TestLeakSearchFindsAHiddenLibraryText(t *testing.T) {
	sets := views.NameSets{Texts: []views.GuardName{
		hiddenName(cn("A made-up later note"), "library-text"),
		hiddenName("Short", "library-text"),
	}}
	rep, err := Search(sets, []views.ViewAnswer{
		{Route: "GET /views/stories/{id}", JSON: []byte(`{"notes":["` + cn("A made-up later note") + `","Short"]}`)},
	}, 6)
	if err != nil {
		t.Fatal(err)
	}
	if len(rep.Hits) != 1 || rep.Hits[0].Class != "library-text" || rep.Failures() != 1 {
		t.Errorf("report = %+v", rep)
	}
}

func TestALeakInsideAShownNameIsCoveredAndDoesNotFail(t *testing.T) {
	sets := views.NameSets{
		Shown:  []views.GuardName{hiddenName("Mira Vale Harbour", "entity")},
		Hidden: []views.GuardName{hiddenName("Vale", "alias"), hiddenName("Harbour Master", "entity")},
	}
	answers := []views.ViewAnswer{
		{Route: "GET /views/home", JSON: []byte(`{"who":"Mira Vale Harbour"}`)},
		{Route: "GET /views/side-content", JSON: []byte(`{"who":"Mira Vale Harbour","note":"the Vale again"}`)},
	}
	rep, err := Search(sets, answers, 6)
	if err != nil {
		t.Fatal(err)
	}
	// Home: Vale only inside the shown name. Side content: the note holds it alone too (and "who" again inside).
	if len(rep.Hits) != 3 || rep.Failures() != 1 {
		t.Fatalf("hits = %+v", rep.Hits)
	}
	if rep.Hits[0].Excuse != "shown name" || rep.Hits[0].Field != "who" || rep.Hits[1].Excuse != "" || rep.Hits[1].Field != "note" {
		t.Errorf("hits = %+v", rep.Hits)
	}
	lines := rep.Lines()
	if last := lines[len(lines)-1]; !strings.HasPrefix(last, "FAIL: 1 hits on their own") {
		t.Errorf("last line = %q", last)
	}
	// A key that isn't a plain field name is hidden from the report.
	if fieldName("Mira Vale") != "?" || fieldName("rows") != "rows" {
		t.Error("fieldName let data through")
	}
}

func TestLeakSearchPassesACleanAnswer(t *testing.T) {
	sets := views.NameSets{Hidden: []views.GuardName{hiddenName(cn("Later Person"), "entity")}}
	rep, err := Search(sets, []views.ViewAnswer{{Route: "GET /views/home", JSON: []byte(`{"name":"Mira Vale"}`)}}, 6)
	if err != nil || len(rep.Hits) != 0 {
		t.Fatalf("%v %+v", err, rep)
	}
	if last := rep.Lines()[len(rep.Lines())-1]; !strings.HasPrefix(last, "PASS") {
		t.Errorf("last line = %q", last)
	}
	// An answer that isn't JSON is a code, not a crash.
	if _, err := Search(sets, []views.ViewAnswer{{Route: "x", JSON: []byte(`{`)}}, 6); err == nil {
		t.Error("a broken answer passed")
	}
}

func TestADatabaseErrorKeepsOnlyItsCodeAndConstraint(t *testing.T) {
	pg := &pgconn.PgError{
		Code: "23505", ConstraintName: "entity_name_key",
		Message: "duplicate key value " + cn("Later Person"), Detail: "Key (kind, lower(name))=(character, " + cn("later person") + ") already exists.",
	}
	for _, in := range []error{pg, fmt.Errorf("insert: %w", pg)} {
		got := Guarded(in)
		if got.Error() != "db.23505 constraint=entity_name_key" {
			t.Errorf("Guarded = %q", got)
		}
	}
	if got := Guarded(errors.New("dial tcp " + cn("host") + ": refused")); got.Error() != "db.failed" {
		t.Errorf("an unknown error = %q", got)
	}
	if got := Guarded(context.DeadlineExceeded); got.Error() != "db.timeout" {
		t.Errorf("a timeout = %q", got)
	}
	own := fail("master.bad_volume", "characters", 12, "first_volume")
	if got := Guarded(fmt.Errorf("wrapped: %w", own)); got.Error() != "master.bad_volume file=characters row=12 column=first_volume" {
		t.Errorf("an own error = %q", got)
	}
}

func TestTheReportHoldsCountsOnly(t *testing.T) {
	plan, err := Compute(baseState(), []MasterRow{
		row(KindCharacter, cn("Later Person"), 9, cn("Later Nick")),
		row(KindLocation, cn("Later Place"), 0),
	}, []MasterRow{row(KindCharacter, cn("Research Only"), 11)}, []ResearchMap{
		{Key: cn("entry-1"), Name: cn("Map"), Parts: []ResearchPart{{Kind: "chapter", Number: ptr(1), Title: cn("Title")}}},
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, check := range []bool{true, false} {
		res := Result{Check: check, Position: 6, Plan: plan, Rows: 5, Before: Listed{82, 19}, After: Listed{82, 19}}
		text := res.Report()
		if strings.Contains(text, Canary) || strings.Contains(strings.ToLower(text), "later person") || strings.Contains(strings.ToLower(text), "later nick") || strings.Contains(strings.ToLower(text), "later place") {
			t.Errorf("the report holds a name:\n%s", text)
		}
		if !strings.Contains(text, "Rows added in all: 5.") { // 2 names + 1 alias + 1 map + 1 part
			t.Errorf("no total in:\n%s", text)
		}
		var out strings.Builder
		p := &Printer{W: &out}
		for _, l := range res.Lines() {
			if err := p.Say("%s", l); err != nil {
				t.Errorf("the printer refused a report line: %v", err)
			}
		}
	}
}

func TestResearchNamesAreCountedNeverLoaded(t *testing.T) {
	s := baseState()
	s.Position = 6
	s.Listed = map[string]bool{"e1": true, "e2": true}
	plan, err := Compute(s,
		[]MasterRow{
			row(KindCharacter, "Mira Vale", 9),    // later on paper, listed in fact: met through a side story
			row(KindCharacter, "Tobias Reed", 0),  // no volume, listed in fact
			row(KindCharacter, cn("Planned"), 8),  // added
			row(KindCharacter, "Deleted Dana", 3), // there, not listed
		},
		[]MasterRow{
			row(KindCharacter, "mira vale", 1),     // in the database
			row(KindCharacter, cn("Planned"), 8),   // in the master list (planned)
			row(KindCharacter, cn("Only Here"), 8), // in neither
			row(KindLocation, cn("Only Place"), 9), // in neither
		}, nil)
	if err != nil {
		t.Fatal(err)
	}
	c := plan.Counts
	if c.Characters.LaterButListed != 2 || c.Characters.ResearchRead != 3 || c.Characters.ResearchOnly != 1 ||
		c.Locations.ResearchRead != 1 || c.Locations.ResearchOnly != 1 {
		t.Errorf("counts = %+v", c)
	}
	if len(plan.Entities) != 1 {
		t.Errorf("the research file added rows: %+v", plan.Entities)
	}
}

func TestTheNamesFileIsSortedAndHasNoRepeatsOrBlanks(t *testing.T) {
	n := Names{Position: 6, Sets: views.NameSets{
		Hidden: []views.GuardName{hiddenName(" b ", "entity"), hiddenName("a", "alias"), hiddenName("b", "title"), hiddenName("  ", "map")},
		Shown:  []views.GuardName{hiddenName("z", "entity")},
	}}
	f := n.File()
	if fmt.Sprint(f.Hidden) != "[a b]" || fmt.Sprint(f.Shown) != "[z]" || f.Version != NamesFileVersion || f.Position != 6 {
		t.Errorf("file = %+v", f)
	}
	b, err := f.JSON()
	if err != nil || !strings.Contains(string(b), `"hidden"`) {
		t.Errorf("json: %v %s", err, b)
	}
}

func TestAPhraseIsLowerCaseWithSingleSpaces(t *testing.T) {
	for in, want := range map[string]string{
		"  Mira—Vale ": "mira vale", "O'Neil, Jr.": "o neil jr", "Ünter  Straße": "ünter straße", "": "", "!!": "",
	} {
		if got := Phrase(in); got != want {
			t.Errorf("Phrase(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestAHitInAnOwnNoteIsExcusedButStillListed(t *testing.T) {
	sets := views.NameSets{Hidden: []views.GuardName{hiddenName(cn("Later Person"), "entity")}}
	answers := []views.ViewAnswer{
		{Route: "GET /views/stories/{id}", JSON: []byte(`{"notes":{"focusNote":"watch ` + cn("Later Person") + `"}}`)},
	}
	rep, err := Search(sets, answers, 6)
	if err != nil || len(rep.Hits) != 1 || rep.Failures() != 0 || rep.Hits[0].Excuse != "own text" {
		t.Fatalf("%v %+v", err, rep)
	}
	lines := rep.Lines()
	if !strings.Contains(lines[2], "excused (own text)") || !strings.HasPrefix(lines[len(lines)-1], "PASS") {
		t.Errorf("lines = %q", lines)
	}
}

// TestLeakSearchExcusesOnlyHisNoteInTheSearchLine: a story's search line holds
// the focus note and names, so only the note's part is his own. The line is in
// two answers; a field of the same name anywhere else is no such line.
func TestLeakSearchExcusesOnlyHisNoteInTheSearchLine(t *testing.T) {
	noted, other := cn("Later Person"), cn("Other Stranger")
	sets := views.NameSets{
		Hidden:   []views.GuardName{hiddenName(noted, "entity"), hiddenName(other, "entity")},
		OwnNotes: []string{"a note about " + strings.ToLower(noted)},
	}
	line := "a made-up title\na note about " + strings.ToLower(noted) + "\n" + strings.ToLower(other)
	for _, c := range []struct {
		route, list, field string
		failures           int
	}{
		{"GET /views/side-content", "stories", "searchText", 1},
		{"GET /views/volumes/{number}", "addable", "search", 1},
		{"GET /views/volumes/{number}", "addable", "title", 2},
		{"GET /views/volumes/{number}", "stories", "search", 2},
		{"GET /views/home", "addable", "search", 2},
	} {
		answer, err := json.Marshal(map[string]any{c.list: []map[string]string{{c.field: line}}})
		if err != nil {
			t.Fatal(err)
		}
		rep, err := Search(sets, []views.ViewAnswer{{Route: c.route, JSON: answer}}, 6)
		if err != nil {
			t.Fatal(err)
		}
		if len(rep.Hits) != 2 || rep.Failures() != c.failures {
			t.Errorf("%s, %s[].%s: %d hits, %d failures, want 2 and %d", c.route, c.list, c.field, len(rep.Hits), rep.Failures(), c.failures)
		}
	}
}

// TestLeakSearchFindsAHiddenNameBesideTheNote: the same name twice, once in his
// note and once as a name of its own, is found in both search lines.
func TestLeakSearchFindsAHiddenNameBesideTheNote(t *testing.T) {
	name := strings.ToLower(cn("Later Person"))
	sets := views.NameSets{
		Hidden:   []views.GuardName{hiddenName(name, "entity")},
		OwnNotes: []string{"a note about " + name},
	}
	line, err := json.Marshal(map[string]any{"addable": []map[string]string{{"search": "a title\na note about " + name + "\n" + name}}})
	if err != nil {
		t.Fatal(err)
	}
	rep, err := Search(sets, []views.ViewAnswer{{Route: "GET /views/volumes/{number}", JSON: line}}, 6)
	if err != nil || rep.Failures() != 1 {
		t.Fatalf("%v %+v", err, rep)
	}
}

// TestLeakSearchExcusesOnlyABareEXVolume: a prepared book called only by the
// series' name, "EX Volume" and a number says nothing. Anything more in the
// name, another kind of name, another field or another route is found.
func TestLeakSearchExcusesOnlyABareEXVolume(t *testing.T) {
	const chapters = "GET /views/stories/{id}/chapters"
	hidden := cn("Later Title")
	for _, c := range []struct {
		name, route, field, prefix, book string
		phrase, class                    string
		found                            bool
	}{
		{"its name", chapters, "name", "", "Re:Zero EX Volume 41", "Re:Zero EX Volume 41", "map", false},
		{"the research file's too", chapters, "name", "", "Re:Zero EX Volume 41", "Re:Zero EX Volume 41", "research", false},
		{"what is said", chapters, "said", "Parts from ", "Re:Zero EX Volume 41", "Re:Zero EX Volume 41", "map", false},
		{"a hidden name as the book", chapters, "name", "", hidden, hidden, "map", true},
		{"a hidden name, said", chapters, "said", "Parts from ", hidden, hidden, "map", true},
		{"a title after the number", chapters, "name", "", "Re:Zero EX Volume 41: " + hidden, "Re:Zero EX Volume 41: " + hidden, "map", true},
		{"a title after the number, said", chapters, "said", "Parts from ", "Re:Zero EX Volume 41: " + hidden, "Re:Zero EX Volume 41: " + hidden, "map", true},
		{"only the title is known", chapters, "name", "", "Re:Zero EX Volume 41: " + hidden, hidden, "research", true},
		{"only the bare name is known", chapters, "name", "", "Re:Zero EX Volume 41: " + hidden, "Re:Zero EX Volume 41", "map", true},
		{"a word before it", chapters, "name", "", "Later Re:Zero EX Volume 41", "Re:Zero EX Volume 41", "map", true},
		{"another number", chapters, "name", "", "Re:Zero EX Volume 411", "Re:Zero EX Volume 411", "map", true},
		{"a person called so", chapters, "name", "", "Re:Zero EX Volume 41", "Re:Zero EX Volume 41", "entity", true},
		{"another field", chapters, "words", "", "Re:Zero EX Volume 41", "Re:Zero EX Volume 41", "map", true},
		{"another route", "GET /views/home", "name", "", "Re:Zero EX Volume 41", "Re:Zero EX Volume 41", "map", true},
	} {
		t.Run(c.name, func(t *testing.T) {
			answer, err := json.Marshal(map[string]any{"story": map[string]any{"books": []map[string]string{{c.field: c.prefix + c.book}}}})
			if err != nil {
				t.Fatal(err)
			}
			rep, err := Search(views.NameSets{Hidden: []views.GuardName{hiddenName(c.phrase, c.class)}}, []views.ViewAnswer{{Route: c.route, JSON: answer}}, 6)
			if err != nil {
				t.Fatal(err)
			}
			if len(rep.Hits) != 1 || (rep.Failures() == 1) != c.found {
				t.Errorf("found %v, want %v: %+v", rep.Failures() == 1, c.found, rep.Hits)
			}
		})
	}
}
