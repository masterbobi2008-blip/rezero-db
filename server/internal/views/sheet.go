package views

import (
	"cmp"
	"slices"
	"strconv"
	"strings"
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

// The push's data (phase 69, D9 W1): what the jobs service writes into the
// Google Sheet. Every value is worked out here and every name comes through
// the gate, so the jobs service only decides which cell a value goes into
// (docs/spec/06b-sheet-layout.md). A field left out is an empty cell.

// Sheet is everything a push writes, at the moment now.
func (w *World) Sheet(now time.Time) api.SheetData {
	d := api.SheetData{
		Meta: w.sheetMeta(now), Stories: []api.SheetStory{}, Ratings: w.sheetRatings(), Sessions: w.sheetSessions(),
		Volumes: w.sheetVolumes(), Queue: w.sheetQueue(), Index: w.sheetIndex(), Chapters: w.sheetChapters(),
		Timeline: w.sheetTimeline(), ToLink: []string{},
	}
	fixed := map[string]bool{} // the five camps the app began with
	for _, e := range w.d.Entities {
		fixed[e.ID] = e.Seeded
	}
	for _, s := range w.d.Stories {
		row := w.sheetStory(s)
		row.Focus = some(sheetFocus(row, fixed[s.Camp], s.FocusNote))
		d.Stories = append(d.Stories, row)
	}
	return d
}

func exact(d decimal.Decimal) *wire.Decimal {
	x := wire.NewDecimal(d)
	return &x
}

func whenKnown(d decimal.NullDecimal) *wire.Decimal {
	if !d.Valid {
		return nil
	}
	return exact(d.Decimal)
}

// oneDecimal is a pace as the sheet holds it.
func oneDecimal(d decimal.NullDecimal) *wire.Decimal {
	if !d.Valid {
		return nil
	}
	return exact(rounding.Round(d.Decimal, journey.PaceDecimals))
}

// per is a ÷ b, unrounded; nothing when b is 0.
func per(a, b int) decimal.NullDecimal {
	if b <= 0 {
		return decimal.NullDecimal{}
	}
	return decimal.NewNullDecimal(rounding.Div(decimal.NewFromInt(int64(a)), decimal.NewFromInt(int64(b))))
}

// --- app_Meta -------------------------------------------------------------------

func (w *World) sheetMeta(now time.Time) api.SheetMeta {
	m := api.SheetMeta{
		PushedAt:     calendar.InSofia(now).Display() + ", " + calendar.ClockInSofia(now),
		JourneyStart: w.start.Display(), Today: journey.DayNumber(w.start, w.today),
		LastFinishedVolume: some(w.position), Stories: len(w.d.Stories),
	}
	last := 0
	mainDays := map[calendar.Date]bool{}
	for _, s := range w.sessions {
		last = max(last, journey.DayNumber(w.start, s.Date))
		m.TotalPages += s.Pages()
		switch s.Kind {
		case journey.Mainline:
			m.MainlinePages += s.Pages()
			mainDays[s.Date] = true
		case journey.SideContent:
			m.SidePages += s.Pages()
		}
	}
	m.LastLoggedDay = some(last)
	days := 0 // read in the finished volumes
	for _, v := range w.volumes {
		if p := w.progress(v.AsWork()); p.LastPageLogged {
			m.VolumesFinished++
			days += p.DaysTaken
		}
	}
	m.DaysPerVolume = whenKnown(per(days, m.VolumesFinished))
	m.PagesPerMainlineDay = whenKnown(per(m.MainlinePages, len(mainDays)))
	m.PagesPerDay = whenKnown(per(m.TotalPages, m.Today))
	m.SideShare = whenKnown(per(m.SidePages, m.TotalPages))
	for _, s := range w.d.Stories {
		if !s.Confirmed {
			m.ToConfirm++
		}
		if !toRead(s) {
			continue
		}
		if left := w.pagesNotRead(s.Work); left != nil {
			m.SidePagesLeft += *left
		}
		if r, ok := w.currentScore(s.Work); ok && r.WorthIt == scoring.WorthItYes {
			m.WorthReading++
			if left := w.pagesNotRead(s.Work); left != nil {
				m.WorthReadingPages += *left
			}
		}
	}
	return m
}

// pagesNotRead is a story's pages less the pages read, for every status;
// nothing when its length is unknown.
func (w *World) pagesNotRead(work string) *int {
	all := w.d.Works[work].Pages
	if all == 0 {
		return nil
	}
	book, _ := w.asWork(work)
	left := max(all-w.progress(book).PagesRead, 0)
	return &left
}

// --- app_Stories and app_Ratings --------------------------------------------------

// sheetStatus is a story's status in the app's words.
func sheetStatus(s string) string { return string(status(s)) }

func (w *World) sheetStory(s Story) api.SheetStory {
	work := w.d.Works[s.Work]
	book, _ := w.asWork(s.Work)
	p := w.progress(book)
	row := api.SheetStory{
		Id: s.Work, Name: work.Title, Arc: s.BannerArc, Parts: []api.SheetValue{}, Period: w.period(s.Period),
		Status: sheetStatus(s.Status), Pages: some(work.Pages), PagesRead: p.PagesRead, PagesLeft: w.pagesNotRead(s.Work),
		ToConfirm: !s.Confirmed, RatingNote: some(s.RatingNote), Notes: some(work.Notes),
		MainCharacters: []string{}, SupportingCharacters: []string{}, Locations: []string{},
	}
	if s.Placement > 0 {
		row.Reading = some("After " + volumeName(s.Placement))
	}
	if t := w.source(s); t != nil {
		row.Source = &t.Type
	}
	if c := w.entity(s.Camp); c != nil {
		row.Camp = &c.Name
	}
	if p.Started {
		row.ReadDay, row.DaysTaken, row.PagesPerDay = &p.ReadDay, &p.DaysTaken, oneDecimal(p.PagesPerDay)
	}
	for _, l := range w.d.Links[s.Work] {
		e := w.entity(l.Entity)
		switch {
		case e == nil: // unmet: no trace (1a)
		case l.Kind == "location":
			row.Locations = append(row.Locations, e.Name)
		case l.Role == "main":
			row.MainCharacters = append(row.MainCharacters, e.Name)
		default:
			row.SupportingCharacters = append(row.SupportingCharacters, e.Name)
		}
	}
	cur, rated := w.currentScore(s.Work)
	for _, r := range w.d.Ratings[s.Work] {
		rub := w.rubrics[r.Rubric]
		if rub == nil {
			continue
		}
		if rub == w.current {
			row.Parts = sheetParts(rub, r)
		}
		if res, done := rate(rub, r.Values); done && strings.EqualFold(rub.Code, "v2") {
			row.V2Score = exact(res.Score)
			if rated {
				row.Shift = exact(scoring.Shift(cur.Score, res.Score).Value)
			}
		}
	}
	if rated {
		row.Score, row.Uncapped = exact(cur.Score), exact(cur.Uncapped)
		switch cur.WorthIt {
		case scoring.WorthItYes:
			row.WorthIt = some(api.SheetStoryWorthItYes)
		case scoring.WorthItNo:
			row.WorthIt = some(api.SheetStoryWorthItNo)
		}
	}
	return row
}

// sheetFocus is the text of Character / Faction Focus, built from the story's
// links as gen 1 did, because Bobi's Clean Data tab reads it (06b, column S):
// "Alder, Cassia | Harbour camp / The Old Lighthouse". The row holds met names
// only, so a story whose every link is unmet reads like one without any, and has
// the typed note.
func sheetFocus(row api.SheetStory, fixedCamp bool, typed string) string {
	places := slices.Clone(row.Locations)
	if row.Camp != nil {
		camp := *row.Camp
		if fixedCamp {
			camp += " camp"
		}
		places = slices.Insert(places, 0, camp)
	}
	var halves []string
	if people := slices.Concat(row.MainCharacters, row.SupportingCharacters); len(people) > 0 {
		halves = append(halves, strings.Join(people, ", "))
	}
	if len(places) > 0 {
		halves = append(halves, strings.Join(places, " / "))
	}
	if len(halves) == 0 {
		return typed
	}
	return strings.Join(halves, " | ")
}

func sheetParts(rub *Rubric, r Rating) []api.SheetValue {
	out := []api.SheetValue{}
	for _, c := range rub.Components {
		if v, ok := r.Values[c.ID]; ok {
			out = append(out, api.SheetValue{Name: c.Name, Value: wire.NewDecimal(v)})
		}
	}
	return out
}

// sheetRatings are the ratings story by story, each story's from the oldest
// version to the newest, a Draft last.
func (w *World) sheetRatings() []api.SheetRating {
	versions := make([]*Rubric, len(w.d.Rubrics))
	for i := range w.d.Rubrics {
		versions[i] = &w.d.Rubrics[i]
	}
	draft := func(r *Rubric) int {
		if r.Status == "draft" {
			return 1
		}
		return 0
	}
	slices.SortStableFunc(versions, func(a, b *Rubric) int {
		return cmp.Or(cmp.Compare(draft(a), draft(b)), a.Introduced.Compare(b.Introduced))
	})
	out := []api.SheetRating{}
	for _, s := range w.d.Stories {
		for _, rub := range versions {
			for _, r := range w.d.Ratings[s.Work] {
				if r.Rubric != rub.ID || len(r.Values) == 0 {
					continue
				}
				row := api.SheetRating{
					Id: r.ID, Story: s.Work, StoryName: w.d.Works[s.Work].Title, Version: rub.Code,
					VersionStatus: strings.ToUpper(rub.Status[:1]) + rub.Status[1:],
					RatedOn:       date(r.RatedOn), Parts: sheetParts(rub, r),
				}
				if res, done := rate(rub, r.Values); done {
					row.Score = exact(res.Score)
				}
				out = append(out, row)
			}
		}
	}
	return out
}

// --- app_Sessions ------------------------------------------------------------------

func (w *World) sheetSessions() []api.SheetSession {
	arcs := journey.Timeline(w.start, w.today, w.volumes, w.sessions)
	out := []api.SheetSession{}
	for i, s := range w.d.Sessions {
		read := w.sessions[i]
		row := api.SheetSession{
			Id: s.ID, Date: wire.NewDate(s.Date), Day: journey.DayNumber(w.start, s.Date), Type: api.SheetSessionType(read.Kind),
			Item: w.d.Works[s.Work].Title, From: s.From, To: s.To, Pages: read.Pages(), Estimated: s.Guessed, Note: some(s.Note),
		}
		if v, ok := w.volByWork[s.Work]; ok {
			row.Item = volumeName(v.Number)
			if read.Kind == journey.Mainline {
				row.Volume = some(v.Number)
			}
		}
		if read.Kind == journey.SideContent {
			row.Story = some(s.Work)
		}
		for _, a := range arcs {
			if a.Start <= row.Day && row.Day <= a.End {
				own := a.OwnDay(row.Day)
				row.Arc, row.ArcDay = some(a.Number), &own
			}
		}
		out = append(out, row)
	}
	return out
}

// --- app_Volumes ---------------------------------------------------------------------

func (w *World) sheetVolumes() []api.SheetVolume {
	out := []api.SheetVolume{}
	for _, v := range w.d.Volumes {
		row := api.SheetVolume{Number: v.Number, Arc: v.Arc, FirstTextPage: max(v.FirstTextPage, 1)}
		if w.gate.VolumeDetails(v.Number) {
			row.Pages, row.Edition, row.Notes = some(v.Pages), some(w.d.Books[v.Book].Edition), some(v.Notes)
		}
		book, _ := w.asWork(v.Work)
		if p := w.progress(book); p.Started {
			row.Started, row.DaysRead, row.PagesRead = &p.ReadDay, &p.DaysTaken, &p.PagesRead
			row.PagesPerDay = oneDecimal(p.PagesPerDay)
			if p.LastPageLogged {
				row.Finished = &p.LastDay
			}
		}
		out = append(out, row)
	}
	return out
}

// --- app_Queue -----------------------------------------------------------------------

func (w *World) sheetQueue() []api.SheetQueueItem {
	out := []api.SheetQueueItem{}
	for i, it := range w.items {
		r := w.plan.Rows[i]
		row := api.SheetQueueItem{
			Heading: some(it.Heading), Item: w.queueName(i), Kind: api.SheetQueueItemKindSomethingElse,
			Pages: some(w.pagesHeld(i)), Counted: r.Counted,
			Note:       some(w.entries[i].Note),
			DaysNeeded: whenKnown(r.DaysNeeded), CumulativeDays: whenKnown(r.CumulativeDays),
		}
		switch it.Kind {
		case queue.Typed:
			row.PagesRead = queue.TypedDone(it.Work.ID, w.sessions)
		default:
			book, _ := w.asWork(it.Work.ID)
			p := w.progress(book)
			row.PagesRead = p.PagesRead
			if it.Kind == queue.Volume && p.TextPages > 0 {
				row.Pages = &p.TextPages // from its first text page: 272, not 284 (06b)
			}
		}
		switch {
		case it.Kind == queue.Story:
			row.Kind, row.Story, row.Status = api.SheetQueueItemKindSideContent, some(it.Work.ID), string(it.Status)
			if s, ok := w.currentScore(it.Work.ID); ok {
				row.Score = exact(s.Score)
			}
		case !r.Counted:
			row.Status = "Finished"
		case row.PagesRead > 0:
			row.Status = string(queue.Reading)
		default:
			row.Status = string(queue.Upcoming)
		}
		if it.Kind == queue.Volume {
			row.Kind, row.Volume = api.SheetQueueItemKindVolume, some(it.Volume)
		}
		if !r.Counted || r.PagesKnown {
			left := r.Pages
			row.PagesLeft = &left
		}
		if r.Projected() {
			row.Day, row.Date = some(r.ProjectedDay), date(r.ProjectedDate)
		}
		out = append(out, row)
	}
	return out
}

// --- app_Index --------------------------------------------------------------------------

// sheetIndex is every listed name with its stories, both A to Z. Like gen 1, it
// gives other names for characters only (06b).
func (w *World) sheetIndex() []api.SheetName {
	in := map[string][]api.SheetNameStory{} // name → its stories
	for _, s := range w.d.Stories {
		at := api.SheetNameStory{Id: s.Work, Name: w.d.Works[s.Work].Title}
		if s.Camp != "" {
			in[s.Camp] = append(in[s.Camp], at)
		}
		for _, l := range w.d.Links[s.Work] {
			one := at
			if l.Kind == "character" {
				one.Role = some(api.SheetNameStoryRoleSupporting)
				if l.Role == "main" {
					one.Role = some(api.SheetNameStoryRoleMain)
				}
			}
			in[l.Entity] = append(in[l.Entity], one)
		}
	}
	out := []api.SheetName{}
	for _, k := range []struct {
		kind reveal.EntityKind
		word api.SheetNameKind
	}{
		{reveal.Character, api.SheetNameKindCharacter}, {reveal.Camp, api.SheetNameKindCamp}, {reveal.Location, api.SheetNameKindLocation},
	} {
		names := slices.Clone(w.gate.ListedEntities(k.kind))
		slices.SortFunc(names, func(a, b reveal.Entity) int { return byTitle(a.Name, a.ID, b.Name, b.ID) })
		for _, e := range names {
			aliases := []string{}
			if k.kind == reveal.Character {
				aliases = append(aliases, w.gate.Aliases(e.ID)...)
			}
			stories := append([]api.SheetNameStory{}, in[e.ID]...)
			slices.SortFunc(stories, func(a, b api.SheetNameStory) int { return byTitle(a.Name, a.Id, b.Name, b.Id) })
			out = append(out, api.SheetName{Kind: k.word, Name: e.Name, Aliases: aliases, Stories: stories})
		}
	}
	return out
}

// --- app_Chapters --------------------------------------------------------------------------

func (w *World) sheetChapters() []api.SheetBook {
	out := []api.SheetBook{}
	for _, v := range w.d.Volumes {
		book, _ := w.asWork(v.Work)
		p := w.progress(book)
		if !p.Started {
			continue // its map shows nothing yet
		}
		// The volume's page shows a title once its part is started (phase 45).
		shown := func(r chapters.Reading) bool { return p.LastPageLogged || r.PagesDone > 0 }
		if b, ok := w.sheetBook(book, shown); ok {
			b.Book, b.Type, b.Volume = volumeName(v.Number), api.SheetBookTypeVolume, some(v.Number)
			out = append(out, b)
		}
	}
	for _, s := range w.d.Stories {
		book, _ := w.asWork(s.Work)
		if b, ok := w.sheetBook(book, func(chapters.Reading) bool { return true }); ok {
			b.Book, b.Type, b.Story = w.d.Works[s.Work].Title, api.SheetBookTypeSideStory, some(s.Work)
			out = append(out, b)
		}
	}
	return out
}

func (w *World) sheetBook(book journey.Work, titled func(chapters.Reading) bool) (api.SheetBook, bool) {
	m, titles, ok := w.chapterMap(book)
	if !ok || len(m.Parts) == 0 {
		return api.SheetBook{}, false
	}
	b := api.SheetBook{Map: "Pages to fill in", Parts: []api.SheetPart{}}
	if m.State == chapters.Complete && book.LastPage > 0 {
		b.Map = "Complete"
	}
	read := m.Read(w.start, w.sessions)
	for i, p := range m.Parts {
		part := api.SheetPart{Kind: string(p.Kind), Chapter: some(p.Number), Name: p.Name, Start: some(p.Start), End: some(p.End)}
		if titled(read[i]) {
			part.Title = some(titles[i])
		}
		if p.Known() {
			part.Pages, part.PagesRead = some(p.Size()), &read[i].PagesRead
			part.FinishedOn = date(read[i].FinishedDate)
			if read[i].PagesRead > 0 {
				part.Days, part.PagesPerDay = exact(read[i].DayShare), oneDecimal(read[i].Pace)
			}
		}
		b.Parts = append(b.Parts, part)
	}
	return b, true
}

// --- Journey Timeline (phase 70) --------------------------------------------------------------

// sheetTimeline is what the app writes into his Journey Timeline: each begun arc's
// blocks with the days read in the arc's own count, and the lengths.
func (w *World) sheetTimeline() api.SheetTimeline {
	out := api.SheetTimeline{Days: journey.DayNumber(w.start, w.today), Arcs: []api.SheetArc{}}
	for _, a := range journey.Timeline(w.start, w.today, w.volumes, w.sessions) {
		arc := api.SheetArc{Number: a.Number, Length: a.Length(), Blocks: []api.SheetArcBlock{}}
		for _, b := range a.Blocks {
			arc.Blocks = append(arc.Blocks, api.SheetArcBlock{
				Name: b.Name(), Days: some(journey.Ranges(a.OwnDays(b.Days), journey.SheetDash)),
			})
		}
		out.Arcs = append(out.Arcs, arc)
	}
	return out
}

// StillStories are those of the IDs that are still stories of his (phase 72).
func (w *World) StillStories(ids []string) []string {
	out := []string{}
	for _, id := range ids {
		if _, ok := w.storyOf(id); ok {
			out = append(out, id)
		}
	}
	return out
}

// SheetRunWords is a push's report as the log and Settings keep it: counts and
// tab names only (settled 17 of the run).
func SheetRunWords(tabs []api.SheetTabCount, missing []api.SheetMissing) string {
	cells, list := 0, []string{}
	for _, t := range tabs {
		cells += t.Cells
		list = append(list, t.Tab+" "+strconv.Itoa(t.Rows))
	}
	words := strconv.Itoa(len(tabs)) + " tabs, " + strconv.Itoa(cells) + " cells: " + strings.Join(list, ", ")
	for _, m := range missing {
		if m.Count > 0 {
			words += "; " + m.Tab + " has no row for " + strconv.Itoa(m.Count)
			if len(m.Rows) > 0 {
				words += " (" + strings.Join(m.Rows, ", ") + ")"
			}
		}
	}
	return words
}
