package views

import (
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

// Home's lines (phase 29): every sentence the page shows is written here, so
// the page works nothing out. The world is the Daily Log's: Sofia's today is
// Friday 11 Dec 2026 (day 164), nothing logged today, 9 Dec and 10 Dec read.

func TestHomeWeekWords(t *testing.T) {
	wk := dailyWorld(t, nil).Home().Week
	if wk.Line != "No pages since 10 Dec, 1 day ago" {
		t.Errorf("the week's line %q", wk.Line)
	}
	type row struct{ short, count, label string }
	want := []row{
		{"Mon", "–", "Monday: no pages"},
		{"Tue", "–", "Tuesday: no pages"},
		{"Wed", "5", "Wednesday: 5 pages"},
		{"Thu", "11", "Thursday: 11 pages"},
		{"Fri", "–", "Friday, today: no pages"},
		{"Sat", "", "Saturday: not yet"},
		{"Sun", "", "Sunday: not yet"},
	}
	if len(wk.Days) != len(want) {
		t.Fatalf("%d days, want 7", len(wk.Days))
	}
	for i, d := range wk.Days {
		if got := (row{d.Short, d.Count, d.Label}); got != want[i] {
			t.Errorf("day %d: %+v, want %+v", i, got, want[i])
		}
	}
}

func TestHomeWeekLineByDay(t *testing.T) {
	t.Run("pages today", func(t *testing.T) {
		w := dailyWorld(t, func(d *Data) {
			d.Sessions = append(d.Sessions, dl("2026-12-11", "k", "story-10", 26, 26))
		})
		wk := w.Home().Week
		if wk.Line != "1 page today" || wk.Days[4].Label != "Friday, today: 1 page" || wk.Days[4].Count != "1" {
			t.Errorf("%q, %+v", wk.Line, wk.Days[4])
		}
	})
	t.Run("nothing logged yet", func(t *testing.T) {
		w := dailyWorld(t, func(d *Data) { d.Sessions = nil })
		h := w.Home()
		if h.Week.Line != "No pages logged yet" {
			t.Errorf("%q", h.Week.Line)
		}
		// The story set to Reading by hand stands there (phase 78), and no volume.
		if r := h.Shelf.Reading; r == nil || r.Number != 0 || len(h.Shelf.Recent) != 0 || h.Shelf.Recent == nil {
			t.Errorf("shelf %+v: want an empty list, not null, and only the story being read", h.Shelf)
		}
	})
	t.Run("a last day in an earlier year shows its year", func(t *testing.T) {
		w := dailyWorld(t, func(d *Data) {
			d.Sessions = []Session{dl("2026-07-01", "a", "volume-1", 1, 5)}
		})
		// This year, so no year: 1 Jul.
		if got := w.Home().Week.Line; got != "No pages since 1 Jul, 163 days ago" {
			t.Errorf("%q", got)
		}
	})
}

func TestHomeShelf(t *testing.T) {
	h := Build(MadeUp(), testNow).Home()
	if h.Shelf.Line != "6 volumes finished · 9 side stories completed" {
		t.Errorf("shelf line %q", h.Shelf.Line)
	}
	if len(h.Shelf.Recent) != 6 || h.Shelf.Recent[0].Number != 1 || h.Shelf.Recent[5].Number != 6 {
		t.Fatalf("the finished volumes, oldest first: %+v", h.Shelf.Recent)
	}
	for _, s := range h.Shelf.Recent {
		if !strings.HasPrefix(s.Label, "Volume "+whole(s.Number)+", finished in ") || !strings.HasSuffix(s.Label, "day") && !strings.HasSuffix(s.Label, "days") {
			t.Errorf("label %q", s.Label)
		}
	}
	if len(h.Shelf.Volumes) != 6 {
		t.Errorf("volumes stays the full list: %d", len(h.Shelf.Volumes))
	}
}

// TestHomeShelfHoldsTenAtMost: with more finished, the newest ten.
func TestHomeShelfHoldsTenAtMost(t *testing.T) {
	d := MadeUp()
	for i := range d.Volumes {
		if v := &d.Volumes[i]; v.Number <= 12 {
			v.Pages = 200
			d.Sessions = append(d.Sessions, dl("2026-12-10", "z"+whole(v.Number), v.Work, v.FirstTextPage, 200))
		}
	}
	recent := Build(d, testNow).Home().Shelf.Recent
	if len(recent) != 10 || recent[0].Number != 3 || recent[9].Number != 12 {
		t.Errorf("%d spines: %+v", len(recent), recent)
	}
}

// TestHomeAStoryBeingRead: a side story stands on the shelf too (phase 78), and an
// EX volume says which one it is, also when its book came without a number, and
// has its real spine when there is a picture for that number.
func TestHomeAStoryBeingRead(t *testing.T) {
	for _, c := range []struct {
		name string
		book Book
		own  string // the story's own source type
		want string
		file string // the picture that stands there
	}{
		{"no EX volume", Book{Name: "Made-up Stories 3", SourceType: "type-Tanpenshuu", Number: 2}, "type-Tanpenshuu", "", ""},
		{"with a number", Book{Name: "A made-up book", SourceType: "type-EX volume", Number: 2}, "", "EX 2", "ex-two"},
		{"the number in its name", Book{Name: "Made-up EX Volume 1", SourceType: "type-EX volume"}, "", "EX 1", "ex-one"},
		{"a number without a picture", Book{Name: "EX 03", SourceType: "type-EX volume"}, "", "EX 3", ""},
		{"without a book", Book{}, "type-EX volume", "EX", ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			d := MadeUp()
			c.book.ID = "the-book"
			d.Books["the-book"] = c.book
			d.EXSpines = map[int]string{1: "ex-one", 2: "ex-two"}
			work := d.Works["story-10"]
			work.Book = "the-book"
			d.Works["story-10"] = work
			for i := range d.Stories {
				if s := &d.Stories[i]; s.Work == "story-10" {
					s.Status, s.SourceType = "reading", c.own
				} else if s.Status == "reading" {
					s.Status = "upcoming"
				}
			}
			r := Build(d, testNow).Home().Shelf.Reading
			if r == nil {
				t.Fatal("no story on the shelf")
			}
			got := ""
			if r.Text != nil {
				got = *r.Text
			}
			image := ""
			if c.file != "" {
				image = "/api/v1/media/files/" + c.file + "/thumb"
			}
			if got != c.want || r.Number != 0 || orEmpty(r.Image) != image || r.Label != work.Title+", reading now" {
				t.Errorf("%+v says %q, want %q", *r, got, c.want)
			}
		})
	}
}

