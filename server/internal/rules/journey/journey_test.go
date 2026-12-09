package journey

import (
	"slices"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// Test data uses made-up works only (server/CLAUDE.md).

var start = calendar.MustParse("2026-07-01")

// on is the date of journey day n.
func on(n int) calendar.Date { return DateOf(start, n) }

func sess(day int, work string, kind Kind, from, to int) Session {
	return Session{Date: on(day), Work: work, Kind: kind, From: from, To: to}
}

func TestDayNumber(t *testing.T) {
	tests := []struct {
		date string
		want int
	}{
		{"2026-07-01", 1},
		{"2026-07-09", 9},
		{"2026-11-28", 151},
		{"2026-11-30", 153},
		{"2026-12-05", 158},
		{"2026-06-30", 0}, // before the journey
	}
	for _, tt := range tests {
		d := calendar.MustParse(tt.date)
		if got := DayNumber(start, d); got != tt.want {
			t.Errorf("DayNumber(%s) = %d, want %d", tt.date, got, tt.want)
		}
		if got := DateOf(start, tt.want); got != d {
			t.Errorf("DateOf(%d) = %s, want %s", tt.want, got, d)
		}
	}
}

func TestSessionPages(t *testing.T) {
	if got := sess(1, "w", Mainline, 13, 41).Pages(); got != 29 {
		t.Errorf("pages 13–41 = %d, want 29", got)
	}
	if got := sess(1, "w", Mainline, 26, 26).Pages(); got != 1 {
		t.Errorf("one page = %d, want 1", got)
	}
}

func TestPace(t *testing.T) {
	if p := Pace(10, 0); p.Valid {
		t.Error("a pace over 0 days must be empty")
	}
	tests := []struct {
		pages, days int
		shown       string
	}{
		{272, 12, "22.7"},
		{2032, 110, "18.5"},
		{54, 6, "9.0"},
		{0, 7, "0.0"},
		{1, 20, "0.1"}, // 0.05: half away from zero
	}
	for _, tt := range tests {
		p := Pace(tt.pages, tt.days)
		if got := rounding.Fixed(p.Decimal, PaceDecimals); !p.Valid || got != tt.shown {
			t.Errorf("Pace(%d, %d) shows %s, want %s", tt.pages, tt.days, got, tt.shown)
		}
	}
}

func TestItemProgress(t *testing.T) {
	book := Work{ID: "book", Kind: Mainline, LastPage: 120, FirstTextPage: 11}
	story := Work{ID: "tale", Kind: SideContent}
	tests := []struct {
		name     string
		work     Work
		sessions []Session
		check    func(t *testing.T, p Progress)
	}{
		{"nothing logged: next page is the first text page", book, nil, func(t *testing.T, p Progress) {
			want := Progress{NextPage: 11, TextPages: 110, PagesLeft: 110}
			if p.Started || p.NextPage != want.NextPage || p.TextPages != want.TextPages || p.PagesLeft != want.PagesLeft || p.PagesPerDay.Valid {
				t.Errorf("got %+v", p)
			}
		}},
		{"text pages count from the first text page", book, []Session{
			sess(3, "book", Mainline, 11, 40),
			sess(5, "book", Mainline, 41, 60),
			sess(5, "book", Mainline, 61, 70), // a second session on the same day
			sess(9, "book", Mainline, 71, 80),
		}, func(t *testing.T, p Progress) {
			if p.ReadDay != 3 || p.LastDay != 9 || p.DaysTaken != 3 {
				t.Errorf("days %d–%d, taken %d", p.ReadDay, p.LastDay, p.DaysTaken)
			}
			if !slices.Equal(p.DaysNotRead, []int{4, 6, 7, 8}) {
				t.Errorf("not read %v", p.DaysNotRead)
			}
			if p.PagesRead != 70 || p.FurthestPage != 80 || p.NextPage != 81 || p.PagesDone != 70 || p.PagesLeft != 40 {
				t.Errorf("pages %+v", p)
			}
			if got := rounding.Fixed(p.PagesPerDay.Decimal, PaceDecimals); got != "23.3" {
				t.Errorf("pages a day %s, want 23.3 (70 ÷ 3)", got)
			}
			if p.LastPageLogged {
				t.Error("the last page isn't logged yet")
			}
		}},
		{"re-reads, Other and the wrong kind never move progress", book, []Session{
			sess(2, "book", ReRead, 11, 120),
			sess(2, "book", Other, 11, 120),
			sess(2, "book", SideContent, 11, 120),
			sess(2, "another", Mainline, 11, 120),
		}, func(t *testing.T, p Progress) {
			if p.Started || p.PagesRead != 0 || p.NextPage != 11 {
				t.Errorf("got %+v", p)
			}
		}},
		{"front matter only: pages done stays 0", book, []Session{sess(1, "book", Mainline, 1, 6)}, func(t *testing.T, p Progress) {
			if p.PagesDone != 0 || p.NextPage != 7 || p.PagesRead != 6 || p.PagesLeft != 110 {
				t.Errorf("got %+v", p)
			}
		}},
		{"the last page logged", book, []Session{sess(1, "book", Mainline, 11, 120)}, func(t *testing.T, p Progress) {
			if !p.LastPageLogged || p.PagesLeft != 0 || p.PagesDone != 110 {
				t.Errorf("got %+v", p)
			}
		}},
		{"past the last page: nothing left, never negative", book, []Session{sess(1, "book", Mainline, 11, 125)}, func(t *testing.T, p Progress) {
			if !p.LastPageLogged || p.PagesLeft != 0 {
				t.Errorf("got %+v", p)
			}
		}},
		{"a story with no page count", story, []Session{
			sess(129, "tale", SideContent, 1, 3),
			sess(132, "tale", SideContent, 4, 6),
			sess(138, "tale", ReRead, 1, 6),
		}, func(t *testing.T, p Progress) {
			if p.ReadDay != 129 || p.DaysTaken != 2 || p.PagesRead != 6 || p.TextPages != 0 || p.PagesLeft != 0 || p.LastPageLogged {
				t.Errorf("got %+v", p)
			}
			if !slices.Equal(p.DaysNotRead, []int{130, 131}) {
				t.Errorf("not read %v", p.DaysNotRead)
			}
		}},
		{"sessions out of date order", story, []Session{
			sess(8, "tale", SideContent, 6, 9),
			sess(4, "tale", SideContent, 1, 5),
		}, func(t *testing.T, p Progress) {
			if p.ReadDay != 4 || p.LastDay != 8 || p.FirstDate != on(4) || p.LastDate != on(8) {
				t.Errorf("got %+v", p)
			}
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tt.check(t, ItemProgress(start, tt.work, tt.sessions))
		})
	}
}

func TestDailyStats(t *testing.T) {
	log := []Session{
		sess(1, "a", Mainline, 1, 10),   // 10
		sess(2, "a", Mainline, 11, 30),  // 20
		sess(2, "b", ReRead, 1, 5),      // +5: re-reads count here
		sess(3, "c", Other, 1, 25),      // 25: so does Other
		sess(5, "a", Mainline, 31, 55),  // 25: ties with day 3 and day 2
		sess(6, "s", SideContent, 1, 1), // 1
	}
	tests := []struct {
		name                  string
		statsFrom, today      int
		reading, rest         int
		current, longest      int
		total                 int
		perReadingDay, last7  string
		bestPages, bestNumber int
	}{
		{"today read: today's streak", 1, 6, 5, 1, 2, 3, 86, "17.2", "12.3", 25, 2},
		{"nothing yet today: yesterday's streak", 1, 7, 5, 2, 2, 3, 86, "17.2", "12.3", 25, 2},
		{"yesterday was a rest day: 0", 1, 8, 5, 3, 0, 3, 86, "17.2", "10.9", 25, 2},
		{"stats from day 3: earlier days aren't counted", 3, 6, 3, 1, 2, 2, 86, "17.0", "12.3", 25, 3},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			st := DailyStats(start, tt.statsFrom, on(tt.today), log)
			if st.DaysCounted != tt.today-tt.statsFrom+1 || st.ReadingDays != tt.reading || st.RestDays != tt.rest {
				t.Errorf("counted %d, reading %d, rest %d", st.DaysCounted, st.ReadingDays, st.RestDays)
			}
			if st.CurrentStreak != tt.current || st.LongestStreak != tt.longest {
				t.Errorf("streak %d, longest %d", st.CurrentStreak, st.LongestStreak)
			}
			if st.TotalPages != tt.total {
				t.Errorf("total %d", st.TotalPages)
			}
			if got := rounding.Fixed(st.PagesPerReadingDay.Decimal, PaceDecimals); got != tt.perReadingDay {
				t.Errorf("pages per reading day %s, want %s", got, tt.perReadingDay)
			}
			if got := rounding.Fixed(st.Last7DaysPace, PaceDecimals); got != tt.last7 {
				t.Errorf("last 7 days %s, want %s", got, tt.last7)
			}
			if st.BestDay.Pages != tt.bestPages || st.BestDay.Number != tt.bestNumber {
				t.Errorf("best day %+v", st.BestDay)
			}
		})
	}

	t.Run("the home line's numbers", func(t *testing.T) {
		st := DailyStats(start, 1, on(9), log)
		if st.PagesToday != 0 || st.LastReadingDate != on(6) || st.DaysSinceLastReading != 3 {
			t.Errorf("today %d, last %s, %d days ago", st.PagesToday, st.LastReadingDate, st.DaysSinceLastReading)
		}
		st = DailyStats(start, 1, on(6), log)
		if st.PagesToday != 1 || st.DaysSinceLastReading != 0 {
			t.Errorf("today %d, %d days ago", st.PagesToday, st.DaysSinceLastReading)
		}
	})
	t.Run("a session after today counts in the total only", func(t *testing.T) {
		st := DailyStats(start, 1, on(2), log)
		if st.TotalPages != 86 || st.ReadingDays != 2 || st.LastReadingDate != on(2) {
			t.Errorf("%+v", st)
		}
	})
	t.Run("before the journey starts", func(t *testing.T) {
		st := DailyStats(start, 1, on(0), nil)
		if len(st.Days) != 0 || st.CurrentStreak != 0 || st.PagesPerReadingDay.Valid || st.BestDay.Pages != 0 {
			t.Errorf("%+v", st)
		}
	})
	t.Run("the first day, nothing read yet", func(t *testing.T) {
		st := DailyStats(start, 1, on(1), nil)
		if st.DaysCounted != 1 || st.RestDays != 1 || st.CurrentStreak != 0 {
			t.Errorf("%+v", st)
		}
	})
}

