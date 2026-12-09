// Package journey is the reading journey's maths (03, "The journey"): day
// numbers, item progress, daily stats and streaks, weeks, the timeline of
// arcs and blocks, read-around, and the reading position.
//
// It is pure: no database, network, files or clock. The journey's start
// date, "today in Sofia" (calendar.InSofia of the current moment) and every
// session come in as arguments, so a test gives the same answer on any day.
// Nothing is stored or cached; the API works it all out per request (D7).
package journey

import (
	"slices"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// Kind is what a session counts as. Gen 2 stores no kind: the API works it
// out from the work (a main volume or a side story) and the re-read flag.
type Kind string

const (
	// Mainline is a main volume read for the first time. Only it moves a
	// volume's progress.
	Mainline Kind = "Mainline"
	// SideContent is a side story read for the first time. Only it moves a
	// story's progress.
	SideContent Kind = "Side content"
	// ReRead is anything read again. It counts in the daily stats only.
	ReRead Kind = "Re-read"
	// Other is anything else read (a work of kind "other"). It counts in the
	// daily stats only.
	Other Kind = "Other"
)

// Session is one logged reading session: pages From to To of one work on
// one date.
type Session struct {
	Date calendar.Date
	Work string // the work's ID
	Kind Kind
	From int
	To   int
}

// Pages is the pages read in the session: to − from + 1 (03).
func (s Session) Pages() int { return s.To - s.From + 1 }

// PaceDecimals is how many decimals a pace (pages a day) shows with: 18.5,
// 9.0.
const PaceDecimals = 1

// DayNumber is the journey day of date: date − start + 1. The start date
// (1 Jul 2026) is day 1, 28 Nov 2026 is day 151 (03, "Day numbers"). A date
// before the start gives 0 or less.
func DayNumber(start, date calendar.Date) int {
	return date.DaysSince(start) + 1
}

// DateOf is the date of journey day n.
func DateOf(start calendar.Date, n int) calendar.Date {
	return start.AddDays(n - 1)
}

// Pace is pages ÷ days, unrounded; empty with 0 days (03). Show it with
// rounding.Fixed(pace, PaceDecimals).
func Pace(pages, days int) decimal.NullDecimal {
	if days <= 0 {
		return decimal.NullDecimal{}
	}
	return decimal.NullDecimal{
		Decimal: rounding.Div(decimal.NewFromInt(int64(pages)), decimal.NewFromInt(int64(days))),
		Valid:   true,
	}
}

// inLogOrder returns the sessions sorted by date, keeping the order they
// came in within a day. The API passes sessions in the order they were
// logged; that order breaks ties within a day (gen 1 used the session id).
func inLogOrder(sessions []Session) []Session {
	out := slices.Clone(sessions)
	slices.SortStableFunc(out, func(a, b Session) int { return a.Date.Compare(b.Date) })
	return out
}

// gaps lists the days between the first and last of days (sorted, distinct)
// that are not in days: the "days not read".
func gaps(days []int) []int {
	var out []int
	for i := 1; i < len(days); i++ {
		for d := days[i-1] + 1; d < days[i]; d++ {
			out = append(out, d)
		}
	}
	return out
}

// distinctSorted sorts days and drops repeats.
func distinctSorted(days []int) []int {
	out := slices.Clone(days)
	slices.Sort(out)
	return slices.Compact(out)
}
