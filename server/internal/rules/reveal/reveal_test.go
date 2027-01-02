package reveal

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/shopspring/decimal"
)

// Made-up names only. Every value that must stay hidden at position 6
// carries the marker canary, so a test can search every answer for it.
const canary = "CANARY#"

func volumes() []Volume {
	var out []Volume
	for n := 1; n <= 46; n++ {
		out = append(out, Volume{Number: n, Work: fmt.Sprintf("vol-%d", n)})
	}
	return out
}

func volumeBooks() []Book {
	var out []Book
	for n := 1; n <= 46; n++ {
		out = append(out, Book{ID: fmt.Sprintf("book-vol-%d", n), Volume: n, Cover: true})
	}
	return out
}

// testWorld is a made-up world at reading position 6.
func testWorld() World {
	books := append(volumeBooks(),
		Book{ID: "book-started", Cover: true},
		Book{ID: "book-placed-early", Cover: true},
		Book{ID: "book-unplaced", Cover: true},
		Book{ID: "book-later", Cover: true},
		Book{ID: "book-empty", Cover: true},
		Book{ID: "book-came-with-5", CameWith: 5},
		Book{ID: "book-came-with-12", CameWith: 12},
	)
	return World{
		Position:    6,
		NextInQueue: "story-next",
		Volumes:     volumes(),
		Arcs: []Arc{
			{Number: 3, Name: "Made-up Arc Three", FirstVolume: 4},
			{Number: 4, Name: "Arc name " + canary + "01", FirstVolume: 10},
		},
		Books: books,
		Stories: []Story{
			{Work: "story-reading", Status: queue.Reading, Book: "book-started", Entities: []string{"e-linked"}},
			{Work: "story-placed-early", Status: queue.Upcoming, Placement: 5, Book: "book-placed-early"},
			{Work: "story-unplaced", Status: queue.Upcoming, Book: "book-unplaced"},
			{Work: "story-later", Status: queue.Upcoming, Placement: 9, Book: "book-later", Entities: []string{"e-hidden-2"}},
			{Work: "story-next", Status: queue.Upcoming, Placement: 9},
			{Work: "story-bypassed", Status: queue.Bypassed, Placement: 8, Cover: true},
			{Work: "story-came-with-5", Status: queue.Upcoming, Placement: 6, Book: "book-came-with-5"},
			{Work: "story-came-with-12", Status: queue.Upcoming, Book: "book-came-with-12"},
			{Work: "story-own", Status: queue.Upcoming, Cover: true},
		},
		Entities: []Entity{
			{ID: "e-by-hand", Kind: Character, Name: "Juniper", Visibility: Met},
			{ID: "e-volume", Kind: Character, Name: "Sorrel", Aliases: []string{"The Miller"}, FirstVolume: 3, Visibility: Auto, FromMasterList: true},
			{ID: "e-linked", Kind: Character, Name: "Linden", FirstVolume: 20, Visibility: Auto, FromMasterList: true},
			{ID: "e-typed", Kind: Location, Name: "Aspen Hollow", Visibility: Met},
			{ID: "e-hidden-1", Kind: Character, Name: "Person " + canary + "02", Aliases: []string{"Alias " + canary + "03"}, FirstVolume: 15, Visibility: Auto, FromMasterList: true},
			{ID: "e-hidden-2", Kind: Location, Name: "Place " + canary + "04", FirstVolume: 7, Visibility: Auto, FromMasterList: true},
			{ID: "e-hid-by-you", Kind: Character, Name: "Hawthorn", Aliases: []string{"Thorn"}, FirstVolume: 2, Visibility: Hidden, FromMasterList: true},
		},
	}
}

func TestMetNames(t *testing.T) {
	g := New(testWorld())
	tests := []struct {
		id     string
		met    bool
		listed bool
	}{
		{"e-by-hand", true, true},     // marked Met by hand
		{"e-volume", true, true},      // first volume 3 ≤ 6
		{"e-linked", true, true},      // first volume 20, but linked to a Reading story
		{"e-typed", true, true},       // typed in the app
		{"e-hidden-1", false, false},  // Volume 15, and linked to nothing
		{"e-hidden-2", false, false},  // Volume 7 isn't finished; its story is Upcoming
		{"e-hid-by-you", true, false}, // met, but hidden by Bobi
		{"no-such-entity", false, false},
	}
	for _, tt := range tests {
		if got := g.Met(tt.id); got != tt.met {
			t.Errorf("Met(%s) = %v, want %v", tt.id, got, tt.met)
		}
		if got := g.Listed(tt.id); got != tt.listed {
			t.Errorf("Listed(%s) = %v, want %v", tt.id, got, tt.listed)
		}
	}
}

