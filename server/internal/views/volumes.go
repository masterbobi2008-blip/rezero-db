package views

import (
	"slices"
	"strconv"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The Volumes pages, ready to show (phase 45, docs/design/volumes-picks.md).
// The pages work nothing out. A volume past the next one says only its number,
// its pages and its place in the queue (03, "Reading position and reach").

// volumeCard is one volume with what every part of the two pages asks of it.
type volumeCard struct {
	Volume
	state    api.VolumeState
	progress journey.Progress
}

func (c volumeCard) name() string { return volumeName(c.Number) }

func volumeName(n int) string { return "Volume " + strconv.Itoa(n) }

// listed are the volumes out in English, each with its state. The next one is
// the first not begun after the last one read; while it is being read, the one
// after it.
func (w *World) listed() []volumeCard {
	var out []volumeCard
	next := false
	for _, v := range w.d.Volumes {
		if v.Number > w.d.Settings.EnglishVolumes {
			continue
		}
		book, _ := w.asWork(v.Work)
		c := volumeCard{Volume: v, state: api.VolumeStateAhead, progress: w.progress(book)}
		switch {
		case c.progress.LastPageLogged:
			c.state = api.VolumeStateFinished
		case c.progress.Started:
			c.state = api.VolumeStateReading
		case !next && v.Number > w.position:
			c.state, next = api.VolumeStateNext, true
		}
		out = append(out, c)
	}
	return out
}

// begun says whether a volume is read or being read: only those take stories.
func (c volumeCard) begun() bool {
	return c.state == api.VolumeStateFinished || c.state == api.VolumeStateReading
}

// status is a volume's state in words.
func (w *World) volumeStatus(c volumeCard) string {
	switch c.state {
	case api.VolumeStateFinished:
		return "Finished"
	case api.VolumeStateReading:
		return "Reading now"
	case api.VolumeStateNext:
		return "Next"
	}
	if c.Number <= w.position {
		return "Not read yet" // one he skipped
	}
	return "Not reached yet"
}

// hereNow is where he is: the volume being read, else the next one, else the
// last.
func hereNow(list []volumeCard) (volumeCard, bool) {
	for _, state := range []api.VolumeState{api.VolumeStateReading, api.VolumeStateNext} {
		for _, c := range list {
			if c.state == state {
				return c, true
			}
		}
	}
	if len(list) == 0 {
		return volumeCard{}, false
	}
	return list[len(list)-1], true
}

// --- The shelf ----------------------------------------------------------------

var (
	tallest  = decimal.NewFromInt(100)
	shortest = decimal.NewFromInt(86)
	noPages  = decimal.NewFromInt(95)
)

// bookHeight is how tall a book stands, in percent: the thickest finished
// volume 100, the thinnest 86, the rest between them by pages.
func bookHeight(pages, thin, thick int) wire.Decimal {
	switch {
	case pages <= 0:
		return wire.NewDecimal(noPages)
	case thick <= thin:
		return wire.NewDecimal(tallest)
	}
	pages = min(max(pages, thin), thick)
	share := rounding.Div(decimal.NewFromInt(int64(pages-thin)), decimal.NewFromInt(int64(thick-thin)))
	return wire.NewDecimal(rounding.Round(shortest.Add(share.Mul(tallest.Sub(shortest))), 2))
}

func (w *World) volumeShelf(list []volumeCard) []api.VolumeShelfArc {
	thin, thick := 0, 0
	for _, c := range list {
		if p := c.progress.TextPages; c.state == api.VolumeStateFinished && p > 0 {
			if thin == 0 || p < thin {
				thin = p
			}
			thick = max(thick, p)
		}
	}
	said := map[api.VolumeState]string{
		api.VolumeStateFinished: ", finished", api.VolumeStateReading: ", reading now", api.VolumeStateNext: ", next",
	}
	out := []api.VolumeShelfArc{}
	for _, arc := range arcsOf(list) {
		shelf := api.VolumeShelfArc{Number: arc[0].Arc, Label: reveal.ArcLabel(arc[0].Arc), Books: []api.VolumeBook{}}
		read := decimal.Zero
		for _, c := range arc {
			book := api.VolumeBook{Number: c.Number, State: c.state, Label: c.name() + ", not reached yet", Height: wire.NewDecimal(noPages)}
			if words, ok := said[c.state]; ok {
				book.Label = c.name() + words
				book.Height = bookHeight(c.progress.TextPages, thin, thick)
			}
			if c.begun() {
				book.Image = w.spineImage(c.Number)
				read = read.Add(c.share())
			}
			shelf.Books = append(shelf.Books, book)
		}
		shelf.Position = wire.NewDecimal(rounding.Round(rounding.Div(read, decimal.NewFromInt(int64(len(arc)))), 4))
		out = append(out, shelf)
	}
	return out
}

// share is how much of the volume is read, from 0 to 1.
func (c volumeCard) share() decimal.Decimal {
	p := c.progress
	switch {
	case p.LastPageLogged:
		return decimal.NewFromInt(1)
	case p.TextPages <= 0:
		return decimal.Zero
	}
	return rounding.Div(decimal.NewFromInt(int64(min(p.PagesDone, p.TextPages))), decimal.NewFromInt(int64(p.TextPages)))
}

// arcsOf cuts the list at each new arc.
func arcsOf(list []volumeCard) [][]volumeCard {
	var out [][]volumeCard
	for i, c := range list {
		if i == 0 || list[i-1].Arc != c.Arc {
			out = append(out, nil)
		}
		out[len(out)-1] = append(out[len(out)-1], c)
	}
	return out
}

// --- The overview -------------------------------------------------------------

// Volumes is the Volumes page.
func (w *World) Volumes() api.VolumesView {
	list := w.listed()
	finished, mainline := 0, 0
	for _, c := range list {
		if c.state == api.VolumeStateFinished {
			finished++
		}
	}
	for _, s := range w.sessions {
		if s.Kind == journey.Mainline {
			mainline += s.Pages()
		}
	}
	v := api.VolumesView{
		Title: whole(finished) + " of " + count(len(list), "volume") + " read",
		Shelf: w.volumeShelf(list), Arcs: []api.VolumeArc{},
	}
	here, ok := hereNow(list)
	if !ok {
		return v
	}
	v.At = here.Number
	var line []string
	switch here.state {
	case api.VolumeStateReading:
		line = append(line, "Reading "+here.name())
	case api.VolumeStateNext:
		line = append(line, here.name()+" is next")
	default:
		line = append(line, "Every volume out in English is read")
	}
	if mainline == 1 {
		line = append(line, "1 mainline page read")
	} else if mainline > 1 {
		line = append(line, whole(mainline)+" mainline pages read")
	}
	v.Line = strings.Join(line, " · ")

	totals := map[int]journey.ArcTotals{}
	for _, t := range journey.Totals(w.start, w.volumes, w.sessions) {
		totals[t.Arc] = t
	}
	var ahead [][]volumeCard
	for _, arc := range arcsOf(list) {
		if !w.arcReached(arc) {
			ahead = append(ahead, arc)
			continue
		}
		read := 0
		n := arc[0].Arc
		out := api.VolumeArc{Number: n, Label: reveal.ArcLabel(n), Open: n == here.Arc, Volumes: []api.VolumeRow{}}
		for _, c := range arc {
			if c.state == api.VolumeStateFinished {
				read++
			}
			out.Volumes = append(out.Volumes, w.volumeRow(c))
		}
		parts := []string{whole(read) + " of " + whole(len(arc)) + " read"}
		if t := totals[n]; t.Pages > 0 {
			parts = append(parts, pagesText(t.Pages))
		}
		if t := totals[n]; t.DaysRead > 0 {
			parts = append(parts, count(t.DaysRead, "day"))
		}
		out.Line = strings.Join(parts, " · ")
		v.Arcs = append(v.Arcs, out)
	}
	v.Ahead = arcsAhead(ahead)
	return v
}

// arcReached says whether an arc has its own heading: one of its volumes is
// begun, or is the one after the last read.
func (w *World) arcReached(arc []volumeCard) bool {
	return slices.ContainsFunc(arc, func(c volumeCard) bool { return c.begun() || w.gate.Reached(c.Number) })
}

// arcsAhead is the one line for every arc not reached yet.
func arcsAhead(arcs [][]volumeCard) *api.VolumesAhead {
	if len(arcs) == 0 {
		return nil
	}
	first, last := arcs[0], arcs[len(arcs)-1]
	from, to := first[0].Number, last[len(last)-1].Number
	out := &api.VolumesAhead{Label: reveal.ArcLabel(first[0].Arc), Line: volumeName(from)}
	if len(arcs) > 1 {
		out.Label = "Arcs " + strconv.Itoa(first[0].Arc) + " to " + strconv.Itoa(last[0].Arc)
	}
	if to > from {
		out.Line = "Volumes " + strconv.Itoa(from) + " to " + strconv.Itoa(to)
	}
	out.Line += " · not reached yet"
	for _, arc := range arcs {
		numbers := make([]int, len(arc))
		for i, c := range arc {
			numbers[i] = c.Number
		}
		out.Arcs = append(out.Arcs, struct {
			Label   string `json:"label"`
			Numbers []int  `json:"numbers"`
		}{reveal.ArcLabel(arc[0].Arc), numbers})
	}
	return out
}

func (w *World) volumeRow(c volumeCard) api.VolumeRow {
	row := api.VolumeRow{
		Number: c.Number, Name: c.name(), State: c.state, Status: w.volumeStatus(c),
		Cover: w.cover(w.gate.VolumeCover(c.Number), ""),
	}
	switch {
	case c.state == api.VolumeStateReading:
		row.Line = pagesLine(c.progress)
		row.Fill = c.fill()
	case c.state != api.VolumeStateAhead && c.progress.TextPages > 0:
		row.Line = pagesText(c.progress.TextPages)
	}
	return row
}

func (c volumeCard) fill() *wire.Decimal {
	d := wire.NewDecimal(rounding.Round(c.share(), 4))
	return &d
}

// --- One volume ---------------------------------------------------------------

// Volume is one volume's page. ErrNotFound for a volume that isn't out.
func (w *World) Volume(n int) (api.VolumeView, error) {
	list := w.listed()
	at := slices.IndexFunc(list, func(c volumeCard) bool { return c.Number == n })
	if at < 0 {
		return api.VolumeView{}, ErrNotFound
	}
	c := list[at]
	v := api.VolumeView{
		Number: n, Name: c.name(), Title: c.name(), State: c.state, Status: w.volumeStatus(c), Work: c.Work,
		Shelf: w.volumeShelf(list), Cover: w.cover(w.gate.VolumeCover(n), ""),
		CanLog: c.state != api.VolumeStateFinished && w.volumeListed(c.Volume),
		Facts:  []api.PageFact{}, Details: []api.PageFact{}, Addable: []api.VolumeAddable{},
		MoreEdit: w.gate.Reached(n) || c.begun(),
	}
	if at > 0 {
		v.Before = &list[at-1].Number
	}
	if at < len(list)-1 {
		v.After = &list[at+1].Number
	}
	if c.progress.TextPages > 0 {
		v.Pages = some(pagesText(c.progress.TextPages))
	}
	v.Edit = api.VolumeEdit{Pages: pageText(c.Pages)}
	if v.MoreEdit {
		v.Edit.FirstTextPage = pageText(max(c.FirstTextPage, 1))
		v.Edit.Edition, v.Edit.Notes = w.d.Books[c.Book].Edition, c.Notes
		v.Details = w.volumeDetails(c)
	}
	switch c.state {
	case api.VolumeStateNext:
		v.Title = c.name() + " is next"
	case api.VolumeStateReading:
		v.Status += " · " + pagesLine(c.progress)
		v.Fill = c.fill()
	}
	if c.begun() {
		v.Facts, v.DaysInfo = volumeFacts(c), bookInfo(c.progress)
		v.Chapters = w.volumeChapters(c)
	}
	if c.state != api.VolumeStateFinished {
		v.Queue = w.volumeQueue(c)
	}
	// One not reached says nothing more (the picks), not even what is queued after it.
	if c.state != api.VolumeStateAhead {
		v.Stories = w.volumeAfter(c, list)
		if c.begun() {
			v.Stories.Info = w.sideStoriesInfo()
		}
		if v.Stories.CanAdd {
			v.Addable = w.addable(n)
		}
	}
	return v, nil
}

func pageText(n int) string {
	if n <= 0 {
		return ""
	}
	return strconv.Itoa(n)
}

// dateRange is "3 Oct – 28 Oct 2026", both in full across two years (03,
// "Words and numbers").
func dateRange(from, to calendar.Date) string {
	switch {
	case from == to:
		return from.Display()
	case from.Year() == to.Year():
		return from.Short() + " – " + to.Display()
	}
	return from.Display() + " – " + to.Display()
}

func volumeFacts(c volumeCard) []api.PageFact {
	p := c.progress
	out := []api.PageFact{}
	fact := func(label, value string) { out = append(out, api.PageFact{Label: label, Value: value}) }
	if c.state == api.VolumeStateFinished {
		fact("State", "Finished")
		fact("Read", dateRange(p.FirstDate, p.LastDate))
		if p.TextPages > 0 {
			fact("Pages", whole(p.TextPages))
		}
	} else {
		fact("Started", p.FirstDate.Display())
	}
	fact("Days read", whole(p.DaysTaken))
	if p.PagesPerDay.Valid {
		fact("Pages a day", fixed(p.PagesPerDay.Decimal, 1))
	}
	if c.state == api.VolumeStateReading && p.TextPages > 0 {
		fact("Pages left", whole(p.PagesLeft))
	}
	return out
}

func (w *World) volumeDetails(c volumeCard) []api.PageFact {
	out := []api.PageFact{}
	add := func(label, value string) {
		if strings.TrimSpace(value) != "" {
			out = append(out, api.PageFact{Label: label, Value: value})
		}
	}
	add("Edition", w.d.Books[c.Book].Edition)
	if c.Pages > 0 {
		add("Pages", whole(c.Pages))
	}
	add("First text page", whole(max(c.FirstTextPage, 1)))
	add("Notes", c.Notes)
	return out
}

// volumeQueue is the volume's own place in the queue; nil when it isn't there.
func (w *World) volumeQueue(c volumeCard) *api.VolumeQueue {
	for i, it := range w.items {
		if it.Kind != queue.Volume || it.Volume != c.Number || !w.plan.Rows[i].Counted {
			continue
		}
		out := &api.VolumeQueue{Words: "#" + whole(i+1) + " in your Reading Queue"}
		if r := w.plan.Rows[i]; r.Projected() {
			out.Planned = some("planned until " + r.ProjectedDate.Display())
		}
		return out
	}
	return nil
}

// --- Chapters -----------------------------------------------------------------

func (w *World) volumeChapters(c volumeCard) *api.VolumeChapters {
	book, _ := w.asWork(c.Work)
	m, titles, ok := w.chapterMap(book)
	out := &api.VolumeChapters{State: api.VolumeChaptersStateEmpty, Parts: []api.VolumePart{}, CanEdit: c.begun()}
	out.EditPages = out.CanEdit && w.hasStart(c.Work)
	if !ok || m.State == chapters.Empty {
		return out
	}
	out.Note = count(len(m.Parts), "part")
	out.State = api.VolumeChaptersStatePagesToFill
	if m.State == chapters.Complete && m.Book.LastPage > 0 {
		out.State = api.VolumeChaptersStateComplete
	}
	read := m.Read(w.start, w.sessions)
	current := -1
	if out.State == api.VolumeChaptersStateComplete && c.state == api.VolumeStateReading {
		current = m.Current(c.progress.NextPage)
	}
	for i, p := range m.Parts {
		out.Parts = append(out.Parts, w.volumePart(p, titles[i], read[i], i == current, c.progress.NextPage))
	}
	if current >= 0 {
		out.Open = current
	}
	if out.State == api.VolumeChaptersStateComplete && c.state == api.VolumeStateFinished {
		p := c.progress
		total := pagesText(p.PagesRead) + " in " + count(p.DaysTaken, "day")
		if p.PagesPerDay.Valid {
			total += " · " + fixed(p.PagesPerDay.Decimal, 1) + " a day"
		}
		out.Total = &total
	}
	return out
}

func (w *World) volumePart(p chapters.Info, title string, r chapters.Reading, current bool, next int) api.VolumePart {
	out := api.VolumePart{
		Name: p.Name, Short: shortPart(p), State: api.VolumePartStateOpen, Size: p.Size(),
		Fill: ratio(r.PagesDone, p.Size()), NeedsStart: p.Start == 0, Days: []api.VolumeDay{}, Line: some("Not read yet"),
	}
	if r.PagesDone > 0 {
		out.Title = some(title) // only once it is started (the picks)
	}
	switch {
	case p.Known():
		out.Pages, out.Span = some(pagesText(p.Size())), some("p. "+span(p.Start, p.End))
		if p.Start == p.End {
			out.Span = some("p. " + whole(p.Start))
		}
	case p.Start > 0:
		out.Span, out.Line = some("from p. "+whole(p.Start)), nil
	default:
		out.Line = nil
	}
	switch {
	case current:
		out.State = api.VolumePartStateCurrent
		out.Line = some(whole(r.PagesDone) + " of " + pagesText(p.Size()) + " · " + pagesText(p.End-next+1) + " to its end")
	case r.Finished():
		out.State = api.VolumePartStateFinished
	}
	if !current && r.PagesRead > 0 && r.Pace.Valid {
		out.Line = some(pagesText(r.PagesRead) + " in " + shareOfDays(r.DayShare) + " · " + fixed(r.Pace.Decimal, 1) + " a day")
	}
	for i, d := range r.Days {
		mark := api.VolumeDay{
			Day: strconv.Itoa(d.Date.Day()), Said: strconv.Itoa(d.Date.Day()) + " " + monthNames[d.Date.Month()-1],
			Finished: d.Date == r.FinishedDate,
		}
		if mark.Finished {
			mark.Said += ", finished"
		}
		if i == len(r.Days)-1 || r.Days[i+1].Date.MonthKey() != d.Date.MonthKey() {
			mark.Month = some(monthNames[d.Date.Month()-1][:3])
		}
		out.Days = append(out.Days, mark)
	}
	return out
}

// shareOfDays is a part's days: "3.2 days", "1 day", "0.4 days".
func shareOfDays(d decimal.Decimal) string {
	text := strings.TrimSuffix(rounding.Fixed(d, 1), ".0")
	if text == "1" {
		return "1 day"
	}
	return text + " days"
}

// shortPart is what a part's piece of the ribbon says.
func shortPart(p chapters.Info) string {
	if p.Kind == chapters.Chapter && p.Number > 0 {
		return strconv.Itoa(p.Number)
	}
	first, _, _ := strings.Cut(p.Name, " ")
	return strings.ToUpper(string([]rune(first)[:1]))
}

// --- After a volume -------------------------------------------------------------

// startedVolume is the last volume begun: the highest one with a session.
func (w *World) startedVolume() int {
	n := 0
	for _, v := range w.volumes {
		if w.progress(v.AsWork()).Started {
			n = max(n, v.Number)
		}
	}
	return n
}

// queuedAt is where a work is still planned in the queue: the first of its
// items that counts; -1 for none.
func (w *World) queuedAt(work string) int {
	for i, it := range w.items {
		if it.Work.ID == work && w.plan.Rows[i].Counted {
			return i
		}
	}
	return -1
}

// storyVolume is the volume a story stands after; 0 for none. What Bobi chose
// by hand wins; a story not read yet follows the queue; any other follows the
// log (03, "Read around a volume").
func (w *World) storyVolume(s Story) int {
	switch {
	case s.ReadNone:
		return 0
	case s.ReadAfter > 0:
		return s.ReadAfter
	case s.Status == "upcoming":
		if i := w.queuedAt(s.Work); i >= 0 {
			return queue.Belongs(w.items, w.startedVolume())[i]
		}
	}
	return w.readAfter[s.Work]
}

// lastLogged is where a work's last session stands in the log; a work never
// logged comes after all of them.
func (w *World) lastLogged(work string) int {
	for i := len(w.d.Sessions) - 1; i >= 0; i-- {
		if w.d.Sessions[i].Work == work && !w.d.Sessions[i].Reread {
			return i
		}
	}
	return len(w.d.Sessions)
}

// volumeAfter is everything after a volume, each story once: finished in the
// order they were finished, then what is being read, then the queue's order.
func (w *World) volumeAfter(c volumeCard, list []volumeCard) *api.VolumeAfter {
	n := c.Number
	belongs := queue.Belongs(w.items, w.startedVolume())
	// A date after a volume whose own pages aren't known would be too early.
	dates := c.begun() || c.progress.TextPages > 0
	type placed struct {
		item  api.VolumeAfterItem
		group int
		order int
	}
	var all []placed
	for _, s := range w.d.Stories {
		if w.storyVolume(s) != n {
			continue
		}
		at := w.queuedAt(s.Work)
		p := placed{item: w.afterStory(s, at, n, list, dates)}
		switch p.item.Kind {
		case api.VolumeAfterItemKindFinished:
			p.group, p.order = 0, w.lastLogged(s.Work)
		case api.VolumeAfterItemKindReading:
			p.group, p.order = 1, w.lastLogged(s.Work)
		case api.VolumeAfterItemKindQueued:
			p.group, p.order = 2, at
		default:
			p.group = 3
		}
		all = append(all, p)
	}
	typed := false
	for i, it := range w.items {
		if it.Kind == queue.Typed && belongs[i] == n {
			typed = true
			p := placed{item: w.afterTyped(i, dates), group: 2, order: i}
			if p.item.Kind == api.VolumeAfterItemKindFinished {
				p.group, p.order = 0, w.lastLogged(it.Work.ID)
			}
			all = append(all, p)
		}
	}
	slices.SortStableFunc(all, func(a, b placed) int {
		if a.group != b.group {
			return a.group - b.group
		}
		return a.order - b.order
	})
	out := &api.VolumeAfter{Title: "After " + c.name(), Items: []api.VolumeAfterItem{}, CanAdd: c.begun()}
	for _, p := range all {
		out.Items = append(out.Items, p.item)
	}
	switch k := len(all); {
	case k == 0:
	case !c.begun():
		out.Note = whole(k) + " in your queue"
	case typed:
		out.Note = count(k, "item")
	default:
		out.Note = storiesText(k)
	}
	return out
}

func (w *World) afterStory(s Story, at, n int, list []volumeCard, dates bool) api.VolumeAfterItem {
	book, _ := w.asWork(s.Work)
	p := w.progress(book)
	out := api.VolumeAfterItem{
		Id: s.Work, Title: w.d.Works[s.Work].Title, Story: true, InQueue: at >= 0, At: some(n),
		Kind: api.VolumeAfterItemKindFinished, CanMoveToNone: true,
	}
	if r, ok := w.currentScore(s.Work); ok {
		sc := score(r.Score, w.current.Decimals)
		out.Score = &sc
	}
	var line []string
	if p.TextPages > 0 {
		line = append(line, pagesText(p.TextPages))
	}
	projected := at >= 0 && dates && w.plan.Rows[at].Projected()
	switch s.Status {
	case "reading":
		out.Kind, out.Word = api.VolumeAfterItemKindReading, "Reading"
		line = []string{pagesLine(p)}
		if projected {
			line = append(line, "done by "+w.plan.Rows[at].ProjectedDate.Display())
		}
	case "upcoming":
		out.Kind, out.Word = api.VolumeAfterItemKindPlaced, "Not read yet"
		if at >= 0 {
			out.Kind, out.Word = api.VolumeAfterItemKindQueued, "In the queue"
			out.CanMoveToNone = false
			if projected {
				line = append(line, w.plan.Rows[at].ProjectedDate.Display())
			}
		}
	case "bypassed":
		out.Word = "Bypassed"
	case "dropped":
		out.Word = "Dropped"
	default:
		out.Word = "Finished"
	}
	out.Line = strings.Join(line, " · ")
	out.MoveTo = w.moveTargets(s, at, list)
	return out
}

func (w *World) afterTyped(i int, dates bool) api.VolumeAfterItem {
	it, r := w.items[i], w.plan.Rows[i]
	out := api.VolumeAfterItem{
		Id: it.Work.ID, Title: w.d.Works[it.Work.ID].Title, Kind: api.VolumeAfterItemKindQueued,
		Word: "In the queue", InQueue: true, MoveTo: []int{},
	}
	var line []string
	switch {
	case !r.Counted:
		out.Kind, out.Word = api.VolumeAfterItemKindFinished, "Finished"
	case r.PagesKnown:
		line = append(line, pagesText(r.Pages))
	}
	if r.Projected() && dates {
		line = append(line, r.ProjectedDate.Display())
	}
	out.Line = strings.Join(line, " · ")
	return out
}

// moveTargets are the volumes a story can be moved to. A story that isn't read
// yet and is in the queue moves within it, from the volume he is at onwards
// (Bobi, 28 Dec 2026); any other goes after a volume read or being read.
func (w *World) moveTargets(s Story, at int, list []volumeCard) []int {
	out := []int{}
	from := w.startedVolume()
	for _, c := range list {
		if s.Status == "upcoming" && at >= 0 {
			if c.Number >= from && queue.Has(w.items, c.Number) {
				out = append(out, c.Number)
			}
		} else if c.begun() {
			out = append(out, c.Number)
		}
	}
	return out
}

// addable are the stories that can be added after volume n: every one that
// isn't there, with where it is now, by name.
func (w *World) addable(n int) []api.VolumeAddable {
	out := []api.VolumeAddable{}
	for _, s := range w.d.Stories {
		at := w.storyVolume(s)
		if at == n {
			continue
		}
		out = append(out, api.VolumeAddable{
			Id: s.Work, Title: w.d.Works[s.Work].Title, At: some(at), Place: placeWords(at), Search: w.storySearch(s),
		})
	}
	slices.SortStableFunc(out, func(a, b api.VolumeAddable) int { return byTitle(a.Title, a.Id, b.Title, b.Id) })
	return out
}

func placeWords(volume int) string {
	if volume == 0 {
		return "no volume"
	}
	return afterVolume(volume)
}
