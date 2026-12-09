package journey

import (
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/shopspring/decimal"
)

// Day is one counted day of the daily stats.
type Day struct {
	Date   calendar.Date
	Number int // the journey day
	Pages  int
	Streak int // grows on a reading day, 0 on a rest day
}

// Stats are the daily stats (03, "Daily stats"). Every kind of session
// counts here: pages are pages.
type Stats struct {
	// Days has one entry per day from the "stats from" day to today.
	Days                  []Day
	DaysCounted           int
	ReadingDays, RestDays int
	CurrentStreak         int // today's; yesterday's while nothing is logged today
	LongestStreak         int
	TotalPages            int                 // every session, not only the counted days
	PagesPerReadingDay    decimal.NullDecimal // pages on reading days ÷ reading days
	BestDay               Day                 // the counted day with most pages, the earliest on a tie; Pages 0 when none
	Last7DaysPace         decimal.Decimal     // pages of today and the 6 days before ÷ 7 (always 7)
	PagesToday            int
	LastReadingDate       calendar.Date // the latest day up to today with pages; zero when none
	DaysSinceLastReading  int           // today − LastReadingDate ("12 days ago")
}

// DailyStats works out the daily stats on today. statsFrom is the settings'
// "stats from day" (a journey day, normally 1).
func DailyStats(start calendar.Date, statsFrom int, today calendar.Date, sessions []Session) Stats {
	statsFrom = max(statsFrom, 1)
	pages := make(map[calendar.Date]int)
	var st Stats
	for _, s := range sessions {
		pages[s.Date] += s.Pages()
		st.TotalPages += s.Pages()
	}

	readingPages := 0
	todayNumber := DayNumber(start, today)
	for n := statsFrom; n <= todayNumber; n++ {
		date := DateOf(start, n)
		d := Day{Date: date, Number: n, Pages: pages[date]}
		if d.Pages > 0 {
			st.ReadingDays++
			readingPages += d.Pages
			d.Streak = 1
			if len(st.Days) > 0 {
				d.Streak += st.Days[len(st.Days)-1].Streak
			}
			if d.Pages > st.BestDay.Pages {
				st.BestDay = d
			}
		} else {
			st.RestDays++
		}
		st.LongestStreak = max(st.LongestStreak, d.Streak)
		st.Days = append(st.Days, d)
	}
	st.DaysCounted = len(st.Days)
	st.PagesPerReadingDay = Pace(readingPages, st.ReadingDays)

	// Today doesn't break the streak until it's over.
	if n := len(st.Days); n > 0 {
		last := st.Days[n-1]
		switch {
		case last.Pages > 0:
			st.CurrentStreak = last.Streak
		case n > 1:
			st.CurrentStreak = st.Days[n-2].Streak
		}
	}

	last7 := 0
	for i := 0; i < 7; i++ {
		last7 += pages[today.AddDays(-i)]
	}
	st.Last7DaysPace = Pace(last7, 7).Decimal
	st.PagesToday = pages[today]

	for date := range pages {
		if !date.After(today) && pages[date] > 0 && date.After(st.LastReadingDate) {
			st.LastReadingDate = date
		}
	}
	if !st.LastReadingDate.IsZero() {
		st.DaysSinceLastReading = today.DaysSince(st.LastReadingDate)
	}
	return st
}

// Shade is the heatmap's step for a day's pages (03): 0 a rest day, then
// 1–9, 10–19, 20–34 and 35+ pages as steps 1 to 4.
func Shade(pages int) int {
	switch {
	case pages <= 0:
		return 0
	case pages < 10:
		return 1
	case pages < 20:
		return 2
	case pages < 35:
		return 3
	default:
		return 4
	}
}

// Week is one Monday-to-Sunday week of the daily stats.
type Week struct {
	Monday      calendar.Date
	Pages       int
	CountedDays int
	// Partial is a week with fewer than 7 counted days (the first, the
	// current): drawn lighter.
	Partial bool
}

// Weeks lists every week from the first counted day's week to today's, with
// no gaps: a week with nothing read has 0 pages (03, "Weeks").
func Weeks(st Stats) []Week {
	if len(st.Days) == 0 {
		return nil
	}
	var out []Week
	for _, d := range st.Days {
		m := d.Date.Monday()
		if len(out) == 0 || out[len(out)-1].Monday != m {
			out = append(out, Week{Monday: m})
		}
		w := &out[len(out)-1]
		w.Pages += d.Pages
		w.CountedDays++
	}
	for i := range out {
		out[i].Partial = out[i].CountedDays < 7
	}
	return out
}

// StripDay is one day of Home's week strip.
type StripDay struct {
	Date   calendar.Date
	Pages  int
	Future bool // after today: shown empty
}

// WeekStrip is Home's week strip: Monday to Sunday of today's week, future
// days empty (03, "Weeks").
func WeekStrip(today calendar.Date, sessions []Session) [7]StripDay {
	pages := make(map[calendar.Date]int)
	for _, s := range sessions {
		pages[s.Date] += s.Pages()
	}
	var out [7]StripDay
	m := today.Monday()
	for i := range out {
		d := m.AddDays(i)
		out[i] = StripDay{Date: d, Future: d.After(today)}
		if !out[i].Future {
			out[i].Pages = pages[d]
		}
	}
	return out
}
