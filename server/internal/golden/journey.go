package golden

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// The journey's start (settings, gen 1): 1 Jul 2026 is day 1.
var journeyStart = calendar.MustParse("2026-07-01")

// The days 10-golden-checks.md compares on.
const (
	statsDay    = 153 // 30 Nov 2026: the daily stats
	timelineDay = 150 // the "days so far" the sheet had typed for its timeline
	blueStory   = "The Successor of Blue"
)

// volumes are the main volumes with the facts the golden checks need: the
// arcs from 01 (Arc 1 = Volume 1, Arc 2 = 2–3, Arc 3 = 4–9, and on), the
// page counts of the finished volumes from 10 (Volume 2: 284 pages, text
// from page 13; Volume 3: 283, from page 14; the others start on page 1).
// Numbers only: no titles.
func volumes() []journey.Volume {
	arcStarts := []int{1, 2, 4, 10, 16, 21, 26, 34, 39, 44} // first volume of Arcs 1–10
	pages := map[int]int{1: 213, 2: 284, 3: 283, 4: 231, 5: 222, 6: 229}
	firstText := map[int]int{2: 13, 3: 14}
	var out []journey.Volume
	for n := 1; n <= 46; n++ {
		arc := 0
		for i, s := range arcStarts {
			if n >= s {
				arc = i + 1
			}
		}
		out = append(out, journey.Volume{
			Number: n, Arc: arc, Work: volumeName(n), LastPage: pages[n], FirstTextPage: firstText[n],
		})
	}
	return out
}

func volumeName(n int) string { return "Volume " + strconv.Itoa(n) }

// logRow is one row of daily-log.tsv.
type logRow struct {
	date       calendar.Date
	overallDay int
	session    journey.Session
}

func loadLog() ([]logRow, error) {
	t, err := readTable("daily-log.tsv", "Date", "OverallDay", "Item", "Type", "PagesFrom", "PagesTo")
	if err != nil {
		return nil, err
	}
	kinds := map[string]journey.Kind{
		"Mainline": journey.Mainline, "Side content": journey.SideContent,
		"Re-read": journey.ReRead, "Other": journey.Other,
	}
	out := make([]logRow, 0, len(t.rows))
	for i, row := range t.rows {
		where := fmt.Sprintf("daily-log.tsv row %d", i+1)
		tm, err := time.Parse("02.01.2006", row["Date"])
		if err != nil {
			return nil, fmt.Errorf("%s: date %q", where, row["Date"])
		}
		date := calendar.New(tm.Year(), tm.Month(), tm.Day())
		kind, ok := kinds[row["Type"]]
		if !ok {
			return nil, fmt.Errorf("%s: type %q", where, row["Type"])
		}
		var n [3]int
		for j, col := range []string{"OverallDay", "PagesFrom", "PagesTo"} {
			if n[j], err = strconv.Atoi(row[col]); err != nil {
				return nil, fmt.Errorf("%s, %s: %q is not a whole number", where, col, row[col])
			}
		}
		out = append(out, logRow{
			date:       date,
			overallDay: n[0],
			session:    journey.Session{Date: date, Work: row["Item"], Kind: kind, From: n[1], To: n[2]},
		})
	}
	return out, nil
}

// dateText writes a date as the app shows it: "10 Aug 2026".
func dateText(d calendar.Date) string {
	return fmt.Sprintf("%d %s %d", d.Day(), d.Month().String()[:3], d.Year())
}

// shortDate writes a date without its year: "18 Nov".
func shortDate(d calendar.Date) string {
	return fmt.Sprintf("%d %s", d.Day(), d.Month().String()[:3])
}

// thousands writes a whole number with a comma between thousands: "2,032".
func thousands(n int) string {
	s := strconv.Itoa(n)
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s
}

func dash(s string) string {
	if s == "" {
		return "—"
	}
	return s
}

// goldenSessions is daily-log.tsv as sessions, in log order.
func goldenSessions() ([]journey.Session, error) {
	rows, err := loadLog()
	if err != nil {
		return nil, err
	}
	sessions := make([]journey.Session, len(rows))
	for i, r := range rows {
		sessions[i] = r.session
	}
	return sessions, nil
}

