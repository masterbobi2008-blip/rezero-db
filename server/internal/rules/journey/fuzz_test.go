package journey

import (
	"strconv"
	"strings"
	"testing"
)

// logFrom turns fuzzed bytes into a reading log: each pair of bytes is a
// session (a day in the first 200, pages 1 to 64, one of the four kinds).
func logFrom(data []byte) []Session {
	kinds := []Kind{Mainline, SideContent, ReRead, Other}
	var out []Session
	for i := 0; i+1 < len(data); i += 2 {
		day := int(data[i]%200) + 1
		pages := int(data[i+1]%64) + 1
		out = append(out, sess(day, "w"+strconv.Itoa(int(data[i+1]%3)), kinds[data[i+1]%4], 1, pages))
	}
	return out
}

// A streak is never negative (D7, R3), and the daily stats always add up:
// reading + rest days = days counted, no streak is longer than the reading
// days, the current streak is never longer than the longest, and the weeks
// hold exactly the counted days' pages.
func FuzzDailyStats(f *testing.F) {
	f.Add([]byte{0, 10, 1, 20, 5, 30}, uint8(10), uint8(1))
	f.Add([]byte{}, uint8(0), uint8(1))
	f.Add([]byte{9, 63, 9, 63, 199, 1}, uint8(255), uint8(50))
	f.Fuzz(func(t *testing.T, data []byte, todayByte, fromByte uint8) {
		log := logFrom(data)
		today, statsFrom := int(todayByte)+1, int(fromByte%100)+1
		st := DailyStats(start, statsFrom, on(today), log)

		if st.ReadingDays+st.RestDays != st.DaysCounted || st.DaysCounted != len(st.Days) {
			t.Fatalf("%d reading + %d rest ≠ %d counted", st.ReadingDays, st.RestDays, st.DaysCounted)
		}
		counted := 0
		for i, d := range st.Days {
			if d.Streak < 0 {
				t.Fatalf("day %d has a negative streak %d", d.Number, d.Streak)
			}
			if (d.Pages > 0) != (d.Streak > 0) {
				t.Fatalf("day %d: %d pages but streak %d", d.Number, d.Pages, d.Streak)
			}
			if i > 0 && d.Streak > 0 && d.Streak != st.Days[i-1].Streak+1 {
				t.Fatalf("day %d's streak %d doesn't follow %d", d.Number, d.Streak, st.Days[i-1].Streak)
			}
			counted += d.Pages
		}
		if st.CurrentStreak < 0 || st.CurrentStreak > st.LongestStreak || st.LongestStreak > st.ReadingDays {
			t.Fatalf("current %d, longest %d, reading days %d", st.CurrentStreak, st.LongestStreak, st.ReadingDays)
		}
		if counted > st.TotalPages {
			t.Fatalf("counted days hold %d pages, more than the %d logged", counted, st.TotalPages)
		}
		weekPages := 0
		for _, w := range Weeks(st) {
			weekPages += w.Pages
			if w.CountedDays < 1 || w.CountedDays > 7 || w.Partial != (w.CountedDays < 7) {
				t.Fatalf("week of %s: %d counted days, partial %v", w.Monday, w.CountedDays, w.Partial)
			}
		}
		if weekPages != counted {
			t.Fatalf("weeks hold %d pages, counted days %d", weekPages, counted)
		}
	})
}

// Every placed day lands in its arc's range, every day of an arc is either
// read or not read (never both), and arcs follow each other with no gap.
func FuzzTimeline(f *testing.F) {
	f.Add([]byte{2, 0, 2, 1, 9, 4, 30, 1, 30, 5})
	f.Add([]byte{})
	f.Fuzz(func(t *testing.T, data []byte) {
		var log []Session
		for i := 0; i+1 < len(data); i += 2 {
			day := int(data[i]%120) + 1
			switch data[i+1] % 4 {
			case 0: // read a volume, in order: later days, later volumes
				v := min(day/30+1, 4)
				log = append(log, sess(day, "v"+strconv.Itoa(v), Mainline, 1, 5))
			case 1:
				log = append(log, sess(day, "story", SideContent, 1, 5))
			case 2:
				log = append(log, sess(day, "v1", ReRead, 1, 5))
			default:
				log = append(log, sess(day, "else", Other, 1, 5))
			}
		}
		arcs := Timeline(start, on(120), testVolumes, log)
		if len(arcs) == 0 || arcs[0].Start != 1 {
			t.Fatalf("Arc 1 must always be there from day 1: %+v", arcs)
		}
		for i, a := range arcs {
			if i > 0 && a.Start != arcs[i-1].End+1 {
				t.Fatalf("Arc %d starts on %d, the day after %d", a.Number, a.Start, arcs[i-1].End)
			}
			if len(a.Days)+len(a.NotRead) != a.Length() {
				t.Fatalf("Arc %d: %d read + %d not read ≠ %d days", a.Number, len(a.Days), len(a.NotRead), a.Length())
			}
			for _, d := range a.Days {
				if d < a.Start || d > a.End {
					t.Fatalf("Arc %d (%d–%d) holds day %d", a.Number, a.Start, a.End, d)
				}
			}
		}
	})
}

// Ranges always reads back to the same days.
func FuzzRanges(f *testing.F) {
	f.Add([]byte{7, 9, 10, 16})
	f.Add([]byte{})
	f.Fuzz(func(t *testing.T, data []byte) {
		days := make([]int, len(data))
		for i, b := range data {
			days[i] = int(b)
		}
		days = distinctSorted(days)
		var back []int
		text := Ranges(days, ScreenDash)
		if text != "" {
			for _, part := range strings.Split(text, ", ") {
				lo, hi, isRange := strings.Cut(part, ScreenDash)
				a, _ := strconv.Atoi(lo)
				b := a
				if isRange {
					b, _ = strconv.Atoi(hi)
					if b <= a {
						t.Fatalf("%q: a range must go up", part)
					}
				}
				for d := a; d <= b; d++ {
					back = append(back, d)
				}
			}
		}
		if len(back) != len(days) {
			t.Fatalf("%v → %q → %v", days, text, back)
		}
		for i := range days {
			if back[i] != days[i] {
				t.Fatalf("%v → %q → %v", days, text, back)
			}
		}
	})
}
