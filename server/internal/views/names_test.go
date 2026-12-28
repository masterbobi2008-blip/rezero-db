package views

import (
	"encoding/json"
	"errors"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

func cardOf(t *testing.T, v api.NamesView, name string) api.NameCard {
	t.Helper()
	for _, c := range v.Names {
		if c.Name == name {
			return c
		}
	}
	t.Fatalf("%s isn't on the page", name)
	return api.NameCard{}
}

// TestCharacters: everybody he has met once, the leads and the groups together
// hold each of them once in every order, and every number adds up.
func TestCharacters(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	v := w.Characters()
	if v.Count != "14" || v.Noun != "characters" || v.Title != "14 characters met so far" || v.Short != "14 characters" {
		t.Errorf("the top says %q %q %q %q", v.Count, v.Noun, v.Title, v.Short)
	}
	if len(v.Names) != 14 || len(v.Leads) != 7 || len(v.Stories) != len(d.Stories) {
		t.Fatalf("%d names, %d leads, %d stories", len(v.Names), len(v.Leads), len(v.Stories))
	}
	all := []string{}
	for i, c := range v.Names {
		all = append(all, c.Id)
		if i < len(v.Leads) && v.Leads[i] != c.Id {
			t.Errorf("lead %d isn't the one with the most stories", i)
		}
		if c.Step < 0 || c.Step >= v.Steps {
			t.Errorf("%s comes in at step %d of %d", c.Name, c.Step, v.Steps)
		}
		if c.Opened == nil {
			if c.Count != nil || c.Share != nil || c.Left != nil || c.Average != nil {
				t.Errorf("%s is in no story and has numbers", c.Name)
			}
			continue
		}
		parts := map[api.NameStoryPart]int{}
		last, left := -1, false
		for _, e := range c.Opened.Stories {
			s := v.Stories[e.Story]
			parts[s.Part]++
			if e.Role == nil {
				t.Errorf("%s has no role in a story", c.Name)
			}
			out := s.Part == api.NameStoryPartLeftOut
			if (left && !out) || (left == out && e.Story <= last) {
				t.Errorf("%s: the stories aren't in order", c.Name)
			}
			last, left = e.Story, out
		}
		counts := c.Opened.Counts
		if whole(len(c.Opened.Stories)) != counts.All || *c.Count != counts.All ||
			whole(parts[api.NameStoryPartToRead]) != counts.ToRead || whole(parts[api.NameStoryPartRead]) != counts.Read {
			t.Errorf("%s: the switch doesn't add up", c.Name)
		}
	}
	slices.Sort(all)
	if len(v.Sorts) != 4 {
		t.Fatalf("%d orders", len(v.Sorts))
	}
	for _, s := range v.Sorts {
		got := slices.Clone(v.Leads)
		for _, g := range s.Groups {
			got = append(got, g.Names...)
		}
		slices.Sort(got)
		if !slices.Equal(got, all) {
			t.Errorf("sorted by %s, somebody is missing or there twice", s.Key)
		}
	}
	// The stories: best score first, the ones without a score last.
	for i := 1; i < len(v.Stories); i++ {
		a, b := v.Stories[i-1].Score, v.Stories[i].Score
		if a == nil && b != nil || a != nil && b != nil && a.Exact.Value().LessThan(b.Exact.Value()) {
			t.Errorf("story %d is in the wrong place", i)
		}
	}
	if len(v.Firsts) != 7 || v.First != "6" || v.Firsts[0].Label != "Volume 6" || v.Firsts[6] != (api.NameFirst{Value: "", Label: "Side stories"}) {
		t.Errorf("first met in: %v, starting with %q", v.Firsts, v.First)
	}
}

// TestCharactersWords: the sentences, on a small world made for them.
func TestCharactersWords(t *testing.T) {
	d := MadeUp()
	d.Links = map[string][]Link{}
	put := func(person string, role string, stories ...int) {
		for _, i := range stories {
			work := d.Stories[i].Work
			d.Links[work] = append(d.Links[work], Link{Entity: person, Kind: "character", Role: role})
		}
	}
	put("person-0", "main", 0, 5, 9)      // read, bypassed, dropped
	put("person-0", "supporting", 10, 12) // being read, upcoming
	put("person-1", "supporting", 0)      // read
	put("person-2", "main", 5)            // bypassed
	put("person-3", "main", 12)           // upcoming, no score
	put("person-12", "main", 0, 1)        // met by hand
	v := Build(d, testNow).Characters()

	a := cardOf(t, v, d.nameOf("person-0"))
	if a.Words != "5 stories" || *a.Left != "2 still to read" || a.Share.String() != "20" {
		t.Errorf("the plate says %q, %q, %s", a.Words, *a.Left, a.Share)
	}
	if a.Opened.Facts[0] != "1 read, 2 still to read, 1 bypassed, 1 dropped" || !strings.HasSuffix(a.Opened.Facts[1], " pages read") ||
		a.Opened.Facts[2] != "Main in 3, supporting in 2" || a.Opened.OpensOn != api.NameOpenedOpensOnToRead {
		t.Errorf("opened: %q on %s", a.Opened.Facts, a.Opened.OpensOn)
	}
	if a.Met == nil || a.Met.Words != "First met in Volume 1" || a.Met.Short != "Vol. 1" {
		t.Errorf("first met %v", a.Met)
	}
	b := cardOf(t, v, d.nameOf("person-1"))
	if b.Words != "1 story" || *b.Left != "all read" || b.Opened.OpensOn != api.NameOpenedOpensOnRead || b.Average == nil {
		t.Errorf("all read: %q, %q, %s", b.Words, *b.Left, b.Opened.OpensOn)
	}
	c := cardOf(t, v, d.nameOf("person-2"))
	if *c.Left != "nothing left" || c.Opened.OpensOn != api.NameOpenedOpensOnAll {
		t.Errorf("nothing left: %q, %s", *c.Left, c.Opened.OpensOn)
	}
	if e := cardOf(t, v, d.nameOf("person-3")); e.Average != nil || e.Opened.Best != nil {
		t.Error("an average without a score")
	}
	if e := cardOf(t, v, d.nameOf("person-4")); e.Words != "no side story" || e.Opened != nil {
		t.Errorf("in no side story: %q", e.Words)
	}
	if e := cardOf(t, v, d.nameOf("person-12")); e.Met != nil {
		t.Errorf("typed by hand, first met %v", e.Met)
	}
	if !slices.Equal(v.Leads, []string{"person-0", "person-12"}) {
		t.Errorf("the leads are %v", v.Leads)
	}
	heads := []string{}
	for _, g := range v.Sorts[0].Groups {
		heads = append(heads, *g.Heading+": "+*g.Words)
	}
	if !slices.Equal(heads, []string{"In one story: 3 characters", "In no side story: 9 characters"}) {
		t.Errorf("the groups are %q", heads)
	}
	if g := v.Sorts[2].Groups; len(g) != 1 || *g[0].Heading != "Everyone else" || *g[0].Words != "in the order you met them" {
		t.Errorf("sorted by first met: %v", g)
	}

	// The first days: nobody is on a large plate.
	d.Links = map[string][]Link{}
	put("person-0", "main", 0)
	v = Build(d, testNow).Characters()
	if len(v.Leads) != 0 || *v.Sorts[1].Groups[0].Heading != "Everyone" {
		t.Errorf("one story each: %d leads, %q", len(v.Leads), *v.Sorts[1].Groups[0].Heading)
	}
}

// TestLocations: one wide plate with its best story still to read, the others
// medium, the ones in no story last in every order, and no word about roles.
func TestLocations(t *testing.T) {
	d := MadeUp()
	places := []string{}
	for _, e := range d.Entities {
		if e.Kind == "location" && !hidden(e.Name) && e.Name != fakedata.PlaceHiddenByHand {
			places = append(places, e.ID)
		}
	}
	if len(places) != 4 {
		t.Fatalf("%d places", len(places))
	}
	rename := func(id, name string, first int) {
		for i := range d.Entities {
			if d.Entities[i].ID == id {
				d.Entities[i].Name, d.Entities[i].FirstVolume = name, first
			}
		}
	}
	rename(places[0], "Bell Square", 2)
	rename(places[1], "The Archive", 3)
	rename(places[2], "Harbour Town", 1)
	rename(places[3], "The Salt Flats", 7) // not finished, so that volume is never named
	for i := range d.Entities {
		if d.Entities[i].ID == places[3] {
			d.Entities[i].Visibility = "met"
		}
	}
	d.Links = map[string][]Link{}
	put := func(place string, stories ...int) {
		for _, i := range stories {
			work := d.Stories[i].Work
			d.Links[work] = append(d.Links[work], Link{Entity: place, Kind: "location"})
		}
	}
	put(places[2], 0, 1, 10, 12) // read twice, being read, upcoming
	put(places[0], 0)
	put(places[1], 5)
	v := Build(d, testNow).Locations()
	if v.Count != "4" || v.Title != "4 places seen so far" || v.Noun != "places" || v.Tail != "seen so far" || v.Short != "4 places" {
		t.Errorf("the top says %q, %q, %q", v.Title, v.Noun, v.Short)
	}
	if !slices.Equal(v.Leads, []string{places[2]}) {
		t.Fatalf("the wide plate is %v", v.Leads)
	}
	town := cardOf(t, v, "Harbour Town")
	if town.NextBest == nil || v.Stories[*town.NextBest].Part != api.NameStoryPartToRead {
		t.Error("the wide plate has no story still to read")
	} else {
		for _, e := range town.Opened.Stories {
			if v.Stories[e.Story].Part == api.NameStoryPartToRead && e.Story < *town.NextBest {
				t.Error("a better one is still to read")
			}
		}
	}
	if town.Met.Words != "First seen in Volume 1" || *town.WordsMet != "4 stories, Volume 1" {
		t.Errorf("first seen: %q, %q", town.Met.Words, *town.WordsMet)
	}
	for _, f := range town.Opened.Facts {
		if strings.Contains(f, "Main") || strings.Contains(f, "upporting") {
			t.Errorf("a place has roles: %q", f)
		}
	}
	for _, e := range town.Opened.Stories {
		if e.Role != nil {
			t.Error("a story has a role at a place")
		}
	}
	flats := cardOf(t, v, "The Salt Flats")
	if flats.Met == nil || flats.Met.Words != "First seen in the side stories" || flats.WordsMet != nil || flats.NextBest != nil {
		t.Error("a volume he hasn't finished is named")
	}
	if c := cardOf(t, v, "Bell Square"); c.NextBest != nil || *c.WordsMet != "1 story, Volume 2" {
		t.Error("only the wide plate says what is best")
	}
	say := func(s api.NameSort) string {
		out := s.Label
		for _, g := range s.Groups {
			out += " | " + string(g.Plates)
			if g.Heading != nil {
				out += " " + *g.Heading + ", " + *g.Words
			}
			for _, id := range g.Names {
				out += "; " + d.nameOf(id)
			}
		}
		return out
	}
	flat := " | small In no side story, 1 place; The Salt Flats"
	for i, want := range []string{
		"Most stories | medium; Bell Square; The Archive" + flat,
		"Name | medium Everywhere else, A to Z; The Archive; Bell Square" + flat,
		"First seen | medium Everywhere else, in the order you saw them; Bell Square; The Archive" + flat,
		"Average | medium Everywhere else, best average first; Bell Square; The Archive" + flat,
	} {
		if got := say(v.Sorts[i]); got != want {
			t.Errorf("%q, want %q", got, want)
		}
	}
	if len(v.Hidden) != 1 || v.Hidden[0].Name != fakedata.PlaceHiddenByHand {
		t.Errorf("hidden by you: %v", v.Hidden)
	}

	// Nothing left there, and the first day: no wide plate.
	d.Links = map[string][]Link{}
	put(places[2], 0, 1)
	if c := cardOf(t, Build(d, testNow).Locations(), "Harbour Town"); c.NextBest != nil {
		t.Error("nothing is left there, but one is the best")
	}
	d.Links = map[string][]Link{}
	put(places[2], 0)
	v = Build(d, testNow).Locations()
	if len(v.Leads) != 0 || *v.Sorts[1].Groups[0].Heading != "Everywhere" {
		t.Errorf("one story: %d wide plates", len(v.Leads))
	}
}

func (d *Data) nameOf(id string) string {
	for _, e := range d.Entities {
		if e.ID == id {
			return e.Name
		}
	}
	return ""
}

// TestANameHiddenByHandShowsInOnePlace: a name he hid himself is in no answer
// but "Hidden by you".
func TestANameHiddenByHandShowsInOnePlace(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	stories := []string{}
	for _, s := range d.Stories {
		stories = append(stories, s.Work)
	}
	for key, body := range everyAnswer(t, d, stories, nil) {
		if key == "characters" || key == "locations" {
			continue
		}
		for _, name := range []string{fakedata.HiddenByHand, fakedata.PlaceHiddenByHand} {
			if strings.Contains(body, name) {
				t.Errorf("%s shows a name hidden by hand", key)
			}
		}
	}
	v := w.Characters()
	if len(v.Hidden) != 1 || v.Hidden[0].Name != fakedata.HiddenByHand || v.Hidden[0].Words != "1 story" {
		t.Errorf("hidden by you: %v", v.Hidden)
	}
	v.Hidden = nil
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(b), fakedata.HiddenByHand) || strings.Contains(string(b), fakedata.PlaceHiddenByHand) {
		t.Error("the page shows a name hidden by hand outside its list")
	}
}

