package fakedata

import (
	"reflect"
	"strconv"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
)

func TestGenerateIsTheSameEveryTime(t *testing.T) {
	if !reflect.DeepEqual(Generate(), Generate()) {
		t.Fatal("two calls made different data")
	}
}

// TestTheReadingPositionIsVolume6: Volumes 1–6 are logged to their last
// page, Volume 7 and later not at all.
func TestTheReadingPositionIsVolume6(t *testing.T) {
	d := Generate()
	furthest := map[int]int{}
	for _, s := range d.Sessions {
		if s.Volume > 0 {
			furthest[s.Volume] = max(furthest[s.Volume], s.To)
		}
		if s.To < s.From || s.From < 1 {
			t.Errorf("a session from page %d to %d", s.From, s.To)
		}
	}
	for n := 1; n <= 9; n++ {
		read := furthest[n] == d.VolumePages[n]
		if read != (n <= Position) {
			t.Errorf("Volume %d read to page %d of %d", n, furthest[n], d.VolumePages[n])
		}
	}
}

// world turns the made-up data into reveal's input, with made-up IDs.
func world(d Data) reveal.World {
	w := reveal.World{Position: Position}
	for n := 1; n <= 46; n++ {
		w.Volumes = append(w.Volumes, reveal.Volume{Number: n, Work: "v" + strconv.Itoa(n)})
	}
	for n := 1; n <= 10; n++ {
		w.Arcs = append(w.Arcs, reveal.Arc{Number: n, Name: d.ArcNames[n], FirstVolume: ArcFirstVolume[n]})
	}
	for i, b := range d.Books {
		w.Books = append(w.Books, reveal.Book{ID: "b" + strconv.Itoa(i), CameWith: b.CameWith})
	}
	for i, p := range d.People {
		e := reveal.Entity{ID: "p" + strconv.Itoa(i), Name: p.Name, Aliases: p.Aliases, FirstVolume: p.FirstVolume,
			Kind: reveal.Character, Visibility: reveal.Auto, FromMasterList: p.FromMasterList}
		switch p.Kind {
		case "location":
			e.Kind = reveal.Location
		case "camp":
			e.Kind = reveal.Camp
		}
		switch p.Visibility {
		case "met":
			e.Visibility = reveal.Met
		case "hidden":
			e.Visibility = reveal.Hidden
		}
		w.Entities = append(w.Entities, e)
	}
	for i, s := range d.Stories {
		rs := reveal.Story{Work: "s" + strconv.Itoa(i), Placement: s.Placement,
			Status: queue.Status(strings.ToUpper(s.Status[:1]) + s.Status[1:])}
		if s.Book >= 0 {
			rs.Book = "b" + strconv.Itoa(s.Book)
		}
		for _, l := range s.Cast {
			rs.Entities = append(rs.Entities, "p"+strconv.Itoa(l.Person))
		}
		if s.OwnCamp >= 0 {
			rs.Entities = append(rs.Entities, "p"+strconv.Itoa(s.OwnCamp))
		}
		w.Stories = append(w.Stories, rs)
	}
	// The queue's current item: the first one still counted (4a).
	for _, it := range d.Queue {
		if it.Volume > Position {
			w.NextInQueue = "v" + strconv.Itoa(it.Volume)
			break
		}
		if it.Volume == 0 {
			switch d.Stories[it.Story].Status {
			case "completed", "bypassed", "dropped":
			default:
				w.NextInQueue = "s" + strconv.Itoa(it.Story)
			}
			if w.NextInQueue != "" {
				break
			}
		}
	}
	return w
}

