package views

import (
	"strconv"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The Stats page, ready to show (phase 52, docs/design/stats-picks.md; the
// numbers are 03's "Daily stats", "Weeks" and "Home and Stats"). Every session
// counts, a re-read too: pages are pages. A volume's pages are a volume's, read
// again or not, and "Something else" counts only under everything.

const (
	// longWeeks is from how many weeks on the chart shows a window of them.
	longWeeks = 26
	// shortTotal is the fewest days the total's width stands for, so a young
	// journey doesn't stretch.
	shortTotal = 60
	// leastWeek and leastTotal are the lowest values the scales are made for.
	leastWeek, leastTotal = 30, 100
	// groupStories is how many stories of a score group are listed.
	groupStories = 8
	bestStories  = 3
)

// threePages are pages of everything, of volumes and of side stories.
type threePages struct{ all, volumes, side int }

func (t *threePages) add(o threePages) {
	t.all += o.all
	t.volumes += o.volumes
	t.side += o.side
}

// statsPage is one request's working for the page.
type statsPage struct {
	w     *World
	today int // the journey day
	stats journey.Stats
	// pages are each date's pages; of are its pages by source: "Volume 4".
	pages map[calendar.Date]threePages
	of    map[calendar.Date]map[string]int
	long  bool // more weeks than one window shows
}

func (w *World) statsPage() *statsPage {
	p := &statsPage{
		w: w, today: journey.DayNumber(w.start, w.today),
		stats: journey.DailyStats(w.start, w.d.Settings.StatsFromDay, w.today, w.sessions),
		pages: map[calendar.Date]threePages{}, of: map[calendar.Date]map[string]int{},
	}
	for _, s := range w.sessions {
		n := s.Pages()
		read, name := threePages{all: n}, "other"
		if v, ok := w.volByWork[s.Work]; ok {
			read.volumes, name = n, "volume-"+strconv.Itoa(v.Number)
		} else if _, ok := w.storyByWork[s.Work]; ok {
			read.side, name = n, "side"
		}
		day := p.pages[s.Date]
		day.add(read)
		p.pages[s.Date] = day
		if p.of[s.Date] == nil {
			p.of[s.Date] = map[string]int{}
		}
		p.of[s.Date][name] += n
	}
	return p
}

// Stats is the Stats page.
func (w *World) Stats() api.StatsView {
	p := w.statsPage()
	total := p.stats.TotalPages
	v := api.StatsView{
		Started: total > 0, Pages: whole(total), Weeks: p.weeks(), Total: p.total(), Scores: w.statsScores(),
		PaceInfo: paceInfo(p.stats, p.today), DaysInfo: readingDaysInfo(p.stats),
		Figures: []api.StatsFigure{
			{Value: whole(p.today), Label: plural(p.today, "day") + " so far"},
			{Value: whole(p.stats.ReadingDays), Label: plural(p.stats.ReadingDays, "reading day") + ", " + count(p.stats.RestDays, "rest day")},
			{Value: whole(total), Label: plural(total, "page")},
			{Value: "–", Label: "pages per reading day"},
		},
	}
	if p.stats.PagesPerReadingDay.Valid {
		v.Figures[3].Value = fixed(p.stats.PagesPerReadingDay.Decimal, journey.PaceDecimals)
	}
	if total == 0 {
		v.Words = []string{"pages so far,", "on day " + whole(p.today)}
		v.Line = "The journey started on " + w.start.Display()
		if p.today == 1 {
			v.Line = "The journey starts today, " + w.start.Display()
		}
	} else {
		v.Words = []string{plural(total, "page") + " read", "in " + count(p.today, "day")}
		v.Line = paceText(total, p.today) + " pages a day"
		if p.stats.PagesPerReadingDay.Valid {
			v.Line += ", " + v.Figures[3].Value + " per reading day"
		}
		v.SoFar = some(v.Pages + " so far")
		more := w.statsMore()
		v.More = &more
	}
	v.Title = v.Pages + " " + strings.Join(v.Words, " ")
	for _, week := range v.Weeks.Weeks {
		if week.All.Best {
			v.Best = some(week.All.Pages + " best week")
		}
	}
	return v
}

func scaleLines(c journey.Chart) []api.StatsLine {
	out := []api.StatsLine{}
	for _, value := range c.Lines() {
		out = append(out, api.StatsLine{Label: whole(value), At: wire.NewDecimal(c.Height(value))})
	}
	return out
}

// --- The weeks -----------------------------------------------------------------------

// statsWeek is one week's counted days.
type statsWeek struct {
	journey.Week
	from, to calendar.Date // its first and last counted day
	pages    threePages
	days     int // all its reading days, and those of each kind
	volumes  int
	side     int
}

func (p *statsPage) weeks() api.StatsWeeks {
	var list []statsWeek
	mostWeek, mostDay := 0, 0
	best := threePages{} // the most pages of a week
	for _, week := range journey.Weeks(p.stats) {
		out := statsWeek{Week: week}
		for i := range 7 {
			date := week.Monday.AddDays(i)
			if !p.counted(date) {
				continue
			}
			if out.from.IsZero() {
				out.from = date
			}
			out.to = date
			pages := p.pages[date]
			out.pages.add(pages)
			mostDay = max(mostDay, pages.all)
			for _, d := range []struct {
				days  *int
				pages int
			}{{&out.days, pages.all}, {&out.volumes, pages.volumes}, {&out.side, pages.side}} {
				if d.pages > 0 {
					*d.days++
				}
			}
		}
		mostWeek = max(mostWeek, out.pages.all)
		best = threePages{max(best.all, out.pages.all), max(best.volumes, out.pages.volumes), max(best.side, out.pages.side)}
		list = append(list, out)
	}
	p.long = len(list) > longWeeks
	scale := journey.NewChart(mostWeek, leastWeek)
	view := api.StatsWeeks{Scale: scaleLines(scale), Weeks: []api.StatsWeek{}}
	for i, week := range list {
		out := p.week(week, i == len(list)-1)
		// The month under the first week whose Monday is in it (day 1 for the first week).
		first := i == 0
		if first || list[i-1].labelDay().MonthKey() != week.labelDay().MonthKey() {
			day := week.labelDay()
			out.Month, out.Year = some(monthShort(day)), some(strconv.Itoa(day.Year()))
			out.January = some(int(day.Month()) == 1)
		}
		if p.long && i+longWeeks <= len(list) {
			out.Window = some(dateRange(week.from, list[i+longWeeks-1].to))
		}
		now := i == len(list)-1 && week.Partial
		words := func(pages, days, most int) api.StatsWeekPages {
			b := api.StatsWeekPages{
				Pages: whole(pages), Height: wire.NewDecimal(scale.Height(pages)),
				Label: out.TipDates + ": " + pagesText(pages), Tip: "No pages", Line: "No pages",
			}
			if pages > 0 {
				b.Tip, b.Line = pagesText(pages), pagesText(pages)
			}
			if now {
				b.Line += " so far"
			}
			if pages > 0 {
				b.Line += ", " + count(days, "reading day")
				if pages == most {
					b.Best = true
				}
			}
			return b
		}
		out.All = words(week.pages.all, week.days, best.all)
		out.Volumes = words(week.pages.volumes, week.volumes, best.volumes)
		out.Side = words(week.pages.side, week.side, best.side)
		// Only the earliest of a tie is the best.
		if out.All.Best {
			best.all = -1
		}
		if out.Volumes.Best {
			best.volumes = -1
		}
		if out.Side.Best {
			best.side = -1
		}
		p.weekDays(&out, week, mostDay)
		view.Weeks = append(view.Weeks, out)
	}
	return view
}

// counted says whether a date is one of the counted days.
func (p *statsPage) counted(date calendar.Date) bool {
	days := p.stats.Days
	return len(days) > 0 && !date.Before(days[0].Date) && !date.After(days[len(days)-1].Date)
}

// labelDay is the day that decides under which month a week stands: its Monday,
// or the first counted day when that comes later.
func (w statsWeek) labelDay() calendar.Date {
	if w.from.After(w.Monday) {
		return w.from
	}
	return w.Monday
}

func (p *statsPage) week(w statsWeek, last bool) api.StatsWeek {
	out := api.StatsWeek{
		Monday: wire.NewDate(w.Monday), Dates: dateRange(w.from, w.to), ShortDates: shortRange(w.from, w.to),
		Part: w.Partial, Sources: []api.StatsSource{}, LogDay: wire.NewDate(w.to),
	}
	if p.long {
		out.ShortDates = out.Dates
	}
	out.TipDates = out.Dates
	if last && w.Partial {
		out.TipDates += ", so far"
		out.ShortDates += ", so far"
	}
	sources := map[string]int{}
	for date := w.from; !date.After(w.to); date = date.AddDays(1) {
		if p.pages[date].all > 0 {
			out.LogDay = wire.NewDate(date)
		}
		for name, pages := range p.of[date] {
			sources[name] += pages
		}
	}
	for _, v := range p.w.volumes {
		if pages := sources["volume-"+strconv.Itoa(v.Number)]; pages > 0 {
			out.Sources = append(out.Sources, api.StatsSource{Kind: api.StatsSourceKindVolume, Name: volumeName(v.Number), Pages: pagesText(pages)})
		}
	}
	if pages := sources["side"]; pages > 0 {
		out.Sources = append(out.Sources, api.StatsSource{Kind: api.StatsSourceKindSide, Name: "Side stories", Pages: pagesText(pages)})
	}
	if pages := sources["other"]; pages > 0 {
		out.Sources = append(out.Sources, api.StatsSource{Kind: api.StatsSourceKindOther, Name: "Something else", Pages: pagesText(pages)})
	}
	return out
}

// weekDays fills in a week's seven days; the tallest is the best day ever.
func (p *statsPage) weekDays(out *api.StatsWeek, w statsWeek, most int) {
	bar := func(pages int) api.StatsBar {
		share := journey.Share(decimal.NewFromInt(int64(pages)), decimal.NewFromInt(int64(most)))
		return api.StatsBar{Pages: whole(pages), Height: wire.NewDecimal(share)}
	}
	var all, volumes, side []string
	for i := range 7 {
		date := w.Monday.AddDays(i)
		pages, counted := p.pages[date], p.counted(date)
		name := date.Weekday().String()[:3]
		out.Days = append(out.Days, api.StatsWeekDay{
			Name: name, Counted: counted, All: bar(pages.all), Volumes: bar(pages.volumes), Side: bar(pages.side),
		})
		words := func(pages int) string {
			switch {
			case !counted:
				return name + " not counted"
			case pages == 0:
				return name + " rest day"
			}
			return name + " " + pagesText(pages)
		}
		all, volumes, side = append(all, words(pages.all)), append(volumes, words(pages.volumes)), append(side, words(pages.side))
	}
	out.All.DaysLabel, out.Volumes.DaysLabel, out.Side.DaysLabel = strings.Join(all, ", "), strings.Join(volumes, ", "), strings.Join(side, ", ")
}

func monthShort(d calendar.Date) string { return d.Month().String()[:3] }

// --- The total ------------------------------------------------------------------------

func (p *statsPage) total() api.StatsTotal {
	scale := journey.NewChart(p.stats.TotalPages, leastTotal)
	width := decimal.NewFromInt(int64(max(p.today, shortTotal)))
	at := func(day int) decimal.Decimal { return journey.Share(decimal.NewFromInt(int64(day)), width) }
	out := api.StatsTotal{Scale: scaleLines(scale), Months: []api.StatsMonth{}, Books: []api.StatsBook{}}

	sums := make([]threePages, p.today+1) // everything read up to a day's end
	for day := 1; day <= p.today; day++ {
		sums[day] = sums[day-1]
		sums[day].add(p.pages[journey.DateOf(p.w.start, day)])
	}
	line := func(of func(threePages) int) string {
		points := []string{"0,100"}
		for day := 1; day <= p.today; day++ {
			// A point only where the line turns: not in the middle of a level stretch.
			now := of(sums[day])
			if day < p.today && now == of(sums[day-1]) && now == of(sums[day+1]) {
				continue
			}
			y := hundred.Sub(scale.Height(now))
			points = append(points, at(day).String()+","+y.String())
		}
		return strings.Join(points, " ")
	}
	out.All = line(func(t threePages) int { return t.all })
	out.Volumes = line(func(t threePages) int { return t.volumes })
	out.Side = line(func(t threePages) int { return t.side })

	from := 0 // the day before the month's first
	for day := 1; day <= p.today; day++ {
		date := journey.DateOf(p.w.start, day)
		over := date.AddDays(1).Day() == 1
		if !over && day < p.today {
			continue
		}
		title := date.Month().String()
		year := strconv.Itoa(date.Year())
		month := api.StatsMonth{
			Id: date.MonthKey(), Name: monthShort(date), Title: title, TableTitle: title + " " + year,
			ShortTitle: monthShort(date) + " " + year, Year: year, January: int(date.Month()) == 1, At: wire.NewDecimal(at(day)),
		}
		if p.long {
			month.Title = month.TableTitle
		}
		if !over {
			month.Title += " so far"
			month.TableTitle += ", so far"
			month.ShortTitle += ", so far"
		}
		pages := func(of func(threePages) int) api.StatsMonthPages {
			in, total := of(sums[day])-of(sums[from]), of(sums[day])
			words := pagesText(in) + ", " + whole(total) + " in all"
			return api.StatsMonthPages{
				Pages: whole(in), Total: whole(total), Height: wire.NewDecimal(scale.Height(total)),
				Words: words, Label: month.Title + ": " + words,
			}
		}
		month.All = pages(func(t threePages) int { return t.all })
		month.Volumes = pages(func(t threePages) int { return t.volumes })
		month.Side = pages(func(t threePages) int { return t.side })
		out.Months = append(out.Months, month)
		from = day
	}
	for _, v := range p.w.volumes {
		g := p.w.progress(v.AsWork())
		if !g.LastPageLogged {
			continue
		}
		words := "finished " + g.LastDate.Display() + ", at " + pagesText(sums[g.LastDay].all)
		out.Books = append(out.Books, api.StatsBook{
			Number: v.Number, Name: volumeName(v.Number), At: wire.NewDecimal(at(g.LastDay)),
			All: wire.NewDecimal(scale.Height(sums[g.LastDay].all)), Volumes: wire.NewDecimal(scale.Height(sums[g.LastDay].volumes)),
			Words: words, Label: volumeName(v.Number) + ", " + words, Link: "Open " + volumeName(v.Number), Image: p.w.spineImage(v.Number),
		})
	}
	return out
}

// --- The scores -------------------------------------------------------------------------

// statsScores are the scored side stories in their seven groups (the band is
// picked from the shown score, 03), in the order of Rankings.
func (w *World) statsScores() api.StatsScores {
	ranked, _, unscored := w.ranked()
	out := api.StatsScores{Groups: []api.StatsGroup{}}
	if len(ranked) > 0 {
		out.Scored = some(whole(len(ranked)) + " scored")
		out.Average = some(w.averageScore(ranked))
	}
	if n := len(unscored); n > 0 {
		out.Unscored = some(storiesText(n) + " without a score")
		out.UnscoredCount = some(whole(n))
	}
	of := map[int][]api.StatsStory{}
	counts, most := map[int]int{}, 0
	for _, r := range ranked {
		s := score(r.Score, w.current.Decimals)
		band := s.Band.Number
		counts[band]++
		most = max(most, counts[band])
		if len(of[band]) < groupStories {
			of[band] = append(of[band], api.StatsStory{Id: r.ID, Title: w.d.Works[r.ID].Title, Score: s})
		}
	}
	for i := len(scoring.Bands) - 1; i >= 0; i-- {
		b := scoring.Bands[i]
		n := counts[b.Number]
		heading := strings.ReplaceAll(b.Range, "–", " to ")
		group := api.StatsGroup{
			Key: strings.ReplaceAll(b.Range, "–", "-"), Range: b.Range, Heading: heading, Band: b.Number, Count: n,
			Share: wire.NewDecimal(journey.Share(decimal.NewFromInt(int64(n)), decimal.NewFromInt(int64(most)))),
			Label: heading + ": " + storiesText(n), Words: storiesText(n), Stories: of[b.Number], Link: "Open in Rankings",
		}
		if group.Stories == nil {
			group.Stories = []api.StatsStory{}
		}
		if n > groupStories {
			group.Link = "All " + whole(n) + " in Rankings"
		}
		out.Groups = append(out.Groups, group)
	}
	return out
}

// averageScore is the mean of the exact scores, rounded once to be shown.
func (w *World) averageScore(list []scoring.Ranked) string {
	sum := decimal.Zero
	for _, r := range list {
		sum = sum.Add(r.Score)
	}
	return fixed(rounding.Div(sum, decimal.NewFromInt(int64(len(list)))), w.current.Decimals)
}

// --- More stats ---------------------------------------------------------------------------

var statsStatuses = []api.StoryStatus{"completed", "upcoming", "reading", "bypassed", "dropped"}

// statsMore are the smaller numbers (03, "Dashboard numbers"), each with the
// list behind it. Still to read is Upcoming and Reading together.
func (w *World) statsMore() api.StatsMore {
	out := api.StatsMore{Facts: []api.StatsFact{}, Statuses: []api.StatsStatus{}, Best: []api.StatsBest{}}
	counts := map[string]int{}
	read, left := 0, 0
	for _, s := range w.d.Stories {
		counts[s.Status]++
		book, ok := w.asWork(s.Work)
		if !ok {
			continue
		}
		g := w.progress(book)
		read += g.PagesRead
		if toRead(s) {
			left += g.PagesLeft
		}
	}
	fact := func(value, label string, to api.StatsFactTo) {
		out.Facts = append(out.Facts, api.StatsFact{Value: value, Label: label, To: to})
	}
	still := counts["upcoming"] + counts["reading"]
	words := " still to read"
	if still == 1 {
		fact(whole(still), "story"+words, api.StatsFactToToRead)
	} else {
		fact(whole(still), "stories"+words, api.StatsFactToToRead)
	}
	fact(whole(left), "side-story "+plural(left, "page")+words, api.StatsFactToToRead)
	label := "side-story " + plural(read, "page") + " read"
	if read+left > 0 {
		label += ", " + rounding.Fixed(journey.Share(decimal.NewFromInt(int64(read)), decimal.NewFromInt(int64(read+left))), 0) + "\u00a0%"
	}
	fact(whole(read), label, api.StatsFactToStories)

	days, finished := 0, 0
	for _, v := range w.volumes {
		if g := w.progress(v.AsWork()); g.LastPageLogged {
			days += g.DaysTaken
			finished++
		}
	}
	if finished > 0 {
		fact(paceText(days, finished), "days per volume, on average", api.StatsFactToVolumes)
	}

	ranked, stories, _ := w.ranked()
	var completed, waiting []scoring.Ranked
	for _, r := range ranked {
		switch s := stories[r.ID]; {
		case s.Status == "completed":
			completed = append(completed, r)
		case toRead(s):
			waiting = append(waiting, r)
		}
	}
	if len(completed) > 0 {
		fact(w.averageScore(completed), "average score of completed stories", api.StatsFactToCompletedRanked)
	}
	if len(waiting) > 0 {
		fact(w.averageScore(waiting), "average score of stories still to read", api.StatsFactToToReadRanked)
	}
	for _, s := range statsStatuses {
		out.Statuses = append(out.Statuses, api.StatsStatus{Status: s, Count: whole(counts[string(s)])})
	}
	for _, r := range waiting[:min(len(waiting), bestStories)] {
		s := w.rankedStory(stories[r.ID], r)
		out.Best = append(out.Best, api.StatsBest{
			Id: s.Id, Title: s.Title, Status: s.Status, Score: s.Score.Score, Cover: s.Cover, CoverKind: api.StatsBestCoverKind(s.CoverKind),
		})
	}
	switch n := len(waiting); {
	case n == 1:
		out.BestLink = some("Open in Rankings")
	case n > 1:
		out.BestLink = some("All " + whole(n) + " in Rankings")
	}
	return out
}

func toRead(s Story) bool { return s.Status == "upcoming" || s.Status == "reading" }