func TestShade(t *testing.T) {
	for pages, want := range map[int]int{0: 0, 1: 1, 9: 1, 10: 2, 19: 2, 20: 3, 34: 3, 35: 4, 200: 4} {
		if got := Shade(pages); got != want {
			t.Errorf("Shade(%d) = %d, want %d", pages, got, want)
		}
	}
}

// 1 Jul 2026 is a Wednesday: the first week (Mon 29 Jun) has 5 counted days.
func TestWeeks(t *testing.T) {
	log := []Session{sess(1, "a", Mainline, 1, 10), sess(6, "a", Mainline, 11, 15), sess(20, "a", Mainline, 16, 18)}
	st := DailyStats(start, 1, on(21), log) // day 21 is Tuesday 21 Jul
	weeks := Weeks(st)
	want := []Week{
		{calendar.MustParse("2026-06-29"), 10, 5, true},
		{calendar.MustParse("2026-07-06"), 5, 7, false},
		{calendar.MustParse("2026-07-13"), 0, 7, false}, // an empty week, still listed
		{calendar.MustParse("2026-07-20"), 3, 2, true},  // the current week
	}
	if !slices.Equal(weeks, want) {
		t.Errorf("weeks\n got %+v\nwant %+v", weeks, want)
	}
	if Weeks(Stats{}) != nil {
		t.Error("no counted days, no weeks")
	}
}