// TestTypingAnUnmetNameAnswersLikeANewOne: adding, renaming to it, or giving it
// as another name, the answer has the same words and the same shape.
func TestTypingAnUnmetNameAnswersLikeANewOne(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	me := w.Characters().Names[0]
	const fresh = "A Made-up Newcomer"
	like := func(p NamePlan, name string) string {
		s := p.Saved("id")
		s.Stamp = ""
		return strings.ReplaceAll(s.Id+s.Message, name, fresh)
	}
	for _, e := range d.Entities {
		if e.Kind != "character" || !hidden(e.Name) {
			continue
		}
		for _, typed := range []string{e.Name, "  " + strings.ToUpper(e.Name) + " "} {
			unmet, err := w.PlanAddName("character", typed, "", "6")
			if err != nil {
				t.Fatal("adding an unmet name is refused")
			}
			added, err := w.PlanAddName("character", fresh, "", "6")
			if err != nil {
				t.Fatal(err)
			}
			if like(unmet, collapse(typed)) != like(added, fresh) || unmet.Saved("").Stamp != nameStamp(collapse(typed), nil, false) {
				t.Error("adding an unmet name answers differently")
			}
			if unmet.Absorb != e.ID || unmet.ID != "" || len(unmet.New.Aliases) != 0 {
				t.Error("the unmet row isn't taken in, or its other names came with it")
			}
			renamed, err := w.PlanRenameName(me.Id, me.Stamp, typed)
			if err != nil {
				t.Fatal("renaming to an unmet name is refused")
			}
			if renamed.Message != "Name saved" || renamed.ID != me.Id || renamed.Absorb != e.ID || renamed.New.First != 1 {
				t.Error("renaming to an unmet name isn't a rename")
			}
			also, err := w.PlanOtherNames(me.Id, me.Stamp, typed)
			if err != nil || also.Absorb != "" {
				t.Error("an unmet name as another name is refused or taken in")
			}
		}
	}
}