func journeySections() ([]Section, error) {
	rows, err := loadLog()
	if err != nil {
		return nil, err
	}
	timeline, err := readTable("journey-timeline.tsv", "Arc", "Block", "ReadOwnArc", "ReadOverall",
		"NotReadOwnArc", "NotReadOverall", "Active", "Inactive", "From", "To")
	if err != nil {
		return nil, err
	}
	sessions := make([]journey.Session, len(rows))
	for i, r := range rows {
		sessions[i] = r.session
	}
	vols := volumes()
	named := journeyNamed(sessions, vols)
	return []Section{named, timelineSection(timeline, sessions, vols), logSection(rows)}, nil
}

func journeyNamed(sessions []journey.Session, vols []journey.Volume) Section {
	s := Section{
		Title:  "Journey: the named checks",
		Source: "docs/spec/10-golden-checks.md and 03-rules-and-maths.md, over daily-log.tsv",
	}
	add := func(name, expected, actual, note string) {
		s.Checks = append(s.Checks, Check{Name: name, Expected: expected, Actual: actual, Note: note, OK: expected == actual})
	}
	day := func(date string) string {
		return "day " + strconv.Itoa(journey.DayNumber(journeyStart, calendar.MustParse(date)))
	}

	// Journey days.
	add("Journey day: 1 Jul 2026", "day 1", day("2026-07-01"), "the journey's start")
	add("Journey day: 9 Jul 2026", "day 9", day("2026-07-09"), "")
	add("Journey day: 28 Nov 2026", "day 151", day("2026-11-28"), "")
	add("Journey day: 30 Nov 2026", "day 153", day("2026-11-30"), "")
	add("Journey day: 5 Dec 2026", "day 158", day("2026-12-05"), "")

	// Sofia's date, from the time-zone data built into the program.
	inSofia := func(utc string) string {
		t, err := time.Parse(time.RFC3339, utc)
		if err != nil {
			return err.Error()
		}
		d := calendar.InSofia(t)
		return dateText(d) + ", day " + strconv.Itoa(journey.DayNumber(journeyStart, d))
	}
	add("Sofia in summer: 30 Jun 2026, 21:30 UTC", "1 Jul 2026, day 1", inSofia("2026-06-30T21:30:00Z"),
		"Sofia is UTC+3 in summer: already past midnight")
	add("Sofia in winter: 30 Nov 2026, 22:30 UTC", "1 Dec 2026, day 154", inSofia("2026-11-30T22:30:00Z"),
		"Sofia is UTC+2 in winter: already past midnight")

	// Daily stats on day 153.
	today := journey.DateOf(journeyStart, statsDay)
	st := journey.DailyStats(journeyStart, 1, today, sessions)
	on := " on day 153 (30 Nov 2026)"
	add("Days counted"+on, "153", strconv.Itoa(st.DaysCounted), "")
	add("Reading days"+on, "110", strconv.Itoa(st.ReadingDays), "")
	add("Rest days"+on, "43", strconv.Itoa(st.RestDays), "")
	add("Current streak"+on, "0", strconv.Itoa(st.CurrentStreak), "the last session was on day 141")
	add("Longest streak"+on, "21", strconv.Itoa(st.LongestStreak), "")
	add("Pages logged"+on, "2,032", thousands(st.TotalPages), "every session counts")
	add("Pages per reading day"+on, "18.5", rounding.Fixed(st.PagesPerReadingDay.Decimal, journey.PaceDecimals), "")
	add("Best day"+on, "65 pages on 10 Aug 2026",
		fmt.Sprintf("%d pages on %s", st.BestDay.Pages, dateText(st.BestDay.Date)), "the earliest on a tie")
	add("Last 7 days pace"+on, "0.0", rounding.Fixed(st.Last7DaysPace, journey.PaceDecimals), "always ÷ 7")
	add("Home's line"+on, "No pages since 18 Nov, 12 days ago",
		fmt.Sprintf("No pages since %s, %d days ago", shortDate(st.LastReadingDate), st.DaysSinceLastReading),
		"03's example for a day with nothing logged")

	// Weeks on day 153.
	weeks := journey.Weeks(st)
	weekPages, partial := 0, []string{}
	for i, w := range weeks {
		weekPages += w.Pages
		if w.Partial {
			partial = append(partial, strconv.Itoa(i+1))
		}
	}
	weekText := "no weeks"
	if len(weeks) > 0 {
		weekText = fmt.Sprintf("%d weeks, Mon %s to Mon %s; partial: %s; %s pages", len(weeks),
			dateText(weeks[0].Monday), dateText(weeks[len(weeks)-1].Monday), strings.Join(partial, " and "), thousands(weekPages))
	}
	add("Weeks"+on, "23 weeks, Mon 29 Jun 2026 to Mon 30 Nov 2026; partial: 1 and 23; 2,032 pages", weekText,
		"Monday to Sunday: 1 Jul 2026 is a Wednesday, 30 Nov a Monday")

	// The arcs on day 150.
	arcs := journey.Timeline(journeyStart, journey.DateOf(journeyStart, timelineDay), vols, sessions)
	var spans, lengths []string
	var arc3 journey.Arc
	for _, a := range arcs {
		spans = append(spans, fmt.Sprintf("Arc %d days %d–%d", a.Number, a.Start, a.End))
		lengths = append(lengths, strconv.Itoa(a.Length()))
		if a.Number == 3 {
			arc3 = a
		}
	}
	add("Arcs on day 150", "Arc 1 days 1–6, Arc 2 days 7–51, Arc 3 days 52–150", strings.Join(spans, ", "),
		"Arc 1 always starts on day 1; the current arc ends today")
	add("Arc lengths on day 150", "6, 45, 99", strings.Join(lengths, ", "), "")
	add("Arc 3's not-read days on day 150",
		"64, 67, 74, 79–80, 82, 86, 91, 95–96, 109, 116, 119–121, 125, 130–131, 135–136, 142–150",
		journey.Ranges(arc3.NotRead, journey.ScreenDash), "")

	// Text pages of each finished volume.
	notes := map[int]string{2: "284 pages, text from page 13", 3: "283 pages, text from page 14"}
	want := map[int]int{1: 213, 2: 272, 3: 270, 4: 231, 5: 222, 6: 229}
	mainline := 0
	for _, v := range vols[:6] {
		p := journey.ItemProgress(journeyStart, v.AsWork(), sessions)
		mainline += p.PagesRead
		actual := fmt.Sprintf("%d of %d text pages", p.PagesDone, p.TextPages)
		if !p.LastPageLogged {
			actual += ", last page not logged"
		}
		add(fmt.Sprintf("Volume %d: text pages read", v.Number),
			fmt.Sprintf("%d of %d text pages", want[v.Number], want[v.Number]), actual, notes[v.Number])
	}
	add("Mainline pages from the log", "1,437", thousands(mainline), "the sheet's Dashboard said 1,462: it summed page counts")

	v2 := journey.ItemProgress(journeyStart, vols[1].AsWork(), sessions)
	add("Volume 2: pages per day", "272 ÷ 12 → 22.7",
		fmt.Sprintf("%d ÷ %d → %s", v2.PagesRead, v2.DaysTaken, rounding.Fixed(v2.PagesPerDay.Decimal, journey.PaceDecimals)),
		"text pages, not 284 ÷ 12")

	blue := journey.ItemProgress(journeyStart, journey.Work{ID: blueStory, Kind: journey.SideContent}, sessions)
	add(blueStory, "Read Day 129, Days Taken 6, 54 pages, 9.0 pages a day",
		fmt.Sprintf("Read Day %d, Days Taken %d, %d pages, %s pages a day", blue.ReadDay, blue.DaysTaken, blue.PagesRead,
			rounding.Fixed(blue.PagesPerDay.Decimal, journey.PaceDecimals)), "")

	// Read-around, from the log.
	var stories []journey.Story
	seen := map[string]bool{}
	for _, se := range sessions {
		if se.Kind == journey.SideContent && !seen[se.Work] {
			seen[se.Work] = true
			stories = append(stories, journey.Story{Work: se.Work})
		}
	}
	around := journey.ReadAround(vols, stories, sessions)
	add("Volume 6: side stories read after it", "8 stories", fmt.Sprintf("%d stories", len(around[6])),
		"the same as queue items 39–46 in gen 1")
	placed := 0
	for _, list := range around {
		placed += len(list)
	}
	add("Every story in the log is read after one volume", fmt.Sprintf("%d of %d", len(stories), len(stories)),
		fmt.Sprintf("%d of %d", placed, len(stories)), "the first story was read after Volume 1 started")

	// Reading position and reach.
	pos := journey.ReadingPosition(vols, sessions)
	lastReached := 0
	for _, v := range vols {
		if journey.Reached(v.Number, pos) {
			lastReached = v.Number
		}
	}
	add("Reading position and reach", "Volume 6; Volumes 1–7 reached, from Volume 8 not",
		fmt.Sprintf("Volume %d; Volumes 1–%d reached, from Volume %d not", pos, lastReached, lastReached+1),
		"covers for Volumes 1–7, placeholders from Volume 8")

	return s
}