func TestFirstSeen(t *testing.T) {
	g := New(testWorld())
	tests := []struct{ id, want string }{
		{"e-volume", "Vol. 3"},       // Volume 3 is finished
		{"e-linked", "Side stories"}, // Volume 20 isn't: never hinted
		{"e-by-hand", "—"},           // typed, no first volume
		{"e-hidden-2", ""},           // unlisted: nothing at all
		{"e-hid-by-you", ""},
	}
	for _, tt := range tests {
		if got := g.FirstSeen(tt.id); got != tt.want {
			t.Errorf("FirstSeen(%s) = %q, want %q", tt.id, got, tt.want)
		}
	}
	if got := g.FirstSeenVolume("e-linked"); got != 0 {
		t.Errorf("FirstSeenVolume of a name first in Volume 20 = %d, want 0", got)
	}
}

func TestLookupMatchesOnlyListedNames(t *testing.T) {
	g := New(testWorld())
	tests := []struct {
		text string
		want string // "" = no match
	}{
		{"Sorrel", "e-volume"},
		{"  the MILLER ", "e-volume"},  // an alias, case and spaces ignored
		{"Place " + canary + "04", ""}, // an unmet name
		{"Alias " + canary + "03", ""}, // an unmet name's alias
		{"Hawthorn", ""},               // hidden by Bobi
		{"Thorn", ""},                  // the alias of a hidden name
		{"", ""},
	}
	for _, tt := range tests {
		id, ok := g.Lookup(tt.text)
		if (tt.want == "") == ok || id != tt.want {
			t.Errorf("Lookup(%q) = %q, %v; want %q", tt.text, id, ok, tt.want)
		}
	}
}

func TestNamesWinOverAliases(t *testing.T) {
	g := New(World{Entities: []Entity{
		{ID: "a", Name: "Wren", Aliases: []string{"Finch"}, Visibility: Met},
		{ID: "b", Name: "Finch", Visibility: Met},
		{ID: "c", Name: "Robin", Aliases: []string{"Lark"}, Visibility: Met},
		{ID: "d", Name: "Starling", Aliases: []string{"Lark"}, Visibility: Met},
	}})
	for text, want := range map[string]string{"Finch": "b", "Lark": "c"} {
		if id, _ := g.Lookup(text); id != want {
			t.Errorf("Lookup(%q) = %q, want %q", text, id, want)
		}
	}
}

func TestListedOnGivesNoCount(t *testing.T) {
	g := New(testWorld())
	if got := g.ListedOn("story-later"); len(got) != 0 {
		t.Errorf("a story with only an unmet name lists %v, want nothing", got)
	}
	if got := g.ListedOn("story-reading"); !slices.Equal(got, []string{"e-linked"}) {
		t.Errorf("ListedOn(story-reading) = %v", got)
	}
	var names []string
	for _, e := range g.ListedEntities(Character) {
		names = append(names, e.ID)
	}
	if want := []string{"e-by-hand", "e-volume", "e-linked"}; !slices.Equal(names, want) {
		t.Errorf("ListedEntities(Character) = %v, want %v", names, want)
	}
}

func coverText(c Cover) string {
	switch {
	case c.Show && c.From == FromVolume:
		return fmt.Sprintf("Volume %d's cover", c.Volume)
	case c.Show && c.From == FromBook:
		return c.Book + "'s cover"
	case c.Show:
		return "its own cover"
	case c.Placeholder != "":
		return "placeholder " + c.Placeholder
	}
	return "no cover"
}

