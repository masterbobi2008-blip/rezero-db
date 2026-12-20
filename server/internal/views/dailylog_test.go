package views

import (
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// The Daily Log (phase 28, Bobi's picks in docs/design/daily-log-picks.md).
// The world: Sofia's today is 11 Dec 2026 (journey day 164, 1 Jul is day 1),
// nothing is logged today, and the sessions are made up. Story 10 has a
// three-chapter map (pages 1–10, 11–20, 21–30).

func dl(date string, id, work string, from, to int) Session {
	return Session{ID: id, Date: calendar.MustParse(date), Work: work, From: from, To: to, Version: 1}
}

// dailyWorld is the main sample: nine reading days, each shade's edge once.
func dailyWorld(t *testing.T, edit func(*Data)) *World {
	t.Helper()
	d := MadeUp()
	d.Sessions = []Session{
		dl("2026-07-01", "a", "volume-1", 1, 5),
		dl("2026-12-01", "b", "volume-1", 6, 40),    // 35: shade 4
		dl("2026-12-02", "c", "volume-1", 41, 74),   // 34: shade 3
		dl("2026-12-03", "d", "volume-1", 75, 94),   // 20: shade 3
		dl("2026-12-04", "e", "volume-1", 95, 113),  // 19: shade 2
		dl("2026-12-05", "f", "volume-1", 114, 123), // 10: shade 2
		dl("2026-12-06", "g", "volume-1", 124, 132), // 9: shade 1
		dl("2026-12-09", "h", "volume-1", 133, 134),
		dl("2026-12-09", "i", "volume-1", 135, 137), // 2 + 3 = 5 on the day
		dl("2026-12-10", "j", "story-10", 15, 25),   // 11
	}
	d.Sessions[8].Note = "A made-up note"
	d.Sessions[8].Reread, d.Sessions[8].Guessed = true, true
	d.Maps["story-10"] = Map{Track: true, Parts: []Part{
		{Kind: "chapter", Number: 1, Start: 1}, {Kind: "chapter", Number: 2, Start: 11}, {Kind: "chapter", Number: 3, Start: 21},
	}}
	if edit != nil {
		edit(d)
	}
	return Build(d, testNow)
}

func TestTheDailyLogStrip(t *testing.T) {
	v := dailyWorld(t, nil).DailyLog()
	if v.Subtitle != "9 reading days out of 164" || v.FirstDay || v.Today.String() != "2026-12-11" {
		t.Errorf("header: %q first=%v today=%s", v.Subtitle, v.FirstDay, v.Today)
	}
	s := v.Strip
	want := map[string][]string{
		"today":   {"Today", "Day 164", "", "11 Dec 2026", "Last 7 days: 5.0 pages a day"},
		"streaks": {"Streaks", "2", "days now", "Longest: 6 days", "Today counts once you log"},
		"days":    {"Days", "9", "reading", "155 rest days", "of 164 days counted"},
		"pages":   {"Pages", "148", "in total", "16.4 per reading day", "Best day: 35 · 1 Dec 2026"},
	}
	got := map[string][]string{
		"today":   {s.Today.Label, s.Today.Value, s.Today.Unit, s.Today.Lines[0], s.Today.Lines[1]},
		"streaks": {s.Streaks.Label, s.Streaks.Value, s.Streaks.Unit, s.Streaks.Lines[0], s.Streaks.Lines[1]},
		"days":    {s.Days.Label, s.Days.Value, s.Days.Unit, s.Days.Lines[0], s.Days.Lines[1]},
		"pages":   {s.Pages.Label, s.Pages.Value, s.Pages.Unit, s.Pages.Lines[0], s.Pages.Lines[1]},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("the strip:\n got %q\nwant %q", got, want)
	}
	// The last 14 days (28 Nov to 11 Dec): three rest days, 1–6 Dec lit, two rest days,
	// 9 and 10 Dec lit, today not logged.
	lights := make([]string, len(s.Streaks.Lights))
	for i, l := range s.Streaks.Lights {
		lights[i] = string(l)
	}
	wantLights := "rest rest rest lit lit lit lit lit lit rest rest lit lit today-unlogged"
	if strings.Join(lights, " ") != wantLights {
		t.Errorf("lights = %s, want %s", strings.Join(lights, " "), wantLights)
	}
	if s.Streaks.LightsLabel != "Last 14 days: 8 reading days, today not logged yet" {
		t.Errorf("lights label = %q", s.Streaks.LightsLabel)
	}
}

func TestTheStripWhenTodayIsLogged(t *testing.T) {
	v := dailyWorld(t, func(d *Data) {
		d.Sessions = append(d.Sessions, dl("2026-12-11", "k", "story-10", 26, 30)) // 5 pages
	}).DailyLog()
	s := v.Strip
	if s.Streaks.Value != "3" || s.Streaks.Lines[1] != "Today is counted" || s.Days.Value != "10" || s.Pages.Value != "153" {
		t.Errorf("strip after logging today: %+v", s)
	}
	if s.Streaks.LightsLabel != "Last 14 days: 9 reading days, including today" || s.Streaks.Lights[13] != "lit" {
		t.Errorf("lights = %v %q", s.Streaks.Lights, s.Streaks.LightsLabel)
	}
	if v.Subtitle != "10 reading days out of 164" || s.Days.Lines[0] != "154 rest days" {
		t.Errorf("subtitle %q, rest %q", v.Subtitle, s.Days.Lines[0])
	}
}

func TestDayOne(t *testing.T) {
	v := dailyWorld(t, func(d *Data) {
		d.Sessions = nil
		d.Settings.JourneyStart = calendar.MustParse("2026-12-11")
	}).DailyLog()
	s := v.Strip
	got := []string{
		v.Subtitle, s.Today.Value, s.Today.Lines[1], s.Streaks.Value, s.Streaks.Unit, s.Streaks.Lines[0], s.Streaks.LightsLabel,
		s.Days.Value, s.Days.Lines[0], s.Days.Lines[1], s.Pages.Value, s.Pages.Lines[0], s.Pages.Lines[1],
	}
	want := []string{
		"No reading days yet", "Day 1", "Last 7 days: no pages yet", "0", "days now", "Longest: 0 days", "Today: not logged yet",
		"0", "1 rest day", "of 1 day counted", "0", "No reading days yet", "Best day: none yet",
	}
	if !reflect.DeepEqual(got, want) || !v.FirstDay {
		t.Errorf("day 1:\n got %q first=%v\nwant %q", got, v.FirstDay, want)
	}
	if len(s.Streaks.Lights) != 1 || s.Streaks.Lights[0] != "today-unlogged" {
		t.Errorf("lights = %v", s.Streaks.Lights)
	}
	if len(v.Calendar.Months) != 1 || len(v.Diary.Current.Page.Entries) != 0 || len(v.Diary.Folded) != 0 {
		t.Errorf("day 1's calendar and diary: %d months, %d diary lines", len(v.Calendar.Months), len(v.Diary.Current.Page.Entries))
	}
}

func TestStripSingularWords(t *testing.T) {
	v := dailyWorld(t, func(d *Data) {
		d.Sessions = []Session{dl("2026-12-10", "x", "volume-1", 1, 1)}
	}).DailyLog()
	s := v.Strip
	if s.Streaks.Unit != "day now" || s.Days.Lines[0] != "163 rest days" || s.Pages.Lines[0] != "1.0 per reading day" ||
		v.Subtitle != "1 reading day out of 164" || s.Streaks.Lines[0] != "Longest: 1 day" {
		t.Errorf("singular: %+v %q", s, v.Subtitle)
	}
}

func TestTheCalendar(t *testing.T) {
	v := dailyWorld(t, nil).DailyLog()
	cal := v.Calendar.Months
	if len(cal) != 6 {
		t.Fatalf("calendar months: %d", len(cal))
	}
	first, last := cal[0], cal[len(cal)-1]
	if first.Key != "2026-07" || last.Key != "2026-12" {
		t.Fatalf("keys: %s to %s", first.Key, last.Key)
	}
	// Weeks start on Monday: the first month's 1st sits two cells in, the last month's one.
	if first.Blanks != 2 || last.Blanks != 1 {
		t.Errorf("blanks: first %d, last %d", first.Blanks, last.Blanks)
	}
	dec := last
	if dec.Name != "December" || dec.Chip != "December" || dec.Caption != "Pages read each day, December 2026" || len(dec.Days) != 31 {
		t.Errorf("December: %q %q %q %d days", dec.Name, dec.Chip, dec.Caption, len(dec.Days))
	}
	shades := map[int]int{}
	for i, d := range dec.Days {
		shades[i+1] = d.Shade
	}
	for day, want := range map[int]int{1: 4, 2: 3, 3: 3, 4: 2, 5: 2, 6: 1, 7: 0, 8: 0, 9: 1, 10: 2, 11: 0, 12: 0, 31: 0} {
		if shades[day] != want {
			t.Errorf("shade on %d Dec = %d, want %d", day, shades[day], want)
		}
	}
	labels := map[int]string{
		1: "1 Dec 2026: 35 pages", 7: "7 Dec 2026: rest day", 9: "9 Dec 2026: 5 pages",
		11: "11 Dec 2026, today: no pages yet", 12: "12 Dec 2026: still to come",
	}
	for day, want := range labels {
		if got := dec.Days[day-1].Label; got != want {
			t.Errorf("label of %d Dec = %q, want %q", day, got, want)
		}
	}
	if !dec.Days[10].Today || dec.Days[10].ToCome || !dec.Days[11].ToCome || dec.Days[9].Today {
		t.Error("the flags for today and for days to come")
	}
	// The table lists the counted days only; today reads "Not logged yet".
	if len(dec.Rows) != 11 {
		t.Fatalf("December's table has %d rows", len(dec.Rows))
	}
	for i, want := range []api.DlTableRow{
		{DateText: "1 Dec", Pages: "35", Amount: "35 or more"},
		{DateText: "2 Dec", Pages: "34", Amount: "20–34 pages"},
		{DateText: "7 Dec", Pages: "0", Amount: "Rest day"},
		{DateText: "10 Dec", Pages: "11", Amount: "10–19 pages"},
		{DateText: "11 Dec (today)", Pages: "0", Amount: "Not logged yet"},
	} {
		row := dec.Rows[[]int{0, 1, 6, 9, 10}[i]]
		if row.DateText != want.DateText || row.Pages != want.Pages || row.Amount != want.Amount {
			t.Errorf("table row %d = %+v, want %+v", i, row, want)
		}
	}
	if got := fmt.Sprint(v.Calendar.Rows); got != "[[2026-07 2026-08 2026-09 2026-10 2026-11 2026-12]]" {
		t.Errorf("rows of months = %s", got)
	}
}

func TestCalendarRowsAfterJanuary(t *testing.T) {
	d := MadeUp()
	d.Sessions = nil
	w := Build(d, testNow.AddDate(0, 1, 20)) // 31 Jan 2027
	cal := w.DailyLog().Calendar
	if len(cal.Months) != 7 || cal.Months[6].Chip != "January 2027" || cal.Months[0].Chip != "July 2026" {
		t.Fatalf("months %d, chips %q … %q", len(cal.Months), cal.Months[0].Chip, cal.Months[len(cal.Months)-1].Chip)
	}
	if got := fmt.Sprint(cal.Rows); got != "[[2027-01] [2026-07 2026-08 2026-09 2026-10 2026-11 2026-12]]" {
		t.Errorf("half-year rows = %s", got)
	}
}

func TestADaysPopover(t *testing.T) {
	days := dailyWorld(t, nil).DailyLog().Days
	if len(days) != 164 {
		t.Errorf("%d days", len(days))
	}
	d := days["2026-12-10"]
	if d.Heading != "10 Dec" || d.Meta != "Thursday · day 163 · 11 pages" || d.Empty != nil || len(d.Sessions) != 1 {
		t.Fatalf("10 Dec: %+v", d)
	}
	if got := d.Sessions[0]; got.Title != "The Last Tea of Summer" || got.Range != "p. 15–25" || got.Pages != "11" ||
		got.Line != "Side story · Chapter 2–3 · finishes Chapter 2" {
		t.Errorf("10 Dec's session: %+v", got)
	}
	nine := days["2026-12-09"]
	if len(nine.Sessions) != 2 || nine.Sessions[1].Line != "Volume · Re-read · Estimated" || nine.Meta != "Wednesday · day 162 · 5 pages" {
		t.Errorf("9 Dec: %+v", nine)
	}
	if rest := days["2026-12-08"]; rest.Empty == nil || *rest.Empty != "No sessions on this day." || rest.Meta != "Tuesday · day 161 · rest day" {
		t.Errorf("8 Dec: %+v", rest)
	}
	if today := days["2026-12-11"]; today.Empty == nil || *today.Empty != "Nothing logged yet today." || today.Meta != "Friday · day 164 · today" {
		t.Errorf("today: %+v", today)
	}
}

func TestTheDiary(t *testing.T) {
	v := dailyWorld(t, nil).DailyLog()
	if v.Diary.Current.Key != "2026-12" || v.Diary.Current.Name != "December 2026" {
		t.Errorf("current month: %+v", v.Diary.Current)
	}
	var keys []string
	for _, e := range v.Diary.Current.Page.Entries {
		keys = append(keys, e.Key)
	}
	want := "2026-12-10 2026-12-09 rest-2026-12-08 2026-12-06 2026-12-05 2026-12-04 2026-12-03 2026-12-02 2026-12-01"
	if strings.Join(keys, " ") != want || v.Diary.Current.Page.More != nil {
		t.Errorf("December's diary:\n got %v\nwant %s", keys, want)
	}
	entries := v.Diary.Current.Page.Entries
	if text := *entries[2].Text; text != "2 rest days · 7–8 Dec" {
		t.Errorf("rest line = %q", text)
	}
	first := entries[0]
	if *first.Heading != "10 Dec" || *first.Meta != "Thursday · day 163 · 11 pages" || *first.Shade != 2 || first.Date.String() != "2026-12-10" {
		t.Errorf("10 Dec: %+v", first)
	}
	s := (*first.Sessions)[0]
	if s.Id != "j" || s.Title != "The Last Tea of Summer" || s.Kind != "Side story" || s.Range != "p. 15–25" || s.Pages != "11" ||
		s.PagesLine != "p. 15–25 · 11 pages" || *s.Chapters != "Chapter 2–3 · finishes Chapter 2" || s.Meta != "Side story · 10 Dec 2026 · day 163" {
		t.Errorf("10 Dec's session: %+v", s)
	}
	// The mini ribbon: 14 earlier pages, to page 25 of a 30-page story.
	if r := s.Ribbon; r == nil || r.Done != 14 || r.To != 25 || r.Total != 30 || r.Reread {
		t.Errorf("ribbon: %+v", s.Ribbon)
	}
	nine := (*entries[1].Sessions)[1]
	if nine.Note == nil || *nine.Note != "A made-up note" || !nine.Reread || !nine.Estimated || nine.Version != 1 {
		t.Errorf("9 Dec's second session: %+v", nine)
	}
	if got := fmt.Sprint(v.Diary.Folded); !strings.Contains(got, "November 2026") || len(v.Diary.Folded) != 5 {
		t.Errorf("folded months: %d", len(v.Diary.Folded))
	}
	if v.Diary.Folded[0].Key != "2026-11" || v.Diary.Folded[0].Line != "No reading days" ||
		v.Diary.Folded[4].Name != "July 2026" || v.Diary.Folded[4].Line != "1 reading day · 5 pages" {
		t.Errorf("folded: %+v", v.Diary.Folded)
	}
}

func TestADiaryWithoutAChapterMapHasNoChapterLine(t *testing.T) {
	v := dailyWorld(t, func(d *Data) { delete(d.Maps, "story-10") }).DailyLog()
	s := (*v.Diary.Current.Page.Entries[0].Sessions)[0]
	if s.Chapters != nil {
		t.Errorf("chapters = %q", *s.Chapters)
	}
	if line := v.Days["2026-12-10"].Sessions[0].Line; line != "Side story" {
		t.Errorf("the popover's line = %q", line)
	}
}

// novemberWorld reads every day of November but the 1st, 2nd, 9th and 10th (28 − 2 = 26 reading
// days: 30 down to 11 are 20 days, then 8 down to 3 are 6).
func novemberWorld(t *testing.T) *World {
	return dailyWorld(t, func(d *Data) {
		d.Sessions = nil
		for day := 3; day <= 30; day++ {
			if day == 9 || day == 10 {
				continue
			}
			d.Sessions = append(d.Sessions, dl(fmt.Sprintf("2026-11-%02d", day), fmt.Sprintf("n%d", day), "volume-1", day*10, day*10+4))
		}
	})
}

func diaryKeys(p api.DlDiaryPage) string {
	var keys []string
	for _, e := range p.Entries {
		keys = append(keys, strings.TrimPrefix(e.Key, "2026-11-"))
	}
	return strings.Join(keys, " ")
}

func TestTheDiaryPagesTwentyDaysAtATime(t *testing.T) {
	w := novemberWorld(t)
	first, err := w.DiaryPage("2026-11", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if got := diaryKeys(first); got != "30 29 28 27 26 25 24 23 22 21 20 19 18 17 16 15 14 13 12 11" {
		t.Errorf("first page: %s", got)
	}
	if first.More == nil || first.More.Label != "Show the other 6 days" || first.More.Before.String() != "2026-11-11" {
		t.Fatalf("more: %+v", first.More)
	}
	// The rest line between the page's last day and the next older one leads the next page;
	// the month's trailing rest line ends the last one.
	next, err := w.DiaryPage("2026-11", "2026-11-11", "")
	if err != nil {
		t.Fatal(err)
	}
	if got := diaryKeys(next); got != "rest-2026-11-10 08 07 06 05 04 03 rest-2026-11-02" || next.More != nil {
		t.Errorf("second page: %s more=%v", got, next.More)
	}
	if *next.Entries[0].Text != "2 rest days · 9–10 Nov" || *next.Entries[7].Text != "2 rest days · 1–2 Nov" {
		t.Errorf("rest lines: %q, %q", *next.Entries[0].Text, *next.Entries[7].Text)
	}
	// A day deleted since the page was asked for makes no gap or repeat: it continues after the date.
	again, _ := w.DiaryPage("2026-11", "2026-11-12", "")
	if got := diaryKeys(again); !strings.HasPrefix(got, "11 rest-2026-11-10 08") {
		t.Errorf("after 12 Nov: %s", got)
	}
	// "Show this day in the diary": every reading day down to it, rounded up to whole steps.
	through, _ := w.DiaryPage("2026-11", "", "2026-11-08")
	if through.More != nil || len(through.Entries) != 28 { // 26 days + 2 rest lines
		t.Errorf("through 8 Nov: %d lines, more %v", len(through.Entries), through.More)
	}
	top, _ := w.DiaryPage("2026-11", "2026-11-11", "2026-11-30") // through wins
	if diaryKeys(top) != diaryKeys(first) || top.More == nil {
		t.Errorf("through 30 Nov: %s", diaryKeys(top))
	}
	// A day that isn't a reading day of the month gives the first page.
	odd, _ := w.DiaryPage("2026-11", "", "2026-11-09")
	if diaryKeys(odd) != diaryKeys(first) {
		t.Errorf("through a rest day: %s", diaryKeys(odd))
	}
}

func TestADiaryPageEndingOnAnExactStepHasNoMore(t *testing.T) {
	w := dailyWorld(t, func(d *Data) {
		d.Sessions = nil
		for day := 1; day <= 20; day++ {
			d.Sessions = append(d.Sessions, dl(fmt.Sprintf("2026-11-%02d", day), fmt.Sprintf("n%d", day), "volume-1", day, day))
		}
	})
	page, _ := w.DiaryPage("2026-11", "", "")
	days := 0
	for _, e := range page.Entries {
		if e.Kind == api.DlDiaryEntryKindDay {
			days++
		}
	}
	if days != 20 || page.More != nil || len(page.Entries) != 21 { // the month's 20 days and the rest line over 21–30 Nov
		t.Errorf("%d days in %d lines, more %v", days, len(page.Entries), page.More)
	}
	one := dailyWorld(t, func(d *Data) {
		d.Sessions = nil
		for day := 1; day <= 21; day++ {
			d.Sessions = append(d.Sessions, dl(fmt.Sprintf("2026-11-%02d", day), fmt.Sprintf("n%d", day), "volume-1", day, day))
		}
	})
	page, _ = one.DiaryPage("2026-11", "", "")
	if page.More == nil || page.More.Label != "Show the other day" {
		t.Errorf("more: %+v", page.More)
	}
}

func TestADiaryPageOfAMonthThatIsntThere(t *testing.T) {
	w := dailyWorld(t, nil)
	for _, c := range []struct{ month, before, through string }{
		{"2027-01", "", ""}, {"2026-06", "", ""}, {"2026-13", "", ""}, {"nope", "", ""}, {"", "", ""},
		{"2026-12", "yesterday", ""}, {"2026-12", "", "2026-02-30"}, {"2026-12", "'; --", ""},
	} {
		if _, err := w.DiaryPage(c.month, c.before, c.through); !errors.Is(err, ErrNotFound) {
			t.Errorf("%+v: err = %v, want not found", c, err)
		}
	}
	if _, err := w.DiaryPage("2026-07", "", ""); err != nil {
		t.Errorf("the first month: %v", err)
	}
}

func TestTheTrashIsWordedAndCountsNowhere(t *testing.T) {
	without := dailyWorld(t, nil).DailyLog()
	with := dailyWorld(t, func(d *Data) {
		d.Trash = []Trashed{
			{ID: "t1", Version: 3, Work: "story-10", From: 1, To: 5, DeletedOn: calendar.MustParse("2026-12-09")},
			{ID: "t2", Version: 2, Work: "volume-1", From: 8, To: 8, DeletedOn: calendar.MustParse("2026-12-01")},
		}
	}).DailyLog()
	if with.Trash.Label != "Recently deleted (2)" || without.Trash.Label != "Recently deleted (0)" || len(without.Trash.Items) != 0 {
		t.Errorf("labels: %q, %q", with.Trash.Label, without.Trash.Label)
	}
	if got := with.Trash.Items[0]; got.Id != "t1" || got.Version != 3 || got.Title != "The Last Tea of Summer" || got.Line != "p. 1–5 · deleted 9 Dec" {
		t.Errorf("first item: %+v", got)
	}
	if got := with.Trash.Items[1]; got.Title != "Volume 1" || got.Line != "p. 8 · deleted 1 Dec" {
		t.Errorf("second item: %+v", got)
	}
	with.Trash, without.Trash = api.DlTrash{}, api.DlTrash{}
	if !reflect.DeepEqual(with, without) {
		t.Error("a session in the Trash changed the page's numbers")
	}
}

func TestTheWordsOfARestore(t *testing.T) {
	w := dailyWorld(t, nil)
	for _, c := range []struct {
		work     string
		from, to int
		overlaps bool
		want     string
	}{
		{"story-10", 5, 9, false, "Session restored"},
		{"story-10", 5, 9, true, "Session restored. Pages 5–9 of The Last Tea of Summer now count twice."},
		{"volume-1", 12, 12, true, "Session restored. Page 12 of Volume 1 now counts twice."},
		{"volume-1", 1200, 1300, true, "Session restored. Pages 1,200–1,300 of Volume 1 now count twice."},
	} {
		if got := w.RestoredMessage(c.work, c.from, c.to, c.overlaps); got != c.want {
			t.Errorf("%+v: %q, want %q", c, got, c.want)
		}
	}
}

func TestTheDailyLogHoldsNoHiddenNames(t *testing.T) {
	for _, w := range []*World{dailyWorld(t, nil), novemberWorld(t)} {
		raw, err := json.Marshal(w.DailyLog())
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(raw), "CANARY#") {
			t.Error("the Daily Log's view holds a hidden value")
		}
	}
}
