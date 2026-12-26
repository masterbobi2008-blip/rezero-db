package views

import (
	"strconv"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// Log reading (phase 25, D8; the picks are docs/design/log-reading-picks.md,
// "What the server sends ready-made"). The page works nothing out: this file
// answers the form as it stands (the preview), checks it again for a save
// (the same rules, the same words) and builds the item list. Phase 24's
// `stand-in.ts` was the executable draft of these rules.

// OtherWork is what a form's work holds for something typed ("Something
// else"): one entry in the item list, whatever was typed before.
const OtherWork = "other"

// maxPage is the biggest page the form takes. A longer run of digits is "not
// a page number", so no page ever overflows the database's integer.
const maxPage = 100000

// LogForm is the form as typed. Pages stay text, so half-typed input is a
// message in the answer and never an error of the request.
type LogForm struct {
	Work                   string // a work's ID, or OtherWork
	From, To               string
	DateMode               string // today, yesterday or other
	OtherDate              string
	Reread, Estimated      bool
	OtherTitle, OtherPages string
	Offline, Tried         bool
}

// LogDraft is a form that passed its checks: what a save writes.
type LogDraft struct {
	Work              string // the work's ID; empty for something typed
	OtherTitle        string
	OtherPages        int
	Title             string // for the snackbar's words
	Date              calendar.Date
	From, To          int
	Reread, Estimated bool
	ReachesEnd        bool
	AutoReading       bool
	// BarFrom and BarTo are the item's bar before and after, in percent
	// (nil when the last page isn't known): Home fills it in phase 29.
	BarFrom, BarTo *decimal.Decimal
}

// whole writes a count the way the web app's formatting module does ("2,032").
func whole(n int) string {
	s := strconv.Itoa(n)
	for i := len(s) - 3; i > 0 && s[i-1] != '-'; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s
}

// pagesText is "1 page", "10 pages".
func pagesText(n int) string {
	if n == 1 {
		return "1 page"
	}
	return whole(n) + " pages"
}

// span is "121–130".
func span(a, b int) string { return whole(a) + "–" + whole(b) }

// readPage reads a page number typed by the person: digits only.
func readPage(text string) (int, bool) {
	t := strings.TrimSpace(text)
	if t == "" || len(t) > 7 {
		return 0, false
	}
	for _, r := range t {
		if r < '0' || r > '9' {
			return 0, false
		}
	}
	n, err := strconv.Atoi(t)
	if err != nil || n > maxPage {
		return 0, false
	}
	return n, true
}

// --- The item the form is about ------------------------------------------------------

var statusWords = map[string]string{
	"upcoming": "Upcoming", "reading": "Reading", "completed": "Completed",
	"bypassed": "Bypassed", "dropped": "Dropped",
}

// logItem is a volume or a story the form can log, with its progress and
// chapter map (through the reveal gate), or something typed.
type logItem struct {
	id    string
	kind  api.WorkKind
	other bool
	title string
	story *Story // nil for a volume or something typed
	// first and last are the text's first page and its last page (0 when not
	// known); furthest is the highest page logged for the item itself.
	first, last, furthest int
	started               bool
	m                     chapters.Map
	hasMap                bool
}

// pagesFinished says the last page is known and logged.
func (it logItem) pagesFinished() bool {
	return !it.other && it.last > 0 && it.furthest >= it.last
}

// done is "finished" for the item list: pages logged to the end, or a story
// Bobi set Completed.
func (it logItem) done() bool {
	return it.pagesFinished() || (it.story != nil && it.story.Status == "completed")
}

func (it logItem) next() int {
	if it.furthest >= it.first {
		return it.furthest + 1
	}
	return it.first
}

// statusWord is the word beside the title.
func (it logItem) statusWord() string {
	switch {
	case it.other:
		return "Moves no progress"
	case it.story != nil:
		return statusWords[it.story.Status]
	case it.pagesFinished():
		return "Completed"
	case it.started:
		return "Reading"
	}
	return "Not started"
}

// reading is the ember dot: being read.
func (it logItem) reading() bool { return !it.other && it.statusWord() == "Reading" }

// total is the text's pages; 0 when the last page isn't known.
func (it logItem) total() int {
	if it.last <= 0 {
		return 0
	}
	return it.last - it.first + 1
}

// pagesDone is the "15" of "15 / 197".
func (it logItem) pagesDone() int { return max(it.furthest-it.first+1, 0) }

// volumeListed says a volume may be logged: up to the one after the reading
// position (Home's shelf rule), or any volume already started.
func (w *World) volumeListed(v Volume) bool {
	if v.Number <= w.position+1 {
		return true
	}
	book, ok := w.asWork(v.Work)
	return ok && w.progress(book).Started
}

// logItem finds a listed volume or a story. Anything else is not found.
func (w *World) logItem(id string) (logItem, bool) {
	book, ok := w.asWork(id)
	if !ok {
		return logItem{}, false
	}
	it := logItem{id: id, first: max(book.FirstTextPage, 1), last: book.LastPage}
	p := w.progress(book)
	it.furthest, it.started = p.FurthestPage, p.Started
	if v, isVolume := w.volByWork[id]; isVolume {
		if !w.volumeListed(v) {
			return logItem{}, false
		}
		it.kind, it.title = api.WorkKindVolume, "Volume "+strconv.Itoa(v.Number)
	} else if s, isStory := w.storyByWork[id]; isStory {
		it.kind, it.title, it.story = api.WorkKindStory, w.d.Works[id].Title, &s
	} else {
		return logItem{}, false // a typed work is reached through OtherWork
	}
	it.m, _, it.hasMap = w.chapterMap(book)
	return it, true
}

// typedItem is "Something else" as typed so far.
func typedItem(f LogForm) logItem {
	it := logItem{id: OtherWork, kind: api.WorkKindOther, other: true, first: 1, title: strings.TrimSpace(f.OtherTitle)}
	if it.title == "" {
		it.title = "Something else"
	}
	if n, ok := readPage(f.OtherPages); ok && n > 0 {
		it.last = n
	}
	return it
}

// knownParts are the chapter map's parts whose start and end are both known.
func (it logItem) knownParts() []chapters.Info {
	if !it.hasMap {
		return nil
	}
	var out []chapters.Info
	for _, p := range it.m.Parts {
		if p.Known() {
			out = append(out, p)
		}
	}
	return out
}

func partHolding(parts []chapters.Info, page int) (chapters.Info, bool) {
	for _, p := range parts {
		if p.Start <= page && page <= p.End {
			return p, true
		}
	}
	return chapters.Info{}, false
}

// chapterOrdinal is "Chapter 3 of 6" for a numbered chapter, else the part's name.
func chapterOrdinal(p chapters.Info, parts []chapters.Info) string {
	if p.Kind != chapters.Chapter || p.Number <= 0 {
		return p.Name
	}
	n := 0
	for _, q := range parts {
		if q.Kind == chapters.Chapter {
			n++
		}
	}
	return p.Name + " of " + strconv.Itoa(n)
}

// --- The item row ------------------------------------------------------------------

// itemLines adds the item's cover, under the same rule as everywhere (03,
// "Covers"): a volume's book, a story's book or own; none for something typed.
func (w *World) itemLines(it logItem) api.LogItemLines {
	out := it.lines()
	if v, ok := w.volByWork[it.id]; ok {
		cover := w.cover(w.gate.VolumeCover(v.Number), "")
		out.Cover = &cover
	} else if it.story != nil {
		cover := w.cover(w.gate.StoryCover(it.id), it.story.CoverFile)
		out.Cover = &cover
	}
	return out
}

func (it logItem) lines() api.LogItemLines {
	out := api.LogItemLines{Title: it.title, StatusText: it.statusWord(), Reading: it.reading(), FirstPage: it.first, NextPage: it.next()}
	if it.other {
		return out
	}
	next, done := it.next(), it.pagesDone()
	var ribbon string
	switch {
	case it.last <= 0 && done > 0:
		ribbon = pagesText(done) + " so far · next page " + whole(next) + " · last page not known yet"
	case it.last <= 0:
		ribbon = "No pages yet · next page " + whole(next) + " · last page not known yet"
	case it.pagesFinished():
		ribbon = whole(it.total()) + " / " + whole(it.total()) + " pages · finished"
	default:
		ribbon = whole(done) + " / " + whole(it.total()) + " pages · next page " + whole(next) + " · last page " + whole(it.last)
	}
	out.Ribbon = &ribbon
	if !it.pagesFinished() {
		parts := it.knownParts()
		if p, ok := partHolding(parts, next); ok {
			line := chapterOrdinal(p, parts) + ", " + pagesText(p.End-next+1) + " to its end"
			out.Chapter = &line
		}
	}
	return out
}

// --- Checking and answering the form ----------------------------------------------

const (
	hintDrag = "Drag the light along the thread, type the page you reached, or press +5, +10, +20 or To the end."
	hintType = "Type the page you reached, or press +5, +10 or +20."
)

// date is the day the form means, and whether it is a good one.
func (w *World) formDate(f LogForm) (calendar.Date, bool) {
	switch f.DateMode {
	case "yesterday":
		return w.today.AddDays(-1), true
	case "other":
		d, err := calendar.Parse(strings.TrimSpace(f.OtherDate))
		return d, err == nil
	}
	return w.today, true
}

func some2[T any](v T) *T { return &v }

// LogCheck answers the form as it stands and, when it is good to save, says
// what a save would write. edit is true when the form is an existing session
// being changed (its own pages are already left out of the World): editing
// never moves a status or asks "Set Completed?".
func (w *World) LogCheck(f LogForm, edit bool) (api.LogPreview, LogDraft, error) {
	var it logItem
	if f.Work == OtherWork {
		it = typedItem(f)
	} else {
		var ok bool
		if it, ok = w.logItem(f.Work); !ok {
			return api.LogPreview{}, LogDraft{}, ErrNotFound
		}
	}
	first, last, furthest := it.first, it.last, it.furthest
	total, next := it.total(), it.next()
	pagesIn, pagesInOK := readPage(f.OtherPages)
	pagesInOK = pagesInOK && pagesIn > 0
	fromN, fromOK := readPage(f.From)
	toN, toOK := readPage(f.To)
	toEmpty := strings.TrimSpace(f.To) == ""
	date, dateOK := w.formDate(f)
	title := it.title

	// The field messages (the picks' "Problems next to fields").
	var errs api.LogFieldErrors
	switch {
	case !fromOK:
		errs.From = some2("Enter a page number.")
		if strings.TrimSpace(f.From) == "" {
			errs.From = some2("Enter the first page you read.")
		}
	case fromN < first:
		errs.From = some2("The text starts on page " + whole(first) + ".")
	case last > 0 && fromN > last:
		if it.pagesFinished() && !f.Reread {
			errs.From = some2("You've read all of it. To log it again, turn on Re-read under More options.")
		} else {
			errs.From = some2(title + " ends on page " + whole(last) + ".")
		}
	}
	switch {
	case toEmpty:
		if f.Tried {
			errs.To = some2("Enter the page you reached.")
		}
	case !toOK:
		errs.To = some2("Enter a page number.")
	case fromOK && toN < fromN:
		errs.To = some2("Pages to can't be before pages from (" + whole(fromN) + ").")
	case last > 0 && toN > last:
		errs.To = some2(title + " ends on page " + whole(last) + ". Enter " + whole(last) + " or less.")
	}
	if f.DateMode == "other" {
		switch {
		case !dateOK:
			errs.Date = some2("Pick a date.")
		case date.Before(w.start) || date.After(w.today):
			errs.Date = some2("Pick a day from " + w.start.Display() + " to today.")
		}
	}
	if it.other {
		if strings.TrimSpace(f.OtherTitle) == "" && f.Tried {
			errs.Title = some2("Enter what you read.")
		}
		if !pagesInOK && (f.Tried || strings.TrimSpace(f.OtherPages) != "") {
			errs.Pages = some2("Enter how many pages it has.")
		}
	}
	problems := 0
	for _, e := range []*string{errs.From, errs.To, errs.Date, errs.Title, errs.Pages} {
		if e != nil {
			problems++
		}
	}
	complete := errs.From == nil && fromOK && toOK && toN >= fromN && (last == 0 || toN <= last)
	saveAllowed := complete && problems == 0 &&
		(!it.other || (strings.TrimSpace(f.OtherTitle) != "" && pagesInOK)) && dateOK

	// Overlap and duplicate: an earlier session of the same item on the same day.
	var warning *api.LogWarning
	overlapFrom, overlapTo := 0, 0
	if complete && !it.other && dateOK {
		for _, s := range w.d.Sessions {
			if s.Work != it.id || s.Date != date {
				continue
			}
			a, b := max(fromN, s.From), min(toN, s.To)
			if a > b {
				continue
			}
			identical := fromN == s.From && toN == s.To
			if warning != nil && !identical {
				continue // the first overlap shows; an identical session is the clearer message
			}
			when := "Today"
			if date != w.today {
				when = "On " + date.Display()
			}
			overlapFrom, overlapTo = a, b
			if identical {
				earlier := "earlier today"
				if date != w.today {
					earlier = "on " + date.Display()
				}
				warning = &api.LogWarning{
					Kind: api.Duplicate, ChangeFrom: next,
					Text: "This looks like the session you logged " + earlier + ": " + title + ", pages " + span(s.From, s.To) + ".",
				}
				break
			}
			doubled := "Pages " + span(a, b) + " would count twice."
			if a == b {
				doubled = "Page " + whole(a) + " would count twice."
			}
			warning = &api.LogWarning{
				Kind: api.Overlap, ChangeFrom: next,
				Text: when + " you already logged pages " + span(s.From, s.To) + " of " + title + ". " + doubled,
			}
		}
	}

	// The live line and the chapter line.
	var liveLine, chapterLine *string
	parts := it.knownParts()
	if complete {
		after := ""
		if total > 0 && !f.Reread && !it.other {
			after = " · " + whole(max(furthest, toN)-first+1) + " / " + whole(total) + " after this"
		}
		line := pagesText(toN-fromN+1) + " read · pages " + span(fromN, toN) + after
		liveLine = &line
		if len(parts) > 0 {
			var covered, finished []string
			for _, p := range parts {
				if p.Start <= toN && p.End >= fromN {
					covered = append(covered, p.Name)
					if p.End <= toN {
						finished = append(finished, p.Name)
					}
				}
			}
			text := strings.Join(covered, ", ")
			if len(finished) > 0 {
				text += " · finishes " + strings.Join(finished, ", ")
			} else if p, ok := partHolding(parts, toN); ok {
				text += " · " + pagesText(p.End-toN) + " to its end"
			}
			if len(covered) > 0 {
				chapterLine = &text
			}
		}
	}
	hint := hintType
	switch {
	case !toEmpty && !complete:
		hint = "Fix the pages to see this session."
	case last > 0:
		hint = hintDrag
	}

	// What saving would do.
	autoReading := !edit && !f.Reread && !it.other && it.story != nil &&
		(it.story.Status == "upcoming" || it.story.Status == "bypassed" || it.story.Status == "dropped")
	reachesEnd := !edit && complete && !f.Reread && !it.other && last > 0 && toN == last && furthest < last
	var notes []api.LogNote
	note := func(kind api.LogNoteKind, text string) { notes = append(notes, api.LogNote{Kind: kind, Text: text}) }
	if f.Reread {
		kept := ""
		if total > 0 {
			kept = " (" + whole(it.pagesDone()) + " / " + whole(total) + ")"
		}
		note(api.Info, "A re-read keeps progress and status as they are"+kept+".")
	}
	if autoReading {
		note(api.Info, "Saving moves it from "+statusWords[it.story.Status]+" to Reading.")
	}
	if reachesEnd {
		note(api.Flag, "This reaches the last page. After saving, you'll be asked whether to set it Completed.")
	}
	if it.other {
		note(api.Info, "Counts in your daily pages. It moves no volume or story.")
	}
	if f.Estimated {
		note(api.Info, "Marked as an estimate.")
	}
	if f.Offline {
		note(api.Offline, "You're offline. This session waits on this device until you're back.")
	}
	if notes == nil {
		notes = []api.LogNote{}
	}

	// The quick buttons start from "Pages from" (the next page when it isn't usable).
	base := next
	if fromOK && errs.From == nil {
		base = fromN
	}
	capAt := func(v int) int {
		if last > 0 {
			return min(v, last)
		}
		return v
	}
	targets := []struct {
		label string
		to    *int
	}{{"+5", some2(capAt(base + 4))}, {"+10", some2(capAt(base + 9))}, {"+20", some2(capAt(base + 19))}, {"To the end", nil}}
	if last > 0 {
		targets[3].to = some2(last)
	}
	quick := make([]api.LogQuick, len(targets))
	for i, t := range targets {
		quick[i] = api.LogQuick{Label: t.label, To: t.to, On: complete && t.to != nil && toN == *t.to}
	}
	stepMin := next
	switch {
	case fromOK && fromN >= first && (last == 0 || fromN <= last):
		stepMin = fromN
	case last > 0:
		stepMin = min(next, last)
	}
	steps := api.LogSteps{Back: stepMin, Forward: stepMin}
	if complete {
		steps.Back = max(stepMin, toN-1)
		steps.Forward = toN + 1
		if last > 0 {
			steps.Forward = min(last, toN+1)
		}
	}
	endReason := ""
	switch {
	case last > 0:
	case it.other:
		endReason = "To use To the end, enter how many pages it has."
	default:
		endReason = "To the end needs the last page. You can add it on the story's page."
	}

	// The thread, or why there is none.
	var thread *api.LogThread
	var openEnded *api.LogOpenEnded
	if total > 0 {
		th := buildThread(threadInput{
			it: it, parts: parts, fromN: fromN, fromOK: fromOK, toN: toN, complete: complete, reread: f.Reread,
			overlap: warning != nil, overlapFrom: overlapFrom, overlapTo: overlapTo,
		})
		thread = &th
	} else {
		text := "The last page isn't known yet, so the thread has no end to drag along. Type the page you reached, or press +5, +10 or +20."
		if it.other {
			text = "Enter how many pages it has to get a thread you can drag."
		}
		openEnded = &api.LogOpenEnded{Text: text, Stretch: complete}
	}

	preview := api.LogPreview{
		Item: w.itemLines(it), Errors: errs, ProblemCount: problems, Complete: complete, Hint: hint,
		LiveLine: liveLine, ChapterLine: chapterLine, Notes: notes, Warning: warning,
		SaveAllowed: saveAllowed, ReachesEnd: reachesEnd, AutoReading: autoReading,
		Thread: thread, OpenEnded: openEnded, Quick: quick, Steps: steps, EndReason: endReason,
		Title: title, IsOther: it.other,
	}
	if last > 0 {
		preview.OfLast = "of " + whole(last)
		preview.Completion = api.LogCompletion{
			PagesLine: whole(total) + " / " + whole(total) + " pages",
			Text:      "You reached page " + whole(last) + ", the last page of " + title + ".",
		}
	}
	switch {
	case warning != nil:
		preview.SaveLabel = "Save anyway"
	case edit:
		preview.SaveLabel = "Save changes"
	default:
		preview.SaveLabel = "Save session"
	}
	if problems == 1 {
		preview.ProblemLine = some2("Fix the problem above to save.")
	} else if problems > 1 {
		preview.ProblemLine = some2("Fix the " + whole(problems) + " problems above to save.")
	}
	if dateOK {
		d := wire.NewDate(date)
		preview.SessionDate = &d
	}

	var draft LogDraft
	if saveAllowed {
		draft = LogDraft{
			Date: date, From: fromN, To: toN, Reread: f.Reread, Estimated: f.Estimated, Title: title,
			ReachesEnd: reachesEnd, AutoReading: autoReading,
		}
		if it.other {
			draft.OtherTitle, draft.OtherPages = strings.TrimSpace(f.OtherTitle), pagesIn
		} else {
			draft.Work = it.id
		}
		if total > 0 && !f.Reread && !it.other {
			before := percent(it.pagesDone(), total)
			after := percent(max(furthest, toN)-first+1, total)
			draft.BarFrom, draft.BarTo = some2(rounding.Round(before, 3)), some2(rounding.Round(after, 3))
		}
	}
	return preview, draft, nil
}

// --- The thread's geometry ------------------------------------------------------------

var (
	hundred = decimal.NewFromInt(100)
	// labelShare is the smallest share of the track a part's name needs (9.5%).
	labelShare = decimal.RequireFromString("9.5")
)

// percent is num out of den as a percentage, unrounded and kept on the track.
func percent(num, den int) decimal.Decimal {
	if den <= 0 {
		return decimal.Zero
	}
	p := rounding.Div(decimal.NewFromInt(int64(num)).Mul(hundred), decimal.NewFromInt(int64(den)))
	return rounding.Clamp(p, decimal.Zero, hundred)
}

// coord is a drawing coordinate: rounded to three decimals by Go.
func coord(d decimal.Decimal) wire.Decimal { return wire.NewDecimal(rounding.Round(d, 3)) }

type threadInput struct {
	it                       logItem
	parts                    []chapters.Info
	fromN, toN               int
	fromOK, complete, reread bool
	overlap                  bool
	overlapFrom, overlapTo   int
}

// buildThread is the thread's geometry, in percent of the track, and where
// each key lands.
func buildThread(in threadInput) api.LogThread {
	it := in.it
	first, last, total := it.first, it.last, it.total()
	end := func(p int) decimal.Decimal { return percent(p-first+1, total) }
	start := func(p int) decimal.Decimal { return percent(p-first, total) }

	minPage := min(it.next(), last)
	if in.fromOK && in.fromN >= first && in.fromN <= last {
		minPage = in.fromN
	}
	set := in.complete
	value := minPage
	if set {
		value = in.toN
	}
	stretchStart, stretchEnd := decimal.Zero, decimal.Zero
	if set {
		stretchStart, stretchEnd = start(in.fromN), end(in.toN)
	}
	current, hasCurrent := chapters.Info{}, false
	if !it.pagesFinished() {
		current, hasCurrent = partHolding(in.parts, it.next())
	}
	labels := []api.LogThreadLabel{}
	for _, p := range in.parts {
		size := p.End - p.Start + 1
		share := percent(size, total)
		if share.LessThan(labelShare) {
			continue
		}
		centre := start(p.Start).Add(share.Div(decimal.NewFromInt(2)))
		labels = append(labels, api.LogThreadLabel{
			Name: p.Name, Centre: coord(centre), Current: hasCurrent && p.Start == current.Start,
		})
	}
	ticks := []wire.Decimal{}
	for i := 0; i+1 < len(in.parts); i++ {
		ticks = append(ticks, coord(end(in.parts[i].End)))
	}
	snap := []api.LogSnap{}
	for _, p := range in.parts {
		if p.End >= minPage {
			snap = append(snap, api.LogSnap{From: max(minPage, p.End-2), To: min(last, p.End+2), Page: p.End})
		}
	}
	light := start(minPage)
	if set {
		light = end(value)
	}
	holding := ""
	if set {
		if p, ok := partHolding(in.parts, value); ok {
			holding = p.Name
		} else {
			holding = "of " + whole(last)
		}
	}
	progress := decimal.Zero
	if !it.other {
		progress = end(it.furthest)
		if it.furthest < first {
			progress = decimal.Zero
		}
	}
	opacity := decimal.NewFromInt(1)
	if in.reread {
		opacity = decimal.RequireFromString("0.45")
	}
	scale := rounding.Round(stretchEnd.Sub(stretchStart).Div(hundred), 5)
	if scale.IsNegative() {
		scale = decimal.Zero
	}
	shift := int64(-50)
	switch {
	case light.LessThan(decimal.NewFromInt(16)):
		shift = -14
	case light.GreaterThan(decimal.NewFromInt(84)):
		shift = -86
	}
	valueText := "not set yet, starts at page " + whole(minPage)
	if set {
		valueText = "page " + whole(value)
	}
	hint := "Drag the light to the page you reached."
	if len(in.parts) > 0 {
		hint += " It settles on chapter ends."
	}
	hint += " With the keyboard, the arrows move one page and Shift with an arrow moves ten."
	out := api.LogThread{
		Min: minPage, Max: last, Value: value, Progress: coord(progress),
		StretchStart: coord(stretchStart), StretchScale: wire.NewDecimal(scale), StretchOpacity: wire.NewDecimal(opacity),
		Light: coord(light), LightSet: set, Ticks: ticks, Labels: labels,
		SliderStart: coord(end(minPage)), SliderWidth: coord(hundred.Sub(end(minPage))),
		ValueText: valueText, Back10: max(minPage, value-10), Forward10: min(last, value+10), Snap: snap,
		BubbleChapter: holding, BubbleShift: wire.NewDecimal(decimal.NewFromInt(shift)), Hint: hint,
	}
	if in.overlap {
		out.Overlap = &struct {
			Start wire.Decimal `json:"start"`
			Width wire.Decimal `json:"width"`
		}{Start: coord(start(in.overlapFrom)), Width: coord(end(in.overlapTo).Sub(start(in.overlapFrom)))}
	}
	return out
}

// --- Words the snackbar says -----------------------------------------------------------

// SavedWords is the snackbar's words after a session is logged: "Session
// logged", or with the status it moved to; and, if the last page was
// reached, the words for the person's answer to "Set Completed?".
func (d LogDraft) SavedWords() (message string, completed string) {
	message = "Session logged"
	if d.AutoReading {
		message += ". " + d.Title + " is now Reading."
	}
	if d.ReachesEnd {
		completed = "Session logged. " + d.Title + " is now Completed."
	}
	return message, completed
}

// ChangedWords is the snackbar's words after a session is changed.
const ChangedWords = "Session updated"

// JourneyStart is the first day of the journey (Settings): a session can't be
// logged before it, and a device's "logged at" time can't be either (D15 N1).
func (w *World) JourneyStart() calendar.Date { return w.start }
