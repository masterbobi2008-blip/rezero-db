package views

import (
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
)

// What opens on the Journey page (phase 50), on journeys written out by hand.

func dayOf(t *testing.T, v api.JourneyView, day int) api.JourneyDay {
	t.Helper()
	for _, a := range v.Arcs {
		for _, d := range a.Days {
			if d.Day == day {
				return d
			}
		}
	}
	t.Fatalf("no day %d", day)
	return api.JourneyDay{}
}

func blockOf(t *testing.T, v api.JourneyView, id string) api.JourneyBlock {
	t.Helper()
	for _, a := range v.Arcs {
		for _, b := range a.Blocks {
			if b.Id == id {
				return b
			}
		}
	}
	t.Fatalf("no block %s", id)
	return api.JourneyBlock{}
}

func itemLines(d api.JourneyDay) string {
	out := []string{}
	for _, i := range d.Items {
		out = append(out, i.Name+": "+i.Line)
	}
	return strings.Join(out, "\n")
}

// rebuilt is the world again, after its data was added to.
func rebuilt(w *World) *World {
	return Build(w.d, time.Date(w.today.Year(), w.today.Month(), w.today.Day(), 12, 0, 0, 0, time.UTC))
}

// withParts gives a made-up volume four parts: p. 1, 11, 41 and 91.
func withParts(w *World, work string) *World {
	m := Map{ID: "m-" + work}
	for i, p := range []Part{
		{Kind: "prologue", Start: 1}, {Kind: "chapter", Number: 1, Start: 11},
		{Kind: "chapter", Number: 2, Start: 41}, {Kind: "epilogue", Start: 91},
	} {
		p.ID, p.Position = work+strconv.Itoa(i), i
		m.Parts = append(m.Parts, p)
	}
	w.d.Maps[work] = m
	return rebuilt(w)
}

func TestADaysWindowSaysWhatWasRead(t *testing.T) {
	w := withParts(journeyOf(9,
		read{1, "v1", 1, 20, false}, read{1, "v1", 21, 40, false}, read{2, "v1", 41, 50, false}, read{2, "v1", 60, 60, false}, read{2, "s1", 1, 5, false},
		read{4, "v1", 61, 100, false}, read{5, "s1", 6, 30, false}, read{6, "v1", 1, 9, true}, read{7, "x", 3, 12, false}, read{8, "x", 13, 13, false}, read{8, "v1", 1, 1, true},
	), "v1")
	v := w.Journey()
	for _, c := range []struct {
		day               int
		said, meta, items string
	}{
		{1, "40 pages", "Wednesday, day 1, 40 pages", "Volume 1: p. 1–40, 40 pages, finished Prologue and Chapter 1"},
		{2, "16 pages", "Thursday, day 2, 16 pages", "Volume 1: p. 41–50, 60, 11 pages\nSample Story 1: 5 pages"},
		{3, "not read", "Friday, day 3", ""},
		{4, "40 pages", "Saturday, day 4, 40 pages", "Volume 1: p. 61–100, 40 pages, finished Volume 1"},
		{5, "25 pages", "Sunday, day 5, 25 pages", "Sample Story 1: 25 pages, finished the story"},
		// What counts nowhere on this page is still said.
		{6, "only a re-read", "Monday, day 6", "Volume 1: p. 1–9, 9 pages, read again"},
		{7, "only something else", "Tuesday, day 7", "A Made-up Magazine: 10 pages"},
		{8, "only a re-read and something else", "Wednesday, day 8", "A Made-up Magazine: 1 page\nVolume 1: p. 1, 1 page, read again"},
		{9, "not logged yet", "Thursday, day 9", ""},
	} {
		d := dayOf(t, v, c.day)
		if d.Said != c.said || d.Meta != c.meta || itemLines(d) != c.items {
			t.Errorf("day %d: %q, %q\n%s", c.day, d.Said, d.Meta, itemLines(d))
		}
		if (d.Nothing != nil) != (c.items == "") {
			t.Errorf("day %d: nothing is %v", c.day, d.Nothing)
		}
	}
	if d := dayOf(t, v, 3); *d.Nothing != "Not read on this day." || d.Title != "3 Jul 2026" || d.Short != "3 Jul" || d.Date.String() != "2026-07-03" {
		t.Errorf("%+v", d)
	}
	if d := dayOf(t, v, 9); *d.Nothing != "Nothing logged yet today." {
		t.Errorf("%q", *d.Nothing)
	}
}

func TestAnOpenedVolume(t *testing.T) {
	w := withParts(journeyOf(9, read{2, "v1", 1, 40, false}, read{3, "s1", 1, 5, false}, read{5, "v1", 41, 100, false}, read{5, "s1", 6, 9, false}), "v1")
	p := blockOf(t, w.Journey(), "volume-1").Panel
	facts := []string{}
	for _, f := range p.Facts {
		facts = append(facts, f.Label+" "+f.Value)
	}
	if p.Title != "Volume 1" || p.Dates != "2 Jul – 5 Jul 2026" || *p.Link != "Open Volume 1" ||
		!slices.Equal(facts, []string{"Days 4", "Read 2", "Not read 2", "Pages 100", "Pages a day 50.0"}) {
		t.Errorf("%q, %q, %v", p.Title, p.Dates, facts)
	}
	days := []string{}
	for _, d := range p.Days {
		finished := ""
		if d.Finished != nil {
			finished = *d.Finished
		}
		days = append(days, strings.Join([]string{d.Date, d.Pages, strconv.Itoa(d.Shade), finished, d.Label}, "|"))
	}
	if want := []string{
		"2 Jul|40|4|P 1|2 Jul: 40 pages, finished Prologue and Chapter 1", "3 Jul||0||3 Jul: not read",
		"4 Jul||0||4 Jul: not read", "5 Jul|60|4|2 E|5 Jul: 60 pages, finished Chapter 2 and Epilogue",
	}; !slices.Equal(days, want) {
		t.Errorf("days\n%s", strings.Join(days, "\n"))
	}
	if n := p.Numbers; n.Read != "Read, 2 days" || n.NotRead != "Not read, 2 days" || n.Whole.Read != "2, 5" || n.Whole.NotRead != "3–4" || n.Arc != "Arc 1" {
		t.Errorf("%+v", n)
	}
}

