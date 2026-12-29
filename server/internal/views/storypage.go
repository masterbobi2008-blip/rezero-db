package views

import (
	"slices"
	"strconv"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The Story page, ready to show (phase 34, docs/design/story-page-picks.md,
// "What the server sends ready-made"). The page works nothing out. Everything
// here comes from the same gated answer as the rest of the view: an unmet
// person or place is never counted, and a hidden title or cover is left out.

// StoryDeletedWords and StoryRestoredWords are the snackbar's words.
const (
	StoryDeletedWords  = "Story deleted"
	StoryRestoredWords = "Story restored"
)

// sessionsShown is how many sessions show before "Show older sessions".
const sessionsShown = 5

func (w *World) storyPage(s Story, v api.StoryView) api.StoryPage {
	work := w.d.Works[s.Work]
	book, _ := w.asWork(s.Work)
	p := w.progress(book)
	m, titles, hasMap := w.chapterMap(book)

	page := api.StoryPage{
		Detail: w.storyDetail(s),
		Others: []api.PageOtherVersion{}, Facts: w.storyFacts(s), Main: []api.PagePerson{}, Supporting: []api.PagePerson{},
		Places: append([]api.EntityRef{}, v.Locations...), Notes: paragraphs(work.Notes), Files: []api.PageFile{},
		FocusNote: some(s.FocusNote), Cover: w.pageCover(s), Library: w.pageLibrary(s.Work),
	}
	// The note while there is no score shows in the score's place; the note
	// about the rating under a scored one (phase 37).
	if _, ok := w.currentScore(s.Work); !ok {
		page.NoteUnscored = some(s.RatingNote)
	} else {
		page.RatingNote = some(w.storedRating(s.Work, w.current).Note)
	}
	if r, ok := w.currentScore(s.Work); ok {
		sc := score(r.Score, w.current.Decimals)
		page.Score = &sc
		if r.Uncapped.GreaterThan(r.Score) {
			page.Uncapped = some(rounding.Fixed(r.Uncapped, w.current.Decimals) + " uncapped")
		}
	}
	for _, c := range v.Characters {
		person := api.PagePerson{Id: c.Id, Name: c.Name, Seen: c.FirstSeen}
		if c.Role == api.StoryCharacterRoleMain {
			page.Main = append(page.Main, person)
		} else {
			page.Supporting = append(page.Supporting, person)
		}
	}
	for _, f := range w.d.Files[s.Work] {
		kind := api.File
		if strings.HasPrefix(f.Type, "image/") {
			kind = api.Image
		}
		page.Files = append(page.Files, api.PageFile{
			Id: f.ID, Name: f.Name, Size: fileSize(f.Size), Added: "Added " + f.Added.Display(), Kind: kind,
			Href: some(mediaPath + f.ID),
		})
	}
	queued := 0
	for i, it := range w.items {
		if it.Work.ID == s.Work {
			queued = i + 1
			break
		}
	}
	page.Reading = w.pageReading(s, book, p, m, hasMap, queued)
	if hasMap {
		page.Chapters = w.pageChapters(m, titles, p.NextPage, w.d.Maps[s.Work].FromLibrary)
	}
	page.Rating, page.Others = w.pageRating(s.Work)
	sessions := 0
	for _, x := range w.d.Sessions {
		if x.Work == s.Work {
			sessions++
		}
	}
	inQueue := 0
	for _, e := range w.d.Queue {
		if e.Work == s.Work {
			inQueue++
		}
	}
	page.Blockers, page.BlockedWords = Blockers(sessions, inQueue, len(w.d.Files[s.Work]))
	return page
}

// Blockers is why a story can't be deleted, as the page lists it and as the
// delete's refusal says it (03, "Story form rules"). Empty when nothing does.
func Blockers(sessions, queued, files int) ([]api.PageBlocker, *string) {
	out := []api.PageBlocker{}
	var has []string
	if sessions > 0 {
		out = append(out, api.PageBlocker{Kind: api.Sessions, Words: "See the sessions"})
		has = append(has, count(sessions, "logged session"))
	}
	if queued > 0 {
		out = append(out, api.PageBlocker{Kind: api.Queue, Words: "Open the queue"})
		has = append(has, "a place in the queue")
	}
	if files > 0 {
		words := "See the file"
		if files > 1 {
			words = "See the files"
		}
		out = append(out, api.PageBlocker{Kind: api.Files, Words: words})
		has = append(has, count(files, "attached file"))
	}
	if len(has) == 0 {
		return out, nil
	}
	return out, some("You can’t delete this story. It has " + andList(has) + ".")
}

// andList is "a", "a and b" or "a, b and c".
func andList(parts []string) string {
	if len(parts) < 2 {
		return strings.Join(parts, "")
	}
	return strings.Join(parts[:len(parts)-1], ", ") + " and " + parts[len(parts)-1]
}

// campLabel is "Crusch camp"; a name that says "camp" already is left alone.
func campLabel(name string) string {
	if strings.Contains(strings.ToLower(name), "camp") {
		return name
	}
	return name + " camp"
}

func (w *World) storyDetail(s Story) string {
	parts := []string{"Side story", reveal.ArcLabel(s.BannerArc)}
	if s.Placement > 0 {
		parts = append(parts, "after Volume "+strconv.Itoa(s.Placement))
	}
	if camp := w.entity(s.Camp); camp != nil {
		parts = append(parts, campLabel(camp.Name))
	}
	return strings.Join(parts, " · ")
}

// storyFacts is "About the story": a missing fact is left out.
func (w *World) storyFacts(s Story) []api.PageFact {
	work := w.d.Works[s.Work]
	facts := []api.PageFact{{Label: "Arc", Value: reveal.ArcLabel(s.BannerArc)}}
	add := func(label, value string) {
		if value != "" {
			facts = append(facts, api.PageFact{Label: label, Value: value})
		}
	}
	if name := w.period(s.Period); name != nil {
		add("Period", *name)
	}
	if s.Placement > 0 {
		add("Placement", "After Volume "+strconv.Itoa(s.Placement))
	}
	add("Source", w.d.SourceTypes[s.SourceType])
	if b, ok := w.d.Books[work.Book]; ok {
		add("Book", b.Name)
	}
	if work.Pages > 0 {
		pages := whole(work.Pages)
		if l := w.library[s.Work]; s.LibraryPages && l.hasStep && l.step.Estimate {
			pages = "about " + pages
		}
		add("Pages", pages)
	}
	if camp := w.entity(s.Camp); camp != nil {
		add("Camp", camp.Name)
	}
	return facts
}

// pageCover is the cover's kind: "coming" is one that may show (with its
// picture's address), "hidden" one the cover rule holds back, "none" no file
// at all.
func (w *World) pageCover(s Story) api.PageCover {
	c := w.gate.StoryCover(s.Work)
	out := api.PageCover{Kind: api.PageCoverKindNone}
	switch {
	case c.Placeholder != "":
		out.Kind = api.PageCoverKindHidden
		return out
	case !c.Show:
		return out
	}
	out.Kind = api.PageCoverKindComing
	out.Image = w.coverImage(c, s.CoverFile)
	name := ""
	switch c.From {
	case reveal.FromBook:
		name = w.d.Books[c.Book].Name
	case reveal.FromVolume:
		name = "Volume " + strconv.Itoa(c.Volume)
	default:
		return out // a story's own cover is shared with no one
	}
	users := 0
	for _, other := range w.d.Stories {
		o := w.gate.StoryCover(other.Work)
		if o.Show && o.From == c.From && o.Book == c.Book && o.Volume == c.Volume {
			users++
		}
	}
	stories := "1 story"
	if users != 1 {
		stories = whole(users) + " stories"
	}
	out.Shared = some("It is the cover of " + name + ", used by " + stories + ".")
	return out
}

// paragraphs splits the notes at their line breaks, empty lines left out.
func paragraphs(text string) []string {
	out := []string{}
	for _, line := range strings.Split(strings.ReplaceAll(text, "\r", ""), "\n") {
		if t := strings.TrimSpace(line); t != "" {
			out = append(out, t)
		}
	}
	return out
}

// fileSize is "820 bytes", "14 KB" or "2.4 MB" (1 KB = 1,024 bytes).
func fileSize(n int64) string {
	k := decimal.NewFromInt(1024)
	d := decimal.NewFromInt(n)
	switch {
	case n < 1024:
		return whole(int(n)) + " bytes"
	case n < 1024*1024:
		return fixed(rounding.Div(d, k), 0) + " KB"
	}
	return fixed(rounding.Div(d, k.Mul(k)), 1) + " MB"
}

// --- Reading ------------------------------------------------------------------

func (w *World) pageReading(s Story, book journey.Work, p journey.Progress, m chapters.Map, hasMap bool, queued int) api.PageReading {
	out := api.PageReading{
		Ribbon: []api.PagePiece{}, Numbers: []api.PageFact{}, TracksChapters: hasMap,
		Sessions: []api.PageEntry{}, SessionCount: "0",
	}
	if queued > 0 {
		out.Queue = some("In the queue · #" + whole(queued))
	}

	switch {
	case p.TextPages > 0:
		out.Pages = some(whole(p.PagesDone) + " / " + pagesText(p.TextPages))
	case p.PagesDone > 0:
		out.Pages = some(pagesText(p.PagesDone) + " so far")
	}

	current := -1
	if hasMap && m.State == chapters.Complete && m.Book.LastPage > 0 {
		current = m.Current(p.NextPage)
		read := m.Read(w.start, w.sessions)
		for i, part := range m.Parts {
			piece := api.PagePiece{
				Pages: part.Size(), Fill: ratio(read[i].PagesDone, part.Size()), Name: some(part.Name), Current: i == current,
			}
			if part.Kind == chapters.Chapter && part.Number > 0 {
				piece.Short = some(strconv.Itoa(part.Number))
			}
			out.Ribbon = append(out.Ribbon, piece)
		}
	}
	if len(out.Ribbon) == 0 {
		total := p.TextPages
		out.Ribbon = []api.PagePiece{{Pages: max(total, 1), Fill: ratio(min(p.PagesDone, total), total)}}
	}
	if current >= 0 {
		part := m.Parts[current]
		out.RibbonLine = some(pagesText(part.End-p.NextPage+1) + " to the end of " + part.Name)
	}

	if p.Started {
		fact := func(label, value string) { out.Numbers = append(out.Numbers, api.PageFact{Label: label, Value: value}) }
		fact("Read day", strconv.Itoa(p.ReadDay)+" · "+p.FirstDate.Display())
		fact("Days taken", whole(p.DaysTaken))
		fact("Days not read", whole(len(p.DaysNotRead)))
		fact("Pages read", whole(p.PagesRead))
		if p.PagesPerDay.Valid {
			fact("Pages / day", fixed(p.PagesPerDay.Decimal, 1))
		}
		if v := w.readAfter[s.Work]; v > 0 {
			fact("Read after", "Volume "+strconv.Itoa(v))
		}
	}

	// The sessions, newest first (w.d.Sessions is in log order).
	var own []int
	for i, x := range w.d.Sessions {
		if x.Work == book.ID {
			own = append(own, i)
		}
	}
	slices.Reverse(own)
	out.SessionCount = whole(len(own))
	shown := 0
	for n, i := range own {
		x := w.d.Sessions[i]
		if n > 0 {
			newer := w.d.Sessions[own[n-1]]
			if gap := newer.Date.DaysSince(x.Date) - 1; gap > 0 {
				out.Sessions = append(out.Sessions, api.PageEntry{
					Kind: api.Gap, Id: "gap-" + x.ID, Words: some(count(gap, "day") + " not read"), Tags: []string{},
				})
			}
		}
		rng := "Pages " + span(x.From, x.To)
		if x.From == x.To {
			rng = "Page " + whole(x.From)
		}
		entry := api.PageEntry{
			Kind: api.Session, Id: x.ID, Date: some(x.Date.Display()),
			Day: some("Day " + whole(journey.DayNumber(w.start, x.Date))), Range: some(rng),
			Count: some(pagesText(x.To - x.From + 1)), Tags: []string{},
		}
		if hasMap {
			entry.Chapters = some(m.SessionText(x.From, x.To))
		}
		if x.Guessed {
			entry.Tags = append(entry.Tags, "estimated")
		}
		if x.Reread {
			entry.Tags = append(entry.Tags, "re-read")
		}
		out.Sessions = append(out.Sessions, entry)
		if n < sessionsShown {
			shown = len(out.Sessions)
		}
	}
	out.FirstShown = shown
	return out
}

// ratio is num / den as a share for the page's bars, 0 when den is 0.
func ratio(num, den int) wire.Decimal {
	if den <= 0 {
		return wire.NewDecimal(decimal.Zero)
	}
	return wire.NewDecimal(rounding.Round(rounding.Div(decimal.NewFromInt(int64(num)), decimal.NewFromInt(int64(den))), 4))
}

// pageChapters is the chapters part. A library map without its pages asks for
// none: nobody types them in.
func (w *World) pageChapters(m chapters.Map, titles []string, next int, fromLibrary bool) *api.PageChapters {
	states := map[chapters.State]api.PageChaptersState{
		chapters.Empty: api.PageChaptersStateEmpty, chapters.PagesToFill: api.PageChaptersStatePagesToFill,
		chapters.Problems: api.PageChaptersStateProblems, chapters.Complete: api.PageChaptersStateComplete,
	}
	out := &api.PageChapters{State: states[m.State], Parts: []api.PagePart{}, CanEdit: !fromLibrary}
	out.EditPages = out.CanEdit && w.hasStart(m.Book.ID)
	read := m.Read(w.start, w.sessions)
	current := -1
	if m.State == chapters.Complete && m.Book.LastPage > 0 {
		current = m.Current(next)
	}
	numbered := 0
	for _, p := range m.Parts {
		if p.Kind == chapters.Chapter && p.Number > 0 {
			numbered++
		}
	}
	for i, p := range m.Parts {
		part := api.PagePart{Name: p.Name, Title: some(titles[i]), State: api.PagePartStateOpen, NeedsStart: p.Start == 0 && !fromLibrary}
		switch {
		case p.Known():
			part.Pages = some(span(p.Start, p.End))
		case p.Start > 0:
			part.Pages = some("from " + whole(p.Start))
		}
		switch {
		case i == current:
			part.State = api.PagePartStateCurrent
		case read[i].Finished():
			part.State = api.PagePartStateFinished
		}
		if d := read[i].FinishedDate; !d.IsZero() {
			part.Finished = some("finished " + d.Display())
		}
		var problems []string
		for _, pr := range m.Problems {
			if pr.Part == i {
				problems = append(problems, pr.Text)
			}
		}
		part.Problem = some(strings.Join(problems, " "))
		out.Parts = append(out.Parts, part)
	}
	if current >= 0 {
		p := m.Parts[current]
		place := "pages " + span(p.Start, p.End)
		if p.Kind == chapters.Chapter && p.Number > 0 {
			place = strconv.Itoa(p.Number) + " of " + strconv.Itoa(numbered) + " · " + place
		}
		done := read[current].PagesDone
		out.Lead = &api.PageLead{
			Name: p.Name, Title: some(titles[current]), Place: place,
			Done: whole(done) + " of " + pagesText(p.Size()), Left: pagesText(p.End-next+1) + " to its end",
			Fill: ratio(done, p.Size()),
		}
	}
	return out
}

// --- Rating -------------------------------------------------------------------

// minus writes a value with a true minus sign.
func minus(s string) string { return strings.Replace(s, "-", "−", 1) }

// shownValue is a component value at the version's decimals, or exactly as
// stored when it has more.
func shownValue(v decimal.Decimal, places int32) string {
	if !rounding.Round(v, places).Equal(v) {
		return minus(v.String())
	}
	return minus(rounding.Fixed(v, places))
}

var (
	scaleLow  = decimal.NewFromInt(-3)
	scaleHigh = decimal.NewFromInt(5)
)

// position is where a value sits on the shared −3 to +5 scale, in percent.
func position(v decimal.Decimal) decimal.Decimal {
	v = decimal.Min(decimal.Max(v, scaleLow), scaleHigh)
	return rounding.Div(v.Sub(scaleLow).Mul(decimal.NewFromInt(100)), scaleHigh.Sub(scaleLow))
}

func pageComponent(c Component, values map[string]decimal.Decimal) api.PageComponent {
	lo, hi := position(c.Min), position(c.Max)
	rng := minus(c.Min.String()) + " to " + c.Max.String()
	if c.Min.IsNegative() {
		rng = minus(c.Min.String()) + " to +" + c.Max.String()
	}
	out := api.PageComponent{
		Code: c.Code, Name: c.Name, Range: rng, Value: "–",
		RangeSpan: api.PageSpan{Start: wire.NewDecimal(lo), Length: wire.NewDecimal(hi.Sub(lo))},
	}
	v, ok := values[c.ID]
	if !ok {
		return out
	}
	out.Value = shownValue(v, 2)
	zero, at := position(decimal.Zero), position(v)
	bar := api.PageBar{Start: wire.NewDecimal(zero), Length: wire.NewDecimal(at.Sub(zero)), Below: v.IsNegative()}
	if v.IsNegative() {
		bar.Start, bar.Length = wire.NewDecimal(at), wire.NewDecimal(zero.Sub(at))
	}
	out.Bar = &bar
	return out
}

func (w *World) pageRating(work string) (*api.PageRating, []api.PageOtherVersion) {
	others := []api.PageOtherVersion{}
	var current *api.PageRating
	cur, curDone := w.currentScore(work)
	for _, r := range w.d.Ratings[work] {
		rub := w.rubrics[r.Rubric]
		if rub == nil || len(r.Values) == 0 {
			continue
		}
		if rub == w.current {
			current = w.currentRating(rub, r)
			continue
		}
		res, done := rate(rub, r.Values)
		o := api.PageOtherVersion{Code: rub.Code, Tag: api.PageOtherVersionTagArchived}
		if rub.Status == "draft" {
			o.Tag = api.PageOtherVersionTagDraft
		}
		var values []string
		for _, c := range rub.Components {
			if v, ok := r.Values[c.ID]; ok {
				values = append(values, c.Name+" "+shownValue(v, rub.Decimals))
			}
		}
		o.Values = strings.Join(values, " · ")
		if done {
			sc := score(res.Score, rub.Decimals)
			o.Score = &sc
		}
		if done && curDone {
			from, to := cur.Score, res.Score // an Archived one: Current − Archived
			if rub.Status == "draft" {
				from, to = res.Score, cur.Score // a Draft: Draft − Current
			}
			o.Info = shiftInfoOf(rub, w.current, res.Score, cur.Score)
			sh := scoring.Shift(from, to)
			switch sh.Direction {
			case scoring.Same:
				o.Shift, o.ShiftSaid = some("Shift ="), some("Shift: no change")
			default:
				value := rounding.Fixed(sh.Value.Abs(), 2)
				way := "up"
				if sh.Direction == scoring.Down {
					way = "down"
				}
				o.Shift = some("Shift " + string(sh.Direction) + " " + value)
				o.ShiftSaid = some("Shift " + way + " " + value)
			}
		}
		others = append(others, o)
	}
	return current, others
}

// currentRating is the score built up like a sum (pick 8C): the parts that
// add up, then Craft (the modifier), the Yield and the total.
func (w *World) currentRating(rub *Rubric, r Rating) *api.PageRating {
	res, done := rate(rub, r.Values)
	out := &api.PageRating{Version: rub.Code + " · " + rub.Name, Parts: []api.PageComponent{}}
	out.RatedOn = "Rated on an unknown date (before dates were kept)"
	if !r.RatedOn.IsZero() {
		out.RatedOn = "Rated on " + r.RatedOn.Display()
	}
	var missing []string
	var yields []decimal.Decimal
	for _, c := range rub.Components {
		row := pageComponent(c, r.Values)
		v, ok := r.Values[c.ID]
		if !ok {
			missing = append(missing, c.Name)
		}
		if c.Role == "modifier" && rub.Formula == "v3" {
			out.Craft = &row
			continue
		}
		if ok && c.Role == "yield" {
			yields = append(yields, v)
		}
		out.Parts = append(out.Parts, row)
	}
	switch {
	case done && res.Yield.Valid:
		out.Yield = some(rounding.Fixed(res.Yield.Decimal, rub.Decimals))
	case rub.Formula == "v3" && len(yields) == 3:
		// The Yield stays when it can be worked out: Craft doesn't feed it.
		y := scoring.V3(yields[0], yields[1], yields[2], decimal.Zero).Yield.Decimal
		out.Yield = some(rounding.Fixed(y, rub.Decimals))
	}
	if !done {
		them := "it"
		verb := " is"
		if len(missing) > 1 {
			them, verb = "them", " are"
		}
		out.NoScore = some(andList(missing) + verb + " missing. You can add " + them + " on the edit page.")
		return out
	}
	worth := ""
	switch res.WorthIt {
	case scoring.WorthItYes:
		worth = "Worth it: Yes"
	case scoring.WorthItNo:
		worth = "Worth it: No"
	}
	total := api.PageTotal{Score: score(res.Score, rub.Decimals), WorthIt: worth}
	if res.Uncapped.GreaterThan(res.Score) {
		out.Uncapped = some(rounding.Fixed(res.Uncapped, rub.Decimals))
		total.Capped = some("Capped at " + rounding.Fixed(res.Score, rub.Decimals))
	}
	out.Total, out.Info = &total, scoreInfo(rub, r.Values)
	return out
}
