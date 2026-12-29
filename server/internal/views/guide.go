package views

import (
	"strconv"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
)

// How it's calculated (phase 65, docs/design/how-its-calculated-picks.md):
// every topic with its sentences and an example from today's real numbers.
//
// The examples are never worked out a second time: they come from the
// functions behind the pages they explain (DailyStats, statsPage,
// ItemProgress, journeyPage), and guide_test.go compares each one with its
// page. The sentences are the picks', word for word. A place on a drawing is a
// percent; the page only stretches the drawing to the width it has.

const (
	// streakDays is how many of the last days the streak's drawing has.
	streakDays = 14
	// paceBoxes is how many days the pace's drawing has at most, the last one
	// included.
	paceBoxes = 11
	// longBook is the most days a volume's drawing should have, if another
	// volume can be the example.
	longBook = 40
)

// The narrowest pieces, in percent, that still hold a volume's name, its
// number, or a number of pages.
const (
	nameFits   = 22
	numberFits = 5
	pagesFit   = 9
)

const (
	waitForPages  = "Your example appears here once you’ve logged some pages."
	waitForVolume = "Your example appears here once you’ve finished a volume."
	waitForArc    = "Your example appears here once you’ve finished an arc."
)

// guide is one request's working for the page.
type guide struct {
	w     *World
	today int // the journey day
	// stats are Stats' own numbers, and the Daily Log's.
	stats *statsPage
}

// Guide is the page How it's calculated.
func (w *World) Guide() api.GuideView {
	g := &guide{w: w, today: journey.DayNumber(w.start, w.today), stats: w.statsPage()}
	return api.GuideView{Topics: []api.GuideTopic{
		g.journeyDay(), g.pagesRead(), g.pace(), g.homeAndStats(),
		g.startedFinished(), g.arcs(), g.streaks(),
	}}
}

func guideMark(at, size decimal.Decimal) api.GuideMark {
	return api.GuideMark{At: coord(at), Size: coord(size)}
}

// waits puts a sentence in place of the example.
func waits(t api.GuideTopic, words string) api.GuideTopic {
	t.Waiting = &words
	return t
}

func (g *guide) journeyDay() api.GuideTopic {
	start, today := g.w.start, g.w.today
	d := api.GuideDrawing{
		Kind: api.GuideDrawingKindLine, Marks: []api.GuideMark{}, From: some(start.Short() + ", day 1"),
	}
	if g.today > 1 {
		d.To = some(today.Short() + ", day " + whole(g.today))
		// A tick a day at first, later one every ten or thirty days.
		step := 1
		switch {
		case g.today > 300:
			step = 30
		case g.today > 30:
			step = 10
		}
		for n := step; n < g.today-1; n += step {
			d.Marks = append(d.Marks, guideMark(percent(n, g.today-1), decimal.Zero))
		}
	}
	return api.GuideTopic{
		Id: "journey-day", Name: "Journey day", Drawing: &d,
		Lines: []string{today.Display() + " − " + start.Display() + " + 1 = " + whole(g.today)},
		Sentences: []string{
			"The day you started is day 1, so one is added at the end.",
			"Rest days count too.",
			"The app works this out for today, by the date in Sofia.",
		},
	}
}

func (g *guide) pagesRead() api.GuideTopic {
	t := api.GuideTopic{
		Id: "pages-read", Name: "Pages read", Lines: []string{},
		Sentences: []string{
			"Every page you log counts, from the volumes and from the side stories.",
			"A session from page 40 to page 52 is 13 pages, because both ends count.",
			"Pages you read again count in your daily figures, but they never move a book forward.",
		},
	}
	total := g.stats.stats.TotalPages
	if total == 0 {
		return waits(t, waitForPages)
	}
	var read threePages
	for _, day := range g.stats.pages {
		read.add(day)
	}
	d := api.GuideDrawing{Kind: api.GuideDrawingKindPieces, Marks: []api.GuideMark{}, From: some("Volumes"), To: some("Side stories")}
	other := read.all - read.volumes - read.side
	line, at := whole(read.volumes)+" + "+whole(read.side), decimal.Zero
	if other > 0 {
		// "Something else" is neither: a third piece, named in the key.
		line += " + " + whole(other)
		d.From, d.To = nil, nil
		d.Key = some("Volumes, side stories and something else, in this order")
	}
	for i, n := range []int{read.volumes, read.side, other} {
		if n == 0 {
			continue
		}
		size := percent(n, total)
		m := guideMark(at, size)
		if size.GreaterThanOrEqual(decimal.NewFromInt(pagesFit)) {
			m.Label = some(whole(n))
		}
		if i == 1 {
			m.Look = look(api.GuideMarkLookDashed)
		}
		d.Marks = append(d.Marks, m)
		at = at.Add(size)
	}
	t.Drawing, t.Lines = &d, []string{line + " = " + whole(total)}
	return t
}

func look(l api.GuideMarkLook) *api.GuideMarkLook { return &l }

