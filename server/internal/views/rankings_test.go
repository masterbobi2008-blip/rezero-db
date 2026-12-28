package views

import (
	"reflect"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// The rankings on the made-up journey (phase 41): every scored story once, in
// rank order, and nothing hidden.
func TestRankings(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	v := w.Rankings()
	side := w.SideContent()

	scored := 0
	byID := map[string]api.StoryRow{}
	for _, row := range side.Stories {
		byID[row.Id] = row
		if row.Score != nil {
			scored++
		}
	}
	if len(v.Stories) != scored || len(v.Unscored) != len(side.Stories)-scored {
		t.Fatalf("%d ranked and %d unscored of %d stories, %d scored", len(v.Stories), len(v.Unscored), len(side.Stories), scored)
	}
	if v.Subtitle == nil || *v.Subtitle != whole(scored)+" stories scored with v3" {
		t.Errorf("subtitle %v", v.Subtitle)
	}
	for i, s := range v.Stories {
		row := byID[s.Id]
		if s.Title != row.Title || s.Status != row.Status || !reflect.DeepEqual(s.Score, *row.Score) || string(s.CoverKind) != string(row.CoverKind) {
			t.Errorf("place %d isn't what the list shows", i+1)
		}
		if (s.CampId != nil) != (row.Camp != nil) {
			t.Errorf("place %d: its camp", i+1)
		}
		if s.Detail == nil || !strings.HasPrefix(*s.Detail, "Arc ") {
			t.Errorf("place %d: no arc in %v", i+1, s.Detail)
		}
		if s.DetailInArc != nil && strings.Contains(*s.DetailInArc, "Arc ") {
			t.Errorf("place %d: the arc is still in %q", i+1, *s.DetailInArc)
		}
		if i == 0 {
			if s.Rank != 1 {
				t.Errorf("the first is number %d", s.Rank)
			}
			continue
		}
		before := v.Stories[i-1]
		a, b := before.Score, s.Score
		score := a.Score.Exact.Value().Cmp(b.Score.Exact.Value())
		uncapped := a.Uncapped.Exact.Value().Cmp(b.Uncapped.Exact.Value())
		if score < 0 || (score == 0 && uncapped < 0) {
			t.Errorf("places %d and %d are the wrong way round", i, i+1)
		}
		tied := score == 0 && uncapped == 0
		if tied != (before.Rank == s.Rank) || (!tied && s.Rank != i+1) {
			t.Errorf("place %d has rank %d", i+1, s.Rank)
		}
		if tied && strings.ToLower(before.Title) > strings.ToLower(s.Title) {
			t.Errorf("the tie at %d isn't by name", s.Rank)
		}
	}
	want := []string{"9 to 10", "8 to 8.99", "6 to 7.99", "5 to 5.99", "4 to 4.99", "2 to 3.99", "0 to 1.99"}
	for i, g := range v.Groups {
		if g.Heading != want[i] || g.Band != 7-i {
			t.Errorf("group %d: %+v", i, g)
		}
	}
	for _, a := range v.Arcs {
		if !strings.HasPrefix(a.Label, "Arc ") {
			t.Errorf("arc %d is called %q", a.Number, a.Label)
		}
	}
	for _, c := range v.Camps {
		if !w.gate.Listed(c.Id) {
			t.Errorf("the filters offer %s, who isn't listed", c.Id)
		}
	}
}

// Ties, the uncapped order at 10.00, and the first day.
func TestRankingsTiesAndNone(t *testing.T) {
	d := MadeUp()
	first, second := d.Stories[0].Work, d.Stories[1].Work
	for id := range d.Ratings {
		if id != first && id != second {
			delete(d.Ratings, id)
		}
	}
	d.Ratings[first] = d.Ratings[second]
	v := Build(d, testNow).Rankings()
	if len(v.Stories) != 2 || v.Stories[0].Rank != 1 || v.Stories[1].Rank != 1 {
		t.Fatalf("two of the same score: %+v", v.Stories)
	}
	delete(d.Ratings, second)
	v = Build(d, testNow).Rankings()
	if v.Subtitle == nil || *v.Subtitle != "1 story scored with v3" {
		t.Errorf("one story: %v", v.Subtitle)
	}
	delete(d.Ratings, first)
	v = Build(d, testNow).Rankings()
	if v.Subtitle != nil || len(v.Stories) != 0 || len(v.Unscored) != len(d.Stories) {
		t.Errorf("no scores: %v, %d ranked", v.Subtitle, len(v.Stories))
	}
}