func TestWeekStrip(t *testing.T) {
	log := []Session{sess(20, "a", Mainline, 1, 23), sess(21, "a", Mainline, 24, 30), sess(23, "a", Mainline, 31, 40)}
	strip := WeekStrip(on(22), log) // Wednesday 22 Jul; a session dated later doesn't show
	if strip[0].Date != calendar.MustParse("2026-07-20") || strip[6].Date != calendar.MustParse("2026-07-26") {
		t.Fatalf("strip runs %s to %s", strip[0].Date, strip[6].Date)
	}
	var pages []int
	var future []bool
	for _, d := range strip {
		pages = append(pages, d.Pages)
		future = append(future, d.Future)
	}
	if !slices.Equal(pages, []int{23, 7, 0, 0, 0, 0, 0}) {
		t.Errorf("pages %v", pages)
	}
	if !slices.Equal(future, []bool{false, false, false, true, true, true, true}) {
		t.Errorf("future %v", future)
	}
}

func TestRanges(t *testing.T) {
	tests := []struct {
		days          []int
		screen, sheet string
	}{
		{nil, "", ""},
		{[]int{7}, "7", "7"},
		{[]int{7, 9, 10, 16}, "7, 9–10, 16", "7, 9-10, 16"},
		{[]int{12, 13, 14}, "12–14", "12-14"},
		{[]int{1, 2, 3, 5, 7, 8}, "1–3, 5, 7–8", "1-3, 5, 7-8"},
	}
	for _, tt := range tests {
		if got := Ranges(tt.days, ScreenDash); got != tt.screen {
			t.Errorf("Ranges(%v) = %q, want %q", tt.days, got, tt.screen)
		}
		if got := Ranges(tt.days, SheetDash); got != tt.sheet {
			t.Errorf("Ranges(%v, sheet) = %q, want %q", tt.days, got, tt.sheet)
		}
	}
}

