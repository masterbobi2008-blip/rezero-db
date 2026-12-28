package views

import (
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
)

// The Journey page's states (phase 49) on a journey written out by hand: the
// arcs start with Volumes 1, 2, 4 and 10, and every volume has 100 pages.

// read is one session: day, work ("v3", "s1", "x" for something else), pages.
type read struct {
	day      int
	work     string
	from, to int
	again    bool
}

func journeyOf(today int, sessions ...read) *World {
	start := calendar.MustParse("2026-07-01")
	d := &Data{
		Settings: Settings{JourneyStart: start, StatsFromDay: 1, EnglishVolumes: 30},
		Works:    map[string]Work{"x": {ID: "x", Kind: "other", Title: "A Made-up Magazine"}},
		Books:    map[string]Book{}, Maps: map[string]Map{},
	}
	for n := 1; n <= 30; n++ {
		arc := 1
		for i, first := range []int{1, 2, 4, 10, 16, 21, 26} {
			if n >= first {
				arc = i + 1
			}
		}
		d.Volumes = append(d.Volumes, Volume{Number: n, Arc: arc, Work: "v" + strconv.Itoa(n), Pages: 100})
	}
	for n := 1; n <= 3; n++ {
		id := "s" + strconv.Itoa(n)
		d.Works[id] = Work{ID: id, Kind: "side_story", Title: "Sample Story " + strconv.Itoa(n), Pages: 30}
		d.Stories = append(d.Stories, Story{Work: id, Status: "reading"})
	}
	for i, s := range sessions {
		d.Sessions = append(d.Sessions, Session{
			ID: strconv.Itoa(i), Work: s.work, Date: journey.DateOf(start, s.day), From: s.from, To: s.to, Reread: s.again,
		})
	}
	noon := journey.DateOf(start, today)
	return Build(d, time.Date(noon.Year(), noon.Month(), noon.Day(), 12, 0, 0, 0, time.UTC))
}

func kinds(arc api.JourneyArc) string {
	letters := map[api.JourneyDayKind]string{
		api.JourneyDayKindVolume: "V", api.JourneyDayKindSide: "s", api.JourneyDayKindBoth: "B",
		api.JourneyDayKindNone: ".", api.JourneyDayKindToday: "o", api.JourneyDayKindCut: "/",
	}
	out := ""
	for _, d := range arc.Days {
		out += letters[d.Kind]
	}
	return out
}

func TestTheJourneyStartsWithARing(t *testing.T) {
	v := journeyOf(1).Journey()
	if v.Day != "1" || v.Title != "Day 1 of your journey" || v.Line != "It starts today, 1 Jul 2026" || v.ShortLine != v.Line {
		t.Errorf("%q, %q, %q, %q", v.Day, v.Title, v.Line, v.ShortLine)
	}
	if v.Started || !v.Waiting || v.Low || len(v.Rows) != 0 || len(v.Arcs) != 1 {
		t.Fatalf("%+v", v)
	}
	if arc := v.Arcs[0]; kinds(arc) != "o" || arc.End.String() != "0" || len(arc.Blocks) != 0 || arc.Words != nil {
		t.Errorf("%+v", arc)
	}
	if v.Next == nil || v.Next.Number != 1 || v.Next.Name != "Volume 1" || v.Next.Words != "is next" {
		t.Errorf("next %+v", v.Next)
	}
}

