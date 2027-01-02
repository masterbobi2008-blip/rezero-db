package views

import (
	"regexp"
	"strconv"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// Greeting is Home's greeting by the hour in Sofia (03, "Greeting"):
// 05:00–11:59 morning, 12:00–17:59 afternoon, 18:00–22:59 evening,
// otherwise "Up late, Bobi?". The page words it.
func Greeting(hour int) api.HomeViewGreeting {
	switch {
	case hour >= 5 && hour < 12:
		return api.Morning
	case hour >= 12 && hour < 18:
		return api.Afternoon
	case hour >= 18 && hour < 23:
		return api.Evening
	}
	return api.Late
}

// Home is the Home view (04, "Home"; 03, "Home and Stats"). It carries the
// facts and, since phase 29, every line the page shows (kind, pages, week,
// shelf): the page only displays them.
func (w *World) Home() api.HomeView {
	v := api.HomeView{
		Today: wire.NewDate(w.today), JourneyDay: journey.DayNumber(w.start, w.today),
		Greeting: Greeting(w.hour), ReadingPosition: w.position,
		QueueFinishes: date(w.plan.FinishDate),
		Shelf:         w.shelf(), Week: w.week(), Info: w.dayInfo(),
	}
	reading := w.beingRead()
	if len(reading) > 0 {
		item := w.homeItem(w.latestLogged(reading))
		v.Current = &item
		// What is being read stands on the shelf, outlined: a volume, or (since
		// phase 78) a side story, whose spine is the invented one unless it is an
		// EX volume with a picture.
		switch {
		case item.Kind == api.WorkKindVolume && item.Volume != nil:
			v.Shelf.Reading = &api.ShelfSpine{Number: *item.Volume, Label: item.Title + ", reading now", Image: w.spineImage(*item.Volume)}
		case item.Kind == api.WorkKindStory:
			v.Shelf.Reading = &api.ShelfSpine{Label: item.Title + ", reading now", Text: some(w.spineText(item.Work)), Image: w.exSpineImage(item.Work)}
		}
	}
	if next := w.upNext(reading); next != "" {
		item := w.homeItem(next)
		v.UpNext = &item
	}
	return v
}

// beingRead is every work being read: a story with the status Reading, or
// a volume started and not read to its last page.
func (w *World) beingRead() map[string]bool {
	out := map[string]bool{}
	for _, s := range w.d.Stories {
		if s.Status == "reading" {
			out[s.Work] = true
		}
	}
	for _, v := range w.volumes {
		p := w.progress(v.AsWork())
		if p.Started && !p.LastPageLogged {
			out[v.Work] = true
		}
	}
	return out
}

// latestLogged is the work being read that was logged most recently (04:
// Log reading opens on it too); a work never logged comes last.
func (w *World) latestLogged(reading map[string]bool) string {
	for i := len(w.d.Sessions) - 1; i >= 0; i-- {
		if s := w.d.Sessions[i]; reading[s.Work] {
			return s.Work
		}
	}
	for _, s := range w.d.Stories { // the stable order: banner order
		if reading[s.Work] {
			return s.Work
		}
	}
	for _, v := range w.d.Volumes {
		if reading[v.Work] {
			return v.Work
		}
	}
	return ""
}

// upNext is the first queue item still to read and not being read; else
// the first volume not started (03, "Home and Stats").
func (w *World) upNext(reading map[string]bool) string {
	for i, r := range w.plan.Rows {
		if id := w.items[i].Work.ID; r.Counted && !reading[id] {
			return id
		}
	}
	for _, v := range w.volumes {
		if !w.progress(v.AsWork()).Started {
			return v.Work
		}
	}
	return ""
}

// homeItem describes a volume or a story for Home.
func (w *World) homeItem(id string) api.HomeItem {
	book, _ := w.asWork(id)
	p := w.progress(book)
	item := api.HomeItem{Work: id, Progress: progressOf(p), PagesLine: pagesLine(p)}
	if m, _, ok := w.chapterMap(book); ok {
		item.ChapterLine = some(m.CurrentText(p.NextPage))
	}
	if w.plan.Current >= 0 && w.items[w.plan.Current].Work.ID == id {
		item.AboutDays = some(w.plan.Rows[w.plan.Current].AboutDays)
	}
	if v, ok := w.volByWork[id]; ok {
		arc := w.arc(v.Arc)
		item.Kind, item.Title, item.Volume, item.Arc = api.WorkKindVolume, "Volume "+strconv.Itoa(v.Number), &v.Number, &arc
		item.KindLine = "Main volume"
		item.LengthLine = lengthLine(item.KindLine, p)
		item.Cover = w.cover(w.gate.VolumeCover(v.Number), "")
		return item
	}
	work := w.d.Works[id]
	item.Title = work.Title
	s, ok := w.storyByWork[id]
	if !ok {
		item.Kind = api.WorkKindOther
		item.KindLine = "Something else"
		item.LengthLine = lengthLine(item.KindLine, p)
		return item
	}
	arc := w.arc(s.BannerArc)
	st := api.StoryStatus(s.Status)
	item.Kind, item.Arc, item.Status, item.Placement = api.WorkKindStory, &arc, &st, some(s.Placement)
	item.Camp = w.entity(s.Camp)
	item.KindLine = "Side story"
	if s.Placement > 0 {
		item.KindLine += ", after Volume " + strconv.Itoa(s.Placement)
	}
	item.LengthLine = lengthLine("Side story", p)
	item.Cover = w.cover(w.gate.StoryCover(id), s.CoverFile)
	return item
}

// shelf is Home's shelf: one spine per finished volume, the completed side
// stories, and the next volume (drawn dashed).
func (w *World) shelf() api.Shelf {
	sh := api.Shelf{Volumes: []api.ShelfVolume{}, Recent: []api.ShelfSpine{}}
	for _, v := range w.volumes {
		if p := w.progress(v.AsWork()); p.LastPageLogged {
			sh.Volumes = append(sh.Volumes, api.ShelfVolume{Number: v.Number, TextPages: p.TextPages, Days: p.DaysTaken})
		}
	}
	// The spines Home draws: the newest finished volumes; the page shows as many
	// of them as it has room for (Bobi's list, 31 Dec 2026).
	for _, v := range sh.Volumes[max(0, len(sh.Volumes)-shelfSpines):] {
		sh.Recent = append(sh.Recent, api.ShelfSpine{
			Number: v.Number,
			Label:  "Volume " + strconv.Itoa(v.Number) + ", finished in " + count(v.Days, "day"),
			Image:  w.spineImage(v.Number),
		})
	}
	for _, s := range w.d.Stories {
		if s.Status == "completed" {
			sh.CompletedStories++
		}
	}
	if _, ok := w.volume(w.position + 1); ok {
		sh.NextVolume = some(w.position + 1)
	}
	sh.Line = count(len(sh.Volumes), "volume") + " finished · " + storiesCompleted(sh.CompletedStories)
	return sh
}

// shelfSpines is how many finished volumes stand on Home's shelf at most.
const shelfSpines = 10

// exVolume is the kind of source whose volumes are numbered on their own (seeded, 00009).
const exVolume = "EX volume"

// exInName finds an EX volume's number in a name: "EX Volume 1", "EX 1".
var exInName = regexp.MustCompile(`(?i)\bEX\b[^0-9]*([0-9]{1,2})\b`)

// exNumber says whether a side story is an EX volume, and which one; 0 when no
// number is known. The books that came from gen 1 have no number of their own,
// so it is read from the book's name, or else the story's.
func (w *World) exNumber(work string) (n int, ex bool) {
	own := w.d.Works[work]
	book := w.d.Books[own.Book]
	if w.d.SourceTypes[book.SourceType] != exVolume && w.d.SourceTypes[w.storyByWork[work].SourceType] != exVolume {
		return 0, false
	}
	if book.Number > 0 {
		return book.Number, true
	}
	for _, name := range []string{book.Name, own.Title} {
		if m := exInName.FindStringSubmatch(name); m != nil {
			n, _ := strconv.Atoi(m[1]) // one or two digits
			return n, true
		}
	}
	return 0, true
}

// spineText is what stands on a side story's drawn spine: "EX 1" for an EX
// volume, nothing for any other.
func (w *World) spineText(work string) string {
	switch n, ex := w.exNumber(work); {
	case !ex:
		return ""
	case n == 0:
		return "EX"
	default:
		return "EX " + strconv.Itoa(n)
	}
}

func storiesCompleted(n int) string {
	if n == 1 {
		return "1 side story completed"
	}
	return whole(n) + " side stories completed"
}

// pagesLine is "40 of 180 pages", or "40 pages read" when the last page is unknown.
func pagesLine(p journey.Progress) string {
	if p.TextPages > 0 {
		return whole(p.PagesDone) + " of " + whole(p.TextPages) + " pages"
	}
	return pagesText(p.PagesDone) + " read"
}

// lengthLine is "Side story · 197 pages", or just the kind when the length is unknown.
func lengthLine(kind string, p journey.Progress) string {
	if p.TextPages > 0 {
		return kind + " · " + pagesText(p.TextPages)
	}
	return kind
}

func (w *World) volume(n int) (Volume, bool) {
	for _, v := range w.d.Volumes {
		if v.Number == n {
			return v, true
		}
	}
	return Volume{}, false
}

// week is Home's week strip and its line ("23 pages today" or "No pages
// since 18 Nov, 12 days ago").
func (w *World) week() api.Week {
	st := journey.DailyStats(w.start, w.d.Settings.StatsFromDay, w.today, w.sessions)
	wk := api.Week{PagesToday: st.PagesToday, LastReadingDate: date(st.LastReadingDate)}
	if !st.LastReadingDate.IsZero() {
		wk.DaysSinceLastReading = &st.DaysSinceLastReading
	}
	for _, d := range journey.WeekStrip(w.today, w.sessions) {
		wk.Days = append(wk.Days, weekDay(d, w.today))
	}
	wk.Line = weekLine(wk, st, w.today)
	return wk
}

// weekDay writes one day's short name, the count under its spirit and the
// words a screen reader gets ("Monday, today: 18 pages").
func weekDay(d journey.StripDay, today calendar.Date) api.WeekDay {
	out := api.WeekDay{
		Date: wire.NewDate(d.Date), Pages: d.Pages, Today: d.Date == today, Future: d.Future,
		Short: d.Date.Weekday().String()[:3],
	}
	what := "no pages"
	switch {
	case d.Future:
		what = "not yet"
	case d.Pages > 0:
		what = pagesText(d.Pages)
		out.Count = whole(d.Pages)
	default:
		out.Count = "–"
	}
	out.Label = d.Date.Weekday().String()
	if out.Today {
		out.Label += ", today"
	}
	out.Label += ": " + what
	return out
}

// weekLine is the line over the week (03, "Weeks"): "23 pages today", "No
// pages since 18 Nov, 12 days ago" (the year only when it isn't this one) or
// "No pages logged yet".
func weekLine(wk api.Week, st journey.Stats, today calendar.Date) string {
	switch {
	case wk.PagesToday > 0:
		return pagesText(wk.PagesToday) + " today"
	case st.LastReadingDate.IsZero():
		return "No pages logged yet"
	case st.DaysSinceLastReading > 0:
		last := st.LastReadingDate.Display()
		if st.LastReadingDate.Year() == today.Year() {
			last = st.LastReadingDate.Short()
		}
		return "No pages since " + last + ", " + count(st.DaysSinceLastReading, "day") + " ago"
	}
	return ""
}

// Plan is the queue's projection (the dev page shows its pace).
func (w *World) Plan() queue.Plan { return w.plan }