func TestHomeAVolumeBeingRead(t *testing.T) {
	first := fakedata.FirstTextPage(7)
	d := MadeUp()
	d.Sessions = append(d.Sessions, dl("2026-12-10", "z", "volume-7", first, first+9))
	h := Build(d, testNow).Home()
	c := h.Current
	if c == nil || c.Kind != api.WorkKindVolume || c.Title != "Volume 7" {
		t.Fatalf("current %+v", c)
	}
	if c.KindLine != "Main volume" || !strings.HasPrefix(c.PagesLine, "10 of ") || !strings.HasSuffix(c.PagesLine, " pages") {
		t.Errorf("lines %q, %q", c.KindLine, c.PagesLine)
	}
	if !strings.HasPrefix(c.LengthLine, "Main volume · ") {
		t.Errorf("length %q", c.LengthLine)
	}
	if h.Shelf.Reading == nil || h.Shelf.Reading.Number != 7 || h.Shelf.Reading.Label != "Volume 7, reading now" {
		t.Errorf("the volume being read: %+v", h.Shelf.Reading)
	}
	// Six finished volumes still: the one being read is not on the list of finished ones.
	if len(h.Shelf.Volumes) != 6 {
		t.Errorf("%d finished", len(h.Shelf.Volumes))
	}
}

func TestHomeItemLines(t *testing.T) {
	w := dailyWorld(t, nil)
	h := w.Home()
	c := h.Current
	if c == nil || c.Kind != api.WorkKindStory {
		t.Fatalf("current %+v", c)
	}
	if c.PagesLine != "25 of 30 pages" || c.LengthLine != "Side story · 30 pages" || !strings.HasPrefix(c.KindLine, "Side story") {
		t.Errorf("lines %q, %q, %q", c.KindLine, c.PagesLine, c.LengthLine)
	}
	if c.ChapterLine == nil || *c.ChapterLine != "Chapter 3 of 3 · 5 pages to its end" {
		t.Errorf("chapter line %v", c.ChapterLine)
	}
	if n := h.UpNext; n == nil || n.KindLine == "" || n.PagesLine == "" || n.LengthLine == "" {
		t.Errorf("up next has no lines: %+v", n)
	}
	t.Run("a story placed after a volume says so", func(t *testing.T) {
		w := dailyWorld(t, func(d *Data) {
			for i := range d.Stories {
				if d.Stories[i].Work == "story-10" {
					d.Stories[i].Placement = 4
				}
			}
		})
		if got := w.Home().Current.KindLine; got != "Side story, after Volume 4" {
			t.Errorf("%q", got)
		}
	})
	t.Run("an unknown last page", func(t *testing.T) {
		w := dailyWorld(t, func(d *Data) {
			work := d.Works["story-10"]
			work.Pages = 0
			d.Works["story-10"] = work
		})
		c := w.Home().Current
		if c.Progress.TextPages != 0 || c.PagesLine != "25 pages read" || c.LengthLine != "Side story" {
			t.Errorf("%+v: %q, %q", c.Progress, c.PagesLine, c.LengthLine)
		}
	})
}
