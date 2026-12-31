package views

import (
	"time"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// World is one request's data worked out for today: the reading position,
// the queue's projection and the reveal gate every name passes through.
type World struct {
	d        *Data
	today    calendar.Date
	hour     int // in Sofia
	start    calendar.Date
	sessions []journey.Session // parallel to d.Sessions
	volumes  []journey.Volume
	position int
	items    []queue.Item
	entries  []QueueEntry // parallel to items
	plan     queue.Plan
	gate     *reveal.Gate
	current  *Rubric        // the Current rubric version; nil before any
	pictures *pictureSigner // nil: the pictures' addresses carry no pass

	volByWork   map[string]Volume
	storyByWork map[string]Story
	entities    map[string]Entity
	rubrics     map[string]*Rubric
	readAfter   map[string]int   // story work ID → the volume it was read after
	readOrder   map[int][]string // volume → the stories read after it, in order
	// The story library (phase 39.2): what his stories get from it, which
	// library story each is, and whether an arc's library stories may show.
	library   map[string]libraryLink
	libraryOf map[string]int
	arcsDone  func(arc int) bool
}

// Build works the data out at the moment now.
func Build(d *Data, now time.Time) *World {
	w := &World{
		d: d, today: calendar.InSofia(now), hour: calendar.HourInSofia(now), start: d.Settings.JourneyStart,
		volByWork: map[string]Volume{}, storyByWork: map[string]Story{}, entities: map[string]Entity{},
		rubrics: map[string]*Rubric{}, readAfter: map[string]int{}, readOrder: map[int][]string{},
	}
	for _, v := range d.Volumes {
		w.volByWork[v.Work] = v
		w.volumes = append(w.volumes, journey.Volume{
			Number: v.Number, Arc: v.Arc, Work: v.Work, LastPage: v.Pages, FirstTextPage: v.FirstTextPage,
		})
	}
	for _, s := range d.Stories {
		w.storyByWork[s.Work] = s
	}
	for _, e := range d.Entities {
		w.entities[e.ID] = e
	}
	for i := range d.Rubrics {
		r := &d.Rubrics[i]
		w.rubrics[r.ID] = r
		if r.Status == "current" {
			w.current = r
		}
	}
	for _, s := range d.Sessions {
		w.sessions = append(w.sessions, journey.Session{Date: s.Date, Work: s.Work, Kind: w.kindOf(s), From: s.From, To: s.To})
	}
	w.position = journey.ReadingPosition(w.volumes, w.sessions)
	w.linkLibrary()
	w.items = w.queueItems()
	w.plan = queue.Project(queue.Input{
		Start: w.start, Today: w.today, Items: w.items, Sessions: w.sessions, PaceOverride: d.Settings.PlanningPace,
	})
	var stories []journey.Story
	for _, s := range d.Stories {
		stories = append(stories, journey.Story{Work: s.Work, ReadAround: s.ReadAfter, None: s.ReadNone})
	}
	for volume, works := range journey.ReadAround(w.volumes, stories, w.sessions) {
		w.readOrder[volume] = works
		for _, work := range works {
			w.readAfter[work] = volume
		}
	}
	w.gate = reveal.New(w.revealWorld())
	return w
}

// kindOf is what a session counts as: from its work and the re-read flag
// (gen 2 stores no kind).
func (w *World) kindOf(s Session) journey.Kind {
	switch {
	case s.Reread:
		return journey.ReRead
	case w.volByWork[s.Work].Work != "":
		return journey.Mainline
	case w.d.Works[s.Work].Kind == "side_story":
		return journey.SideContent
	}
	return journey.Other
}

// status is a story's status as the rules name it.
func status(s string) queue.Status {
	switch s {
	case "reading":
		return queue.Reading
	case "completed":
		return queue.Completed
	case "bypassed":
		return queue.Bypassed
	case "dropped":
		return queue.Dropped
	}
	return queue.Upcoming
}

func (w *World) queueItems() []queue.Item {
	var out []queue.Item
	for _, e := range w.d.Queue {
		if v, ok := w.volByWork[e.Work]; ok {
			w.entries = append(w.entries, e)
			out = append(out, queue.Item{
				Kind: queue.Volume, Volume: v.Number, Heading: e.Heading, PagesOverride: e.PagesOverride,
				Work: journey.Work{ID: v.Work, LastPage: v.Pages, FirstTextPage: v.FirstTextPage},
			})
			continue
		}
		work, ok := w.d.Works[e.Work]
		if !ok {
			continue // in the Trash
		}
		it := queue.Item{
			Kind: queue.Typed, Heading: e.Heading, PagesOverride: e.PagesOverride,
			Work: journey.Work{ID: work.ID, LastPage: work.Pages, FirstTextPage: work.FirstTextPage},
		}
		if s, ok := w.storyByWork[e.Work]; ok {
			it.Kind, it.Status = queue.Story, status(s.Status)
		}
		w.entries = append(w.entries, e)
		out = append(out, it)
	}
	return out
}

// revealWorld is everything the reveal rules read (phase 5).
func (w *World) revealWorld() reveal.World {
	rw := reveal.World{Position: w.position, ShowAllCovers: w.d.Settings.ShowAllCovers}
	if w.plan.Current >= 0 {
		rw.NextInQueue = w.items[w.plan.Current].Work.ID
	}
	firstVolume := map[int]int{}
	bookVolume := map[string]int{}
	for _, v := range w.d.Volumes {
		rw.Volumes = append(rw.Volumes, reveal.Volume{Number: v.Number, Arc: v.Arc, Work: v.Work})
		if f, ok := firstVolume[v.Arc]; !ok || v.Number < f {
			firstVolume[v.Arc] = v.Number
		}
		if v.Book != "" {
			bookVolume[v.Book] = v.Number
		}
	}
	for _, a := range w.d.Arcs {
		rw.Arcs = append(rw.Arcs, reveal.Arc{Number: a.Number, Name: a.Name, FirstVolume: firstVolume[a.Number]})
	}
	for _, b := range w.d.Books {
		rw.Books = append(rw.Books, reveal.Book{ID: b.ID, Volume: bookVolume[b.ID], CameWith: b.CameWith, Cover: b.HasCover})
	}
	for _, s := range w.d.Stories {
		rs := reveal.Story{
			Work: s.Work, Status: status(s.Status), Placement: s.Placement,
			Book: w.d.Works[s.Work].Book, Cover: s.HasOwnCover,
		}
		for _, l := range w.d.Links[s.Work] {
			rs.Entities = append(rs.Entities, l.Entity)
		}
		if s.Camp != "" {
			rs.Entities = append(rs.Entities, s.Camp)
		}
		rw.Stories = append(rw.Stories, rs)
	}
	kinds := map[string]reveal.EntityKind{"character": reveal.Character, "location": reveal.Location, "camp": reveal.Camp}
	seen := map[string]reveal.Visibility{"auto": reveal.Auto, "met": reveal.Met, "hidden": reveal.Hidden}
	for _, e := range w.d.Entities {
		rw.Entities = append(rw.Entities, reveal.Entity{
			ID: e.ID, Kind: kinds[e.Kind], Name: e.Name, Aliases: e.Aliases,
			FirstVolume: e.FirstVolume, Visibility: seen[e.Visibility], FromMasterList: e.FromMasterList,
		})
	}
	return rw
}

// --- Through the gate: the only ways a name reaches an answer ------------

// arc is an arc's number and label: its name once its first volume is
// reached, else "Arc 4" (5a).
func (w *World) arc(n int) api.ArcRef {
	return api.ArcRef{Number: n, Label: w.gate.ArcName(n)}
}

// entity is a listed entity's reference; nil for an unlisted one, which
// leaves no trace (1a).
func (w *World) entity(id string) *api.EntityRef {
	if id == "" || !w.gate.Listed(id) {
		return nil
	}
	return &api.EntityRef{Id: id, Name: w.entities[id].Name}
}

// period is a story period's label (5a).
func (w *World) period(id string) *string {
	p, ok := w.d.Periods[id]
	if !ok {
		return nil
	}
	kinds := map[string]reveal.PeriodKind{
		"prequel": reveal.Prequel, "arc": reveal.ArcPeriod, "interlude": reveal.Interlude, "if_route": reveal.IfRoute,
	}
	name := w.gate.PeriodName(reveal.Period{Name: p.Name, Kind: kinds[p.Kind], SortKey: p.SortKey})
	return &name
}

// chapterKinds are the parts' kinds, by the database's words.
var chapterKinds = map[string]chapters.Kind{
	"prologue": chapters.Prologue, "chapter": chapters.Chapter, "interlude": chapters.Interlude,
	"epilogue": chapters.Epilogue, "other": chapters.Other,
}

// chapterMap is a work's chapter map as it may be shown: hidden titles and
// Other parts' labels dropped by the gate before anything is worked out,
// so no name built from a label can carry one. ok is false when the work
// has no map, or a story's map with "Track chapters" off.
func (w *World) chapterMap(book journey.Work) (m chapters.Map, titles []string, ok bool) {
	stored, has := w.d.Maps[book.ID]
	if !has {
		return chapters.Map{}, nil, false
	}
	if _, story := w.storyByWork[book.ID]; story && !stored.Track {
		return chapters.Map{}, nil, false
	}
	parts := make([]reveal.TitledPart, len(stored.Parts))
	for i, p := range stored.Parts {
		parts[i] = reveal.TitledPart{
			Part:  chapters.Part{Kind: chapterKinds[p.Kind], Number: p.Number, Label: p.Label, Start: p.Start},
			Title: p.Title,
		}
	}
	shown := w.gate.Parts(book.ID, parts)
	plain := make([]chapters.Part, len(shown))
	titles = make([]string, len(shown))
	for i, p := range shown {
		plain[i], titles[i] = p.Part, p.Title
	}
	return chapters.Build(book, plain), titles, true
}

// --- Values as shown (D7 R2) ------------------------------------------------

// number is an exact value and how it shows.
func number(d decimal.Decimal, places int32) api.Number {
	return api.Number{Exact: wire.NewDecimal(d), Shown: rounding.Fixed(d, places)}
}

func score(d decimal.Decimal, places int32) api.Score {
	s := scoring.Show(d, places)
	return api.Score{
		Exact: wire.NewDecimal(d), Shown: s.Displayed,
		Band: api.ScoreBand{Number: s.Band.Number, Name: api.ScoreBandName(s.Band.Name), Range: s.Band.Range, Label: s.Band.Label()},
	}
}

var ten = decimal.NewFromInt(10)

// line is a rating's score with its uncapped value, shown beside it when
// the score shows 10.00 (03, "Uncapped score and ties").
func line(r scoring.Result, places int32) api.ScoreLine {
	return api.ScoreLine{
		Score: score(r.Score, places), Uncapped: number(r.Uncapped, places),
		ShowUncapped: rounding.Round(r.Score, places).Equal(ten),
	}
}

// --- Ratings ----------------------------------------------------------------

// rate works out a rating on its rubric version; complete is false when a
// component has no value (unscored, 03).
func rate(r *Rubric, values map[string]decimal.Decimal) (res scoring.Result, complete bool) {
	var yields []decimal.Decimal
	var others []decimal.Decimal
	for _, c := range r.Components {
		v, ok := values[c.ID]
		if !ok {
			return scoring.Result{}, false
		}
		if c.Role == "yield" {
			yields = append(yields, v)
		} else {
			others = append(others, v)
		}
	}
	if len(r.Components) == 0 {
		return scoring.Result{}, false
	}
	if r.Formula == "v3" {
		res, err := scoring.Calculate(scoring.FormulaV3, append(yields, others...))
		return res, err == nil
	}
	// v2 and "sum": the total of the components, clamped (03).
	res, err := scoring.Calculate(scoring.FormulaSum, append(yields, others...))
	return res, err == nil
}

// currentScore is a story's result on the Current version.
func (w *World) currentScore(work string) (scoring.Result, bool) {
	if w.current == nil {
		return scoring.Result{}, false
	}
	for _, r := range w.d.Ratings[work] {
		if r.Rubric == w.current.ID {
			return rate(w.current, r.Values)
		}
	}
	return scoring.Result{}, false
}

func rubricRef(r *Rubric) api.RubricRef {
	return api.RubricRef{Code: r.Code, Name: r.Name, Status: api.RubricRefStatus(r.Status)}
}

// --- Progress -----------------------------------------------------------------

// asWork is a volume's or a work's facts as the journey maths take them.
func (w *World) asWork(id string) (journey.Work, bool) {
	if v, ok := w.volByWork[id]; ok {
		return journey.Work{ID: id, Kind: journey.Mainline, LastPage: v.Pages, FirstTextPage: v.FirstTextPage}, true
	}
	work, ok := w.d.Works[id]
	if !ok {
		return journey.Work{}, false
	}
	kind := journey.Other
	if work.Kind == "side_story" {
		kind = journey.SideContent
	}
	return journey.Work{ID: id, Kind: kind, LastPage: work.Pages, FirstTextPage: work.FirstTextPage}, true
}

func (w *World) progress(book journey.Work) journey.Progress {
	return journey.ItemProgress(w.start, book, w.sessions)
}

func progressOf(p journey.Progress) api.Progress {
	out := api.Progress{
		Started: p.Started, PagesRead: p.PagesRead, PagesDone: p.PagesDone, TextPages: p.TextPages,
		PagesLeft: p.PagesLeft, NextPage: p.NextPage, FurthestPage: p.FurthestPage,
		LastPageLogged: p.LastPageLogged, DaysTaken: p.DaysTaken,
	}
	if p.Started {
		out.FirstDate, out.LastDate = date(p.FirstDate), date(p.LastDate)
		out.ReadDay, out.LastDay = &p.ReadDay, &p.LastDay
	}
	if p.PagesPerDay.Valid {
		n := number(p.PagesPerDay.Decimal, journey.PaceDecimals)
		out.PagesPerDay = &n
	}
	return out
}

func date(d calendar.Date) *api.Date {
	if d.IsZero() {
		return nil
	}
	x := wire.NewDate(d)
	return &x
}

func some[T comparable](v T) *T {
	var zero T
	if v == zero {
		return nil
	}
	return &v
}
