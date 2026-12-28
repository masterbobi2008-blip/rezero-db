package views

import (
	"encoding/json"
	"math"
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

func everyShelf(v api.CampsView) []api.CampShelf {
	out := slices.Clone(v.Shelves)
	if v.Together != nil {
		out = append(out, v.Together.Shelves...)
	}
	return out
}

// addsUp: every side story stands on exactly one shelf, in the right place on
// it, and every shelf says how many it holds.
func addsUp(t *testing.T, d *Data, v api.CampsView) {
	t.Helper()
	seen := map[int]bool{}
	for _, s := range everyShelf(v) {
		last := 0
		for _, b := range s.Books {
			if seen[b.Story] {
				t.Errorf("a story stands on two shelves, one of them %s", s.Name)
			}
			seen[b.Story] = true
			part := v.Stories[b.Story].Part
			if at := shelfPart(part); at < last {
				t.Errorf("%s: a %s book after the next kind", s.Name, part)
			} else {
				last = at
			}
			if b.Height < lowestBook || b.Height > lowestBook+bookGrowth || (part == api.NameStoryPartLeftOut && b.Height > leftOutHeight) {
				t.Errorf("%s: a %s book of %d px", s.Name, part, b.Height)
			}
		}
		if n := len(s.Books); n == 0 {
			if s.Words != "no story" || s.Opened != nil || s.Left != nil || s.Label != nil || s.Share != nil || s.Average != nil {
				t.Errorf("%s is empty and says something", s.Name)
			}
		} else if s.Words != storiesText(n) || len(s.Opened.Stories) != n || !strings.HasPrefix(*s.Label, s.Name+", "+s.Words+", ") {
			t.Errorf("%s says %q with %d books", s.Name, s.Words, n)
		}
	}
	if len(seen) != len(d.Stories) || len(v.Stories) != len(d.Stories) {
		t.Errorf("%d books for %d stories", len(seen), len(d.Stories))
	}
}

func shelfNames(list []api.CampShelf) []string {
	out := []string{}
	for _, s := range list {
		out = append(out, s.Name)
	}
	return out
}

// inCamps puts the first stories into camps, in turn: so many into each, the
// rest into none.
func inCamps(d *Data, sizes map[string]int, order ...string) {
	i := 0
	for _, id := range order {
		for range sizes[id] {
			d.Stories[i].Camp = id
			i++
		}
	}
	for ; i < len(d.Stories); i++ {
		d.Stories[i].Camp = ""
	}
}

func ownCamp(d *Data, id, name string) {
	d.Entities = append(d.Entities, Entity{ID: id, Kind: "camp", Name: name, Visibility: "met"})
}

func TestCamps(t *testing.T) {
	d := MadeUp()
	addsUp(t, d, Build(d, testNow).Camps())

	ownCamp(d, "mill", "The Mill Folk")
	ownCamp(d, "bells", "The Bell Guild")
	ownCamp(d, "unused", "Nobody's Camp")
	inCamps(d, map[string]int{"camp-b": 5, "camp-a": 2, "camp-d": 2, "bells": 1, "mill": 3}, "camp-b", "camp-a", "camp-d", "bells", "mill")
	v := Build(d, testNow).Camps()
	addsUp(t, d, v)
	if v.Line != "16 stories, 13 of them in a camp" || v.Note != nil {
		t.Errorf("the top says %q", v.Line)
	}
	// Longest first, the same length by name; the empty ones stay.
	if got := shelfNames(v.Shelves); !slices.Equal(got, []string{"Camp B", "Camp A", "Camp D", "Camp C", "Camp E"}) {
		t.Errorf("the shelves are %q", got)
	}
	if v.Together == nil || v.Together.Words != "2 camps of your own" {
		t.Fatalf("the shared shelf: %+v", v.Together)
	}
	if got := shelfNames(v.Together.Shelves); !slices.Equal(got, []string{"The Mill Folk", "The Bell Guild", "No camp yet"}) {
		t.Errorf("the shared shelf holds %q", got)
	}
	if last := v.Together.Shelves[2]; last.Id != "none" {
		t.Errorf("the ones without a camp have the ID %q", last.Id)
	}
	// Inside a part the books stand in story order, the opened list best first.
	b := v.Shelves[0]
	want := []string{d.Stories[0].Work, d.Stories[1].Work, d.Stories[2].Work, d.Stories[3].Work, d.Stories[4].Work}
	got := []string{}
	for _, book := range b.Books {
		got = append(got, v.Stories[book.Story].Id)
	}
	if !slices.Equal(got, want) {
		t.Errorf("the books stand as %v", got)
	}
	if !slices.IsSortedFunc(b.Opened.Stories, func(a, b api.NameEntry) int { return a.Story - b.Story }) {
		t.Error("the opened camp isn't best first")
	}
	if b.Left.State != api.AllRead || b.Left.Words != "All read" || *b.Label != "Camp B, 5 stories, all read" || b.Opened.OpensOn != api.NameOpenedOpensOnRead {
		t.Errorf("all read says %+v, %q", b.Left, *b.Label)
	}
	for _, e := range b.Opened.Stories {
		if e.Role != nil {
			t.Error("a story has a role in a camp")
		}
	}
	for _, f := range b.Opened.Facts {
		if strings.Contains(f, "Main") || strings.Contains(f, "upporting") {
			t.Errorf("a camp has roles: %q", f)
		}
	}
}

// TestCampsLeft: what stands at the end of a shelf.
func TestCampsLeft(t *testing.T) {
	d := MadeUp()
	inCamps(d, map[string]int{"camp-a": 3}, "camp-a")
	say := func(status ...string) string {
		for i, s := range status {
			d.Stories[i].Status = s
		}
		s := Build(d, testNow).Camps().Shelves[0]
		return string(s.Left.State) + ": " + s.Left.Words + " / " + *s.Label
	}
	for want, status := range map[string][]string{
		"some: 2 to read / Camp A, 3 stories, 2 to read":          {"completed", "reading", "upcoming"},
		"some: 1 to read / Camp A, 3 stories, 1 to read":          {"bypassed", "dropped", "upcoming"},
		"all_read: All read / Camp A, 3 stories, all read":        {"completed", "completed", "completed"},
		"nothing: Nothing left / Camp A, 3 stories, nothing left": {"completed", "bypassed", "completed"},
	} {
		if got := say(status...); got != want {
			t.Errorf("%v: %q, want %q", status, got, want)
		}
	}
}

func TestCampsWithoutHisOwn(t *testing.T) {
	d := MadeUp()
	inCamps(d, map[string]int{"camp-c": 4}, "camp-c")
	v := Build(d, testNow).Camps()
	addsUp(t, d, v)
	if v.Together != nil || !slices.Equal(shelfNames(v.Shelves), []string{"Camp C", "Camp A", "Camp B", "Camp D", "Camp E", "No camp yet"}) {
		t.Errorf("the shelves are %q", shelfNames(v.Shelves))
	}

	// Every story in a camp: nobody stands without one.
	inCamps(d, map[string]int{"camp-c": len(d.Stories)}, "camp-c")
	v = Build(d, testNow).Camps()
	addsUp(t, d, v)
	if v.Line != "16 stories, all of them in a camp" || slices.Contains(shelfNames(everyShelf(v)), "No camp yet") {
		t.Errorf("%q, %q", v.Line, shelfNames(everyShelf(v)))
	}

	// No camp set at all: one shelf and the line under it.
	inCamps(d, nil)
	v = Build(d, testNow).Camps()
	addsUp(t, d, v)
	if v.Line != "16 stories, none in a camp yet" || v.Note == nil || !slices.Equal(shelfNames(everyShelf(v)), []string{"No camp yet"}) {
		t.Errorf("%q, %q", v.Line, shelfNames(everyShelf(v)))
	}

	// One story.
	d.Stories = d.Stories[:1]
	if v = Build(d, testNow).Camps(); v.Line != "1 story, none in a camp yet" {
		t.Errorf("%q", v.Line)
	}
	inCamps(d, map[string]int{"camp-c": 1}, "camp-c")
	if v = Build(d, testNow).Camps(); v.Line != "1 story, in a camp" {
		t.Errorf("%q", v.Line)
	}
	d.Stories = nil
	if v = Build(d, testNow).Camps(); v.Line != "" || len(v.Shelves) != 0 || v.Together != nil || v.Note != nil || v.Stories == nil {
		t.Errorf("without a story: %+v", v)
	}
}

// TestABigCampOfHisOwn: from 12 stories on it has a shelf under the fixed ones.
func TestABigCampOfHisOwn(t *testing.T) {
	for n, want := range map[int]string{
		ownShelf - 1: "Camp A, Camp B, Camp C, Camp D, Camp E + The Mill Folk, No camp yet",
		ownShelf:     "Camp A, Camp B, Camp C, Camp D, Camp E, The Mill Folk, No camp yet",
	} {
		d := MadeUp()
		ownCamp(d, "mill", "The Mill Folk")
		inCamps(d, map[string]int{"mill": n}, "mill")
		v := Build(d, testNow).Camps()
		addsUp(t, d, v)
		got := strings.Join(shelfNames(v.Shelves), ", ")
		if v.Together != nil {
			got += " + " + strings.Join(shelfNames(v.Together.Shelves), ", ")
		}
		if got != want {
			t.Errorf("with %d: %s", n, got)
		}
	}
}

// TestAnUnmetCampLeavesNoTrace: its stories stand with the ones without a
// camp, and the page is the same, byte for byte, as if none had been set. So
// is one of the five that he hid.
func TestAnUnmetCampLeavesNoTrace(t *testing.T) {
	hiddenCamp := ""
	d := MadeUp()
	for _, e := range d.Entities {
		if e.Kind == "camp" && strings.Contains(e.Name, fakedata.Canary) {
			hiddenCamp = e.ID
		}
	}
	if hiddenCamp == "" {
		t.Fatal("the made-up data has no unmet camp")
	}
	camps := func(d *Data) string {
		b, err := json.Marshal(Build(d, testNow).Camps())
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	inCamps(d, map[string]int{"camp-a": 3}, "camp-a")
	for _, i := range []int{12, 15} { // not read yet: a story he has read makes its camp met
		if d.Stories[i].Status != "upcoming" {
			t.Fatalf("story %d is %s", i, d.Stories[i].Status)
		}
		d.Stories[i].Camp = hiddenCamp
	}
	with := camps(d)
	if strings.Contains(with, fakedata.Canary) || strings.Contains(with, hiddenCamp) {
		t.Error("the unmet camp shows")
	}
	inCamps(d, map[string]int{"camp-a": 3}, "camp-a")
	if camps(d) != with {
		t.Error("an unmet camp changes the page")
	}
	for i := range d.Entities {
		if d.Entities[i].ID == "camp-b" {
			d.Entities[i].Visibility = "hidden"
		}
	}
	d.Stories[5].Camp = "camp-b"
	v := Build(d, testNow).Camps()
	addsUp(t, d, v)
	if slices.Contains(shelfNames(everyShelf(v)), "Camp B") || v.Line != "16 stories, 3 of them in a camp" {
		t.Errorf("a hidden camp shows: %q, %q", v.Line, shelfNames(v.Shelves))
	}
}

// TestCampBookHeight against the picks' formula, for every length that matters.
func TestCampBookHeight(t *testing.T) {
	for pages, want := range map[int]int{0: 18, 5: 22, 30: 29, 100: 38, 200: 46, 201: 46, 5000: 46, -3: 18} {
		if got := campBookHeight(pages); got != want {
			t.Errorf("%d pages are %d px, want %d", pages, got, want)
		}
	}
	for pages := range longestBook + 1 {
		want := int(math.Floor(lowestBook + bookGrowth*math.Sqrt(float64(pages)/longestBook) + 0.5))
		if got := campBookHeight(pages); got != want {
			t.Errorf("%d pages are %d px, want %d", pages, got, want)
		}
	}
}
