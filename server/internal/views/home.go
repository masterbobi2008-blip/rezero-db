package views

import (
	"strconv"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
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
// facts; phase 29 fits it to the design Bobi picks.
func (w *World) Home() api.HomeView {
	v := api.HomeView{
		Today: wire.NewDate(w.today), JourneyDay: journey.DayNumber(w.start, w.today),
		Greeting: Greeting(w.hour), ReadingPosition: w.position,
		QueueFinishes: date(w.plan.FinishDate),
		Shelf:         w.shelf(), Week: w.week(),
	}
	reading := w.beingRead()
	if len(reading) > 0 {
		item := w.homeItem(w.latestLogged(reading))
		v.Current = &item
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
	item := api.HomeItem{Work: id, Progress: progressOf(p)}
	if m, _, ok := w.chapterMap(book); ok {
		item.ChapterLine = some(m.CurrentText(p.NextPage))
	}
	if w.plan.Current >= 0 && w.items[w.plan.Current].Work.ID == id {
		item.AboutDays = some(w.plan.Rows[w.plan.Current].AboutDays)
	}
	if v, ok := w.volByWork[id]; ok {
		arc := w.arc(v.Arc)
		item.Kind, item.Title, item.Volume, item.Arc = api.WorkKindVolume, "Volume "+strconv.Itoa(v.Number), &v.Number, &arc
		item.Cover = cover(w.gate.VolumeCover(v.Number))
		return item
	}
	work := w.d.Works[id]
	item.Title = work.Title
	s, ok := w.storyByWork[id]
	if !ok {
		item.Kind = api.WorkKindOther
		return item
	}
	arc := w.arc(s.BannerArc)
	st := api.StoryStatus(s.Status)
	item.Kind, item.Arc, item.Status, item.Placement = api.WorkKindStory, &arc, &st, some(s.Placement)
	item.Camp = w.entity(s.Camp)
	item.Cover = cover(w.gate.StoryCover(id))
	return item
}

// shelf is Home's shelf: one spine per finished volume, the completed side
// stories, and the next volume (drawn dashed).
func (w *World) shelf() api.Shelf {
	sh := api.Shelf{Volumes: []api.ShelfVolume{}}
	for _, v := range w.volumes {
		if p := w.progress(v.AsWork()); p.LastPageLogged {
			sh.Volumes = append(sh.Volumes, api.ShelfVolume{Number: v.Number, TextPages: p.TextPages, Days: p.DaysTaken})
		}
	}
	for _, s := range w.d.Stories {
		if s.Status == "completed" {
			sh.CompletedStories++
		}
	}
	if _, ok := w.volume(w.position + 1); ok {
		sh.NextVolume = some(w.position + 1)
	}
	return sh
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
		wk.Days = append(wk.Days, api.WeekDay{Date: wire.NewDate(d.Date), Pages: d.Pages, Today: d.Date == w.today, Future: d.Future})
	}
	return wk
}

// Plan is the queue's projection (the dev page shows its pace).
func (w *World) Plan() queue.Plan { return w.plan }