func (g *guide) pace() api.GuideTopic {
	t := api.GuideTopic{
		Id: "pace", Name: "Pace", Lines: []string{},
		Sentences: []string{
			"Your pace shares all your pages out over every day of the journey, rest days too.",
			"Per reading day, only the days you read on count, so that figure is never lower.",
			"Only the answer you see is rounded.",
			"The app goes on with the exact number.",
		},
	}
	st := g.stats.stats
	if st.TotalPages == 0 {
		return waits(t, waitForPages)
	}
	each := paceText(st.TotalPages, g.today)
	d := api.GuideDrawing{
		Kind: api.GuideDrawingKindPace, Marks: []api.GuideMark{},
		Whole: some(pagesText(st.TotalPages)), From: some("day 1"),
	}
	boxes := min(g.today, paceBoxes)
	for i := range boxes {
		m := guideMark(percent(i, boxes), percent(1, boxes))
		m.Label = some(each)
		d.Marks = append(d.Marks, m)
	}
	if g.today > 1 {
		d.To = some("day " + whole(g.today))
	}
	if g.today > paceBoxes {
		d.More = some(true)
	}
	t.Drawing = &d
	t.Lines = append(t.Lines, whole(st.TotalPages)+" ÷ "+whole(g.today)+" = "+each+" a day")
	if st.PagesPerReadingDay.Valid {
		// Only the counted days' pages, as the figure itself has it.
		read := 0
		for _, day := range st.Days {
			read += day.Pages
		}
		t.Lines = append(t.Lines, whole(read)+" ÷ "+count(st.ReadingDays, "reading day")+" = "+
			fixed(st.PagesPerReadingDay.Decimal, journey.PaceDecimals))
	}
	return t
}

func (g *guide) homeAndStats() api.GuideTopic {
	t := api.GuideTopic{
		Id: "home-and-stats", Name: "Home and Stats", Lines: []string{},
		Sentences: []string{
			"The last 7 days are today and the six days before it, always shared out over 7.",
			"Weeks run from Monday to Sunday.",
			"A week that isn’t full yet, like the first and this one, is drawn lighter.",
			"The average score on Stats uses only stories with a score.",
		},
	}
	if g.stats.stats.TotalPages == 0 {
		return waits(t, waitForPages)
	}
	d := api.GuideDrawing{Kind: api.GuideDrawingKindBars, Marks: []api.GuideMark{}}
	sum, most := 0, 0
	var days [7]calendar.Date
	for i := range days {
		days[i] = g.w.today.AddDays(i - 6)
		n := g.stats.pages[days[i]].all
		sum += n
		most = max(most, n)
	}
	for i, day := range days {
		n := g.stats.pages[day].all
		m := guideMark(percent(i, len(days)), percent(n, most))
		m.Label, m.Under = some(whole(n)), some(day.Weekday().String()[:3])
		if n == 0 {
			m.Look = look(api.GuideMarkLookRest)
		}
		d.Marks = append(d.Marks, m)
	}
	t.Drawing = &d
	t.Lines = []string{whole(sum) + " ÷ 7 = " + fixed(g.stats.stats.Last7DaysPace, journey.PaceDecimals) + " a day"}
	return t
}

// bookExample is the finished volume the example is about: the one finished
// last that has a rest day and still fits the drawing, else the one finished
// last.
func (g *guide) bookExample() (number int, book journey.Progress) {
	rest := false
	for _, v := range g.w.volumes {
		p := g.w.progress(v.AsWork())
		if !p.LastPageLogged {
			continue
		}
		fits := len(p.DaysNotRead) > 0 && p.LastDay-p.ReadDay < longBook
		if number == 0 || (fits && !rest) || (fits == rest && p.LastDay >= book.LastDay) {
			number, book, rest = v.Number, p, fits
		}
	}
	return number, book
}

func (g *guide) startedFinished() api.GuideTopic {
	t := api.GuideTopic{
		Id: "started-finished-days", Name: "Started, finished, days", Lines: []string{},
		Sentences: []string{
			"A book starts on the day of its first session and is finished when you log its last page.",
			"The days in between that you didn’t read it are left out.",
			"So pages per day for one book means per day you read it.",
		},
	}
	number, book := g.bookExample()
	if number == 0 {
		return waits(t, waitForVolume)
	}
	rest := map[int]bool{}
	for _, day := range book.DaysNotRead {
		rest[day] = true
	}
	days := book.LastDay - book.ReadDay + 1
	d := api.GuideDrawing{Kind: api.GuideDrawingKindDots, Marks: []api.GuideMark{}, From: some(book.FirstDate.Short())}
	if days > 1 {
		d.To = some(book.LastDate.Short())
	}
	for i := range days {
		m := guideMark(percent(i, days), percent(1, days))
		if rest[book.ReadDay+i] {
			m.Look = look(api.GuideMarkLookRest)
		}
		d.Marks = append(d.Marks, m)
	}
	t.About, t.Drawing = some(volumeName(number)), &d
	t.Lines = []string{count(days, "day") + " − " + count(len(book.DaysNotRead), "rest day") + " = " + count(book.DaysTaken, "reading day")}
	return t
}