// Made-up volumes: Arc 1 is Volume 1; Arc 2 is Volumes 2–3; Arc 3 is
// Volume 4 (never read here).
var testVolumes = []Volume{
	{Number: 3, Arc: 2, Work: "v3", LastPage: 50},
	{Number: 1, Arc: 1, Work: "v1", LastPage: 30},
	{Number: 2, Arc: 2, Work: "v2", LastPage: 40, FirstTextPage: 5},
	{Number: 4, Arc: 3, Work: "v4"},
}

func TestTimeline(t *testing.T) {
	log := []Session{
		sess(1, "early", SideContent, 1, 4), // before any volume: no block
		sess(3, "v1", Mainline, 1, 15),
		sess(4, "v1", Mainline, 16, 30),
		sess(4, "lamp", SideContent, 1, 9), // shares day 4 with Volume 1
		sess(6, "lamp", SideContent, 10, 12),
		sess(7, "v1", ReRead, 1, 30),       // re-reads aren't placed
		sess(9, "drum", SideContent, 1, 2), // the day Volume 2 starts: after Volume 2
		sess(9, "v2", Mainline, 5, 20),
		sess(12, "v2", Mainline, 21, 40),
		sess(12, "kite", SideContent, 1, 5),
		sess(13, "odd", Other, 1, 9), // nor is Other
	}
	arcs := Timeline(start, on(15), testVolumes, log)
	if len(arcs) != 2 {
		t.Fatalf("%d arcs, want 2 (Arc 3 hasn't started)", len(arcs))
	}
	a1, a2 := arcs[0], arcs[1]

	if a1.Start != 1 || a1.End != 8 || a1.Length() != 8 {
		t.Errorf("Arc 1 runs %d–%d: it always starts on day 1 and ends the day before Arc 2", a1.Start, a1.End)
	}
	if a2.Start != 9 || a2.End != 15 || a2.Offset() != 8 || a2.OwnDay(12) != 4 {
		t.Errorf("Arc 2 runs %d–%d (offset %d): the current arc ends today", a2.Start, a2.End, a2.Offset())
	}
	names := func(a Arc) []string {
		var out []string
		for _, b := range a.Blocks {
			out = append(out, b.Name())
		}
		return out
	}
	if got := names(a2); !slices.Equal(got, []string{"Volume 2", "Side content after Volume 2", "Volume 3", "Side content after Volume 3"}) {
		t.Errorf("Arc 2's blocks: %v", got)
	}
	v1, side1 := a1.Blocks[0], a1.Blocks[1]
	if !slices.Equal(v1.Days, []int{3, 4}) || !slices.Equal(side1.Days, []int{4, 6}) || !slices.Equal(side1.NotRead, []int{5}) {
		t.Errorf("Arc 1 blocks: %+v %+v", v1, side1)
	}
	if side1.From() != 4 || side1.To() != 6 || side1.Active() != 2 || side1.Inactive() != 1 {
		t.Errorf("side block from %d to %d, %d active, %d inactive", side1.From(), side1.To(), side1.Active(), side1.Inactive())
	}
	// Day 4 counts in both blocks but once in the arc; day 1's story belongs
	// to no block, so day 1 is a day not read.
	if !slices.Equal(a1.Days, []int{3, 4, 6}) || !slices.Equal(a1.NotRead, []int{1, 2, 5, 7, 8}) {
		t.Errorf("Arc 1 days %v, not read %v", a1.Days, a1.NotRead)
	}
	if side2 := a2.Blocks[1]; !slices.Equal(side2.Days, []int{9, 12}) {
		t.Errorf("side content after Volume 2: days %v, want [9 12] (started on or before the day)", side2.Days)
	}
	v3 := a2.Blocks[2]
	if len(v3.Days) != 0 || v3.From() != 0 || v3.To() != 0 {
		t.Errorf("Volume 3 isn't read yet but has its block: %+v", v3)
	}
	if got := Ranges(a2.OwnDays(a2.NotRead), SheetDash); got != "2-3, 5-7" {
		t.Errorf("Arc 2's not-read days, own numbering: %q", got)
	}

	t.Run("the current arc runs to its last session if that's later than today", func(t *testing.T) {
		arcs := Timeline(start, on(10), testVolumes, log)
		if end := arcs[len(arcs)-1].End; end != 12 {
			t.Errorf("Arc 2 ends on %d, want 12", end)
		}
	})
	t.Run("nothing read: Arc 1 from day 1 to today", func(t *testing.T) {
		arcs := Timeline(start, on(5), testVolumes, nil)
		if len(arcs) != 1 || arcs[0].Start != 1 || arcs[0].End != 5 || len(arcs[0].Blocks) != 2 {
			t.Errorf("%+v", arcs)
		}
	})
}

