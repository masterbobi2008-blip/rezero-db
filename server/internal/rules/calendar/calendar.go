// Package calendar holds the rules engine's plain dates (a day with no time
// and no time zone) and the one way to find the date in Sofia (D7). The
// journey, the queue and the chapter maths all count days with it.
//
// Day counts work on plain dates, never on times, so a summer-time change
// can never make a day 23 or 25 hours long (D15, "Dates in TypeScript" says
// the same for the web app).
package calendar

import (
	"fmt"
	"strconv"
	"time"

	// The time-zone data is built into the program (D7): a serverless
	// machine may have none, and a wrong zone gives the wrong journey day
	// around midnight.
	_ "time/tzdata"
)

// Zone is the time zone every journey date belongs to.
const Zone = "Europe/Sofia"

// sofia is loaded once at start-up. It can't fail with the data built in;
// if it ever did, the program must not start with a wrong zone.
var sofia = mustLoad(Zone)

func mustLoad(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic(fmt.Sprintf("calendar: time zone %s: %v", name, err))
	}
	return loc
}

// Date is a calendar day: 28 Nov 2026, with no time and no zone. The zero
// Date means "no date". Dates compare with == and work as map keys.
type Date struct {
	year  int
	month time.Month
	day   int
}

// New makes a date. Out-of-range values roll over as in the time package
// (32 Jan is 1 Feb).
func New(year int, month time.Month, day int) Date {
	return fromTime(time.Date(year, month, day, 0, 0, 0, 0, time.UTC))
}

func fromTime(t time.Time) Date {
	y, m, d := t.Date()
	return Date{y, m, d}
}

// InSofia is the date in Sofia at the moment t: 30 Nov 2026 22:30 UTC is
// already 1 Dec in Sofia. "Today" is always InSofia of the current moment,
// worked out by the caller: the rules engine never reads the clock.
func InSofia(t time.Time) Date {
	return fromTime(t.In(sofia))
}

// HourInSofia is the hour (0–23) in Sofia at the moment t: Home's greeting
// follows it (03, "Greeting"). Like InSofia, the caller passes the moment.
func HourInSofia(t time.Time) int {
	return t.In(sofia).Hour()
}

// ClockInSofia is the time in Sofia at the moment t, as the log page writes it
// ("21:38", phase 68).
func ClockInSofia(t time.Time) string { return t.In(sofia).Format("15:04") }

// Parse reads an ISO date ("2026-11-28"), as the API and the database write
// them.
func Parse(s string) (Date, error) {
	t, err := time.Parse(time.DateOnly, s)
	if err != nil {
		return Date{}, fmt.Errorf("calendar: %q is not a date like 2026-11-28", s)
	}
	return fromTime(t), nil
}

// MustParse is Parse for constants in code and tests; it panics on bad text.
func MustParse(s string) Date {
	d, err := Parse(s)
	if err != nil {
		panic(err)
	}
	return d
}

// IsZero reports whether d is the zero Date ("no date").
func (d Date) IsZero() bool { return d == Date{} }

// Year, Month and Day give the date's parts.
func (d Date) Year() int             { return d.year }
func (d Date) Month() time.Month     { return d.month }
func (d Date) Day() int              { return d.day }
func (d Date) Weekday() time.Weekday { return d.time().Weekday() }

func (d Date) time() time.Time { return time.Date(d.year, d.month, d.day, 0, 0, 0, 0, time.UTC) }

// AddDays moves n days forward (or back, for a negative n).
func (d Date) AddDays(n int) Date { return fromTime(d.time().AddDate(0, 0, n)) }

// DaysSince counts the days from o to d: 1 when d is the day after o, 0 on
// the same day, negative when d is earlier. Both are midnights in UTC, which
// has no summer time, so the division is exact.
func (d Date) DaysSince(o Date) int {
	return int((d.time().Unix() - o.time().Unix()) / secondsPerDay)
}

const secondsPerDay = 24 * 60 * 60

// Before, After and Compare order dates.
func (d Date) Before(o Date) bool { return d.Compare(o) < 0 }
func (d Date) After(o Date) bool  { return d.Compare(o) > 0 }

// Compare returns −1, 0 or +1 as d is before, the same as, or after o.
func (d Date) Compare(o Date) int {
	switch {
	case d.year != o.year:
		return sign(d.year - o.year)
	case d.month != o.month:
		return sign(int(d.month) - int(o.month))
	default:
		return sign(d.day - o.day)
	}
}

func sign(n int) int {
	switch {
	case n < 0:
		return -1
	case n > 0:
		return 1
	}
	return 0
}

// Monday is the Monday on or before d: weeks run Monday to Sunday (03,
// "Weeks").
func (d Date) Monday() Date {
	back := (int(d.Weekday()) + 6) % 7 // Monday 0 … Sunday 6
	return d.AddDays(-back)
}

// String writes the ISO form, "2026-11-28". Text shown to Bobi ("28 Nov
// 2026") is the web app's formatting module's job (D7, R2).
func (d Date) String() string {
	if d.IsZero() {
		return ""
	}
	return d.time().Format(time.DateOnly)
}

// months are the three-letter names the app writes ("Sep", never the
// browser's "Sept"): the web app's formatting module uses the same ones.
var months = [...]string{"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"}

// Display writes the date inside a sentence the server composes ("1 Jul
// 2026", phase 25): the few sentences of Log reading that hold a date. The
// web app's formatting module writes every other date the same way.
func (d Date) Display() string {
	if d.IsZero() {
		return ""
	}
	return strconv.Itoa(d.day) + " " + months[d.month-1] + " " + strconv.Itoa(d.year)
}

// Short writes the date without its year, as the Daily Log's diary does
// ("17 Dec", phase 28); the web app's formatShortDate writes the same.
func (d Date) Short() string {
	if d.IsZero() {
		return ""
	}
	return strconv.Itoa(d.day) + " " + months[d.month-1]
}

// MonthKey is the year and month as "2026-12": the Daily Log's month keys.
func (d Date) MonthKey() string {
	if d.IsZero() {
		return ""
	}
	return d.time().Format("2006-01")
}
