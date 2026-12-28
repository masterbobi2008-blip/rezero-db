package journey

import (
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// The picture on the Journey page (phase 49, docs/design/journey-picks.md):
// one line per arc, a day one unit wide. The numbers are the timeline's; only
// where a day stands is worked out here.

const (
	// BreakDays is how many days in a row without reading make a break, and
	// the room any break takes, however long it is.
	BreakDays = 7
	// ScaleDays is the least a line's width stands for: a young journey
	// doesn't stretch.
	ScaleDays = 60
)

// Break is a run of days not read that is drawn cut short.
type Break struct {
	From, To int
	// At is where it starts on the line; it takes BreakDays units.
	At int
	// Now is a break that still goes on today.
	Now bool
}

// Days is how long the break is.
func (b Break) Days() int { return b.To - b.From + 1 }

// LineDay is one day of an arc's line.
type LineDay struct {
	Day int
	// At is where the day starts on the line, in units.
	At decimal.Decimal
	// Cut is a day inside a break: it isn't drawn by itself.
	Cut bool
}

// Line is an arc as it is drawn.
type Line struct {
	Days   []LineDay // Start to End
	Breaks []Break
	// Length is the room the whole line takes; End is where its last drawn
	// day ends. They differ by today while nothing is logged on it.
	Length, End int
}

// Line places an arc's days. waiting says that today has nothing logged: today
// then is no day to draw, and doesn't make a break of the days before it.
func (a Arc) Line(today int, waiting bool) Line {
	waiting = waiting && a.End == today
	read := make(map[int]bool, len(a.Days))
	for _, d := range a.Days {
		read[d] = true
	}
	var out Line
	for day := a.Start; day <= a.End; day++ {
		to := day
		for to <= a.End && !read[to] {
			to++
		}
		to-- // the last day not read from here on
		rest := to - day + 1
		full := rest
		if waiting && to == today {
			full--
		}
		if full < BreakDays {
			out.Days = append(out.Days, LineDay{Day: day, At: decimal.NewFromInt(int64(out.Length))})
			out.Length++
			continue
		}
		out.Breaks = append(out.Breaks, Break{From: day, To: to, At: out.Length, Now: to >= today})
		for i := range rest {
			step := rounding.Div(decimal.NewFromInt(int64(i*BreakDays)), decimal.NewFromInt(int64(rest)))
			out.Days = append(out.Days, LineDay{Day: day + i, At: decimal.NewFromInt(int64(out.Length)).Add(step), Cut: true})
		}
		out.Length += BreakDays
		day = to
	}
	out.End = out.Length
	if n := len(out.Days); waiting && n > 0 && !out.Days[n-1].Cut {
		out.End--
	}
	return out
}

// Scale is what the picture's full width stands for: the longest line, and
// never less than ScaleDays.
func Scale(lines []Line) int {
	scale := ScaleDays
	for _, l := range lines {
		scale = max(scale, l.Length)
	}
	return scale
}
