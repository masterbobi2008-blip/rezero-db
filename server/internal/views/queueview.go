package views

import (
	"crypto/sha256"
	"encoding/hex"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The Reading Queue (phase 43, Bobi's picks in
// docs/design/reading-queue-picks.md): the forecast, the road, the current
// item, what is planned after it, and the history by volume. Every word and
// date the page shows is made here (03, "Reading Queue").

// QueueDays is the day each planned item is done on, by its queue item's ID; 0
// for one without a date. Two of them say how a change moved the dates.
func (w *World) QueueDays() map[string]int {
	out := map[string]int{}
	for i, r := range w.plan.Rows {
		if r.Counted {
			out[w.entries[i].ID] = r.ProjectedDay
		}
	}
	return out
}

// Queue is the Reading Queue. before is the days the items had before a
// change, for the marks; nil when nothing was changed.
func (w *World) Queue(before map[string]int) api.QueueView { return w.queueView(before, w.plan) }

// queueView shows the plan. base is the saved plan, whose road a tried pace is
// drawn on.
func (w *World) queueView(before map[string]int, base queue.Plan) api.QueueView {
	v := api.QueueView{
		Version: w.queueVersion(), Seen: w.queueSeen(), Title: "What do you want to read first?",
		Items: []api.QueueItem{}, Suggestions: []api.QueueSuggestion{}, Pace: w.paceNow(), History: w.queueHistory(),
	}
	at := w.plan.Current
	if at < 0 {
		v.Suggestions = w.queueSuggestions()
		return v
	}
	v.Title = w.forecast()
	if w.plan.FinishDay > 0 {
		v.Finish = some("Done by " + w.plan.FinishDate.Display())
		v.Info = w.queueInfo()
		v.Day = some("Day " + whole(w.plan.FinishDay) + " of your journey")
	}
	switch n := w.plan.WithoutPages; {
	case n == 1:
		v.Uncounted = some("1 item without pages isn’t counted")
	case n > 1:
		v.Uncounted = some(whole(n) + " items without pages aren’t counted")
	}
	v.Road = w.queueRoad(base)
	year := w.today.Year()
	own := year // the card shows no date, so it uses up no year
	v.Current = w.queueCurrent(at, w.queueItem(at, &own, before))
	v.Start = w.queueStart(at)
	for i := at + 1; i < len(w.items); i++ {
		if w.plan.Rows[i].Counted {
			v.Items = append(v.Items, w.queueItem(i, &year, before))
		}
	}
	if len(v.Items) == 0 {
		v.Suggestions = w.queueSuggestions()
	}
	return v
}

// forecast is the page's title.
func (w *World) forecast() string {
	if w.plan.PagesLeft == 0 && w.plan.WithoutPages > 0 {
		return count(w.plan.WithoutPages, "item") + " to read"
	}
	title := pagesText(w.plan.PagesLeft) + " left"
	if w.plan.FinishDay > 0 {
		title += " · done by " + w.plan.FinishDate.Display()
	}
	return title
}

// queueVersion is the order of what is planned: a move made on an older one is
// refused.
func (w *World) queueVersion() string {
	h := sha256.New()
	for i, e := range w.entries {
		if w.plan.Rows[i].Counted {
			h.Write([]byte(e.ID + "\n"))
		}
	}
	return hex.EncodeToString(h.Sum(nil))[:16]
}

// --- The pace -------------------------------------------------------------------

// shortPace is a pace as it is said: 13.5, and 20 without its zero.
func shortPace(d decimal.Decimal) string {
	return strings.TrimSuffix(fixed(d, journey.PaceDecimals), ".0")
}

func aDay(shown string) string {
	if shown == "1" {
		return "1 page a day"
	}
	return shown + " pages a day"
}

func (w *World) measuredPace() (string, bool) {
	p := queue.Measured(w.start, w.today, w.sessions)
	return fixed(p.Value(), journey.PaceDecimals), p.Valid()
}

func (w *World) paceNow() api.QueuePaceNow {
	out := api.QueuePaceNow{Words: "at a pace of your own"}
	measured, ok := w.measuredPace()
	if ok {
		out.Measured = &measured
		out.Words = "at " + aDay(measured) + " (measured)"
	}
	if own := w.d.Settings.PlanningPace; own.Valid {
		out.Value = shortPace(own.Decimal)
		out.Words = "at " + aDay(out.Value) + " (yours)"
	}
	return out
}

var typedPace = regexp.MustCompile(`^[0-9]{1,3}(\.[0-9])?$`)

// paceOf reads a pace as typed: empty is the measured one. problem says what is
// wrong with any other.
func paceOf(typed string) (pace decimal.NullDecimal, problem string) {
	typed = strings.TrimSpace(typed)
	if typed == "" {
		return pace, ""
	}
	d, err := decimal.NewFromString(typed)
	switch {
	case err != nil || !d.IsPositive():
		return pace, "Type a number above 0."
	case !typedPace.MatchString(typed):
		return pace, "At most 999.9, with one decimal."
	}
	return decimal.NewNullDecimal(d), ""
}

// TryPace is the whole queue at a pace that isn't saved.
func (w *World) TryPace(typed string) api.QueuePaceTried {
	measured, known := w.measuredPace()
	out := api.QueuePaceTried{Save: "Use the measured pace"}
	if known {
		out.Save = "Use " + measured
	}
	pace, problem := paceOf(typed)
	if problem != "" {
		out.Problem, out.Save = &problem, "Save"
		return out
	}
	if pace.Valid {
		out.Save = "Save " + shortPace(pace.Decimal) + " a day"
		out.Words = some("trying " + aDay(shortPace(pace.Decimal)))
	} else if known {
		out.Words = some("trying your measured " + measured)
	}
	tried := *w
	d := *w.d
	d.Settings.PlanningPace = pace
	tried.d = &d
	tried.plan = queue.Project(queue.Input{
		Start: w.start, Today: w.today, Items: w.items, Sessions: w.sessions, PaceOverride: pace,
	})
	var line []string
	if was, now := w.plan.FinishDay, tried.plan.FinishDay; was > 0 && now > 0 {
		if m := markOf(was, now); m != nil {
			line = append(line, "Done "+m.Words+".")
		} else {
			line = append(line, "Done on the same day.")
		}
	}
	if known && pace.Valid {
		line = append(line, "Leave it empty to use your measured "+measured+".")
	}
	out.Line = some(strings.Join(line, " "))
	v := tried.queueView(nil, w.plan)
	out.Queue = &v
	return out
}

// --- The road -------------------------------------------------------------------

// How near two lights, or two words, may stand on a wide road and on a phone's
// (the picks).
var (
	lightsWide, lightsPhone = decimal.RequireFromString("0.013"), decimal.RequireFromString("0.046")
	wordsWide, wordsPhone   = decimal.RequireFromString("0.12"), decimal.RequireFromString("0.3")
)

// spaced says for each place whether it is far enough from the one shown
// before it and from the road's end; what isn't is left out.
type spaced struct{ last, end, apart decimal.Decimal }

func (s *spaced) fits(at decimal.Decimal) bool {
	if at.Sub(s.last).LessThan(s.apart) || s.end.Sub(at).LessThan(s.apart) {
		return false
	}
	s.last = at
	return true
}

func share(d decimal.Decimal) wire.Decimal { return wire.NewDecimal(rounding.Round(d, 4)) }

// queueRoad is today, a light where each item ends, and the last day. A tried
// pace keeps the saved plan's length when that is longer, so the days it saves
// can be seen. nil without a date.
func (w *World) queueRoad(base queue.Plan) *api.QueueRoad {
	days := func(p queue.Plan) (total decimal.Decimal) {
		for _, r := range p.Rows {
			if r.CumulativeDays.Valid {
				total = r.CumulativeDays.Decimal
			}
		}
		return total
	}
	total, length := days(w.plan), days(base)
	if !total.IsPositive() {
		return nil
	}
	if total.GreaterThan(length) {
		length = total
	}
	end := rounding.Div(total, length)
	out := &api.QueueRoad{
		End: share(end), Lights: []api.QueueLight{}, Words: []api.QueueRoadWords{}, Done: w.plan.FinishDate.Short(),
	}
	wide, phone := spaced{end: end, apart: lightsWide}, spaced{end: end, apart: lightsPhone}
	wideWords, phoneWords := spaced{end: end, apart: wordsWide}, spaced{end: end, apart: wordsPhone}
	before := decimal.Zero
	for i, r := range w.plan.Rows {
		if !r.CumulativeDays.Valid {
			continue
		}
		if it := w.items[i]; it.Kind == queue.Volume {
			words := api.QueueRoadWords{
				At: share(before), Top: volumeName(it.Volume), Under: "from " + r.StartDate.Short(),
				Wide: wideWords.fits(before), Phone: phoneWords.fits(before),
			}
			if words.Wide || words.Phone {
				out.Words = append(out.Words, words)
			}
		}
		at := rounding.Div(r.CumulativeDays.Decimal, length)
		light := api.QueueLight{At: share(at), Wide: wide.fits(at), Phone: phone.fits(at)}
		if light.Wide || light.Phone {
			out.Lights = append(out.Lights, light)
		}
		before = at
	}
	return out
}

// --- The items --------------------------------------------------------------------

// queueName is an item's name.
func (w *World) queueName(i int) string {
	if it := w.items[i]; it.Kind == queue.Volume {
		return volumeName(it.Volume)
	}
	return w.d.Works[w.items[i].Work.ID].Title
}

// queueProgress is an item's whole count and how much of it is read, as the
// plan counts them; whole is 0 when unknown.
func (w *World) queueProgress(i int) (all, done int) {
	it := w.items[i]
	if it.Kind == queue.Typed {
		all = it.PagesOverride
		if all == 0 {
			all = it.Work.LastPage
		}
		return all, queue.TypedDone(it.Work.ID, w.sessions)
	}
	book, _ := w.asWork(it.Work.ID)
	p := w.progress(book)
	if all = p.TextPages; all == 0 {
		all = it.PagesOverride
	}
	return all, p.PagesDone
}

// pagesHeld is what an item's page field holds: the last page of a volume or
// a story, a typed item's pages.
func (w *World) pagesHeld(i int) int {
	it := w.items[i]
	if it.Kind == queue.Typed && it.PagesOverride > 0 || it.Work.LastPage == 0 {
		return it.PagesOverride
	}
	return it.Work.LastPage
}

// queueItem is a planned item. year is the year the reader has seen last: it
// stands only on the first date of a new one.
func (w *World) queueItem(i int, year *int, before map[string]int) api.QueueItem {
	it, r, e := w.items[i], w.plan.Rows[i], w.entries[i]
	all, done := w.queueProgress(i)
	out := api.QueueItem{
		Id: e.ID, Kind: api.QueueItemKindTyped, Name: w.queueName(i), PagesValue: pageText(w.pagesHeld(i)), Started: done > 0,
	}
	switch it.Kind {
	case queue.Volume:
		out.Kind, out.Volume = api.QueueItemKindVolume, some(it.Volume)
		out.Cover = w.volumeCover(it.Volume)
	case queue.Story:
		out.Kind, out.Work = api.QueueItemKindStory, some(it.Work.ID)
		out.Score = w.queueScore(it.Work.ID)
	}
	switch {
	case all > 0 && done > 0:
		out.Pages = some(pagesText(r.Pages) + " left")
	case all > 0:
		out.Pages = some(pagesText(all))
	}
	line := []string{"#" + whole(i+1) + " in your queue"}
	if r.Projected() {
		line = append(line, fixed(r.DaysNeeded.Decimal, 1)+" reading days", "day "+whole(r.ProjectedDay)+" of your journey")
		if it.Kind == queue.Volume {
			out.Dates = some(dateRange(r.StartDate, r.ProjectedDate))
		}
		out.Date = some(r.ProjectedDate.Short())
		if r.ProjectedDate.Year() != *year {
			*year = r.ProjectedDate.Year()
			out.Date = some(r.ProjectedDate.Display())
		}
		if was := before[e.ID]; was > 0 {
			out.Mark = markOf(was, r.ProjectedDay)
		}
	}
	out.Line = strings.Join(line, " · ")
	return out
}

// markOf says by how much a date moved; nil when it didn't.
func markOf(was, now int) *api.QueueMark {
	switch {
	case now < was:
		return &api.QueueMark{Earlier: true, Words: count(was-now, "day") + " earlier"}
	case now > was:
		return &api.QueueMark{Words: count(now-was, "day") + " later"}
	}
	return nil
}

func (w *World) volumeCover(n int) *api.Cover {
	c := w.cover(w.gate.VolumeCover(n), "")
	return &c
}

func (w *World) queueScore(work string) *api.Score {
	r, ok := w.currentScore(work)
	if !ok {
		return nil
	}
	s := score(r.Score, w.current.Decimals)
	return &s
}

func (w *World) queueCurrent(i int, item api.QueueItem) *api.QueueCurrent {
	it, r := w.items[i], w.plan.Rows[i]
	if it.Kind == queue.Story {
		c := w.cover(w.gate.StoryCover(it.Work.ID), w.storyByWork[it.Work.ID].CoverFile)
		item.Cover = &c
	}
	out := &api.QueueCurrent{Item: item, State: "Next up"}
	if item.Started {
		out.State, out.Reading = "Reading now", true
	}
	all, done := w.queueProgress(i)
	if all == 0 {
		return out
	}
	line := whole(done) + " of " + pagesText(all)
	if r.AboutDays > 0 {
		line += " · about " + count(r.AboutDays, "reading day")
	}
	fill := ratio(min(done, all), all)
	out.Line, out.Fill = &line, &fill
	return out
}

// queueStart is the group the current item is in: after the last volume that
// stands before it, or the group before the first volume.
func (w *World) queueStart(at int) *api.QueueStart {
	for i := at; i >= 0; i-- {
		if it := w.items[i]; it.Kind == queue.Volume {
			title := "After " + volumeName(it.Volume)
			return &api.QueueStart{Title: title, Add: "Add " + strings.ToLower(title[:1]) + title[1:], Volume: some(it.Volume), Cover: w.volumeCover(it.Volume)}
		}
	}
	return &api.QueueStart{
		Title: w.firstTitle(), Add: "Add here",
		Label: &api.QueueLabelNow{Item: w.entries[0].ID, Value: w.items[0].Heading},
	}
}

// firstTitle names the group before the first volume (03).
func (w *World) firstTitle() string {
	if len(w.items) > 0 && w.items[0].Kind != queue.Volume && w.items[0].Heading != "" {
		return w.items[0].Heading
	}
	return queue.UpFirst
}

// queueHistory is everything read, by the volume it was read after; nil when
// nothing is.
func (w *World) queueHistory() *api.QueueHistory {
	out := &api.QueueHistory{Books: []api.QueueBook{}}
	total := 0
	for _, g := range w.plan.Groups {
		book := api.QueueBook{Name: w.firstTitle(), Items: []api.QueueRead{}}
		if g.Volume > 0 {
			book.Name, book.Volume, book.Cover = volumeName(g.Volume), some(g.Volume), w.volumeCover(g.Volume)
		}
		for i := g.First; i < g.End; i++ {
			if w.plan.Rows[i].Counted {
				continue
			}
			it := w.items[i]
			read := api.QueueRead{Id: w.entries[i].ID, Name: w.queueName(i)}
			switch it.Kind {
			case queue.Volume:
				read.Volume = some(it.Volume)
			case queue.Story:
				read.Work, read.Score = some(it.Work.ID), w.queueScore(it.Work.ID)
				if it.Status == queue.Bypassed || it.Status == queue.Dropped {
					read.Word = some(string(it.Status))
				}
			}
			book.Items = append(book.Items, read)
		}
		if len(book.Items) == 0 {
			continue
		}
		book.Note = count(len(book.Items), "item")
		total += len(book.Items)
		out.Books = append(out.Books, book)
	}
	if total == 0 {
		return nil
	}
	out.Note = count(total, "item")
	return out
}

// --- What could be read next ---------------------------------------------------------

// planned says whether a work is still to read in the queue.
func (w *World) planned(work string) bool { return w.queuedAt(work) >= 0 }

// unplanned are his unread stories that aren't in the queue, the best rated
// first, then by name.
func (w *World) unplanned() []Story {
	var out []Story
	scores := map[string]decimal.Decimal{}
	for _, s := range w.d.Stories {
		if (s.Status != "upcoming" && s.Status != "reading") || w.planned(s.Work) {
			continue
		}
		out = append(out, s)
		if r, ok := w.currentScore(s.Work); ok {
			scores[s.Work] = r.Uncapped
		}
	}
	slices.SortStableFunc(out, func(a, b Story) int {
		x, rated := scores[a.Work]
		y, too := scores[b.Work]
		switch {
		case rated && too && !x.Equal(y):
			return y.Cmp(x)
		case rated && !too:
			return -1
		case too && !rated:
			return 1
		}
		return byTitle(w.d.Works[a.Work].Title, a.Work, w.d.Works[b.Work].Title, b.Work)
	})
	return out
}

func (w *World) storySuggestion(s Story) api.QueueSuggestion {
	line := "pages unknown"
	if n := w.d.Works[s.Work].Pages; n > 0 {
		line = pagesText(n)
	}
	return api.QueueSuggestion{Story: some(s.Work), Name: w.d.Works[s.Work].Title, Line: line, Score: w.queueScore(s.Work)}
}

// maxCards is how many the page offers when nothing is planned.
const maxCards = 3

// queueSuggestions are the next volume and the best-rated unread stories.
func (w *World) queueSuggestions() []api.QueueSuggestion {
	out := []api.QueueSuggestion{}
	for _, c := range w.listed() {
		if c.state == api.VolumeStateNext && !w.planned(c.Work) {
			out = append(out, api.QueueSuggestion{Volume: some(c.Number), Name: c.name(), Line: "the next volume"})
		}
	}
	for _, s := range w.unplanned() {
		if s.Status == "upcoming" && len(out) < maxCards {
			out = append(out, w.storySuggestion(s))
		}
	}
	return out
}

// How many of each the search shows.
const (
	maxOwnFound     = 4
	maxLibraryFound = 3
)

var volumeTyped = regexp.MustCompile(`^(?i:volume|vol\.?|v)?\s*([0-9]{1,3})$`)

// QueueSearch is what can be added, for a text being typed. A library story
// that may not show answers like one that doesn't exist.
func (w *World) QueueSearch(typed string) api.QueueFound {
	out := api.QueueFound{Volumes: []api.QueueSuggestion{}, Stories: []api.QueueSuggestion{}, Library: []api.QueueSuggestion{}}
	if m := volumeTyped.FindStringSubmatch(strings.TrimSpace(typed)); m != nil {
		n, _ := strconv.Atoi(m[1])
		for _, c := range w.listed() {
			if c.Number != n || c.state == api.VolumeStateFinished || w.planned(c.Work) {
				continue
			}
			line := w.volumeStatus(c)
			if c.progress.TextPages > 0 {
				line += " · " + pagesText(c.progress.TextPages)
			}
			out.Volumes = append(out.Volumes, api.QueueSuggestion{Volume: some(n), Name: c.name(), Line: line})
		}
	}
	words := strings.Fields(strings.ToLower(apostrophes.Replace(typed)))
	for _, s := range w.unplanned() {
		text := w.storySearch(s)
		if len(out.Stories) < maxOwnFound && !slices.ContainsFunc(words, func(word string) bool { return !strings.Contains(text, word) }) {
			out.Stories = append(out.Stories, w.storySuggestion(s))
		}
	}
	for _, l := range w.LibrarySuggestions(typed).Suggestions {
		if len(out.Library) == maxLibraryFound {
			break
		}
		line := l.Line
		if l.Translation != nil {
			line += " · " + *l.Translation
		}
		out.Library = append(out.Library, api.QueueSuggestion{Library: some(l.Id), Name: l.Title, Line: line})
	}
	return out
}

// --- The places for one item ----------------------------------------------------------

// QueuePlaces is the date a planned item would have at every place it can go:
// after each other planned one. Only what stands before it counts, so each is
// one sum.
func (w *World) QueuePlaces(item string) (api.QueuePlaces, error) {
	out := api.QueuePlaces{Places: []api.QueuePlace{}}
	moving := w.entryAt(item)
	if moving < 0 || !w.plan.Rows[moving].Counted {
		return out, ErrNotFound
	}
	pages := 0
	for i, r := range w.plan.Rows {
		if !r.Counted || i == moving {
			continue
		}
		pages += r.Pages
		place := api.QueuePlace{After: w.entries[i].ID}
		if own := w.plan.Rows[moving]; own.PagesKnown {
			if d, ok := w.plan.DateAfter(pages + own.Pages); ok {
				place.Date = some(d.Short())
			}
		}
		out.Places = append(out.Places, place)
	}
	return out, nil
}

// entryAt is a queue item's index; -1 when it isn't there.
func (w *World) entryAt(id string) int {
	return slices.IndexFunc(w.entries, func(e QueueEntry) bool { return e.ID == id })
}

// --- What another device did ------------------------------------------------------------

// queueSeen is the plan as short text: what the page sends back to learn what
// changed since. It holds the items' own IDs and days, nothing else.
func (w *World) queueSeen() string {
	var out []string
	for i, r := range w.plan.Rows {
		if r.Counted {
			out = append(out, shortID(w.entries[i].ID)+":"+strconv.Itoa(r.ProjectedDay))
		}
	}
	return strings.Join(out, ",")
}

func shortID(id string) string { return id[:min(len(id), 8)] }

var seenItem = regexp.MustCompile(`^[0-9A-Za-z-]{1,8}:[0-9]{1,6}$`)

// QueueSince is the queue with what changed since a page's `seen`: marks on
// the dates and a sentence, when another device moved, added or removed
// something. Pages read or a new pace change dates too, but not the order, so
// they say nothing.
func (w *World) QueueSince(seen string) api.QueueView {
	was := map[string]int{}
	var order []string
	if seen != "" {
		for _, part := range strings.Split(seen, ",") {
			if !seenItem.MatchString(part) {
				return w.Queue(nil)
			}
			id, day, _ := strings.Cut(part, ":")
			was[id], _ = strconv.Atoi(day)
			order = append(order, id)
		}
	}
	if len(order) == 0 {
		return w.Queue(nil)
	}
	before := map[string]int{}
	still := map[string]bool{}
	var now []string
	for i, e := range w.entries {
		id := shortID(e.ID)
		still[id] = true
		if w.plan.Rows[i].Counted {
			before[e.ID] = was[id]
			now = append(now, id)
		}
	}
	var changes []string
	var common []string
	for _, id := range now {
		if _, there := was[id]; there {
			common = append(common, id)
		} else {
			changes = append(changes, w.nameOfShort(id)+" was added on another device.")
		}
	}
	places := map[string]int{}
	for i, id := range order {
		places[id] = i
		if !still[id] {
			changes = append(changes, "Something was removed on another device.")
		}
	}
	for _, id := range movedIn(common, places) {
		changes = append(changes, w.nameOfShort(id)+" was moved on another device.")
	}
	if len(changes) == 0 {
		return w.Queue(nil)
	}
	v := w.Queue(before)
	v.Note = some("Your queue changed on another device.")
	if len(changes) == 1 {
		v.Note = &changes[0]
	}
	return v
}

func (w *World) nameOfShort(short string) string {
	for i, e := range w.entries {
		if shortID(e.ID) == short {
			return w.queueName(i)
		}
	}
	return ""
}

// movedIn is what had to move to get from the old order to this one: everything
// outside the longest part that kept its order.
func movedIn(now []string, was map[string]int) []string {
	best, from := make([]int, len(now)), make([]int, len(now))
	end := -1
	for i := range now {
		best[i], from[i] = 1, -1
		for j := range i {
			if was[now[j]] < was[now[i]] && best[j]+1 > best[i] {
				best[i], from[i] = best[j]+1, j
			}
		}
		if end < 0 || best[i] > best[end] {
			end = i
		}
	}
	kept := map[string]bool{}
	for i := end; i >= 0; i = from[i] {
		kept[now[i]] = true
	}
	var out []string
	for _, id := range now {
		if !kept[id] {
			out = append(out, id)
		}
	}
	return out
}

// QueueSaid is a save's words for a screen reader: what happened, the item's
// new date, and how many others moved.
func (w *World) QueueSaid(message, entry string, v api.QueueView) string {
	said := message + "."
	others := 0
	mine := func(it api.QueueItem) {
		switch {
		case it.Id == entry && entry != "":
			if i := w.entryAt(entry); i >= 0 && w.plan.Rows[i].Projected() {
				said += " Done by " + w.plan.Rows[i].ProjectedDate.Short() + "."
			}
		case it.Mark != nil:
			others++
		}
	}
	if v.Current != nil {
		mine(v.Current.Item)
	}
	for _, it := range v.Items {
		mine(it)
	}
	switch {
	case others == 1:
		said += " 1 other date changed."
	case others > 1:
		said += " " + whole(others) + " other dates changed."
	}
	return said
}
