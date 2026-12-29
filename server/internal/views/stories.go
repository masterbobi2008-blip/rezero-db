package views

import (
	"cmp"
	"errors"
	"maps"
	"slices"
	"sort"
	"strings"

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
var statuses = []api.StoryStatus{
	api.StoryStatusUpcoming, api.StoryStatusReading, api.StoryStatusCompleted, api.StoryStatusBypassed, api.StoryStatusDropped,
}

// lastArc is the last arc the list shows a banner for (04: "up to Arc 10").
const lastArc = 10

// SideContent is the side content list (04, "Side content"): every story
// with its Current score, the arc banners and the counts by status. Story
// counts are of Bobi's own entries, never of names (1a).
func (w *World) SideContent() api.SideContentView {
	v := api.SideContentView{Stories: []api.StoryRow{}, Arcs: []api.ArcBanner{}, Density: api.ListDensity(w.d.Settings.ListDensity)}
	options := newFilterOptions()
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
		options.add(row)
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
	v.Filters = options.answer(w)
	return v
}

func (w *World) storyRow(s Story) api.StoryRow {
	work := w.d.Works[s.Work]
	row := api.StoryRow{
		Id: s.Work, Title: work.Title, Status: api.StoryStatus(s.Status), Arc: w.arc(s.BannerArc),
		Pages: some(work.Pages), Placement: some(s.Placement), Source: w.source(s),
		MainCharacters: []api.EntityRef{}, Camp: w.entity(s.Camp), ToConfirm: !s.Confirmed,
		Cover:        w.cover(w.gate.StoryCover(s.Work), s.CoverFile),
		CharacterIds: []string{}, Places: []api.EntityRef{},
	}
	row.CoverKind = api.StoryRowCoverKindComing
	if row.Cover.Placeholder != nil {
		row.CoverKind = api.StoryRowCoverKindHidden
	}
	if s.Status == "reading" {
		row.Progress = w.readingProgress(s.Work)
	}
	if r, ok := w.currentScore(s.Work); ok {
		l := line(r, w.current.Decimals)
		row.Score = &l
	}
	for _, l := range w.d.Links[s.Work] {
		e := w.entity(l.Entity)
		if e == nil {
			continue
		}
		switch l.Kind {
		case "location":
			row.Places = append(row.Places, *e)
		case "character":
			row.CharacterIds = append(row.CharacterIds, e.Id)
			if l.Role == "main" {
				row.MainCharacters = append(row.MainCharacters, *e)
			}
		}
	}
	row.SearchText = w.storySearch(s)
	return row
}

// storySearch is what the search matches (03, "Search"). Only names that pass
// the gate go in, so an unmet person or place can't be found, not even by an
// alias.
func (w *World) storySearch(s Story) string {
	words := []string{w.d.Works[s.Work].Title, s.FocusNote}
	if camp := w.entity(s.Camp); camp != nil {
		words = append(words, camp.Name)
	}
	for _, l := range w.d.Links[s.Work] {
		if e := w.entity(l.Entity); e != nil {
			words = append(words, e.Name)
			words = append(words, w.gate.Aliases(e.Id)...)
		}
	}
	return searchText(words)
}

// apostrophes are left out of the search, on both sides (03, "Search"): the
// web app drops the same ones from what is typed.
var apostrophes = strings.NewReplacer("'", "", "’", "", "‘", "", "ʼ", "")

// searchText is one lower-cased line per word source; a line break keeps the
// last word of one from running into the next.
func searchText(parts []string) string {
	kept := make([]string, 0, len(parts))
	for _, p := range parts {
		if p != "" {
			kept = append(kept, p)
		}
	}
	return apostrophes.Replace(strings.ToLower(strings.Join(kept, "\n")))
}

// readingProgress is how far a story being read has got; nil when its length
// is unknown.
func (w *World) readingProgress(id string) *api.ReadingProgress {
	book, ok := w.asWork(id)
	if !ok {
		return nil
	}
	p := w.progress(book)
	if p.TextPages == 0 {
		return nil
	}
	return &api.ReadingProgress{
		Done: p.PagesDone, Total: p.TextPages,
		Cell:  whole(p.PagesDone) + " / " + whole(p.TextPages),
		Words: whole(p.PagesDone) + " of " + pagesText(p.TextPages),
	}
}

// filterOptions gathers what the list's rows offer to filter by. It reads the
// finished rows only, so nothing hidden can be offered.
type filterOptions struct {
	placements              map[int]bool
	sources                 map[string]bool
	characterIDs            map[string]bool
	camps, characters, seen map[string]api.EntityRef
}

func newFilterOptions() *filterOptions {
	return &filterOptions{
		placements: map[int]bool{}, sources: map[string]bool{}, characterIDs: map[string]bool{},
		camps: map[string]api.EntityRef{}, characters: map[string]api.EntityRef{}, seen: map[string]api.EntityRef{},
	}
}

func (o *filterOptions) add(row api.StoryRow) {
	if row.Placement != nil {
		o.placements[*row.Placement] = true
	}
	if row.Source != nil {
		o.sources[row.Source.Type] = true
	}
	if row.Camp != nil {
		o.camps[row.Camp.Id] = *row.Camp
	}
	for _, id := range row.CharacterIds {
		o.characterIDs[id] = true
	}
	for _, p := range row.Places {
		o.seen[p.Id] = p
	}
}

func (o *filterOptions) answer(w *World) api.FilterOptions {
	// A supporting character is only an ID on its row; the gate already let it in.
	for id := range o.characterIDs {
		if e := w.entity(id); e != nil {
			o.characters[id] = *e
		}
	}
	return api.FilterOptions{
		Placements: append([]int{}, slices.Sorted(maps.Keys(o.placements))...),
		Sources:    append([]string{}, slices.Sorted(maps.Keys(o.sources))...),
		Camps:      byName(o.camps), Characters: byName(o.characters), Places: byName(o.seen),
	}
}

// byName is the references in alphabetical order, case ignored.
func byName(refs map[string]api.EntityRef) []api.EntityRef {
	out := append([]api.EntityRef{}, slices.Collect(maps.Values(refs))...)
	slices.SortFunc(out, func(a, b api.EntityRef) int {
		return cmp.Or(cmp.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name)), cmp.Compare(a.Id, b.Id))
	})
	return out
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
		Camp: w.entity(s.Camp), ToConfirm: !s.Confirmed, Cover: w.cover(w.gate.StoryCover(id), s.CoverFile),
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
		return v.Characters[i].Role == api.StoryCharacterRoleMain && v.Characters[j].Role != api.StoryCharacterRoleMain
	})
	for _, f := range w.d.Files[id] {
		v.Files = append(v.Files, api.FileDetails{Id: f.ID, Name: f.Name, Type: f.Type, SizeBytes: f.Size})
	}
	v.Page = w.storyPage(s, v)
	return v, nil
}

func (w *World) storyChapters(m chapters.Map, titles []string, next int) *api.StoryChapters {
	states := map[chapters.State]api.StoryChaptersState{
		chapters.Empty: api.StoryChaptersStateEmpty, chapters.PagesToFill: api.StoryChaptersStatePagesToFill,
		chapters.Problems: api.StoryChaptersStateProblems, chapters.Complete: api.StoryChaptersStateComplete,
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
		if rub == nil || len(r.Values) == 0 {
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
			dir := map[scoring.Direction]api.ShiftDirection{scoring.Up: api.ShiftDirectionUp, scoring.Down: api.ShiftDirectionDown, scoring.Same: api.ShiftDirectionSame}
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
