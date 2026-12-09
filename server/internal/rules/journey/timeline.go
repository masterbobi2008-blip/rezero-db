package journey

import (
	"slices"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/shopspring/decimal"
)

// Volume is what the timeline, read-around and the reading position need to
// know about a main volume.
type Volume struct {
	Number        int
	Arc           int
	Work          string // the volume's work ID, as its sessions name it
	LastPage      int    // 0 when unknown
	FirstTextPage int    // 0 means 1
}

// AsWork is the volume as ItemProgress takes it: only Mainline sessions
// move it.
func (v Volume) AsWork() Work {
	return Work{ID: v.Work, Kind: Mainline, LastPage: v.LastPage, FirstTextPage: v.FirstTextPage}
}

// Block is one row of the timeline: "Volume N" or "Side content after
// Volume N". Day numbers are overall journey days.
type Block struct {
	Volume int
	Side   bool
	// Days are the days read, ascending. Empty for a volume of a started arc
	// that isn't read yet (drawn faint).
	Days []int
	// NotRead are the days without a session between the first and the last.
	NotRead []int
}

// Name is the block's label: "Volume 2", "Side content after Volume 2".
func (b Block) Name() string {
	n := "Volume " + strconv.Itoa(b.Volume)
	if b.Side {
		return "Side content after " + n
	}
	return n
}

// From is the first day read; 0 when the block is empty.
func (b Block) From() int { return first(b.Days) }

// To is the last day read; 0 when the block is empty.
func (b Block) To() int { return last(b.Days) }

// Active is the number of days read; Inactive the days not read between.
func (b Block) Active() int   { return len(b.Days) }
func (b Block) Inactive() int { return len(b.NotRead) }

// Arc is one started arc of the timeline.
type Arc struct {
	Number int
	// Start is the first session day of the arc's first volume (Arc 1
	// always starts on day 1). End is the day before the next arc starts;
	// the current arc ends today (or on its last session day, if later).
	Start, End int
	Blocks     []Block
	// Days are the days read in any of the arc's blocks, each counted once
	// (a day shared by two blocks counts in both blocks, but once here).
	Days []int
	// NotRead are the arc's days from Start to End without a session.
	NotRead []int
}

// Offset is the arc's start day − 1.
func (a Arc) Offset() int { return a.Start - 1 }

// OwnDay turns an overall day into the arc's own numbering: day − offset.
func (a Arc) OwnDay(day int) int { return day - a.Offset() }

// OwnDays turns a list of overall days into the arc's own numbering.
func (a Arc) OwnDays(days []int) []int {
	out := make([]int, len(days))
	for i, d := range days {
		out[i] = a.OwnDay(d)
	}
	return out
}

// Length is the number of days from Start to End.
func (a Arc) Length() int { return a.End - a.Start + 1 }