func TestCovers(t *testing.T) {
	g := New(testWorld())
	tests := []struct {
		name string
		got  Cover
		want string
	}{
		{"Volume 7 (reached)", g.VolumeCover(7), "Volume 7's cover"},
		{"Volume 8", g.VolumeCover(8), "placeholder Vol. 8"},
		{"a book with a started story", g.StoryCover("story-reading"), "book-started's cover"},
		{"a book placed after finished Volume 5", g.StoryCover("story-placed-early"), "book-placed-early's cover"},
		{"a book with no placed stories", g.StoryCover("story-unplaced"), "book-unplaced's cover"},
		{"a book placed after Volume 9", g.StoryCover("story-later"), "placeholder " + NotReachedYet},
		{"a book with no stories (3a)", g.BookCover("book-empty"), "placeholder " + NotReachedYet},
		{"a main volume's book follows the volume (3a)", g.BookCover("book-vol-12"), "placeholder Vol. 12"},
		{"came with Volume 5, placed after Volume 6", g.StoryCover("story-came-with-5"), "Volume 5's cover"},
		{"came with Volume 12, no placement (2a)", g.StoryCover("story-came-with-12"), "placeholder " + NotReachedYet},
		{"own cover, no placement", g.StoryCover("story-own"), "its own cover"},
		{"own cover, Bypassed, placed after Volume 8", g.StoryCover("story-bypassed"), "placeholder " + NotReachedYet},
		{"a story with no cover anywhere", g.StoryCover("story-next"), "placeholder " + NotReachedYet},
	}
	for _, tt := range tests {
		if got := coverText(tt.got); got != tt.want {
			t.Errorf("%s: %s, want %s", tt.name, got, tt.want)
		}
	}
}

// TestAStorysSpineFollowsItsBooksCover: an EX volume's spine shows when the
// cover of its book may, whether or not the book has a cover.
func TestAStorysSpineFollowsItsBooksCover(t *testing.T) {
	w := testWorld()
	all := w
	all.ShowAllCovers = true
	for work, want := range map[string]bool{
		"story-reading": true, "story-placed-early": true, "story-unplaced": true, "story-own": true,
		"story-later": false, "story-bypassed": false,
	} {
		if got := New(w).StorySpineShows(work); got != want {
			t.Errorf("%s: %v, want %v", work, got, want)
		}
		if got := New(w).StoryCover(work).Show; got != want {
			t.Errorf("%s: its cover says %v, the spine %v", work, got, want)
		}
		if !New(all).StorySpineShows(work) {
			t.Errorf("%s: hidden with every cover shown", work)
		}
	}
	if New(all).StorySpineShows("no such story") {
		t.Error("a story that isn't there has a spine")
	}
}

func TestShowAllCoversTouchesOnlyCovers(t *testing.T) {
	w := testWorld()
	w.ShowAllCovers = true
	g := New(w)
	for _, c := range []Cover{g.VolumeCover(46), g.StoryCover("story-later"), g.StoryCover("story-came-with-12"), g.BookCover("book-vol-12")} {
		if !c.Show {
			t.Errorf("with Show all covers, a cover is hidden: %+v", c)
		}
	}
	if got := coverText(g.BookCover("book-empty")); got != "book-empty's cover" {
		t.Errorf("book with no stories: %s", got)
	}
	if g.Titles("vol-8") || g.Titles("story-later") || g.Listed("e-hidden-2") || g.ArcName(4) != "Arc 4" {
		t.Error("Show all covers revealed a title or a name")
	}
}

func TestTitles(t *testing.T) {
	g := New(testWorld())
	tests := []struct {
		work string
		want bool
	}{
		{"vol-7", true}, // reached
		{"vol-8", false},
		{"story-reading", true},      // started
		{"story-next", true},         // the queue's current item (4a)
		{"story-placed-early", true}, // placed after finished Volume 5
		{"story-later", false},       // placed after Volume 9
		{"story-bypassed", false},    // Bypassed isn't started
		{"story-unplaced", false},    // no placement isn't enough for titles
		{"", false},                  // a parked map
		{"made-up typed work", false},
	}
	for _, tt := range tests {
		if got := g.Titles(tt.work); got != tt.want {
			t.Errorf("Titles(%q) = %v, want %v", tt.work, got, tt.want)
		}
	}
}

func TestPartsDropTitlesAndLabels(t *testing.T) {
	g := New(testWorld())
	stored := []TitledPart{
		{Part: chapters.Part{Kind: chapters.Prologue, Start: 1}, Title: "Title " + canary + "05"},
		{Part: chapters.Part{Kind: chapters.Other, Label: "Label " + canary + "06", Start: 10}},
	}
	shown := g.Parts("story-later", stored)
	for _, p := range shown {
		if p.Title != "" || p.Label != "" {
			t.Errorf("a hidden part kept its title or label: %+v", p)
		}
	}
	if shown[1].Kind != chapters.Other || shown[1].Start != 10 {
		t.Errorf("kind and pages must stay: %+v", shown[1])
	}
	if stored[0].Title == "" || stored[1].Label == "" {
		t.Error("the stored parts were changed: the editor must keep hidden titles")
	}
	if got := g.Parts("story-reading", stored); got[0].Title != stored[0].Title {
		t.Error("a started story's titles must show")
	}
}