func TestTheJourneyInOneLinePerArc(t *testing.T) {
	v := journeyOf(12,
		read{1, "v1", 1, 9, false}, read{2, "v1", 10, 60, false}, read{4, "v1", 61, 100, false}, read{4, "s1", 1, 5, false}, read{5, "s1", 6, 20, false},
		read{7, "v2", 1, 100, false}, read{9, "v3", 1, 50, false}, read{10, "x", 1, 90, false}, read{11, "v1", 1, 40, true},
	).Journey()
	if len(v.Arcs) != 2 || v.Low {
		t.Fatalf("%d arcs, low %v", len(v.Arcs), v.Low)
	}
	one, two := v.Arcs[0], v.Arcs[1]
	// A re-read and something else draw nothing: gen 1 counts neither here.
	if kinds(one) != "VV.Bs." || kinds(two) != "V.V..o" {
		t.Errorf("%s and %s", kinds(one), kinds(two))
	}
	if one.Current || !two.Current || one.Words == nil || *one.Words != "6 days" || one.Label != "Arc 1, 6 days" {
		t.Errorf("%+v", one)
	}
	// Volume 3 is being read, so nothing is next and the line says its length.
	if v.Next != nil || two.Words == nil || *two.Words != "6 days so far" {
		t.Errorf("next %+v, words %v", v.Next, two.Words)
	}
	var shades []int
	for _, d := range one.Days {
		shades = append(shades, d.Shade)
	}
	if !slices.Equal(shades, []int{1, 4, 0, 4, 2, 0}) {
		t.Errorf("shades %v", shades)
	}
	// A day is a sixtieth of the width while the journey is young.
	if v.DayWidth.String() != "1.6667" || one.Days[3].At.String() != "5" || one.End.String() != "10" || two.End.String() != "8.3333" {
		t.Errorf("width %s, day 4 at %s, ends %s and %s", v.DayWidth, one.Days[3].At, one.End, two.End)
	}
	ids := []string{}
	for _, a := range v.Arcs {
		for _, b := range a.Blocks {
			ids = append(ids, b.Id+" "+b.Label+" "+b.At.String()+" "+b.Width.String())
		}
	}
	want := []string{
		"volume-1 Volume 1, 3 reading days 0 6.6667", "after-1 Side stories after Volume 1, 2 reading days 5 3.3333",
		"volume-2 Volume 2, 1 reading day 0 1.6667", "volume-3 Volume 3, 1 reading day 3.3333 1.6667",
	}
	if !slices.Equal(ids, want) {
		t.Errorf("blocks\n%s", strings.Join(ids, "\n"))
	}
	// The booklet stands on the first day the volume doesn't share.
	if b := one.Blocks[1]; b.Booklet == nil || b.Booklet.String() != "6.6667" || b.Reading {
		t.Errorf("%+v", b)
	}
	if !two.Blocks[1].Reading || two.Blocks[0].Reading {
		t.Error("only Volume 3 is being read")
	}
	p := one.Panel
	if p.Dates != "1 Jul – 6 Jul 2026" || p.Line != "6 days, 120 pages" {
		t.Errorf("%+v", p)
	}
	words := []string{}
	for _, piece := range p.Pieces {
		words = append(words, piece.Words)
	}
	if !slices.Equal(words, []string{"2 with a volume", "1 with side stories", "1 with both", "2 not read"}) {
		t.Errorf("pieces %v", words)
	}
	if two.Panel.Dates != "7 Jul – 12 Jul 2026, so far" || two.Panel.Line != "6 days, 150 pages" {
		t.Errorf("%+v", two.Panel)
	}
	rows := []string{}
	for _, r := range v.Rows {
		rows = append(rows, strings.Join([]string{r.Name, r.Dates, r.Days, r.Read, r.NotRead, r.Pages, r.PerDay}, " | "))
	}
	if want := []string{
		"Volume 1 | 1 Jul – 4 Jul | 4 | 3 | 1 | 100 | 33.3", "Side stories | 4 Jul – 5 Jul | 2 | 2 | 0 | 20 | 10.0",
		"Arc 1 | 1 Jul – 6 Jul | 6 | 4 | 2 | 120 | 30.0", "Volume 2 | 7 Jul | 1 | 1 | 0 | 100 | 100.0",
		"Volume 3 | since 9 Jul | 1 | 1 | 0 | 50 | 50.0", "Arc 2 | since 7 Jul | 6 | 2 | 4 | 150 | 75.0",
	}; !slices.Equal(rows, want) {
		t.Errorf("rows\n%s", strings.Join(rows, "\n"))
	}
}