// timelineSection checks every block of journey-timeline.tsv on day 150,
// and that the rest of Arc 3 has its empty blocks.
func timelineSection(t table, sessions []journey.Session, vols []journey.Volume) Section {
	s := Section{
		Title:  fmt.Sprintf("Journey timeline: every block (%d) on day 150", len(t.rows)),
		Source: "journey-timeline.tsv: days read (own arc · overall), not read (own arc · overall), active, inactive, from, to",
	}
	arcs := journey.Timeline(journeyStart, journey.DateOf(journeyStart, timelineDay), vols, sessions)
	type found struct {
		arc   journey.Arc
		block journey.Block
	}
	blocks := map[string]found{}
	for _, a := range arcs {
		for _, b := range a.Blocks {
			blocks[strconv.Itoa(a.Number)+"\t"+b.Name()] = found{a, b}
		}
	}
	row := func(readOwn, readAll, notOwn, notAll string, active, inactive, from, to int) string {
		return fmt.Sprintf("%s · %s · not %s · %s · %d active · %d inactive · %d–%d",
			dash(readOwn), dash(readAll), dash(notOwn), dash(notAll), active, inactive, from, to)
	}
	for _, r := range t.rows {
		expected := fmt.Sprintf("%s · %s · not %s · %s · %s active · %s inactive · %s–%s",
			r["ReadOwnArc"], r["ReadOverall"], r["NotReadOwnArc"], r["NotReadOverall"], r["Active"], r["Inactive"], r["From"], r["To"])
		c := Check{Name: "Arc " + r["Arc"] + ": " + r["Block"], Expected: expected}
		if f, ok := blocks[r["Arc"]+"\t"+r["Block"]]; ok {
			a, b := f.arc, f.block
			// The sheet's typed column (own-arc days read) uses hyphens.
			c.Actual = row(journey.Ranges(a.OwnDays(b.Days), journey.SheetDash), journey.Ranges(b.Days, journey.ScreenDash),
				journey.Ranges(a.OwnDays(b.NotRead), journey.ScreenDash), journey.Ranges(b.NotRead, journey.ScreenDash),
				b.Active(), b.Inactive(), b.From(), b.To())
		} else {
			c.Actual = "block not found"
		}
		c.OK = c.Actual == c.Expected
		s.Checks = append(s.Checks, c)
	}

	// Volumes 7–9 belong to Arc 3, which has started: their blocks exist,
	// with nothing in them yet.
	var empty []string
	for _, a := range arcs {
		for _, b := range a.Blocks {
			if b.Volume >= 7 && len(b.Days) == 0 {
				empty = append(empty, b.Name())
			}
		}
	}
	slices.Sort(empty)
	s.Checks = append(s.Checks, Check{
		Name:     "Arc 3: Volumes 7–9 have their blocks, empty",
		Expected: "6 empty blocks, no later arc",
		Actual:   fmt.Sprintf("%d empty blocks, %s", len(empty), laterArcs(arcs)),
		Note:     "every volume of a started arc gets its two blocks, even before it is read",
		OK:       len(empty) == 6 && laterArcs(arcs) == "no later arc",
	})
	return s
}