func TestTotals(t *testing.T) {
	log := []Session{
		sess(1, "v1", Mainline, 1, 30),
		sess(3, "v2", Mainline, 5, 20),
		sess(4, "v2", Mainline, 21, 40),
		sess(5, "v3", Mainline, 1, 25),
		sess(5, "v3", ReRead, 1, 25),
	}
	got := Totals(start, testVolumes, log)
	if len(got) != 3 {
		t.Fatalf("%d arcs", len(got))
	}
	a1, a2, a3 := got[0], got[1], got[2]
	if a1.Pages != 30 || !a1.Finished || a1.PagesRead != 30 || a1.DaysRead != 1 {
		t.Errorf("Arc 1 %+v", a1)
	}
	if a2.Pages != 90 || !a2.PagesKnown || a2.Finished || a2.PagesRead != 61 || a2.DaysRead != 3 || !slices.Equal(a2.Volumes, []int{2, 3}) {
		t.Errorf("Arc 2 %+v", a2)
	}
	if got := rounding.Fixed(a2.PagesPerDay.Decimal, PaceDecimals); got != "20.3" {
		t.Errorf("Arc 2 pages a day %s, want 20.3 (61 ÷ 3)", got)
	}
	if a3.PagesKnown || a3.Finished || a3.PagesPerDay.Valid {
		t.Errorf("Arc 3 (page count unknown, nothing read) %+v", a3)
	}
}

