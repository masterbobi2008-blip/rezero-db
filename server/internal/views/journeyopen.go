package views

import (
	"slices"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// What opens on the Journey page (phase 50): a volume or side stories as their
// days, enlarged, a day's window, and the day numbers in both numberings. All
// of it is sent with the page, so it opens offline too.

// firstStories is how many side stories show before "Show all" (the picks).
const firstStories = 8

// --- A day -----------------------------------------------------------------------

// journeyRead is what was read of one work on one day.
type journeyRead struct {
	work  string
	kind  journey.Kind
	spans [][2]int
	pages int
}

// readsOf are the works read on each day, in the order they were logged.
func (w *World) readsOf() map[int][]journeyRead {
	out := map[int][]journeyRead{}
	for _, s := range w.sessions {
		day := journey.DayNumber(w.start, s.Date)
		i := slices.IndexFunc(out[day], func(r journeyRead) bool { return r.work == s.Work && r.kind == s.Kind })
		if i < 0 {
			out[day] = append(out[day], journeyRead{work: s.Work, kind: s.Kind})
			i = len(out[day]) - 1
		}
		r := &out[day][i]
		r.pages += s.Pages()
		if n := len(r.spans); n > 0 && r.spans[n-1][1]+1 == s.From {
			r.spans[n-1][1] = s.To
		} else {
			r.spans = append(r.spans, [2]int{s.From, s.To})
		}
	}
	return out
}

// finishedOn is the day a volume or a story was finished; 0 for not yet.
func (p *journeyPage) finishedOn(work string) int {
	if day, ok := p.finished[work]; ok {
		return day
	}
	day := 0
	if book, ok := p.w.asWork(work); ok {
		g := p.w.progress(book)
		done := g.LastPageLogged
		for _, s := range p.w.d.Stories {
			done = done || s.Work == work && s.Status == "completed"
		}
		if done && g.Started {
			day = g.LastDay
		}
	}
	p.finished[work] = day
	return day
}

// items is a day's window: one line for each volume, story or other thing read.
func (p *journeyPage) items(day int) []api.JourneyItem {
	out := []api.JourneyItem{}
	for _, r := range p.reads[day] {
		var words []string
		if _, volume := p.w.volByWork[r.work]; volume {
			var spans []string
			for _, s := range r.spans {
				if s[0] == s[1] {
					spans = append(spans, whole(s[0]))
				} else {
					spans = append(spans, span(s[0], s[1]))
				}
			}
			words = append(words, "p. "+strings.Join(spans, ", "))
		}
		words = append(words, pagesText(r.pages))
		switch done := p.finishedOn(r.work) == day; {
		case r.kind == journey.ReRead:
			words = append(words, "read again")
		case r.kind == journey.Mainline && done:
			words = append(words, "finished "+p.w.sessionTitle(r.work))
		case r.kind == journey.SideContent && done:
			words = append(words, "finished the story")
		case r.kind == journey.Mainline:
			if ended := p.ended[p.w.volByWork[r.work].Number][day]; len(ended) > 0 {
				words = append(words, "finished "+partList(ended))
			}
		}
		out = append(out, api.JourneyItem{Name: p.w.sessionTitle(r.work), Line: strings.Join(words, ", ")})
	}
	return out
}

func partList(parts []chapters.Info) string {
	names := make([]string, len(parts))
	for i, part := range parts {
		names[i] = part.Name
	}
	return strings.Join(names, " and ")
}

// words fills in what a day says: its tip and its window.
func (p *journeyPage) words(out *api.JourneyDay, day, pages int) {
	date := p.date(day)
	out.Date, out.Short, out.Title = wire.NewDate(date), date.Short(), date.Display()
	out.Items = p.items(day)
	out.Meta = date.Weekday().String() + ", day " + whole(day)
	switch {
	case pages > 0:
		out.Said = pagesText(pages)
		out.Meta += ", " + out.Said
	case len(out.Items) > 0:
		out.Said = p.uncounted(day)
	case day == p.today:
		out.Said, out.Nothing = "not logged yet", some("Nothing logged yet today.")
	default:
		out.Said, out.Nothing = "not read", some("Not read on this day.")
	}
}

// uncounted says what was read on a day that counts nowhere on this page.
func (p *journeyPage) uncounted(day int) string {
	again, other := false, false
	for _, r := range p.reads[day] {
		again = again || r.kind == journey.ReRead
		other = other || r.kind == journey.Other
	}
	switch {
	case again && other:
		return "only a re-read and something else"
	case again:
		return "only a re-read"
	case other:
		return "only something else"
	}
	return "before the first volume"
}

// --- An opened volume or side stories ------------------------------------------------

func (p *journeyPage) blockPanel(a journeyArc, b journeyBlock) api.JourneyBlockPanel {
	from, to := p.date(b.From()), p.date(b.To())
	length := b.To() - b.From() + 1
	out := api.JourneyBlockPanel{
		Title: b.title(), Dates: dateRange(from, to), Facts: []api.JourneyFact{},
		Days: p.bigDays(b), Stories: []api.JourneyStory{}, Numbers: p.numbers(a, b.Days, b.NotRead),
	}
	if b.Side {
		if b.running {
			last := to.Short()
			if b.To() == p.today {
				last = "today"
			}
			out.Dates = from.Short() + " – " + last
			if b.From() == b.To() {
				out.Dates = last
			}
		}
		out.Dates += ", " + count(length, "day")
		if b.running {
			out.Dates += " so far"
		}
		out.Dates += ", " + whole(b.Active()) + " read"
		out.Stories = p.stories(b)
		if n := len(out.Stories); n > firstStories {
			out.More = some("Show all " + whole(n) + " stories")
		}
		return out
	}
	days, pages := "Days", "Pages"
	if b.running {
		out.Dates = "Since " + from.Display() + ", reading now"
		days, pages = "Days so far", "Pages read"
	}
	out.Facts = []api.JourneyFact{
		{Label: days, Value: whole(length)}, {Label: "Read", Value: whole(b.Active())},
		{Label: "Not read", Value: whole(b.Inactive())}, {Label: pages, Value: whole(b.pages)},
		{Label: "Pages a day", Value: paceText(b.pages, b.Active())},
	}
	out.Link = some("Open " + b.title())
	return out
}

// bigDays are a block's days, enlarged: its own pages on each.
func (p *journeyPage) bigDays(b journeyBlock) []api.JourneyBigDay {
	out := []api.JourneyBigDay{}
	for day := b.From(); day <= b.To(); day++ {
		short := p.date(day).Short()
		big := api.JourneyBigDay{Day: day, Date: short, Label: short + ": not read"}
		if b.running && day == p.today {
			big.Date = "today"
		}
		if pages := p.read[b.id()][day]; pages > 0 {
			big.Pages, big.Shade, big.Label = whole(pages), journey.Shade(pages), short+": "+pagesText(pages)
		}
		if !b.Side {
			if ended := p.ended[b.Volume][day]; len(ended) > 0 {
				marks := make([]string, len(ended))
				for i, part := range ended {
					marks[i] = shortPart(part)
				}
				big.Finished = some(strings.Join(marks, " "))
				big.Label += ", finished " + partList(ended)
			}
		}
		out = append(out, big)
	}
	return out
}

// stories are the side stories read in a stretch, in the order they were read.
// One that was carried on after a later volume began stands in both stretches,
// each with its own days.
func (p *journeyPage) stories(b journeyBlock) []api.JourneyStory {
	type read struct {
		work  string
		days  []int
		pages int
	}
	var reads []read
	for _, day := range b.Days {
		for _, r := range p.reads[day] {
			if r.kind != journey.SideContent {
				continue
			}
			i := slices.IndexFunc(reads, func(x read) bool { return x.work == r.work })
			if i < 0 {
				reads = append(reads, read{work: r.work})
				i = len(reads) - 1
			}
			reads[i].days = append(reads[i].days, day)
			reads[i].pages += r.pages
		}
	}
	reading := map[string]bool{}
	for _, s := range p.w.d.Stories {
		reading[s.Work] = b.running && s.Status == "reading"
	}
	out := []api.JourneyStory{}
	for _, r := range reads {
		from, to := p.date(r.days[0]), p.date(r.days[len(r.days)-1])
		story := api.JourneyStory{
			Id: r.work, Name: p.w.sessionTitle(r.work), Dates: shortRange(from, to),
			Days: count(len(r.days), "day") + " read", Pages: pagesText(r.pages), Reading: reading[r.work],
		}
		if story.Reading {
			story.Dates = "Reading now, since " + from.Short()
		}
		out = append(out, story)
	}
	return out
}

// shortRange is "29 Oct – 1 Nov", or one date.
func shortRange(from, to calendar.Date) string {
	if from == to {
		return from.Short()
	}
	return from.Short() + " – " + to.Short()
}

// --- Day numbers -------------------------------------------------------------------------

// numbers are the days read and not read as ranges, in the whole journey's
// numbering and in the arc's own (03, "The timeline").
func (p *journeyPage) numbers(a journeyArc, read, notRead []int) api.JourneyDayNumbers {
	list := func(days []int) string {
		if len(days) == 0 {
			return "–"
		}
		return journey.Ranges(days, journey.ScreenDash)
	}
	return api.JourneyDayNumbers{
		Read: "Read, " + count(len(read), "day"), NotRead: "Not read, " + count(len(notRead), "day"), Arc: a.name(),
		Whole: api.JourneyNumbers{Read: list(read), NotRead: list(notRead)},
		Own:   api.JourneyNumbers{Read: list(a.OwnDays(read)), NotRead: list(a.OwnDays(notRead))},
	}
}