// TestTheCanariesAreExactlyTheHiddenValues: at the made-up position, reveal
// hides every value with a canary and shows every value without one, so the
// data tests both sides of the spoiler rules.
func TestTheCanariesAreExactlyTheHiddenValues(t *testing.T) {
	d := Generate()
	g := reveal.New(world(d))

	seen := map[string]bool{}
	for _, c := range d.Canaries() {
		if seen[c] {
			t.Errorf("canary used twice: %q", c)
		}
		seen[c] = true
	}
	if got, want := len(seen), 7+1+10+2+5+3+8+1+13; got != want {
		t.Errorf("%d canaries, want %d (7 arc names, a period name, 10 names, 2 aliases, 16 chapter titles, a prepared book, 13 in the library)", got, want)
	}
	kinds := map[string]bool{}
	for _, p := range d.People {
		if p.Hidden {
			kinds[p.Kind+" "+p.Visibility] = true
		}
	}
	for _, k := range []string{"character auto", "location auto", "camp auto", "character hidden"} {
		if !kinds[k] {
			t.Errorf("no hidden %s in the made-up data (phase 10: every hidden kind is there)", k)
		}
	}

	for i, p := range d.People {
		id := "p" + strconv.Itoa(i)
		marked := strings.Contains(p.Name, Canary)
		if marked != p.Hidden {
			t.Errorf("%q: hidden %v but canary %v", p.Name, p.Hidden, marked)
		}
		// A name he hid himself isn't listed either, and only that kind may
		// show under "Hidden by you" (phase 54).
		byHand := p.Visibility == "hidden" && !p.Hidden
		if g.Listed(id) == (p.Hidden || byHand) {
			t.Errorf("%q: listed %v, hidden %v", p.Name, g.Listed(id), p.Hidden)
		}
		if g.HiddenByHim(id) != byHand {
			t.Errorf("%q: hidden by him %v, want %v", p.Name, g.HiddenByHim(id), byHand)
		}
		for _, a := range p.Aliases {
			if strings.Contains(a, Canary) != p.Hidden {
				t.Errorf("alias %q of %q", a, p.Name)
			}
			if _, ok := g.Lookup(a); ok == p.Hidden {
				t.Errorf("alias %q found: %v", a, ok)
			}
		}
	}
	for n := 1; n <= 10; n++ {
		shown := g.ArcName(n)
		if strings.Contains(shown, Canary) {
			t.Errorf("Arc %d shows %q", n, shown)
		}
		if !strings.Contains(d.ArcNames[n], Canary) && shown != d.ArcNames[n] {
			t.Errorf("Arc %d shows %q, want its made-up name", n, shown)
		}
	}
	for key, name := range d.PeriodNames {
		// Every seeded period the made-up data names lies past the
		// position: its name stays hidden.
		shown := g.PeriodName(reveal.Period{Name: name, Kind: reveal.Interlude, SortKey: decimal.RequireFromString(key)})
		if strings.Contains(shown, Canary) {
			t.Errorf("period %s shows %q", key, shown)
		}
	}
	for _, m := range d.Maps {
		if m.Name != "" {
			// A collection's titles never show. The book that is a story of his has
			// that story's: they show once it has them, and story 8 is read.
			for i, p := range m.Parts {
				if its := m.Key == ParkedKey+"story"; its && p.Title != PreparedTitles()[i] || !its && !strings.Contains(p.Title, Canary) {
					t.Errorf("the prepared book %s has the title %q", m.Key, p.Title)
				}
			}
			continue
		}
		work := "v" + strconv.Itoa(m.Volume)
		if m.Volume == 0 {
			work = "s" + strconv.Itoa(m.Story)
		}
		marked := strings.Contains(m.Parts[0].Title, Canary)
		if g.Titles(work) == marked {
			t.Errorf("map %s: titles shown %v, canaries %v", m.Key, g.Titles(work), marked)
		}
	}
	for _, l := range d.Library {
		if strings.Contains(l.Title, Canary) == g.ArcDone(l.Arc) {
			t.Errorf("library story %d: shown %v", l.Number, g.ArcDone(l.Arc))
		}
		for i, c := range l.Chapters {
			if strings.Contains(c.Title, Canary) == g.ArcDone(c.Arc) {
				t.Errorf("library story %d, chapter %d: shown %v", l.Number, i+1, g.ArcDone(c.Arc))
			}
		}
		for _, p := range l.PDFs {
			if p.Drive != "" && strings.Contains(p.Drive, Canary) == g.ArcDone(p.Arc) {
				t.Errorf("library story %d, the PDF of arc %d: shown %v", l.Number, p.Arc, g.ArcDone(p.Arc))
			}
		}
	}
	for _, s := range d.Stories {
		if strings.Contains(s.Title, Canary) {
			t.Errorf("a story's title has a canary: titles are always shown")
		}
	}
}

// TestEverybodyIsInAStory: the generator knows its own people by the made-up
// stories they are in, so one in no story would count as real data, and fill
// and reset would refuse (CountRealRows).
func TestEverybodyIsInAStory(t *testing.T) {
	d := Generate()
	in := map[int]bool{}
	for _, s := range d.Stories {
		for _, l := range s.Cast {
			in[l.Person] = true
		}
	}
	for i, p := range d.People {
		if p.Kind != "camp" && !in[i] {
			t.Errorf("person %d (%s) is in no story", i, p.Kind)
		}
	}
}