func TestReadAround(t *testing.T) {
	log := []Session{
		sess(1, "first", SideContent, 1, 5),  // before any volume: none
		sess(2, "lamp", SideContent, 1, 3),   // logged before Volume 1 on the same day: none
		sess(2, "v1", Mainline, 1, 10),       // Volume 1 starts
		sess(2, "kite", SideContent, 1, 3),   // logged after it: Volume 1
		sess(3, "bell", ReRead, 1, 3),        // a re-read doesn't start a story
		sess(4, "bell", SideContent, 1, 3),   // Volume 1
		sess(5, "v1", Mainline, 11, 30),      // finishing Volume 1
		sess(6, "harp", SideContent, 1, 3),   // between volumes: still Volume 1
		sess(8, "v2", Mainline, 5, 20),       // Volume 2 starts
		sess(9, "drum", SideContent, 1, 3),   // while it's in progress: Volume 2
		sess(9, "chosen", SideContent, 1, 3), // logged, but chosen by hand for Volume 1
	}
	stories := []Story{
		{Work: "first"}, {Work: "lamp"}, {Work: "kite"}, {Work: "bell"}, {Work: "harp"}, {Work: "drum"},
		{Work: "chosen", ReadAround: 1},
		{Work: "unread-b", ReadAround: 3}, // no session: a volume not started still gets it
		{Work: "unread-a", ReadAround: 1}, // no session: after the logged ones, in the order given
		{Work: "never"},                   // no session, no choice: nowhere
	}
	got := ReadAround(testVolumes, stories, log)
	want := map[int][]string{
		1: {"kite", "bell", "harp", "chosen", "unread-a"},
		2: {"drum"},
		3: {"unread-b"},
	}
	if len(got) != len(want) {
		t.Errorf("volumes %v, want %v", got, want)
	}
	for v, list := range want {
		if !slices.Equal(got[v], list) {
			t.Errorf("Volume %d: %v, want %v", v, got[v], list)
		}
	}
}

func TestReadingPosition(t *testing.T) {
	tests := []struct {
		name string
		log  []Session
		want int
	}{
		{"nothing read", nil, 0},
		{"a volume half read", []Session{sess(1, "v1", Mainline, 1, 20)}, 0},
		{"Volume 1 finished", []Session{sess(1, "v1", Mainline, 1, 30)}, 1},
		{"a re-read doesn't finish a volume", []Session{sess(1, "v1", ReRead, 1, 30)}, 0},
		{"the highest finished counts", []Session{sess(1, "v1", Mainline, 1, 30), sess(2, "v3", Mainline, 1, 50)}, 3},
		{"no page count: never finished", []Session{sess(1, "v4", Mainline, 1, 500)}, 0},
	}
	for _, tt := range tests {
		if got := ReadingPosition(testVolumes, tt.log); got != tt.want {
			t.Errorf("%s: position %d, want %d", tt.name, got, tt.want)
		}
	}
	for _, c := range []struct {
		volume, position int
		want             bool
	}{{7, 6, true}, {8, 6, false}, {1, 0, true}, {2, 0, false}, {6, 6, true}} {
		if got := Reached(c.volume, c.position); got != c.want {
			t.Errorf("Reached(%d, position %d) = %v", c.volume, c.position, got)
		}
	}
}
