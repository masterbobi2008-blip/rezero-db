package views

import (
	"encoding/json"
	"fmt"
	"maps"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// withIDs is the made-up journey with story IDs of the app's shape: Pull tells
// them from gen 1's numbers by it.
func withIDs() *Data {
	d := MadeUp()
	for i := range d.Stories {
		old, id := d.Stories[i].Work, madeUpID(i)
		d.Stories[i].Work = id
		d.Works[id] = d.Works[old]
		d.Ratings[id], d.Links[id], d.Maps[id] = d.Ratings[old], d.Links[old], d.Maps[old]
		for j := range d.Sessions {
			if d.Sessions[j].Work == old {
				d.Sessions[j].Work = id
			}
		}
	}
	return d
}

func madeUpID(i int) string { return fmt.Sprintf("%08x-1111-4222-8333-444455556666", i) }

type madeUpRow map[int]any // a column → a text, or a number as json.Number

func numbers(vs ...string) madeUpRow {
	r := madeUpRow{}
	for i, v := range vs {
		if v != "" {
			r[i+1] = json.Number(v)
		}
	}
	return r
}

func (r madeUpRow) with(more madeUpRow) madeUpRow {
	out := maps.Clone(r)
	maps.Copy(out, more)
	return out
}

func tab(rows ...madeUpRow) [][]SheetCell {
	heading := madeUpRow{
		0: "Name", 1: "Character", 2: "World", 3: "Reach", 4: "Craft", 5: "Score", 6: "v2 Score", 7: "Shift",
		8: "Chronological Placement", 9: "Reading Placement", 10: "Worth it", 11: "Status", 12: "Pages", 13: "Safe After",
		17: "Source", 18: "Character / Faction Focus", 23: "App Id",
	}
	var out [][]SheetCell
	for _, r := range append([]madeUpRow{heading}, rows...) {
		cells := make([]SheetCell, 24)
		for i, v := range r {
			switch v := v.(type) {
			case string:
				cells[i] = SheetCell{Text: v}
			case json.Number:
				cells[i] = SheetCell{Text: v.String(), Number: true}
			}
		}
		out = append(out, cells)
	}
	return out
}

func anyFits(api.StoryFormValues) bool { return true }

func offersOf(p Pull) []string {
	out := []string{}
	for _, o := range p.Offers {
		words := string(o.Kind) + ": " + o.PullOffer.Name
		for _, n := range o.Sheet.Parts {
			if n.Changed != nil {
				words += " | " + *n.Changed
			}
		}
		out = append(out, words)
	}
	return out
}

func refusalsOf(p Pull) []string {
	out := []string{}
	for _, r := range p.Refused {
		out = append(out, fmt.Sprintf("%d %s: %s", r.Row, r.Name, r.Why))
	}
	return out
}

var arc3 = madeUpRow{0: "Arc 3: made-up words"}

// TestWhatPullOffers goes through 06, "Pull", rule by rule.
func TestWhatPullOffers(t *testing.T) {
	w := Build(withIDs(), testNow)
	id := func(i int) madeUpRow { return madeUpRow{23: madeUpID(i)} }
	name := func(s string) madeUpRow { return madeUpRow{0: s} }
	same := numbers("0.6", "3.8", "2.4", "0") // The Ferryman's Wager
	wager := name("The Ferryman's Wager").with(id(8))
	none := PullMemory{}
	for _, c := range []struct {
		name    string
		rows    []madeUpRow
		memory  PullMemory
		offers  []string
		refused []string
	}{
		{"as in the app", []madeUpRow{arc3, same.with(wager)}, none, nil, nil},
		{"written otherwise, the same value", []madeUpRow{arc3, numbers("0.60", "3.80", "2.400", "0.0").with(wager)}, none, nil, nil},
		{"one number changed", []madeUpRow{arc3, numbers("0.6", "3.8", "2.45", "0").with(wager)}, none,
			[]string{"rating: The Ferryman’s Wager | Reach 2.45, was 2.40"}, nil},
		{"left before", []madeUpRow{arc3, numbers("0.6", "3.8", "2.45", "0").with(wager)},
			PullMemory{Seen: map[string]string{madeUpID(8): "character=0.6;craft=0;reach=2.45;world=3.8"}}, nil, nil},
		{"left before, changed since", []madeUpRow{arc3, numbers("0.6", "3.8", "2.5", "0").with(wager)},
			PullMemory{Seen: map[string]string{madeUpID(8): "character=0.6;craft=0;reach=2.45;world=3.8"}},
			[]string{"rating: The Ferryman’s Wager | Reach 2.50, was 2.40"}, nil},
		{"cleared in the sheet", []madeUpRow{arc3, wager}, none, nil, nil},
		{"rated for the first time", []madeUpRow{arc3, numbers("1", "1", "1", "-0.5").with(name("The Last Tea of Summer")).with(id(10))}, none,
			[]string{"rating: The Last Tea of Summer | Character 1.00, was empty | World 1.00, was empty | Reach 1.00, was empty | Craft −0.50, was empty"}, nil},
		{"bad cells", []madeUpRow{
			arc3, numbers("0.6", "", "2.4", "0").with(wager).with(madeUpRow{2: "good"}),
			numbers("99", "1", "1", "0").with(name("Paper Boats")).with(id(11)),
			numbers("1.234", "1", "1", "0").with(name("Snow on the Weir")).with(id(7)),
			numbers("1", "", "", "0").with(name("A Map with No Roads")).with(id(9)),
			numbers("1", "1", "1", "").with(name("The Last Tea of Summer")).with(id(10)),
		}, none, nil, []string{
			"3 The Ferryman's Wager: World holds words, not a number.",
			"4 Paper Boats: Character goes from 0 to 5.",
			"5 Snow on the Weir: Character has more than two decimals.",
			"6 A Map with No Roads: World and Reach are empty.",
			"7 The Last Tea of Summer: Craft is empty.",
		}},
		{"App Ids that say nothing", []madeUpRow{
			arc3, same.with(wager), same.with(wager), same.with(name("Unknown")).with(id(4000)),
		}, none, nil, []string{
			"3 The Ferryman's Wager: Its App Id stands twice in the sheet.",
			"4 The Ferryman's Wager: Its App Id stands twice in the sheet.",
			"5 Unknown: Its App Id isn’t one of your stories.",
		}},
		{"gen 1's number is no App Id", []madeUpRow{arc3, same.with(name("  the ferryman's   WAGER")).with(madeUpRow{23: json.Number("8")})}, none,
			[]string{"by_name: The Ferryman’s Wager"}, nil},
		{"a link left before", []madeUpRow{arc3, same.with(name("The Ferryman's Wager"))},
			PullMemory{Left: map[string]string{"the ferryman's wager": fingerprint("link", madeUpID(8))}}, nil, nil},
		{"its App Id is on the way", []madeUpRow{arc3, numbers("0.7", "3.8", "2.4", "0").with(name("The Ferryman's Wager"))},
			PullMemory{ToLink: map[string]bool{madeUpID(8): true}}, []string{"rating: The Ferryman’s Wager | Character 0.70, was 0.60"}, nil},
		{"the same story twice", []madeUpRow{arc3, same.with(wager), same.with(name("The Ferryman's Wager"))}, none, nil,
			[]string{"4 The Ferryman's Wager: This story has another row, with its App Id."}},
		{"new rows", []madeUpRow{
			name("Above every arc"), arc3, name("The Night Ferry").with(numbers("2.8", "2.2", "1.4", "0.3")), name("The Visitor's Book"),
			name("Twice"), name("TWICE"), name("Half").with(numbers("1")), {0: "Arc 77"}, name("Too far"),
		}, none, []string{
			"new: The Night Ferry | Character 2.80, was empty | World 2.20, was empty | Reach 1.40, was empty | Craft 0.30, was empty",
			"new: The Visitor's Book",
		}, []string{
			"2 Above every arc: There is no arc above it.",
			"6 Twice: This name stands twice in the sheet.", "7 TWICE: This name stands twice in the sheet.",
			"8 Half: World, Reach and Craft are empty.", "10 Too far: The app has no Arc 77.",
		}},
	} {
		t.Run(c.name, func(t *testing.T) {
			p := w.Pull(tab(c.rows...), c.memory, anyFits)
			if p.Code != "" {
				t.Fatal(p.Code)
			}
			straight := func(list []string) []string { // his titles use either apostrophe
				out := []string{}
				for _, s := range list {
					out = append(out, strings.ReplaceAll(s, "'", "’"))
				}
				return out
			}
			if got, want := straight(offersOf(p)), straight(c.offers); !slices.Equal(got, want) {
				t.Errorf("offers\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
			}
			if got, want := straight(refusalsOf(p)), straight(c.refused); !slices.Equal(got, want) {
				t.Errorf("refused\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
			}
		})
	}
}

// TestPullRemembers: what the next Pull has to know.
func TestPullRemembers(t *testing.T) {
	w := Build(withIDs(), testNow)
	row := numbers("0.6", "3.8", "2.4", "0").with(madeUpRow{0: "The Ferryman's Wager", 23: madeUpID(8)})
	want := map[string]string{madeUpID(8): "character=0.6;craft=0;reach=2.4;world=3.8"}
	p := w.Pull(tab(arc3, row, madeUpRow{0: "Paper Boats", 23: madeUpID(11)}), PullMemory{}, anyFits)
	if !maps.Equal(p.Same, want) || !slices.Equal(p.Linked, []string{madeUpID(8), madeUpID(11)}) {
		t.Errorf("same %v, linked %v", p.Same, p.Linked)
	}
	// Cleared after it was seen: the memory forgets the numbers, so the same ones
	// typed again are offered again.
	p = w.Pull(tab(arc3, madeUpRow{0: "Paper Boats", 23: madeUpID(11)}), PullMemory{Seen: map[string]string{madeUpID(11): "character=1"}}, anyFits)
	if parts, ok := p.Same[madeUpID(11)]; !ok || parts != "" {
		t.Errorf("cleared: %v", p.Same)
	}
	// A stamp stands for both sides: another number in either makes another one.
	stamp := func(w *World, reach string) string {
		return w.Pull(tab(arc3, numbers("0.6", "3.8", reach, "0").with(madeUpRow{0: "The Ferryman's Wager", 23: madeUpID(8)})), PullMemory{}, anyFits).Offers[0].Stamp
	}
	d := withIDs()
	values := maps.Clone(d.Ratings[madeUpID(8)][0].Values)
	for part, v := range values {
		values[part] = v.Add(v)
	}
	d.Ratings[madeUpID(8)][0].Values = values
	if a, b := stamp(w, "2.45"), stamp(w, "2.46"); a == b || a != stamp(w, "2.45") {
		t.Error("a stamp doesn't follow the sheet")
	} else if a == stamp(Build(d, testNow), "2.45") {
		t.Error("a stamp doesn't follow the app")
	}
}

// TestANewRowIsCleaned: the import's cleaning rules (06), and nothing is lost.
func TestANewRowIsCleaned(t *testing.T) {
	d := withIDs()
	w := Build(d, testNow)
	take := func(row madeUpRow) PullOffer {
		t.Helper()
		p := w.Pull(tab(arc3, row.with(madeUpRow{0: "  The  Night Ferry "})), PullMemory{}, anyFits)
		if len(p.Offers) != 1 {
			t.Fatalf("%v: refused %v", row, refusalsOf(p))
		}
		return p.Offers[0]
	}
	source := w.FormChoices().Sources[0]
	named := slices.IndexFunc(w.FormChoices().Periods, func(c api.StoryFormChoice) bool { return c.Label != "" })
	period := w.FormChoices().Periods[named]
	v := take(numbers("2.8", "2.2", "1.4", "0.3").with(madeUpRow{
		8: " " + strings.ToUpper(period.Label) + " ", 9: "Afterr Volume 7", 11: " Read ", 12: json.Number("42"), 17: strings.ToUpper(source.Label), 18: " Someone | somewhere ",
	})).Values
	if v.Name != "The Night Ferry" || *v.Arc != "3" || v.Status != "completed" || v.Placement == nil || *v.Placement != "7" || v.Pages != "42" ||
		v.Period == nil || *v.Period != period.Id || v.Source == nil || *v.Source != source.Id || v.FocusNote != "Someone | somewhere" || v.Notes != "" || deref(v.NoteUnscored) != "" {
		t.Errorf("cleaned: %+v", v)
	}
	plan := w.FormPlan("", v, nil)
	if len(plan.Ratings) != 1 || plan.Ratings[0].RatedOn != w.today || len(plan.Ratings[0].Values) != 4 {
		t.Errorf("its rating: %+v", plan.Ratings)
	}

	for _, words := range []string{"Skip", "skip (for now)", "Non-canonical", "non canon", "----", "–", ""} {
		v = take(madeUpRow{8: words, 9: words, 12: "----"}).Values
		if v.Placement != nil || v.Period != nil || v.Pages != "" || v.Notes != "" || v.Status != "upcoming" || *v.NoteUnscored != "Waiting for the full text" {
			t.Errorf("%q: %+v", words, v)
		}
	}
	v = take(madeUpRow{8: "Arc 2.1", 9: "Whenever", 11: "Paused", 12: "about 40", 13: "Volume 6", 17: "A made-up shelf"}).Values
	if want := "Status in the sheet: Paused\nReading placement in the sheet: Whenever\nChronological placement in the sheet: Arc 2.1\n" +
		"Source in the sheet: A made-up shelf\nPages in the sheet: about 40\nSafe after in the sheet: Volume 6"; v.Notes != want {
		t.Errorf("kept in the notes:\n%s", v.Notes)
	}

	// Focus: a name he has met is linked, one he hasn't stays plain words.
	var met, unmet string
	for _, e := range d.Entities {
		if e.Kind != "character" {
			continue
		}
		if w.gate.Listed(e.ID) {
			met = e.Name
		} else {
			unmet = e.Name
		}
	}
	if met == "" || unmet == "" {
		t.Fatal("the made-up journey has nobody met, or nobody unmet")
	}
	v = take(madeUpRow{18: met + ", " + unmet}).Values
	if v.FocusNote != met+", "+unmet || len(v.People) != 1 || v.People[0].Name != met || v.People[0].Role != "supporting" {
		t.Errorf("focus: %+v", v.People)
	}

	// Left once, it stays away until the row says something else.
	o := take(madeUpRow{11: "Upcoming"})
	left := PullMemory{Left: map[string]string{o.Name: o.Row}}
	if p := w.Pull(tab(arc3, madeUpRow{0: "The Night Ferry", 11: "Upcoming"}), left, anyFits); len(p.Offers) != 0 {
		t.Error("a row left before is offered again")
	}
	if p := w.Pull(tab(arc3, madeUpRow{0: "The Night Ferry", 11: "Reading"}), left, anyFits); len(p.Offers) != 1 {
		t.Error("a row that changed since isn't offered")
	}
	if p := w.Pull(tab(arc3, madeUpRow{0: "The Night Ferry"}), PullMemory{}, func(api.StoryFormValues) bool { return false }); len(p.Offers) != 0 || len(p.Refused) != 1 {
		t.Error("a row too long for the form is offered")
	}
}

// TestAPulledRatingIsTheFormsSave: today's date, its note kept, nothing else.
func TestAPulledRatingIsTheFormsSave(t *testing.T) {
	d := withIDs()
	d.Ratings[madeUpID(8)][0].Note = "A made-up note"
	w := Build(d, testNow)
	p := w.Pull(tab(arc3, numbers("0.6", "3.8", "2.45", "0").with(madeUpRow{0: "x", 23: madeUpID(8)})), PullMemory{}, anyFits)
	plan := w.RatingPlan(p.Offers[0])
	if !reflect.DeepEqual(plan.Changed, map[api.StoryFormField]bool{"rating": true}) || len(plan.Ratings) != 1 {
		t.Fatalf("%+v", plan)
	}
	r := plan.Ratings[0]
	if r.RatedOn != w.today || r.Note != "A made-up note" || len(r.Values) != 4 || r.Rubric != w.current.ID {
		t.Errorf("%+v", r)
	}
}

// TestAMovedHeadingStopsPull: a column is never read as another one.
func TestAMovedHeadingStopsPull(t *testing.T) {
	w := Build(withIDs(), testNow)
	for column, code := range map[int]string{8: "sheet.header_sidecontent", 11: "sheet.header_sidecontent", 23: "sheet.header_sidecontent", 1: "sheet.no_parts", 4: "sheet.no_parts"} {
		rows := tab(arc3)
		rows[0][column] = SheetCell{Text: "Something else"}
		if p := w.Pull(rows, PullMemory{}, anyFits); p.Code != code {
			t.Errorf("column %d renamed: %q, want %q", column, p.Code, code)
		}
	}
	if p := w.Pull(nil, PullMemory{}, anyFits); p.Code != "sheet.header_sidecontent" {
		t.Errorf("an empty tab: %q", p.Code)
	}
}

func TestPullInWords(t *testing.T) {
	now := time.Date(2026, 12, 17, 20, 0, 0, 0, time.UTC) // 22:00 in Sofia
	w := Build(withIDs(), testNow)
	p := w.Pull(tab(arc3, numbers("0.6", "3.8", "2.45", "0").with(madeUpRow{0: "x", 23: madeUpID(8)}), madeUpRow{0: "New one"}, madeUpRow{0: "New two"}, madeUpRow{0: "Paper Boats"}), PullMemory{}, anyFits)
	v := p.View(time.Time{}, now)
	if v.State != api.PullViewStateOffers || *v.Summary != "1 changed rating, 2 new rows, 1 row to link" || len(v.Offers) != 4 {
		t.Errorf("%+v", v)
	}
	if want := []api.PullColumn{{Name: "Character", Short: "Char."}, {Name: "World", Short: "World"}, {Name: "Reach", Short: "Reach"}, {Name: "Craft", Short: "Craft"}}; !slices.Equal(v.Parts, want) {
		t.Errorf("columns %v", v.Parts)
	}
	for _, c := range []struct {
		last time.Time
		want string
	}{
		{time.Time{}, "Your ratings there are the same as in the app."},
		{now.Add(-time.Hour), "Your last pull was today at 21:00. Nothing changed since then."},
		{now.Add(-24 * time.Hour), "Your last pull was yesterday at 22:00. Nothing changed since then."},
		{now.AddDate(0, 0, -5), "Your last pull was on 12 Dec 2026, at 22:00. Nothing changed since then."},
	} {
		if v := (Pull{}).View(c.last, now); v.State != api.PullViewStateUnchanged || *v.Title != "Nothing new in your sheet" || *v.Text != c.want {
			t.Errorf("%v: %q", c.last, *v.Text)
		}
	}
	for code, want := range map[string]string{
		"jobs.not_set_up": "The app has no Google key here.", "google.no_answer": "Google didn’t answer today at 22:00. Try again in a minute.",
		"jobs.unreachable": "The app’s own service didn’t answer today at 22:00. Try again in a minute.",
		"google.refused":   "The app can’t open your sheet any more. Share it with the app again, as Editor.",
	} {
		if got := PullWhy(code, now); got != want {
			t.Errorf("%s: %q", code, got)
		}
	}
	for _, c := range []struct {
		taken, again int
		want         string
	}{{7, 0, "7 changes taken from your sheet"}, {1, 0, "1 change taken from your sheet"}, {5, 2, "5 changes taken. 2 changed meanwhile, look again."}, {0, 1, "Your sheet changed meanwhile. Look at it again."}} {
		if got := TakenWords(c.taken, c.again); got != c.want {
			t.Errorf("%d, %d: %q", c.taken, c.again, got)
		}
	}
	if got := (PullCounts{Ratings: 5, New: 2}).Report(1, 0, 3); got != "5 ratings, 2 new rows taken; 1 left, 0 changed meanwhile, 3 not pulled" {
		t.Error(got)
	}
}