// Timeline builds the journey's arcs and blocks from the log (03, "The
// timeline"). Nothing is typed. Only Mainline and Side content sessions are
// placed:
//   - a volume's days are its Mainline session days, and it starts on the
//     first of them;
//   - a side-content day belongs to "Side content after Volume N", N being
//     the latest volume started on or before that day; before any volume
//     started it belongs to no block;
//   - every volume of a started arc gets its two blocks, even before it is
//     read.
//
// Arcs that haven't started are left out.
func Timeline(start, today calendar.Date, volumes []Volume, sessions []Session) []Arc {
	vols := slices.Clone(volumes)
	slices.SortFunc(vols, func(a, b Volume) int { return a.Number - b.Number })
	byWork := make(map[string]Volume, len(vols))
	for _, v := range vols {
		byWork[v.Work] = v
	}

	// Each volume's Mainline days, and the day it started.
	mainDays := make(map[int][]int)
	for _, s := range sessions {
		if v, ok := byWork[s.Work]; ok && s.Kind == Mainline {
			mainDays[v.Number] = append(mainDays[v.Number], DayNumber(start, s.Date))
		}
	}
	type started struct{ volume, day int }
	var starts []started
	for _, v := range vols {
		if days := mainDays[v.Number]; len(days) > 0 {
			mainDays[v.Number] = distinctSorted(days)
			starts = append(starts, started{v.Number, mainDays[v.Number][0]})
		}
	}
	// The latest volume started on or before a day: by start day, then by
	// number when two started on the same day.
	slices.SortFunc(starts, func(a, b started) int {
		if a.day != b.day {
			return a.day - b.day
		}
		return a.volume - b.volume
	})
	volumeOn := func(day int) (int, bool) {
		n, ok := 0, false
		for _, s := range starts {
			if s.day > day {
				break
			}
			n, ok = s.volume, true
		}
		return n, ok
	}
	sideDays := make(map[int][]int)
	lastDay := 0
	for _, s := range sessions {
		day := DayNumber(start, s.Date)
		switch s.Kind {
		case Mainline:
			if _, ok := byWork[s.Work]; ok {
				lastDay = max(lastDay, day)
			}
		case SideContent:
			if n, ok := volumeOn(day); ok {
				sideDays[n] = append(sideDays[n], day)
				lastDay = max(lastDay, day)
			}
		}
	}

	// Arcs in number order, each with its volumes.
	arcVolumes := make(map[int][]Volume)
	var arcNumbers []int
	for _, v := range vols {
		if _, seen := arcVolumes[v.Arc]; !seen {
			arcNumbers = append(arcNumbers, v.Arc)
		}
		arcVolumes[v.Arc] = append(arcVolumes[v.Arc], v)
	}
	slices.Sort(arcNumbers)

	var arcs []Arc
	for _, n := range arcNumbers {
		firstVolume := arcVolumes[n][0]
		days := mainDays[firstVolume.Number]
		a := Arc{Number: n}
		switch {
		case len(arcs) == 0 && n == arcNumbers[0]:
			a.Start = 1 // Arc 1 always starts on day 1
		case len(days) > 0:
			a.Start = days[0]
		default:
			continue
		}
		if len(arcs) > 0 && a.Start <= arcs[len(arcs)-1].Start {
			continue // read out of order: the earlier arc keeps its days
		}
		for _, v := range arcVolumes[n] {
			for _, b := range []Block{
				{Volume: v.Number, Days: mainDays[v.Number]},
				{Volume: v.Number, Side: true, Days: distinctSorted(sideDays[v.Number])},
			} {
				b.NotRead = gaps(b.Days)
				a.Blocks = append(a.Blocks, b)
				a.Days = append(a.Days, b.Days...)
			}
		}
		a.Days = distinctSorted(a.Days)
		arcs = append(arcs, a)
	}

	for i := range arcs {
		if i+1 < len(arcs) {
			arcs[i].End = arcs[i+1].Start - 1
		} else {
			arcs[i].End = max(DayNumber(start, today), lastDay, arcs[i].Start)
		}
		read := make(map[int]bool, len(arcs[i].Days))
		for _, d := range arcs[i].Days {
			read[d] = true
		}
		for d := arcs[i].Start; d <= arcs[i].End; d++ {
			if !read[d] {
				arcs[i].NotRead = append(arcs[i].NotRead, d)
			}
		}
	}
	return arcs
}

// Dashes for Ranges: an en dash on screen, a hyphen in the sheet's typed
// column (03).
const (
	ScreenDash = "–"
	SheetDash  = "-"
)

// Ranges writes a day list as ranges: "7, 9–10, 16" (03,
// DayRangeFormatter). days must be sorted and distinct; empty gives "".
func Ranges(days []int, dash string) string {
	var parts []string
	for i := 0; i < len(days); {
		j := i
		for j+1 < len(days) && days[j+1] == days[j]+1 {
			j++
		}
		if i == j {
			parts = append(parts, strconv.Itoa(days[i]))
		} else {
			parts = append(parts, strconv.Itoa(days[i])+dash+strconv.Itoa(days[j]))
		}
		i = j + 1
	}
	return strings.Join(parts, ", ")
}

// ArcTotals is an arc's totals row on Journey → Volumes (03, "Arc totals").
type ArcTotals struct {
	Arc         int
	Pages       int  // the sum of the volumes' known page counts
	PagesKnown  bool // every volume's page count is known
	PagesRead   int  // the volumes' pages read, from the log
	DaysRead    int  // the sum of each volume's days taken
	PagesPerDay decimal.NullDecimal
	Finished    bool  // every volume's last page is logged
	Volumes     []int // the arc's volume numbers
}

// Totals works out every arc's totals row, in arc order.
func Totals(start calendar.Date, volumes []Volume, sessions []Session) []ArcTotals {
	vols := slices.Clone(volumes)
	slices.SortFunc(vols, func(a, b Volume) int { return a.Number - b.Number })
	var out []ArcTotals
	index := make(map[int]int)
	for _, v := range vols {
		i, ok := index[v.Arc]
		if !ok {
			i = len(out)
			index[v.Arc] = i
			out = append(out, ArcTotals{Arc: v.Arc, PagesKnown: true, Finished: true})
		}
		t := &out[i]
		p := ItemProgress(start, v.AsWork(), sessions)
		t.Volumes = append(t.Volumes, v.Number)
		if v.LastPage > 0 {
			t.Pages += v.LastPage
		} else {
			t.PagesKnown = false
		}
		t.PagesRead += p.PagesRead
		t.DaysRead += p.DaysTaken
		t.Finished = t.Finished && p.LastPageLogged
	}
	slices.SortFunc(out, func(a, b ArcTotals) int { return a.Arc - b.Arc })
	for i := range out {
		out[i].PagesPerDay = Pace(out[i].PagesRead, out[i].DaysRead)
	}
	return out
}

func first(days []int) int {
	if len(days) == 0 {
		return 0
	}
	return days[0]
}

func last(days []int) int {
	if len(days) == 0 {
		return 0
	}
	return days[len(days)-1]
}