// TestAMergeOfPlaces: a story of both counts once and has no role.
func TestAMergeOfPlaces(t *testing.T) {
	w := Build(MadeUp(), testNow)
	v := w.Locations()
	a, b := v.Names[1], v.Names[0]
	m, err := w.NameMerge(a.Id, b.Id)
	if err != nil || m.Name != b.Name {
		t.Fatalf("%v %v", m, err)
	}
	p, err := w.PlanMergeName(a.Id, a.Stamp, b.Id, b.Stamp)
	if err != nil || p.Kind != "location" || p.Absorb != a.Id || p.ID != b.Id {
		t.Errorf("%v %v", p, err)
	}
	if _, err := w.NameMerge(a.Id, w.Characters().Names[0].Id); err == nil {
		t.Error("a place merges with a character")
	}
}

func TestNamePlans(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	v := w.Characters()
	one, two := cardOf(t, v, d.nameOf("person-0")), cardOf(t, v, d.nameOf("person-1"))
	alias := one.Also[0]

	field := func(err error) string {
		var r *Refused
		if errors.As(err, &r) {
			return r.Problems[0].Field + ": " + r.Problems[0].Message
		}
		return ""
	}
	conflict := func(err error) *NameConflict {
		var c *NameConflict
		if !errors.As(err, &c) {
			return &NameConflict{}
		}
		return c
	}
	add := func(name, also, first string) error {
		_, err := w.PlanAddName("character", name, also, first)
		return err
	}
	for _, c := range []struct {
		err  error
		want string
	}{
		{add("  ", "", ""), "name: Type a name first."},
		{add("New", "", "44"), "first: Choose one of the volumes, or Side stories."},
		{add("New", "x, "+strings.ToUpper(two.Name), ""), "also: You already have " + two.Name + "."},
		{add("New", fakedata.HiddenByHand, ""), "also: " + fakedata.HiddenByHand + " is hidden by you."},
		{add(strings.Repeat("é", 201), "", ""), "name: Keep it to 200 characters."},
		{add("New", strings.Repeat("é", 201), ""), "also: Keep each name to 200 characters."},
	} {
		if got := field(c.err); got != c.want {
			t.Errorf("refused with %q, want %q", got, c.want)
		}
	}
	if c := conflict(add(" "+strings.ToLower(alias), "", "")); c.Taken == nil || c.Taken.Id != one.Id || c.Taken.Stamp != one.Stamp {
		t.Error("an other name of somebody isn't taken")
	}
	if c := conflict(add(fakedata.HiddenByHand, "", "")); c.Hidden == nil || c.Hidden.Stamp != v.Hidden[0].Stamp {
		t.Error("a name hidden by him isn't said to be")
	}
	if _, err := w.PlanAddName("location", one.Name, "", ""); err != nil {
		t.Error("a place can't have a character's name")
	}

	// A name of the master lists keeps its old one; typed ones don't.
	p, err := w.PlanRenameName(one.Id, one.Stamp, "New   Name")
	if err != nil || p.New.Name != "New Name" || !slices.Equal(p.New.Aliases, append(slices.Clone(one.Also), one.Name)) {
		t.Errorf("renamed: %v %v", p.New, err)
	}
	p, err = w.PlanRenameName(one.Id, one.Stamp, alias)
	if err != nil || p.New.Name != alias || !slices.Equal(p.New.Aliases, []string{one.Name}) {
		t.Errorf("renamed to its own other name: %v %v", p.New, err)
	}
	typed := cardOf(t, v, d.nameOf("person-12"))
	if p, err = w.PlanRenameName(typed.Id, typed.Stamp, "New Name"); err != nil || len(p.New.Aliases) != 0 {
		t.Errorf("a typed name keeps its old one: %v %v", p.New, err)
	}
	if p, err = w.PlanRenameName(one.Id, one.Stamp, strings.ToUpper(one.Name)); err != nil || !slices.Equal(p.New.Aliases, one.Also) {
		t.Errorf("another spelling: %v %v", p.New, err)
	}
	if _, err = w.PlanRenameName(one.Id, one.Stamp, two.Name); conflict(err).Taken == nil {
		t.Error("a taken name isn't refused")
	}
	if _, err = w.PlanRenameName(one.Id, two.Stamp, "New Name"); conflict(err).Name != one.Name {
		t.Error("a name changed elsewhere isn't refused")
	}

	// Hidden, shown again.
	if p, err = w.PlanHideName(one.Id, one.Stamp, true); err != nil || p.New.Visibility != "hidden" || p.Message != one.Name+" hidden" || !p.New.FromMaster {
		t.Errorf("hidden: %v %v", p, err)
	}
	h := v.Hidden[0]
	if p, err = w.PlanHideName(h.Id, h.Stamp, false); err != nil || p.New.Visibility != "met" || p.Message != h.Name+" is back" {
		t.Errorf("shown again: %v %v", p, err)
	}
	if _, err = w.PlanRenameName(h.Id, h.Stamp, "New Name"); conflict(err).Name != h.Name {
		t.Error("a hidden name can be renamed")
	}
}