func TestArcAndPeriodNames(t *testing.T) {
	g := New(testWorld())
	if got := g.ArcName(3); got != "Made-up Arc Three" {
		t.Errorf("ArcName(3) = %q", got)
	}
	if got := g.ArcName(4); got != "Arc 4" {
		t.Errorf("ArcName(4) = %q, want the plain label", got)
	}
	if got := g.ArcName(9); got != "Arc 9" {
		t.Errorf("an arc not in the World: %q", got)
	}
	tests := []struct {
		p    Period
		want string
	}{
		{Period{Name: "Made-up period in Arc 3", Kind: ArcPeriod, SortKey: decimal.NewFromInt(3)}, "Made-up period in Arc 3"},
		{Period{Name: "Period " + canary + "07", Kind: ArcPeriod, SortKey: decimal.NewFromInt(4)}, "Arc 4"},
		{Period{Name: "Period " + canary + "08", Kind: Interlude, SortKey: decimal.RequireFromString("4.5")}, "Arc 4.5"},
		{Period{Name: "Prequel", Kind: Prequel}, "Prequel"},
		{Period{Name: "IF route", Kind: IfRoute, SortKey: decimal.NewFromInt(99)}, "IF route"},
	}
	for _, tt := range tests {
		if got := g.PeriodName(tt.p); got != tt.want {
			t.Errorf("PeriodName(%v) = %q, want %q", tt.p.SortKey, got, tt.want)
		}
	}
	w := testWorld()
	w.Position = 9 // Volume 10 is now reached
	if got := New(w).ArcName(4); !strings.Contains(got, canary) {
		t.Errorf("at position 9 Arc 4's name should show, got %q", got)
	}
}

func TestVolumeDetails(t *testing.T) {
	g := New(testWorld())
	if !g.VolumeDetails(7) || g.VolumeDetails(8) {
		t.Error("details show up to Volume 7 only")
	}
}

// everythingShown writes out every answer the package gives for a World,
// as an API answer built through it would: each listed name with its
// aliases and first-seen tag, each story's names, every cover, every
// chapter title and label, every arc and period name. Hidden values must
// never appear in it.
func everythingShown(w World, parts map[string][]TitledPart, periods []Period) string {
	g := New(w)
	var b strings.Builder
	for _, kind := range []EntityKind{Character, Location, Camp} {
		for _, e := range g.ListedEntities(kind) {
			fmt.Fprintf(&b, "%s|%s|%s\n", e.Name, strings.Join(g.Aliases(e.ID), ","), g.FirstSeen(e.ID))
		}
	}
	for _, e := range w.Entities {
		if g.Listed(e.ID) {
			continue
		}
		// What a page would print for an unlisted ID: nothing.
		b.WriteString(g.FirstSeen(e.ID))
		b.WriteString(strings.Join(g.Aliases(e.ID), ""))
		if id, ok := g.Lookup(e.Name); ok {
			b.WriteString(g.entities[id].Name)
		}
		for _, a := range e.Aliases {
			if id, ok := g.Lookup(a); ok {
				b.WriteString(g.entities[id].Name)
			}
		}
	}
	for _, s := range w.Stories {
		for _, id := range g.ListedOn(s.Work) {
			b.WriteString(g.entities[id].Name + "\n")
		}
		fmt.Fprintf(&b, "%+v\n", g.StoryCover(s.Work))
	}
	for _, bk := range w.Books {
		fmt.Fprintf(&b, "%+v\n", g.BookCover(bk.ID))
	}
	for work, ps := range parts {
		for _, p := range g.Parts(work, ps) {
			b.WriteString(p.Title + "|" + p.Label + "\n")
		}
	}
	for _, a := range w.Arcs {
		b.WriteString(g.ArcName(a.Number) + "\n")
	}
	for _, p := range periods {
		b.WriteString(g.PeriodName(p) + "\n")
	}
	return b.String()
}