func (g *guide) arcs() api.GuideTopic {
	t := api.GuideTopic{
		Id: "arcs", Name: "Arcs and the timeline", Lines: []string{},
		Sentences: []string{
			"An arc starts on the first day of its first volume.",
			"It ends the day before the next arc starts, so the side stories after its last volume still belong to it.",
			"A day with a volume and a side story counts once.",
		},
	}
	page := g.w.journeyPage()
	if len(page.arcs) < 2 {
		return waits(t, waitForArc) // the current arc isn't over
	}
	a := page.arcs[len(page.arcs)-2]
	d := api.GuideDrawing{
		Kind: api.GuideDrawingKindPieces, Marks: arcPieces(a),
		From: some("day " + whole(a.Start)), To: some("day " + whole(a.End)),
	}
	for _, m := range d.Marks {
		if m.Look != nil {
			d.Key = some("Dashed: side content")
		}
	}
	t.About, t.Drawing = some(reveal.ArcLabel(a.Number)), &d
	t.Lines = []string{"Day " + whole(a.End) + " − day " + whole(a.Start) + " + 1 = " + count(a.Length(), "day")}
	return t
}

// arcPieces cut an arc's days into its volumes and the side stories between
// them. A day belongs to the volume being read; a day after the last thing
// read belongs to that thing.
func arcPieces(a journeyArc) []api.GuideMark {
	type owner struct {
		volume int
		side   bool
	}
	days := make([]owner, a.Length())
	for _, side := range []bool{true, false} { // the volumes last, so they win a shared day
		for _, b := range a.blocks {
			if b.Side != side {
				continue
			}
			for n := max(b.From(), a.Start); n <= min(b.To(), a.End); n++ {
				days[n-a.Start] = owner{b.Volume, side}
			}
		}
	}
	var last owner
	for i := range days { // nothing read: with what came before
		if days[i] == (owner{}) {
			days[i] = last
		}
		last = days[i]
	}
	for i := len(days) - 1; i >= 0; i-- { // before the first page of all
		if days[i] == (owner{}) {
			days[i] = last
		}
		last = days[i]
	}
	out := []api.GuideMark{}
	for from := 0; from < len(days); {
		to := from
		for to < len(days) && days[to] == days[from] {
			to++
		}
		size := percent(to-from, len(days))
		m := guideMark(percent(from, len(days)), size)
		switch {
		case days[from].side:
			m.Look = look(api.GuideMarkLookDashed)
		case size.GreaterThanOrEqual(decimal.NewFromInt(nameFits)):
			m.Label = some(volumeName(days[from].volume))
		case size.GreaterThanOrEqual(decimal.NewFromInt(numberFits)):
			m.Label = some(strconv.Itoa(days[from].volume))
		}
		out = append(out, m)
		from = to
	}
	return out
}

func (g *guide) streaks() api.GuideTopic {
	t := api.GuideTopic{
		Id: "streaks", Name: "Streaks and rest days", Lines: []string{},
		Sentences: []string{
			"A day with at least one page is a reading day.",
			"A day without any is a rest day, and it ends the streak.",
			"Today never ends it before the day is over.",
		},
	}
	st := g.stats.stats
	if st.TotalPages == 0 || len(st.Days) == 0 {
		return waits(t, waitForPages)
	}
	days := st.Days[max(0, len(st.Days)-streakDays):]
	d := api.GuideDrawing{Kind: api.GuideDrawingKindDots, Marks: []api.GuideMark{}, To: some("today")}
	if len(days) > 1 {
		d.From = some(days[0].Date.Short())
	}
	for i, day := range days {
		m := guideMark(percent(i, len(days)), percent(1, len(days)))
		switch {
		case day.Pages > 0:
		case day.Date == g.w.today:
			m.Look = look(api.GuideMarkLookWaiting)
		default:
			m.Look = look(api.GuideMarkLookRest)
		}
		d.Marks = append(d.Marks, m)
	}
	if n := st.CurrentStreak; n > 0 {
		// It ends today, or yesterday while nothing is logged today.
		end := len(st.Days) - 1
		if st.PagesToday == 0 {
			end--
		}
		from := end - n + 1
		drawn := max(from-(len(st.Days)-len(days)), 0)
		ring := guideMark(percent(drawn, len(days)), percent(end-(len(st.Days)-len(days))-drawn+1, len(days)))
		ring.Label = some(whole(n) + " in a row")
		d.Ring = &ring
		t.Lines = append(t.Lines, fromTo(st.Days[from].Date, st.Days[end].Date)+" = "+count(n, "day")+" in a row")
	}
	t.Drawing = &d
	t.Lines = append(t.Lines, count(st.DaysCounted, "day")+" − "+count(st.ReadingDays, "reading day")+" = "+count(st.RestDays, "rest day"))
	return t
}

// fromTo is "13 to 17 Dec", "28 Nov to 3 Dec" or one date.
func fromTo(a, b calendar.Date) string {
	switch {
	case a == b:
		return a.Short()
	case a.Year() != b.Year():
		return a.Display() + " to " + b.Display()
	case a.Month() == b.Month():
		return strconv.Itoa(a.Day()) + " to " + b.Short()
	}
	return a.Short() + " to " + b.Short()
}