// TestHidingANameMetByHandKeepsItInHisList: met by typing it, before its own
// volume; hidden, it is still one he knows.
func TestHidingANameMetByHandKeepsItInHisList(t *testing.T) {
	d := MadeUp()
	d.Entities = append(d.Entities, Entity{ID: "early", Kind: "character", Name: "Made-up Early", FirstVolume: 9, Visibility: "met", FromMasterList: true})
	w := Build(d, testNow)
	c := cardOf(t, w.Characters(), "Made-up Early")
	p, err := w.PlanHideName("early", c.Stamp, true)
	if err != nil || p.New.FromMaster {
		t.Fatalf("%v %v", p, err)
	}
	last := &d.Entities[len(d.Entities)-1]
	last.Visibility, last.FromMasterList = p.New.Visibility, p.New.FromMaster
	if !slices.ContainsFunc(Build(d, testNow).Characters().Hidden, func(h api.NameHidden) bool { return h.Id == "early" }) {
		t.Error("it is gone from Hidden by you")
	}
}

func TestOtherNames(t *testing.T) {
	have := []string{"Alder, the Second", "Old Alder"}
	for _, c := range []struct {
		typed string
		want  []string
	}{
		{"", []string{}},
		{" , ,", []string{}},
		{"One,  Two   Words , one", []string{"One", "Two Words"}},
		{"Alder, One", []string{"One"}},
		{"Alder, the Second, Old Alder", []string{"Alder, the Second", "Old Alder"}},
		{"One, alder,the second", []string{"One", "Alder, the Second"}},
	} {
		got, err := otherNames(c.typed, "Alder", have)
		if err != nil || !slices.Equal(got, c.want) {
			t.Errorf("%q is %q (%v), want %q", c.typed, got, err, c.want)
		}
	}
	if _, err := otherNames(strings.Repeat("a,", 10)+strings.Join(strings.Split("bcdefghijklmnopqrstuvwxyz0123456789", ""), ","), "Alder", nil); err == nil {
		t.Error("too many other names are taken")
	}
}