func TestNoCanaryGetsThrough(t *testing.T) {
	w := testWorld()
	parts := map[string][]TitledPart{
		"vol-8":       {{Part: chapters.Part{Kind: chapters.Chapter, Number: 1, Start: 1}, Title: "Title " + canary + "09"}},
		"story-later": {{Part: chapters.Part{Kind: chapters.Other, Label: "Label " + canary + "10", Start: 1}, Title: "Title " + canary + "11"}},
		"":            {{Part: chapters.Part{Kind: chapters.Chapter, Number: 1, Start: 1}, Title: "Title " + canary + "12"}},
		"vol-7":       {{Part: chapters.Part{Kind: chapters.Chapter, Number: 1, Start: 1}, Title: "Made-up title of Volume 7"}},
	}
	periods := []Period{
		{Name: "Period " + canary + "13", Kind: ArcPeriod, SortKey: decimal.NewFromInt(4)},
		{Name: "Prequel", Kind: Prequel},
	}
	out := everythingShown(w, parts, periods)
	if strings.Contains(out, canary) {
		t.Errorf("a hidden value got through:\n%s", out)
	}
	// And the reverse: what should show does show.
	for _, want := range []string{"Juniper", "Sorrel|The Miller|Vol. 3", "Aspen Hollow", "Made-up title of Volume 7", "Made-up Arc Three", "Prequel"} {
		if !strings.Contains(out, want) {
			t.Errorf("%q should show:\n%s", want, out)
		}
	}
}

// TestArcDone is the story library's hiding rule (D18 L2, 27 Dec 2026).
func TestArcDone(t *testing.T) {
	var volumes []Volume
	for n, arc := range map[int]int{1: 1, 2: 2, 3: 2, 4: 3, 9: 3, 10: 4, 15: 4, 16: 5, 20: 5} {
		volumes = append(volumes, Volume{Number: n, Arc: arc})
	}
	for _, c := range []struct {
		name          string
		arc, position int
		want          bool
	}{
		{"arcs 1 to 3 always show, before anything is read", 1, 0, true},
		{"arc 3 shows before its volumes are read", 3, 0, true},
		{"no arc never shows", 0, 20, false},
		{"a later arc waits for its last volume", 4, 14, false},
		{"and shows once that is finished", 4, 15, true},
		{"the next one is still hidden", 5, 15, false},
		{"the last arc there is may still get a volume", 5, 20, false},
		{"an arc with no volume is hidden", 6, 20, false},
		{"a number no arc has is hidden", -1, 20, false},
	} {
		if got := ArcDone(volumes, c.position, c.arc); got != c.want {
			t.Errorf("%s: ArcDone(%d) at Volume %d = %v", c.name, c.arc, c.position, got)
		}
		g := New(World{Position: c.position, Volumes: volumes})
		if g.ArcDone(c.arc) != c.want {
			t.Errorf("%s: the gate disagrees", c.name)
		}
		all := New(World{Position: c.position, Volumes: volumes, ShowAllCovers: true})
		if all.ArcDone(c.arc) != c.want {
			t.Errorf("%s: \"Show all covers\" changed it", c.name)
		}
	}
}

// TestHiddenByHim (phase 54): only a hidden name he met or typed is one of his.
func TestHiddenByHim(t *testing.T) {
	g := New(World{
		Position: 6,
		Entities: []Entity{
			{ID: "met", FirstVolume: 3, Visibility: Hidden, FromMasterList: true},
			{ID: "later", FirstVolume: 14, Visibility: Hidden, FromMasterList: true},
			{ID: "in a story", FirstVolume: 14, Visibility: Hidden, FromMasterList: true},
			{ID: "side", Visibility: Hidden, FromMasterList: true},
			{ID: "typed", FirstVolume: 14, Visibility: Hidden},
			{ID: "listed", FirstVolume: 3, Visibility: Auto, FromMasterList: true},
			{ID: "unmet", FirstVolume: 14, Visibility: Auto, FromMasterList: true},
		},
		Stories: []Story{
			{Work: "read", Status: queue.Completed, Entities: []string{"in a story"}},
			{Work: "waiting", Status: queue.Upcoming, Entities: []string{"later"}},
		},
	})
	for id, want := range map[string]bool{
		"met": true, "later": false, "in a story": true, "side": true, "typed": true, "listed": false, "unmet": false, "nobody": false,
	} {
		if got := g.HiddenByHim(id); got != want {
			t.Errorf("%s: %v, want %v", id, got, want)
		}
		if want && g.Listed(id) {
			t.Errorf("%s is hidden and listed", id)
		}
	}
}
