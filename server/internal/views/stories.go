package views

import (
	"errors"
	"sort"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// ErrNotFound means there is no such item to show. Its answer is the same
// for a missing, deleted or malformed one (D8).
var ErrNotFound = errors.New("views: not found")

// statuses is the side-story statuses in the order the list shows them.
var statuses = []api.StoryStatus{api.Upcoming, api.Reading, api.Completed, api.Bypassed, api.Dropped}

// lastArc is the last arc the list shows a banner for (04: "up to Arc 10").
const lastArc = 10

// SideContent is the side content list (04, "Side content"): every story
// with its Current score, the arc banners and the counts by status. Story
// counts are of Bobi's own entries, never of names (1a).
func (w *World) SideContent() api.SideContentView {
	v := api.SideContentView{Stories: []api.StoryRow{}, Arcs: []api.ArcBanner{}}
	if w.current != nil {
		v.Rubric = rubricRef(w.current)
	}
	counts := map[api.StoryStatus]int{}
	type arcTotal struct {
		stories, scored int
		sum             decimal.Decimal
	}
	arcs := map[int]*arcTotal{}
	for n := 1; n <= lastArc; n++ {
		arcs[n] = &arcTotal{sum: decimal.Zero}
	}
	for _, s := range w.d.Stories {
		row := w.storyRow(s)
		v.Stories = append(v.Stories, row)
		counts[row.Status]++
		a := arcs[s.BannerArc]
		if a == nil {
			continue
		}
		a.stories++
		if r, ok := w.currentScore(s.Work); ok {
			a.scored++
			a.sum = a.sum.Add(r.Score)
		}
	}
	for n := 1; n <= lastArc; n++ {
		a := arcs[n]
		b := api.ArcBanner{Arc: w.arc(n), Stories: a.stories, Scored: a.scored}
		if a.scored > 0 {
			avg := score(rounding.Div(a.sum, decimal.NewFromInt(int64(a.scored))), w.current.Decimals)
			b.Average = &avg
		}
		v.Arcs = append(v.Arcs, b)
	}
	for _, s := range statuses {
		v.Statuses = append(v.Statuses, api.StatusCount{Status: s, Count: counts[s]})
	}
	return v
}

func (w *World) storyRow(s Story) api.StoryRow {
	work := w.d.Works[s.Work]
	row := api.StoryRow{
		Id: s.Work, Title: work.Title, Status: api.StoryStatus(s.Status), Arc: w.arc(s.BannerArc),
		Pages: some(work.Pages), Placement: some(s.Placement), Source: w.source(s),
		MainCharacters: []api.EntityRef{}, Camp: w.entity(s.Camp), ToConfirm: !s.Confirmed,
		Cover: cover(w.gate.StoryCover(s.Work)),
	}
	if r, ok := w.currentScore(s.Work); ok {
		l := line(r, w.current.Decimals)
		row.Score = &l
	}
	for _, l := range w.d.Links[s.Work] {
		if l.Kind == "character" && l.Role == "main" {
			if e := w.entity(l.Entity); e != nil {
				row.MainCharacters = append(row.MainCharacters, *e)
			}
		}
	}
	return row
}

// source is a story's source line: its type and its book's (spoiler-free)
// name.
func (w *World) source(s Story) *api.Source {
	t, ok := w.d.SourceTypes[s.SourceType]
	if !ok {
		return nil
	}
	src := &api.Source{Type: t}
	if b, ok := w.d.Books[w.d.Works[s.Work].Book]; ok {
		src.Book = &b.Name
	}
	return src
}

// Story is one story's page (04, "Story page"). ErrNotFound for an ID that
// isn't a story (or is in the Trash).
func (w *World) Story(id string) (api.StoryView, error) {
	s, ok := w.storyByWork[id]
	if !ok {
		return api.StoryView{}, ErrNotFound
	}
	work := w.d.Works[id]
	book, _ := w.asWork(id)
	p := w.progress(book)
	v := api.StoryView{
		Id: id, Version: s.Version, Title: work.Title, Status: api.StoryStatus(s.Status), Arc: w.arc(s.BannerArc),
		Period: w.period(s.Period), Placement: some(s.Placement), Pages: some(work.Pages), Source: w.source(s),
		Camp: w.entity(s.Camp), ToConfirm: !s.Confirmed, Cover: cover(w.gate.StoryCover(id)),
		Rating:     w.storyRating(id),
		Reading:    api.StoryReading{Progress: progressOf(p), Sessions: []api.SessionRow{}},
		Characters: []api.StoryCharacter{}, Locations: []api.EntityRef{}, Files: []api.FileDetails{},
		Notes: api.StoryTexts{Notes: some(work.Notes), FocusNote: some(s.FocusNote), RatingNote: some(s.RatingNote)},
	}
	m, titles, hasMap := w.chapterMap(book)
	for i, sess := range w.d.Sessions {
		if sess.Work != id {
			continue
		}
		row := api.SessionRow{
			Id: sess.ID, Date: wire.NewDate(sess.Date), Day: journey.DayNumber(w.start, sess.Date),
			From: sess.From, To: sess.To, Pages: w.sessions[i].Pages(), Reread: sess.Reread, Estimated: sess.Guessed,
		}
		if hasMap {
			row.Chapters = some(m.SessionText(sess.From, sess.To))
		}
		v.Reading.Sessions = append(v.Reading.Sessions, row)
	}
	for i, it := range w.items {
		if it.Work.ID == id {
			v.Reading.QueuePosition = some(i + 1)
			break
		}
	}
	v.Reading.ReadAfter = some(w.readAfter[id])
	if hasMap {
		v.Chapters = w.storyChapters(m, titles, p.NextPage)
	}
	for _, l := range w.d.Links[id] {
		e := w.entity(l.Entity)
		if e == nil {
			continue // unmet: no trace, not even a count (1a)
		}
		if l.Kind == "location" {
			v.Locations = append(v.Locations, *e)
			continue
		}
		v.Characters = append(v.Characters, api.StoryCharacter{
			Id: e.Id, Name: e.Name, Role: api.StoryCharacterRole(l.Role), FirstSeen: w.gate.FirstSeen(e.Id),
		})
	}
	sort.SliceStable(v.Characters, func(i, j int) bool {
		return v.Characters[i].Role == api.Main && v.Characters[j].Role != api.Main
	})
	for _, f := range w.d.Files[id] {
		v.Files = append(v.Files, api.FileDetails{Id: f.ID, Name: f.Name, Type: f.Type, SizeBytes: f.Size})
	}
	return v, nil
}

func (w *World) storyChapters(m chapters.Map, titles []string, next int) *api.StoryChapters {
	states := map[chapters.State]api.StoryChaptersState{
		chapters.Empty: api.Empty, chapters.PagesToFill: api.PagesToFill,
		chapters.Problems: api.Problems, chapters.Complete: api.Complete,
	}
	c := &api.StoryChapters{State: states[m.State], CurrentLine: some(m.CurrentText(next)), Parts: []api.ChapterPart{}}
	read := m.Read(w.start, w.sessions)
	current := m.Current(next)
	for i, p := range m.Parts {
		part := api.ChapterPart{
			Name: p.Name, Title: some(titles[i]), Start: some(p.Start), End: some(p.End), Current: i == current,
		}
		if p.Known() {
			part.PagesRead, part.PagesDone = &read[i].PagesRead, &read[i].PagesDone
			part.FinishedOn = date(read[i].FinishedDate)
		}
		c.Parts = append(c.Parts, part)
	}
	if marks := m.RibbonMarks(); len(marks) > 0 {
		list := make([]api.Number, len(marks))
		for i, x := range marks {
			list[i] = number(x, 1)
		}
		c.RibbonMarks = &list
	}
	return c
}

// storyRating is the rating panel: the Current rating, then the others,
// each with its Shift against the Current one (03, "Shift").
func (w *World) storyRating(work string) api.StoryRating {
	out := api.StoryRating{Others: []api.Rating{}}
	cur, curDone := w.currentScore(work)
	for _, r := range w.d.Ratings[work] {
		rub := w.rubrics[r.Rubric]
		if rub == nil {
			continue
		}
		rating, res, done := ratingOf(rub, r)
		if rub == w.current {
			out.Current = &rating
			continue
		}
		if done && curDone {
			from, to := cur.Score, res.Score // an Archived one: Current − Archived
			if rub.Status == "draft" {
				from, to = res.Score, cur.Score // a Draft: Draft − Current
			}
			sh := scoring.Shift(from, to)
			dir := map[scoring.Direction]api.ShiftDirection{scoring.Up: api.Up, scoring.Down: api.Down, scoring.Same: api.Same}
			rating.Shift = &api.Shift{
				Value:     api.Number{Exact: wire.NewDecimal(from.Sub(to)), Shown: sh.Value.StringFixed(2)},
				Direction: dir[sh.Direction],
			}
		}
		out.Others = append(out.Others, rating)
	}
	return out
}

func ratingOf(rub *Rubric, r Rating) (api.Rating, scoring.Result, bool) {
	res, done := rate(rub, r.Values)
	out := api.Rating{Rubric: rubricRef(rub), Complete: done, RatedOn: date(r.RatedOn), Components: []api.RatingComponent{}}
	for _, c := range rub.Components {
		rc := api.RatingComponent{Code: c.Code, Name: c.Name, Min: wire.NewDecimal(c.Min), Max: wire.NewDecimal(c.Max)}
		if v, ok := r.Values[c.ID]; ok {
			x := wire.NewDecimal(v)
			rc.Value = &x
		}
		out.Components = append(out.Components, rc)
	}
	if !done {
		return out, res, false
	}
	l := line(res, rub.Decimals)
	out.Line = &l
	if res.Yield.Valid {
		y := number(res.Yield.Decimal, rub.Decimals)
		out.Yield = &y
	}
	switch res.WorthIt {
	case scoring.WorthItYes:
		out.WorthIt = some(api.RatingWorthItYes)
	case scoring.WorthItNo:
		out.WorthIt = some(api.RatingWorthItNo)
	}
	return out, res, true
}