func TestTheJourneyCutsALongBreak(t *testing.T) {
	v := journeyOf(40, read{1, "v1", 1, 100, false}, read{21, "s1", 1, 5, false}, read{22, "s1", 6, 9, false}).Journey()
	arc := v.Arcs[0]
	if len(arc.Breaks) != 2 {
		t.Fatalf("breaks %+v", arc.Breaks)
	}
	if b := arc.Breaks[0]; b.Words != "19 days" || b.Short != "19" || b.Now || b.Day != 2 {
		t.Errorf("%+v", b)
	}
	// Today isn't logged, and the break he is in reaches it.
	if b := arc.Breaks[1]; b.Words != "18 days" || !b.Now || b.Day != 23 || !v.Waiting {
		t.Errorf("%+v, waiting %v", b, v.Waiting)
	}
	// 1 + 7 + 2 + 7 days' room; the arc's words still count the real days.
	if arc.End.String() != "28.3333" || arc.Label != "Arc 1, 40 days so far" {
		t.Errorf("ends at %s, %q", arc.End, arc.Label)
	}
	if n := strings.Count(kinds(arc), "/"); n != 37 {
		t.Errorf("%d days inside breaks, want 37", n)
	}
}

func TestTheJourneyLeavesOutWhatBelongsToNoBlock(t *testing.T) {
	// A side story before any volume was begun: no block, a flat day.
	v := journeyOf(3, read{1, "s1", 1, 5, false}, read{2, "v1", 1, 20, false}).Journey()
	if got := kinds(v.Arcs[0]); got != ".Vo" || len(v.Arcs[0].Blocks) != 1 || v.Arcs[0].Panel.Line != "3 days, 20 pages" {
		t.Errorf("%s, %+v", got, v.Arcs[0])
	}
	// A re-read today: today is logged, and still nothing is drawn on it.
	v = journeyOf(3, read{2, "v1", 1, 20, false}, read{3, "v1", 1, 9, true}).Journey()
	if got := kinds(v.Arcs[0]); got != ".V." || v.Waiting {
		t.Errorf("%s, waiting %v", got, v.Waiting)
	}
}

func TestTheJourneyAcrossTwoYearsSaysTheYear(t *testing.T) {
	v := journeyOf(190, read{180, "v1", 1, 60, false}, read{189, "v1", 61, 100, false}, read{190, "s1", 1, 4, false}).Journey()
	if v.Rows[0].Dates != "27 Dec 2026 – 5 Jan 2027" || v.Rows[1].Dates != "since 6 Jan 2027" {
		t.Errorf("%q, %q", v.Rows[0].Dates, v.Rows[1].Dates)
	}
}

func TestSevenArcsAreDrawnLower(t *testing.T) {
	var log []read
	for n := 1; n <= 26; n++ {
		log = append(log, read{n * 20, "v" + strconv.Itoa(n), 1, 100, false}, read{n*20 + 3, "s1", 1, 1, false})
	}
	v := journeyOf(600, log...).Journey()
	if len(v.Arcs) != 7 || !v.Low || v.Next == nil || v.Next.Number != 27 {
		t.Errorf("%d arcs, low %v, next %+v", len(v.Arcs), v.Low, v.Next)
	}
	for _, a := range v.Arcs {
		last := a.Days[len(a.Days)-1]
		if last.At.Value().GreaterThanOrEqual(v.DayWidth.Value().Neg().Add(v.DayWidth.Value()).Add(a.End.Value())) {
			t.Errorf("%s: its last day stands at %s, past its end %s", a.Id, last.At, a.End)
		}
	}
}

func TestTheMadeUpJourneysPicture(t *testing.T) {
	v := Build(MadeUp(), testNow).Journey()
	if len(v.Arcs) != 3 || v.Next == nil || v.Next.Number != 7 || !v.Started {
		t.Fatalf("%d arcs, next %+v", len(v.Arcs), v.Next)
	}
	lights := 0
	for _, a := range v.Arcs {
		for _, d := range a.Days {
			if d.Finished {
				lights++
				if d.Kind != api.JourneyDayKindVolume && d.Kind != api.JourneyDayKindBoth {
					t.Errorf("day %d is a light without a volume", d.Day)
				}
			}
		}
	}
	if lights == 0 {
		t.Error("no chapter was finished on any day")
	}
}
