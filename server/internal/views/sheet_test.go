package views

import (
	"bytes"
	"encoding/json"
	"flag"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

var update = flag.Bool("update", false, "write the made-up journey's sheet data for the jobs service's tests")

// sheetData is where the jobs service's tests find the made-up journey as a push
// gets it (phase 69).
const sheetData = "../../../jobs/tests/made_up/journey.json"

// TestTheJobsTestsUseThisData: the file the jobs service builds its tabs from in
// its tests is this view's answer, byte for byte. After a change here:
//
//	go test ./internal/views -run TestTheJobsTestsUseThisData -update
func TestTheJobsTestsUseThisData(t *testing.T) {
	got, err := json.MarshalIndent(Build(MadeUp(), testNow).Sheet(testNow), "", " ")
	if err != nil {
		t.Fatal(err)
	}
	if hasCanary(string(got)) {
		t.Fatal("a hidden value is in what a push writes")
	}
	got = append(got, '\n')
	if *update {
		if err := os.WriteFile(sheetData, got, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(sheetData)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, bytes.ReplaceAll(want, []byte("\r\n"), []byte("\n"))) {
		t.Error("jobs/tests/made_up/journey.json isn't this view's answer: run this test with -update")
	}
}

// smallJourney is one small journey whose every number can be worked out by
// hand: day 10 is today, Volume 1 is finished, Volume 2 begun.
func smallJourney() *Data {
	day := func(n int) calendar.Date { return calendar.MustParse("2026-12-01").AddDays(n - 1) }
	dec := rounding.MustParse
	d := &Data{
		Settings: Settings{JourneyStart: day(1), StatsFromDay: 1, EnglishVolumes: 30},
		Arcs:     []Arc{{Number: 1}, {Number: 2}},
		Works: map[string]Work{
			"a": {ID: "a", Kind: "side_story", Title: "Story A", Pages: 40},
			"b": {ID: "b", Kind: "side_story", Title: "Story B", Pages: 30},
			"c": {ID: "c", Kind: "side_story", Title: "Story C"},
			"d": {ID: "d", Kind: "side_story", Title: "Story D", Pages: 9},
			"o": {ID: "o", Kind: "other", Title: "A typed book", Pages: 50},
		},
		Stories: []Story{
			{Work: "a", Status: "reading", BannerArc: 1, Confirmed: true, Placement: 1},
			{Work: "b", Status: "upcoming", BannerArc: 1},
			{Work: "c", Status: "upcoming", BannerArc: 2, Confirmed: true},
			{Work: "d", Status: "completed", BannerArc: 2, Confirmed: true},
		},
		Volumes: []Volume{
			{Number: 1, Arc: 1, Work: "v1", Pages: 100, FirstTextPage: 1, Book: "b1", Notes: "One note"},
			{Number: 2, Arc: 2, Work: "v2", Pages: 200, FirstTextPage: 9, Book: "b2"},
			{Number: 3, Arc: 2, Work: "v3", Pages: 300, FirstTextPage: 1, Book: "b3", Notes: "Not reached"},
		},
		Books: map[string]Book{"b1": {ID: "b1", Edition: "First"}, "b2": {ID: "b2"}, "b3": {ID: "b3", Edition: "Not reached"}},
		Sessions: []Session{
			{ID: "s1", Date: day(1), Work: "v1", From: 1, To: 60},
			{ID: "s2", Date: day(3), Work: "v1", From: 61, To: 100, Note: "Done", Guessed: true},
			{ID: "s3", Date: day(3), Work: "a", From: 1, To: 10},
			{ID: "s4", Date: day(6), Work: "v2", From: 1, To: 25},
			{ID: "s5", Date: day(7), Work: "v1", From: 1, To: 5, Reread: true},
			{ID: "s6", Date: day(8), Work: "o", From: 1, To: 20},
			{ID: "s7", Date: day(8), Work: "d", From: 1, To: 9},
		},
		Queue: []QueueEntry{
			{ID: "q1", Work: "v1"}, {ID: "q2", Work: "a", Heading: "Now", Note: "A note"}, {ID: "q3", Work: "v2"},
			{ID: "q4", Work: "c"}, {ID: "q5", Work: "o"}, {ID: "q6", Work: "d"},
		},
		Rubrics: []Rubric{
			{ID: "r3", Code: "v3", Status: "current", Formula: "v3", Decimals: 2, Introduced: day(5), Components: []Component{
				{ID: "c", Name: "Character", Role: "yield"}, {ID: "w", Name: "World", Role: "yield"},
				{ID: "r", Name: "Reach", Role: "yield"}, {ID: "x", Name: "Craft", Role: "modifier"},
			}},
			{ID: "r2", Code: "v2", Status: "archived", Formula: "v2", Decimals: 1, Components: []Component{{ID: "p", Name: "Psychology"}, {ID: "l", Name: "Lore"}}},
			{ID: "r4", Code: "v4", Status: "draft", Formula: "sum", Components: []Component{{ID: "z", Name: "All"}}},
		},
		Ratings: map[string][]Rating{},
	}
	v3 := map[string]decimal.Decimal{"c": dec("2.5"), "w": dec("1.1"), "r": dec("2.6"), "x": dec("0.3")}
	d.Ratings["a"] = []Rating{
		{ID: "ra4", Rubric: "r4", Values: map[string]decimal.Decimal{"z": dec("7")}},
		{ID: "ra3", Rubric: "r3", RatedOn: day(9), Values: v3},
		{ID: "ra2", Rubric: "r2", RatedOn: day(4), Values: map[string]decimal.Decimal{"p": dec("2.7"), "l": dec("1.9")}},
	}
	d.Ratings["b"] = []Rating{{ID: "rb3", Rubric: "r3", RatedOn: day(9), Values: map[string]decimal.Decimal{"c": dec("1")}}}
	return d
}

// TestTheEighteenKeysOfTheMeta: each value by its definition in 06b, worked out
// by hand from the small journey.
func TestTheEighteenKeysOfTheMeta(t *testing.T) {
	now := testNow.AddDate(0, 0, -1) // 10 Dec 2026, 12:00 in Sofia
	m := Build(smallJourney(), now).Sheet(now).Meta
	b, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	if err := json.Unmarshal(b, &got); err != nil {
		t.Fatal(err)
	}
	want := map[string]any{
		"pushedAt": "10 Dec 2026, 12:00", "journeyStart": "1 Dec 2026", "today": 10.0, "lastLoggedDay": 8.0,
		"volumesFinished": 1.0, "lastFinishedVolume": 1.0,
		"mainlinePages":       125.0,                     // 60 + 40 + 25; the re-read doesn't count
		"daysPerVolume":       "2",                       // days 1 and 3
		"pagesPerMainlineDay": "41.66666666666666666667", // 125 ÷ days 1, 3 and 6
		"stories":             4.0, "toConfirm": 1.0, "sidePages": 19.0,
		"sidePagesLeft": 60.0,                           // A's 30 and B's 30; C has no length
		"worthReading":  1.0, "worthReadingPages": 30.0, // A, less the pages read
		"totalPages":  169.0,                    // every session
		"pagesPerDay": "16.9",                   // ÷ day 10
		"sideShare":   "0.11242603550295857988", // 19 ÷ 169
	}
	if len(got) != 18 {
		t.Errorf("%d values, want the eighteen", len(got))
	}
	for k, v := range want {
		g := got[k]
		if s, ok := v.(string); ok && strings.Contains(s, ".") && len(s) > 10 { // unrounded: its first ten places
			gs, _ := g.(string)
			if len(gs) < 12 || gs[:12] != s[:12] {
				t.Errorf("%s: %v, want %v", k, g, v)
			}
			continue
		}
		if g != v {
			t.Errorf("%s: %v, want %v", k, g, v)
		}
	}
	// Before anything is logged the counts are 0 and the shares empty.
	empty := smallJourney()
	empty.Sessions = nil
	e := Build(empty, now).Sheet(now).Meta
	if e.LastLoggedDay != nil || e.LastFinishedVolume != nil || e.DaysPerVolume != nil || e.PagesPerMainlineDay != nil || e.SideShare != nil || e.TotalPages != 0 {
		t.Errorf("an empty log: %+v", e)
	}
}

// TestTheRowsOfAPush: the small journey's rows, with what 06b says about each
// column's empty cells.
func TestTheRowsOfAPush(t *testing.T) {
	now := testNow.AddDate(0, 0, -1)
	d := Build(smallJourney(), now).Sheet(now)
	js := func(v any) string {
		b, err := json.Marshal(v)
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	eq := func(what string, got any, want string) {
		t.Helper()
		if g := js(got); g != want {
			t.Errorf("%s:\n got %s\nwant %s", what, g, want)
		}
	}
	a := d.Stories[0]
	// v3: 2.6 + 0.7×2.5 + 0.4×1.1 + 0.3 = 5.09; v2: 4.6.
	if js(a.Score) != js(a.Uncapped) || js(a.V2Score) != `"4.6"` || a.WorthIt == nil || a.Shift == nil {
		t.Errorf("A's scores: %s", js(a))
	}
	eq("A's reading", []any{a.Status, a.Reading, a.Pages, a.PagesRead, a.PagesLeft, a.ReadDay, a.DaysTaken, a.PagesPerDay},
		`["Reading","After Volume 1",40,10,30,3,1,"10"]`)
	b, c := d.Stories[1], d.Stories[2]
	eq("B, rated in part", []any{b.Parts, b.Score, b.WorthIt, b.V2Score, b.Shift, b.ReadDay, b.ToConfirm, b.PagesLeft},
		`[[{"name":"Character","value":"1"}],null,null,null,null,null,true,30]`)
	eq("C, without a length", []any{c.Pages, c.PagesLeft, c.PagesRead, c.Reading}, `[null,null,0,null]`)
	eq("D's pages left, though completed", d.Stories[3].PagesLeft, `0`)

	var ratings []string
	for _, r := range d.Ratings {
		ratings = append(ratings, r.Id+" "+r.VersionStatus)
	}
	eq("the ratings' order", ratings, `["ra2 Archived","ra3 Current","ra4 Draft","rb3 Current"]`)
	if d.Ratings[3].Score != nil {
		t.Error("a rating with parts missing has a score")
	}

	var sessions [][]any
	for _, s := range d.Sessions {
		sessions = append(sessions, []any{s.Day, s.Arc, s.ArcDay, s.Type, s.Item, s.Volume, s.Story, s.Pages, s.Estimated})
	}
	eq("the sessions", sessions, `[[1,1,1,"Mainline","Volume 1",1,null,60,false],[3,1,3,"Mainline","Volume 1",1,null,40,true],`+
		`[3,1,3,"Side content","Story A",null,"a",10,false],[6,2,1,"Mainline","Volume 2",2,null,25,false],`+
		`[7,2,2,"Re-read","Volume 1",null,null,5,false],[8,2,3,"Other","A typed book",null,null,20,false],`+
		`[8,2,3,"Side content","Story D",null,"d",9,false]]`)

	eq("the volumes", d.Volumes, `[{"arc":1,"daysRead":2,"edition":"First","finished":3,"firstTextPage":1,"notes":"One note","number":1,"pages":100,"pagesPerDay":"50","pagesRead":100,"started":1},`+
		`{"arc":2,"daysRead":1,"firstTextPage":9,"number":2,"pages":200,"pagesPerDay":"25","pagesRead":25,"started":6},`+
		`{"arc":2,"firstTextPage":1,"number":3}]`)

	eq("the timeline", d.Timeline, `{"arcs":[{"blocks":[{"days":"1, 3","name":"Volume 1"},{"days":"3","name":"Side content after Volume 1"}],"length":5,"number":1},`+
		`{"blocks":[{"days":"1","name":"Volume 2"},{"days":"3","name":"Side content after Volume 2"},{"name":"Volume 3"},{"name":"Side content after Volume 3"}],"length":5,"number":2}],"days":10}`)

	var queue [][]any
	for _, q := range d.Queue {
		queue = append(queue, []any{q.Heading, q.Item, q.Kind, q.Volume, q.Story, q.Status, q.Pages, q.PagesRead, q.PagesLeft, q.Counted, q.Day != nil, q.Note})
	}
	eq("the queue", queue, `[[null,"Volume 1","Volume",1,null,"Finished",100,100,0,false,false,null],`+
		`["Now","Story A","Side content",null,"a","Reading",40,10,30,true,true,"A note"],`+
		`[null,"Volume 2","Volume",2,null,"Reading",192,25,175,true,true,null],`+
		`[null,"Story C","Side content",null,"c","Upcoming",null,0,null,true,false,null],`+
		`[null,"A typed book","Something else",null,null,"Reading",50,20,30,true,true,null],`+
		`[null,"Story D","Side content",null,"d","Completed",9,9,0,false,false,null]]`)
}

// TestPagesPerDayIsntRounded: the sheet's own formulas round it (06b).
func TestPagesPerDayIsntRounded(t *testing.T) {
	m := Build(smallJourney(), testNow).Sheet(testNow).Meta // day 11
	if got := m.PagesPerDay.String(); !strings.HasPrefix(got, "15.3636363636") {
		t.Errorf("169 pages ÷ 11 days: %s", got)
	}
}

// TestTheIndexGoesAToZ: names and each name's stories, whatever their order in
// Side content; only a character's other names are given (06b, app_Index).
func TestTheIndexGoesAToZ(t *testing.T) {
	d := smallJourney()
	d.Entities = []Entity{
		{ID: "p", Kind: "character", Name: "Bram", Aliases: []string{"The Ferryman"}, Visibility: "met"},
		{ID: "l", Kind: "location", Name: "Pier", Aliases: []string{"The Landing"}, Visibility: "met"},
	}
	slices.Reverse(d.Stories)
	d.Links = map[string][]Link{}
	for _, s := range d.Stories {
		d.Links[s.Work] = []Link{{Entity: "p", Kind: "character", Role: "main"}, {Entity: "l", Kind: "location"}}
	}
	index := Build(d, testNow).Sheet(testNow).Index
	if len(index) != 2 || !slices.Equal(index[0].Aliases, []string{"The Ferryman"}) || len(index[1].Aliases) != 0 {
		t.Fatalf("%+v", index)
	}
	for _, n := range index {
		var titles []string
		for _, s := range n.Stories {
			titles = append(titles, s.Name)
		}
		if !slices.Equal(titles, []string{"Story A", "Story B", "Story C", "Story D"}) {
			t.Errorf("%s: %v", n.Kind, titles)
		}
	}
}

// TestARunsReportHoldsNoName: tabs, counts, and rows by the sheet's own words.
func TestARunsReportHoldsNoName(t *testing.T) {
	got := SheetRunWords([]api.SheetTabCount{{Tab: "app_Meta", Rows: 18, Cells: 36}, {Tab: "Mainline Volumes", Rows: 6, Cells: 12}},
		[]api.SheetMissing{{Tab: "Mainline Volumes", Count: 1, Rows: []string{"Volume 10"}}, {Tab: "Daily Log", Count: 3}, {Tab: "Sidecontent"}})
	want := "2 tabs, 48 cells: app_Meta 18, Mainline Volumes 6; Mainline Volumes has no row for 1 (Volume 10); Daily Log has no row for 3"
	if got != want {
		t.Errorf("%q, want %q", got, want)
	}
}

// TestTheMadeUpPushHoldsWhatIsMet: the names and maps of the made-up journey.
func TestTheMadeUpPushHoldsWhatIsMet(t *testing.T) {
	w := Build(MadeUp(), testNow)
	d := w.Sheet(testNow)
	var kinds []api.SheetNameKind
	for i, n := range d.Index {
		if i == 0 || d.Index[i-1].Kind != n.Kind {
			kinds = append(kinds, n.Kind)
		} else if strings.ToLower(d.Index[i-1].Name) > strings.ToLower(n.Name) {
			t.Errorf("name %d stands out of order", i)
		}
		for _, s := range n.Stories {
			if (s.Role != nil) != (n.Kind == api.SheetNameKindCharacter) {
				t.Errorf("name %d: a role belongs to characters only", i)
			}
		}
	}
	if !slices.Equal(kinds, []api.SheetNameKind{api.SheetNameKindCharacter, api.SheetNameKindCamp, api.SheetNameKindLocation}) {
		t.Errorf("the kinds: %v", kinds)
	}
	if len(d.Volumes) != 46 || d.Volumes[8].Pages != nil || d.Volumes[8].Edition != nil {
		t.Error("a volume that isn't reached shows its pages or its edition")
	}
	if len(d.Chapters) == 0 {
		t.Fatal("no chapter map")
	}
	for _, b := range d.Chapters {
		if b.Volume != nil && *b.Volume > w.position+1 {
			t.Errorf("Volume %d isn't begun and has rows", *b.Volume)
		}
		if b.Map != "Complete" && b.Map != "Pages to fill in" {
			t.Errorf("a map said %q", b.Map)
		}
	}
	if !reflect.DeepEqual(d, w.Sheet(testNow)) {
		t.Error("the same journey gives another push")
	}
}

// TestTheFocusOfAStory: built from the links, met names only; the typed note
// stands only in a story without any (06b, column S).
func TestTheFocusOfAStory(t *testing.T) {
	now := testNow.AddDate(0, 0, -1)
	person, place := "character", "location"
	names := []Entity{
		{ID: "alder", Kind: person, Name: "Alder", Visibility: "met"}, {ID: "cassia", Kind: person, Name: "Cassia", Visibility: "met"},
		{ID: "bram", Kind: person, Name: "Bram", Visibility: "met"}, {ID: "hidden", Kind: person, Name: "CANARY#1", Visibility: "auto", FirstVolume: 9},
		{ID: "house", Kind: place, Name: "The Old Lighthouse", Visibility: "met"}, {ID: "pier", Kind: place, Name: "Pier", Visibility: "met"},
		{ID: "gone", Kind: place, Name: "CANARY#2", Visibility: "auto", FirstVolume: 9},
		{ID: "harbour", Kind: "camp", Name: "Harbour", Visibility: "met", Seeded: true}, {ID: "own", Kind: "camp", Name: "The Ferrymen", Visibility: "met"},
	}
	main := func(id string) Link { return Link{Entity: id, Kind: person, Role: "main"} }
	support := func(id string) Link { return Link{Entity: id, Kind: person, Role: "supporting"} }
	at := func(id string) Link { return Link{Entity: id, Kind: place} }
	for _, c := range []struct {
		name, camp, want string
		links            []Link
	}{
		{"everything", "harbour", "Alder, Cassia, Bram | Harbour camp / The Old Lighthouse / Pier", []Link{at("house"), support("bram"), main("alder"), main("cassia"), at("pier")}},
		{"a camp of his own", "own", "Alder | The Ferrymen", []Link{main("alder")}},
		{"people only", "", "Bram", []Link{support("bram")}},
		{"a camp only", "harbour", "Harbour camp", nil},
		{"places only", "", "Pier / The Old Lighthouse", []Link{at("pier"), at("house")}},
		{"unmet names leave no trace", "harbour", "Alder | Harbour camp / Pier", []Link{main("hidden"), main("alder"), at("gone"), at("pier")}},
		{"only unmet names is like no link", "", "As typed", []Link{main("hidden"), at("gone")}},
		{"no link", "", "As typed", nil},
	} {
		d := smallJourney()
		d.Entities = names
		d.Stories[2].Camp, d.Stories[2].FocusNote = c.camp, "As typed"
		d.Links = map[string][]Link{"c": c.links} // C isn't begun: reading a story would meet its names
		got := Build(d, now).Sheet(now).Stories[2].Focus
		if got == nil || *got != c.want {
			t.Errorf("%s: %v, want %q", c.name, got, c.want)
		}
	}
	if f := Build(smallJourney(), now).Sheet(now).Stories[2].Focus; f != nil {
		t.Errorf("no link and nothing typed: %q, want an empty cell", *f)
	}
}
