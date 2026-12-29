package views

import (
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The Daily Log (phase 28, D10; Bobi's picks in docs/design/daily-log-picks.md).
// Every number comes from the rules engine (journey.DailyStats, journey.Shade)
// and every word is written here, so the web app only shows them: the header's
// line, the strip, the calendar with each cell's label, a tapped day, the diary
// by month and the Trash. Sessions in the Trash are not in the World's sessions,
// so they count in nothing.

// DiaryStep is how many reading days the diary shows at a time (picks, 15).
const DiaryStep = 20

var monthNames = [...]string{
	"January", "February", "March", "April", "May", "June",
	"July", "August", "September", "October", "November", "December",
}

// amountWords are the table view's words for each shade.
var amountWords = [...]string{"Rest day", "1–9 pages", "10–19 pages", "20–34 pages", "35 or more"}

var monthKeyPattern = regexp.MustCompile(`^[0-9]{4}-(0[1-9]|1[0-2])$`)

// count is "1 day", "14 days".
func count(n int, singular string) string {
	if n == 1 {
		return whole(n) + " " + singular
	}
	return whole(n) + " " + singular + "s"
}

// fixed writes a decimal rounded half away from zero to the given places,
// with thousands commas ("1,204.5"): the web app's formatDecimal of rounding.Fixed.
func fixed(d decimal.Decimal, places int32) string {
	text := rounding.Fixed(d, places)
	intPart, rest, _ := strings.Cut(text, ".")
	n, err := strconv.Atoi(intPart)
	if err != nil {
		return text
	}
	if rest == "" {
		return whole(n)
	}
	return whole(n) + "." + rest
}

// pageRange is "p. 95–106", or "p. 26" for a single page.
func pageRange(from, to int) string {
	if to == from {
		return "p. " + whole(from)
	}
	return "p. " + span(from, to)
}

// monthTitle is "December 2026" for the key "2026-12".
func monthTitle(key string) string {
	n, _ := strconv.Atoi(key[5:7])
	return monthNames[n-1] + " " + key[:4]
}

// dailyLog is one request's working: the days, their sessions and the words.
type dailyLog struct {
	w      *World
	st     journey.Stats
	first  calendar.Date
	onDate map[calendar.Date][]int // date → indexes into w.d.Sessions, in log order
	maps   map[string]*chapters.Map
	months []string // the counted months, oldest first
}

func (w *World) dailyLog() *dailyLog {
	d := &dailyLog{
		w: w, st: journey.DailyStats(w.start, w.d.Settings.StatsFromDay, w.today, w.sessions),
		onDate: map[calendar.Date][]int{}, maps: map[string]*chapters.Map{},
	}
	d.first = w.today
	if len(d.st.Days) > 0 {
		d.first = d.st.Days[0].Date
	}
	for i, s := range w.d.Sessions {
		d.onDate[s.Date] = append(d.onDate[s.Date], i)
	}
	y, m := d.first.Year(), d.first.Month()
	for y < w.today.Year() || (y == w.today.Year() && m <= w.today.Month()) {
		d.months = append(d.months, calendar.New(y, m, 1).MonthKey())
		if m == time.December {
			y, m = y+1, time.January
		} else {
			m++
		}
	}
	return d
}

func (d *dailyLog) pages(date calendar.Date) int {
	n := 0
	for _, i := range d.onDate[date] {
		n += d.w.d.Sessions[i].To - d.w.d.Sessions[i].From + 1
	}
	return n
}

func (d *dailyLog) todayLogged() bool { return d.pages(d.w.today) > 0 }

// sessionTitle is the item's name as the app shows it: "Volume 5", or the work's title.
func (w *World) sessionTitle(work string) string {
	if v, ok := w.volByWork[work]; ok {
		return "Volume " + strconv.Itoa(v.Number)
	}
	return w.d.Works[work].Title
}

// kindWord is "Volume", "Side story" or "Something else".
func (w *World) kindWord(work string) string {
	if _, ok := w.volByWork[work]; ok {
		return "Volume"
	}
	if w.d.Works[work].Kind == "side_story" {
		return "Side story"
	}
	return "Something else"
}

// chapterLine is the session's chapter line, empty without a chapter map.
func (d *dailyLog) chapterLine(work string, from, to int) string {
	m, seen := d.maps[work]
	if !seen {
		if book, ok := d.w.asWork(work); ok {
			if found, _, ok := d.w.chapterMap(book); ok {
				m = &found
			}
		}
		d.maps[work] = m
	}
	if m == nil {
		return ""
	}
	return m.SessionLine(from, to)
}

// diarySession words one session for the diary and the session popover.
func (d *dailyLog) diarySession(i int) api.DlDiarySession {
	s := d.w.d.Sessions[i]
	n := s.To - s.From + 1
	kind := d.w.kindWord(s.Work)
	out := api.DlDiarySession{
		Id: s.ID, Version: s.Version, Title: d.w.sessionTitle(s.Work), Kind: kind,
		Range: pageRange(s.From, s.To), Pages: whole(n), Reread: s.Reread, Estimated: s.Guessed,
		Meta:      kind + " · " + s.Date.Display() + " · day " + whole(journey.DayNumber(d.w.start, s.Date)),
		PagesLine: pageRange(s.From, s.To) + " · " + pagesText(n),
	}
	if line := d.chapterLine(s.Work, s.From, s.To); line != "" {
		out.Chapters = &line
	}
	if s.Note != "" {
		note := s.Note
		out.Note = &note
	}
	if book, ok := d.w.asWork(s.Work); ok && book.LastPage > 0 {
		first := max(book.FirstTextPage, 1)
		if total := book.LastPage - first + 1; total > 0 {
			out.Ribbon = &api.DlRibbon{
				Done: max(s.From-first, 0), To: min(max(s.To-first+1, 0), total), Total: total, Reread: s.Reread,
			}
		}
	}
	return out
}

func (d *dailyLog) dayMeta(date calendar.Date) string {
	tail := "rest day"
	switch p := d.pages(date); {
	case p > 0:
		tail = pagesText(p)
	case date == d.w.today:
		tail = "today"
	}
	return date.Weekday().String() + " · day " + whole(journey.DayNumber(d.w.start, date)) + " · " + tail
}

// --- The view ---------------------------------------------------------------------------

// DailyLog is the Daily Log's whole page.
func (w *World) DailyLog() api.DailyLogView {
	d := w.dailyLog()
	st := d.st
	subtitle := "No reading days yet"
	if st.ReadingDays > 0 {
		subtitle = count(st.ReadingDays, "reading day") + " out of " + whole(st.DaysCounted)
	}
	current := w.today.MonthKey()
	return api.DailyLogView{
		Today: wire.NewDate(w.today), ReadingPosition: w.position, Subtitle: subtitle,
		FirstDay: st.TotalPages == 0 && st.DaysCounted <= 1,
		Strip:    d.strip(), Calendar: d.calendar(), Days: d.days(),
		Diary: api.DlDiary{
			Current: api.DlCurrentMonth{Key: current, Name: monthTitle(current), Page: d.diaryPage(current, "", "")},
			Folded:  d.folded(current),
		},
		Trash: w.trash(),
	}
}

func (d *dailyLog) strip() api.DlStrip {
	w, st := d.w, d.st
	logged := d.todayLogged()

	seven := "Last 7 days: no pages yet"
	if st.TotalPages > 0 {
		seven = "Last 7 days: " + fixed(st.Last7DaysPace, journey.PaceDecimals) + " pages a day"
	}
	perDay := "No reading days yet"
	if st.PagesPerReadingDay.Valid {
		perDay = fixed(st.PagesPerReadingDay.Decimal, journey.PaceDecimals) + " per reading day"
	}
	best := "Best day: none yet"
	if st.BestDay.Pages > 0 {
		best = "Best day: " + whole(st.BestDay.Pages) + " · " + st.BestDay.Date.Display()
	}

	// The streak's lights: the last 14 counted days, oldest first.
	last := st.Days
	if len(last) > 14 {
		last = last[len(last)-14:]
	}
	lights := make([]api.DlStreakTileLights, 0, len(last))
	lit := 0
	for _, day := range last {
		switch {
		case day.Pages > 0:
			lights = append(lights, "lit")
			lit++
		case day.Date == w.today:
			lights = append(lights, "today-unlogged")
		default:
			lights = append(lights, "rest")
		}
	}
	label := "Last " + count(len(last), "day") + ": " + count(lit, "reading day") + ", today not logged yet"
	switch {
	case logged:
		label = "Last " + count(len(last), "day") + ": " + count(lit, "reading day") + ", including today"
	case len(last) == 1:
		label = "Today: not logged yet"
	}
	streakUnit, streakLine := "days now", "Today counts once you log"
	if st.CurrentStreak == 1 {
		streakUnit = "day now"
	}
	if logged {
		streakLine = "Today is counted"
	}

	return api.DlStrip{
		Today: api.DlStripTile{
			Label: "Today", Value: "Day " + whole(journey.DayNumber(w.start, w.today)),
			Lines: []string{w.today.Display(), seven}, Info: w.weekInfo(st),
		},
		Streaks: api.DlStreakTile{
			Label: "Streaks", Value: whole(st.CurrentStreak), Unit: streakUnit, Info: streakInfo(st),
			Lines:  []string{"Longest: " + count(st.LongestStreak, "day"), streakLine},
			Lights: lights, LightsLabel: label,
		},
		Days: api.DlStripTile{
			Label: "Days", Value: whole(st.ReadingDays), Unit: "reading",
			Lines: []string{count(st.RestDays, "rest day"), "of " + count(st.DaysCounted, "day") + " counted"},
		},
		Pages: api.DlStripTile{
			Label: "Pages", Value: whole(st.TotalPages), Unit: "in total",
			Lines: []string{perDay, best},
		},
	}
}

// --- The calendar ---------------------------------------------------------------------

func (d *dailyLog) cellLabel(date calendar.Date) string {
	p := d.pages(date)
	switch {
	case date.After(d.w.today):
		return date.Display() + ": still to come"
	case date == d.w.today && p > 0:
		return date.Display() + ", today: " + pagesText(p)
	case date == d.w.today:
		return date.Display() + ", today: no pages yet"
	case p > 0:
		return date.Display() + ": " + pagesText(p)
	}
	return date.Display() + ": rest day"
}

// datesOf lists a month's dates from the first counted day on (all of them,
// including the days still to come in the current month).
func (d *dailyLog) datesOf(key string) []calendar.Date {
	y, _ := strconv.Atoi(key[:4])
	m, _ := strconv.Atoi(key[5:7])
	var out []calendar.Date
	for date := calendar.New(y, time.Month(m), 1); date.MonthKey() == key; date = date.AddDays(1) {
		if !date.Before(d.first) {
			out = append(out, date)
		}
	}
	return out
}

func (d *dailyLog) calendar() api.DlCalendar {
	manyYears := false
	for _, k := range d.months {
		if k[:4] != d.months[0][:4] {
			manyYears = true
		}
	}
	out := api.DlCalendar{Months: []api.DlCalendarMonth{}, Rows: [][]string{}}
	var halves []string // each half-year, oldest first, as "2026-1"
	byHalf := map[string][]string{}
	for _, key := range d.months {
		dates := d.datesOf(key)
		n, _ := strconv.Atoi(key[5:7])
		name := monthNames[n-1]
		chip := name
		if manyYears {
			chip = monthTitle(key)
		}
		month := api.DlCalendarMonth{
			Key: key, Name: name, Caption: "Pages read each day, " + monthTitle(key), Chip: chip,
			Days: []api.DlCalendarDay{}, Rows: []api.DlTableRow{},
		}
		if len(dates) > 0 { // weeks start on Monday
			month.Blanks = (int(dates[0].Weekday()) + 6) % 7
		}
		for _, date := range dates {
			p := d.pages(date)
			shade := journey.Shade(p)
			if date.After(d.w.today) {
				shade = 0
			}
			month.Days = append(month.Days, api.DlCalendarDay{
				Date: wire.NewDate(date), Shade: shade, Label: d.cellLabel(date),
				Today: date == d.w.today, ToCome: date.After(d.w.today),
			})
			if date.After(d.w.today) {
				continue
			}
			row := api.DlTableRow{Date: wire.NewDate(date), DateText: date.Short(), Pages: whole(p), Amount: amountWords[shade]}
			if date == d.w.today {
				row.DateText += " (today)"
				if p == 0 {
					row.Amount = "Not logged yet"
				}
			}
			month.Rows = append(month.Rows, row)
		}
		out.Months = append(out.Months, month)

		half := key[:4] + "-1"
		if n > 6 {
			half = key[:4] + "-2"
		}
		if _, ok := byHalf[half]; !ok {
			halves = append(halves, half)
		}
		byHalf[half] = append(byHalf[half], key)
	}
	for i := len(halves) - 1; i >= 0; i-- { // the laptop's rows: half-years, newest first
		out.Rows = append(out.Rows, byHalf[halves[i]])
	}
	return out
}

// --- A tapped day -----------------------------------------------------------------------

func (d *dailyLog) days() map[string]api.DlDayDetail {
	out := map[string]api.DlDayDetail{}
	for _, day := range d.st.Days {
		detail := api.DlDayDetail{
			Date: wire.NewDate(day.Date), Heading: day.Date.Short(), Meta: d.dayMeta(day.Date),
			Sessions: []api.DlDaySession{},
		}
		for _, i := range d.onDate[day.Date] {
			ds := d.diarySession(i)
			parts := []string{ds.Kind}
			if ds.Chapters != nil {
				parts = append(parts, *ds.Chapters)
			}
			if ds.Reread {
				parts = append(parts, "Re-read")
			}
			if ds.Estimated {
				parts = append(parts, "Estimated")
			}
			detail.Sessions = append(detail.Sessions, api.DlDaySession{
				Id: ds.Id, Title: ds.Title, Range: ds.Range, Pages: ds.Pages, Line: strings.Join(parts, " · "),
			})
		}
		if len(detail.Sessions) == 0 {
			empty := "No sessions on this day."
			if day.Date == d.w.today {
				empty = "Nothing logged yet today."
			}
			detail.Empty = &empty
		}
		out[day.Date.String()] = detail
	}
	return out
}

// --- The diary ------------------------------------------------------------------------

// restLine is "2 rest days · 13–14 Dec" or "1 rest day · 8 Dec"; run is newest first.
func restLine(run []calendar.Date) string {
	newest, oldest := run[0], run[len(run)-1]
	if len(run) == 1 {
		return "1 rest day · " + oldest.Short()
	}
	return count(len(run), "rest day") + " · " + strconv.Itoa(oldest.Day()) + "–" + newest.Short()
}

// monthEntries is a month's whole diary, newest first: its reading days with
// the rest days between them as one line each. Today counts as a rest day in
// the numbers until it has a session, but the diary leaves it out.
func (d *dailyLog) monthEntries(key string) []api.DlDiaryEntry {
	var dates []calendar.Date // newest first
	for _, date := range d.datesOf(key) {
		if date.After(d.w.today) || (date == d.w.today && !d.todayLogged()) {
			continue
		}
		dates = append([]calendar.Date{date}, dates...)
	}
	var out []api.DlDiaryEntry
	var run []calendar.Date
	flush := func() {
		if len(run) > 0 {
			text := restLine(run)
			out = append(out, api.DlDiaryEntry{Kind: api.DlDiaryEntryKindRest, Key: "rest-" + run[0].String(), Text: &text})
		}
		run = nil
	}
	for _, date := range dates {
		p := d.pages(date)
		if p == 0 {
			run = append(run, date)
			continue
		}
		flush()
		heading, meta, shade := date.Short(), d.dayMeta(date), journey.Shade(p)
		day := wire.NewDate(date)
		sessions := []api.DlDiarySession{}
		for _, i := range d.onDate[date] {
			sessions = append(sessions, d.diarySession(i))
		}
		out = append(out, api.DlDiaryEntry{
			Kind: api.DlDiaryEntryKindDay, Key: date.String(), Date: &day, Heading: &heading, Meta: &meta,
			Shade: &shade, Sessions: &sessions,
		})
	}
	flush()
	return out
}

// diaryPage cuts a page of a month's diary. Without before or through it
// starts at the newest day; with before (a date) at the next older reading
// day, with the rest line that leads to it; with through (a date) it runs
// down to that day, rounded up to a whole number of steps. A page ends at its
// last reading day, but takes the month's trailing rest line when no more
// days follow.
func (d *dailyLog) diaryPage(key, before, through string) api.DlDiaryPage {
	all := d.monthEntries(key)
	isDay := func(i int) bool { return all[i].Kind == api.DlDiaryEntryKindDay }
	start, limit := 0, DiaryStep
	switch {
	case through != "":
		n := 0
		for i := range all {
			if !isDay(i) {
				continue
			}
			n++
			if all[i].Key == through {
				limit = (n + DiaryStep - 1) / DiaryStep * DiaryStep
				break
			}
		}
	case before != "":
		start = len(all)
		for i := range all {
			if isDay(i) && all[i].Key < before { // plain dates compare as text
				start = i
				if i > 0 && !isDay(i-1) {
					start = i - 1 // the rest line that leads to this day
				}
				break
			}
		}
	}
	end, shown := start, 0
	for end < len(all) {
		if isDay(end) {
			if shown == limit {
				break
			}
			shown++
		} else if shown == limit && end+1 < len(all) {
			break // a rest line between this page's last day and an older one leads the next page
		}
		end++
	}
	page := api.DlDiaryPage{Entries: append([]api.DlDiaryEntry{}, all[start:end]...)}
	left, lastDay := 0, ""
	for i := end; i < len(all); i++ {
		if isDay(i) {
			left++
		}
	}
	for i := end - 1; i >= start && lastDay == ""; i-- {
		if isDay(i) {
			lastDay = all[i].Key
		}
	}
	if date, err := calendar.Parse(lastDay); left > 0 && err == nil {
		label := "Show the other " + whole(left) + " days"
		if left == 1 {
			label = "Show the other day"
		}
		page.More = &api.DlMore{Label: label, Before: wire.NewDate(date)}
	}
	return page
}

// DiaryPage is one page of a month's diary (GET /views/daily-log/diary).
// A month that isn't a counted month, and a malformed month or date, are
// "not found".
func (w *World) DiaryPage(month, before, through string) (api.DlDiaryPage, error) {
	d := w.dailyLog()
	found := false
	for _, key := range d.months {
		found = found || key == month
	}
	if !monthKeyPattern.MatchString(month) || !found {
		return api.DlDiaryPage{}, ErrNotFound
	}
	for _, text := range []string{before, through} {
		if text == "" {
			continue
		}
		if _, err := calendar.Parse(text); err != nil {
			return api.DlDiaryPage{}, ErrNotFound
		}
	}
	if through != "" { // through wins
		before = ""
	}
	return d.diaryPage(month, before, through), nil
}

// folded lists the earlier months, newest first, each with its line.
func (d *dailyLog) folded(current string) []api.DlFoldedMonth {
	out := []api.DlFoldedMonth{}
	for i := len(d.months) - 1; i >= 0; i-- {
		key := d.months[i]
		if key == current {
			continue
		}
		reading, pages := 0, 0
		for _, date := range d.datesOf(key) {
			if p := d.pages(date); p > 0 && !date.After(d.w.today) {
				reading++
				pages += p
			}
		}
		line := "No reading days"
		if reading > 0 {
			line = count(reading, "reading day") + " · " + pagesText(pages)
		}
		out = append(out, api.DlFoldedMonth{Key: key, Name: monthTitle(key), Line: line})
	}
	return out
}

// --- The Trash -------------------------------------------------------------------------

func (w *World) trash() api.DlTrash {
	out := api.DlTrash{Label: "Recently deleted (" + whole(len(w.d.Trash)) + ")", Items: []api.DlTrashItem{}}
	for _, t := range w.d.Trash {
		out.Items = append(out.Items, api.DlTrashItem{
			Id: t.ID, Version: t.Version, Title: w.sessionTitle(t.Work),
			Line: pageRange(t.From, t.To) + " · deleted " + t.DeletedOn.Short(),
		})
	}
	return out
}

// --- Words for the snackbar --------------------------------------------------------------

// Snackbar words of deleting and restoring (picks, "Words").
const (
	DeletedWords  = "Session deleted"
	RestoredWords = "Session restored"
)

// RestoredMessage is the snackbar's words after a restore: "Session
// restored", with the pages that now count twice when it shares some with
// another session of the same item on the same day (phase 25's overlap
// rule; Restore never refuses it).
func (w *World) RestoredMessage(work string, overlapFrom, overlapTo int, overlaps bool) string {
	if !overlaps {
		return RestoredWords
	}
	title := w.sessionTitle(work)
	if overlapFrom == overlapTo {
		return RestoredWords + ". Page " + whole(overlapFrom) + " of " + title + " now counts twice."
	}
	return RestoredWords + ". Pages " + span(overlapFrom, overlapTo) + " of " + title + " now count twice."
}