func laterArcs(arcs []journey.Arc) string {
	if n := len(arcs); n > 0 && arcs[n-1].Number > 3 {
		return fmt.Sprintf("Arc %d has started", arcs[n-1].Number)
	}
	return "no later arc"
}

// logSection checks every row of daily-log.tsv: its date gives the journey
// day the sheet wrote.
func logSection(rows []logRow) Section {
	s := Section{
		Title:  fmt.Sprintf("Daily log: every row's journey day (%d)", len(rows)),
		Source: "daily-log.tsv: date − 1 Jul 2026 + 1",
	}
	for _, r := range rows {
		got := journey.DayNumber(journeyStart, r.date)
		s.Checks = append(s.Checks, Check{
			Name: fmt.Sprintf("%s · %s · %s, pages %d–%d", dateText(r.date), r.session.Work, r.session.Kind,
				r.session.From, r.session.To),
			Expected: "day " + strconv.Itoa(r.overallDay),
			Actual:   "day " + strconv.Itoa(got),
			OK:       got == r.overallDay,
		})
	}
	return s
}

// TodayLine is the golden-check page's live line: today's date in Sofia and
// its journey day, at the moment now ("9 Dec 2026 · journey day 162"). It
// shows the built-in time-zone data at work on the server; it isn't a check.
func TodayLine(now time.Time) string {
	today := calendar.InSofia(now)
	return dateText(today) + " · journey day " + strconv.Itoa(journey.DayNumber(journeyStart, today))
}