func TestAVolumeBeingReadSaysSo(t *testing.T) {
	v := journeyOf(12, read{1, "v1", 1, 100, false}, read{10, "v2", 1, 30, false}, read{12, "v2", 31, 50, false}).Journey()
	p := blockOf(t, v, "volume-2").Panel
	if p.Dates != "Since 10 Jul 2026, reading now" || p.Facts[0].Label != "Days so far" || p.Facts[3].Label != "Pages read" {
		t.Errorf("%q, %+v", p.Dates, p.Facts)
	}
	if last := p.Days[len(p.Days)-1]; last.Date != "today" || last.Label != "12 Jul: 20 pages" {
		t.Errorf("%+v", last)
	}
	// Its own arc's numbering starts at its first day.
	if n := p.Numbers; n.Whole.Read != "10, 12" || n.Own.Read != "1, 3" || n.Own.NotRead != "2" || n.Arc != "Arc 2" {
		t.Errorf("%+v", n)
	}
	// Volume 1 took one day: nothing is not read.
	if n := blockOf(t, v, "volume-1").Panel.Numbers; n.Whole.NotRead != "–" || n.NotRead != "Not read, 0 days" {
		t.Errorf("%+v", n)
	}
}

func TestOpenedSideStories(t *testing.T) {
	log := []read{
		{1, "v1", 1, 100, false}, {2, "s2", 1, 9, false}, {3, "s1", 1, 5, false}, {4, "s2", 10, 20, false},
		{5, "v2", 1, 100, false}, {6, "s1", 6, 12, false}, {8, "s1", 13, 14, false},
	}
	v := journeyOf(8, log...).Journey()
	stories := func(id string) (string, []string) {
		p := blockOf(t, v, id).Panel
		out := []string{}
		for _, s := range p.Stories {
			out = append(out, strings.Join([]string{s.Id, s.Name, s.Dates, s.Days, s.Pages}, "|"))
		}
		return p.Dates, out
	}
	dates, one := stories("after-1")
	if dates != "2 Jul – 4 Jul 2026, 3 days, 3 read" ||
		!slices.Equal(one, []string{"s2|Sample Story 2|2 Jul – 4 Jul|2 days read|20 pages", "s1|Sample Story 1|3 Jul|1 day read|5 pages"}) {
		t.Errorf("%q\n%s", dates, strings.Join(one, "\n"))
	}
	// Carried on after Volume 2: it stands here too, with its days here, and it is the one being read.
	dates, two := stories("after-2")
	if dates != "6 Jul – today, 3 days so far, 2 read" || !slices.Equal(two, []string{"s1|Sample Story 1|Reading now, since 6 Jul|2 days read|9 pages"}) {
		t.Errorf("%q\n%s", dates, strings.Join(two, "\n"))
	}
	b := blockOf(t, v, "after-2").Panel
	if len(b.Facts) != 0 || b.Link != nil || b.More != nil || len(b.Days) != 3 || b.Days[2].Date != "today" || b.Days[1].Pages != "" {
		t.Errorf("%+v", b)
	}
	if blockOf(t, v, "after-1").Panel.Stories[1].Reading || !b.Stories[0].Reading {
		t.Error("only the latest stretch can hold the story being read")
	}
}

func TestManySideStoriesFoldAfterEight(t *testing.T) {
	w := journeyOf(12, read{1, "v1", 1, 100, false})
	for n := 1; n <= 9; n++ {
		id := "more-" + strconv.Itoa(n)
		w.d.Works[id] = Work{ID: id, Kind: "side_story", Title: "Another Sample " + strconv.Itoa(n), Pages: 10}
		w.d.Stories = append(w.d.Stories, Story{Work: id, Status: "completed"})
		w.d.Sessions = append(w.d.Sessions, Session{ID: id, Work: id, Date: journey.DateOf(w.start, n+1), From: 1, To: 10})
	}
	p := blockOf(t, rebuilt(w).Journey(), "after-1").Panel
	if len(p.Stories) != 9 || p.More == nil || *p.More != "Show all 9 stories" {
		t.Errorf("%d stories, more %v", len(p.Stories), p.More)
	}
}

// Every day has its window, one after the other from day 1 to today.
func TestTheMadeUpJourneysWindows(t *testing.T) {
	v := Build(MadeUp(), testNow).Journey()
	next := 1
	for _, a := range v.Arcs {
		for _, d := range a.Days {
			if d.Day != next {
				t.Fatalf("day %d after day %d", d.Day, next-1)
			}
			next++
			if d.Title == "" || d.Said == "" || (len(d.Items) == 0) != (d.Nothing != nil) {
				t.Errorf("day %d: %+v", d.Day, d)
			}
		}
	}
	if whole(next-1) != v.Day {
		t.Errorf("the last day is %d, want %s", next-1, v.Day)
	}
}
