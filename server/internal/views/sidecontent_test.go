package views

import (
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// What the Side content list needs to filter in the browser (phase 32), on the
// made-up journey at Volume 6.
func TestSideContentFilterData(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	v := w.SideContent()

	offered := map[string]bool{}
	for _, list := range [][]api.EntityRef{v.Filters.Camps, v.Filters.Characters, v.Filters.Places} {
		for _, e := range list {
			offered[e.Id] = true
			if !w.gate.Listed(e.Id) {
				t.Errorf("the filters offer %s, who isn't listed", e.Id)
			}
		}
		if !slices.IsSortedFunc(list, func(a, b api.EntityRef) int {
			return strings.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name))
		}) {
			t.Error("the filters aren't by name")
		}
	}

	reading := 0
	for _, row := range v.Stories {
		if row.Status == api.StoryStatusReading {
			reading++
		}
		if (row.Progress != nil) != (row.Status == api.StoryStatusReading && row.Pages != nil) {
			t.Errorf("story %s: progress only, and always, while being read with a known length", row.Id)
		}
		if row.Progress != nil && !strings.Contains(row.Progress.Words, " of ") {
			t.Errorf("story %s: progress words %q", row.Id, row.Progress.Words)
		}
		for _, id := range row.CharacterIds {
			if !offered[id] {
				t.Errorf("story %s: a character the filters don't offer", row.Id)
			}
		}
		for _, main := range row.MainCharacters {
			if !slices.Contains(row.CharacterIds, main.Id) {
				t.Errorf("story %s: a main character missing from the character IDs", row.Id)
			}
		}
		for _, word := range []string{row.Title, "Made-up focus note"} {
			if !strings.Contains(row.SearchText, apostrophes.Replace(strings.ToLower(word))) {
				t.Errorf("story %s: the search misses %q", row.Id, word)
			}
		}
		for _, l := range d.Links[row.Id] {
			e := w.entity(l.Entity)
			if e == nil {
				continue
			}
			for _, name := range append([]string{e.Name}, w.gate.Aliases(e.Id)...) {
				if !strings.Contains(row.SearchText, apostrophes.Replace(strings.ToLower(name))) {
					t.Errorf("story %s: the search misses a met name or alias", row.Id)
				}
			}
		}
	}
	if reading == 0 || len(v.Filters.Characters) == 0 || len(v.Filters.Places) == 0 || len(v.Filters.Placements) == 0 {
		t.Fatal("the made-up journey no longer exercises the filters")
	}
}

func TestSearchTextDropsApostrophes(t *testing.T) {
	got := searchText([]string{"The Miller's Day", "", "O’Dell"})
	if want := "the millers day\nodell"; got != want {
		t.Errorf("search text %q, want %q", got, want)
	}
}