// TestNameMerge: the picture says what the save then does, and a story of both
// counts once.
func TestNameMerge(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	v := w.Characters()
	in := func(c api.NameCard) map[string]bool {
		out := map[string]bool{}
		if c.Opened != nil {
			for _, e := range c.Opened.Stories {
				out[v.Stories[e.Story].Id] = true
			}
		}
		return out
	}
	for _, a := range v.Names {
		for _, b := range v.Names {
			if a.Id == b.Id {
				continue
			}
			m, err := w.NameMerge(a.Id, b.Id)
			if err != nil {
				t.Fatal(err)
			}
			works := in(a)
			for id := range in(b) {
				works[id] = true
			}
			if m.Name != b.Name || m.Words != storiesText(len(works)) || m.Button != "Merge into "+b.Name ||
				m.From.Words != a.Words || m.Into.Words != b.Words {
				t.Errorf("%s into %s: %v", a.Name, b.Name, m)
			}
			p, err := w.PlanMergeName(a.Id, a.Stamp, b.Id, b.Stamp)
			if err != nil || p.ID != b.Id || p.Absorb != a.Id || !reflect.DeepEqual(p.New.Aliases, m.Also) || !slices.Contains(m.Also, a.Name) {
				t.Errorf("%s into %s: %v %v", a.Name, b.Name, p, err)
			}
		}
	}
	a, b := v.Names[0], v.Names[1]
	if _, err := w.PlanMergeName(a.Id, "old", b.Id, b.Stamp); err == nil {
		t.Error("a merge from an old page is made")
	}
	if _, err := w.PlanMergeName(a.Id, a.Stamp, b.Id, "old"); err == nil {
		t.Error("a merge into an old page's name is made")
	}
	if earlier(0, 3) != 3 || earlier(5, 3) != 3 || earlier(0, 0) != 0 {
		t.Error("the earlier volume")
	}
}
