package views

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The chapter map editor (phase 47): the page as it opens, the check while he
// types, and what a save writes. The page itself never works with a page
// number. Whatever the title rules hold back leaves no trace here either: a
// title or label that may not show is not sent, and one that isn't sent back
// is kept as it is stored.

// chapterTarget is the volume or story whose parts are edited.
type chapterTarget struct {
	book     journey.Work
	volume   int // 0 for a story
	story    string
	stored   Map
	has      bool // it has a stored map
	finished bool // read to its last page
}

// volumeTarget finds a volume that has an editor: one with a first session.
func (w *World) volumeTarget(n int) (chapterTarget, error) {
	for _, c := range w.listed() {
		if c.Number == n && c.begun() {
			return w.target(c.Work, chapterTarget{volume: n, finished: c.state == api.VolumeStateFinished}), nil
		}
	}
	return chapterTarget{}, ErrNotFound
}

// storyTarget finds a story that has an editor: not one whose chapters come
// from the library.
func (w *World) storyTarget(id string) (chapterTarget, error) {
	if _, ok := w.storyByWork[id]; !ok || w.d.Maps[id].FromLibrary {
		return chapterTarget{}, ErrNotFound
	}
	return w.target(id, chapterTarget{story: id}), nil
}

func (w *World) target(work string, t chapterTarget) chapterTarget {
	t.book, _ = w.asWork(work)
	t.stored, t.has = w.d.Maps[work]
	return t
}

// ChaptersOf is one volume's or one story's editor, by either ID.
type ChaptersOf struct {
	w *World
	t chapterTarget
}

// VolumeChaptersOf is a volume's editor.
func (w *World) VolumeChaptersOf(n int) (ChaptersOf, error) {
	t, err := w.volumeTarget(n)
	return ChaptersOf{w, t}, err
}

// StoryChaptersOf is a story's editor.
func (w *World) StoryChaptersOf(id string) (ChaptersOf, error) {
	t, err := w.storyTarget(id)
	return ChaptersOf{w, t}, err
}

// hasStart says whether a work's stored map has a start page.
func (w *World) hasStart(work string) bool {
	return slices.ContainsFunc(w.d.Maps[work].Parts, func(p Part) bool { return p.Start > 0 })
}

// --- What may show ------------------------------------------------------------

// shownParts are the stored parts as the editor may show them. A volume's
// title shows once its chapter is started, as on the Volumes page (a finished
// volume's all are); a story's as on its own page.
func (e ChaptersOf) shownParts() []Part {
	t := e.t
	out := slices.Clone(t.stored.Parts)
	if !t.has {
		return nil
	}
	allowed := e.w.gate.Titles(t.book.ID)
	var read []chapters.Reading
	if t.volume > 0 {
		plain := make([]chapters.Part, len(out))
		for i, p := range out {
			plain[i] = p.rule()
		}
		read = chapters.Build(t.book, plain).Read(e.w.start, e.w.sessions)
	}
	for i := range out {
		if !allowed {
			out[i].Title, out[i].Label = "", ""
		}
		if t.volume > 0 && !t.finished && read[i].PagesDone == 0 {
			out[i].Title = ""
		}
	}
	return out
}

func (p Part) rule() chapters.Part {
	return chapters.Part{Kind: chapterKinds[p.Kind], Number: p.Number, Label: p.Label, Start: p.Start}
}

// sent is a part as the page gets it. known is false for a part the server
// wouldn't know again: it is new when it comes back.
func (p Part) sent(known bool) api.ChapterEditorPart {
	out := api.ChapterEditorPart{
		Kind: api.ChapterKind(p.Kind), Number: some(pageText(p.Number)), Label: some(p.Label), Title: some(p.Title), Start: pageText(p.Start),
	}
	if known {
		out.Id = some(p.ID)
	}
	return out
}

func sentParts(parts []Part, known bool) []api.ChapterEditorPart {
	out := make([]api.ChapterEditorPart, len(parts))
	for i, p := range parts {
		out[i] = p.sent(known)
	}
	return out
}

// --- Prepared books -----------------------------------------------------------

// plainName is a name without its case, spaces and marks, so "The Orchard" and
// "the orchard!" are one.
func plainName(s string) string {
	return strings.Map(func(r rune) rune {
		if !unicode.IsLetter(r) && !unicode.IsDigit(r) {
			return -1
		}
		return unicode.ToLower(r)
	}, s)
}

// preparedBook is a parked map he may know about.
type preparedBook struct {
	ParkedMap
	match int // sameStory, sameBook or 0
	// keeps says whether its titles come along, unseen, when the story takes its
	// parts: only when the book is this story. A collection can hold stories he
	// doesn't know, and this story's page would then show their titles.
	keeps bool
}

const (
	sameBook = iota + 1
	sameStory
)

// books are the prepared books whose name is a story's or a book's in the app
// (Bobi's answer 4, 28 Dec 2026), under the app's own spelling, the one that
// matches this story first. One without a match leaves no trace. A title is
// never sent from here: a prepared book belongs to nothing yet.
func (e ChaptersOf) books() []preparedBook {
	names := map[string]string{} // plain name → the app's spelling
	add := func(name string) {
		if key := plainName(name); key != "" && names[key] == "" {
			names[key] = name
		}
	}
	for _, s := range e.w.d.Stories {
		add(e.w.d.Works[s.Work].Title)
	}
	mine := map[string]int{}
	volumes := map[string]bool{}
	for _, v := range e.w.d.Volumes {
		volumes[v.Book] = true
	}
	for _, id := range sortedKeys(e.w.d.Books) {
		if !volumes[id] {
			add(e.w.d.Books[id].Name)
		}
	}
	if book := e.w.d.Works[e.t.story].Book; book != "" && !volumes[book] {
		mine[plainName(e.w.d.Books[book].Name)] = sameBook
	}
	mine[plainName(e.w.d.Works[e.t.story].Title)] = sameStory
	var out []preparedBook
	seen := map[string]bool{}
	for _, m := range e.w.d.Parked {
		key := plainName(m.Name)
		if names[key] == "" || seen[key] || len(m.Parts) == 0 {
			continue
		}
		seen[key] = true
		b := preparedBook{ParkedMap: m, match: mine[key]}
		b.keeps = b.match == sameStory
		b.Name, b.Parts = names[key], slices.Clone(m.Parts)
		for i := range b.Parts {
			b.Parts[i].Title, b.Parts[i].Label, b.Parts[i].Start = "", "", 0 // he types the pages of his own edition
		}
		out = append(out, b)
	}
	slices.SortStableFunc(out, func(a, b preparedBook) int {
		return cmp.Or(cmp.Compare(b.match, a.match), cmp.Compare(lower(a.Name), lower(b.Name)), cmp.Compare(a.ID, b.ID))
	})
	return out
}

func sortedKeys[T any](m map[string]T) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	return keys
}

// partsInWords is what a book has: "Prologue and 3 chapters".
func partsInWords(parts []Part) string {
	n := map[string]int{}
	for _, p := range parts {
		n[p.Kind]++
	}
	var words []string
	for _, k := range []struct{ kind, one, many string }{
		{"prologue", "Prologue", "prologues"}, {"chapter", "1 chapter", "chapters"}, {"interlude", "1 interlude", "interludes"},
		{"epilogue", "Epilogue", "epilogues"}, {"other", "1 other part", "other parts"},
	} {
		switch {
		case n[k.kind] == 1:
			words = append(words, k.one)
		case n[k.kind] > 1:
			words = append(words, whole(n[k.kind])+" "+k.many)
		}
	}
	if len(words) < 2 {
		return strings.Join(words, "")
	}
	return strings.Join(words[:len(words)-1], ", ") + " and " + words[len(words)-1]
}

func sameShape(a, b []Part) bool {
	return slices.EqualFunc(a, b, func(x, y Part) bool { return x.Kind == y.Kind && x.Number == y.Number })
}

// --- The page as it opens -----------------------------------------------------

// opening are the parts the page opens with: the stored ones, or those of the
// prepared book that matches the story when it has none.
func (e ChaptersOf) opening(books []preparedBook) []Part {
	parts := e.shownParts()
	if len(parts) == 0 && len(books) > 0 && books[0].match > 0 {
		return books[0].Parts
	}
	return parts
}

// Editor is the whole page.
func (e ChaptersOf) Editor() api.ChapterEditor {
	t := e.t
	out := api.ChapterEditor{
		Back: "Story", BookLink: "Change these on the story", FirstTextPage: whole(max(t.book.FirstTextPage, 1)),
		LastPage: "Not known", Version: e.version(),
	}
	if t.book.LastPage > 0 {
		out.LastPage = whole(t.book.LastPage)
	}
	var books []preparedBook
	if t.volume > 0 {
		out.Back = volumeName(t.volume)
		out.Title = "Chapters of " + out.Back
		out.BookLink = "Change these on " + out.Back
	} else {
		out.Title = "Chapters of " + e.w.d.Works[t.story].Title
		books = e.books()
	}
	parts := e.opening(books)
	out.Parts = sentParts(parts, t.has && len(t.stored.Parts) > 0 || len(books) > 0 && books[0].keeps)
	if t.volume == 0 {
		story := api.ChapterStory{Track: t.stored.Track, Books: []api.ChapterBook{}}
		used := false
		for _, b := range books {
			sent := api.ChapterBook{
				Id: b.ID, Name: b.Name, Words: partsInWords(b.Parts), Matches: b.match > 0, Said: "Parts from " + b.Name,
				Parts: sentParts(b.Parts, b.keeps),
			}
			sent.Used = !used && b.match > 0 && len(parts) > 0 && sameShape(b.Parts, parts)
			used = used || sent.Used
			story.Books = append(story.Books, sent)
		}
		out.Story = &story
	}
	typed := make([]api.ChapterTyped, len(out.Parts))
	for i, p := range out.Parts {
		typed[i] = api.ChapterTyped(p)
	}
	out.Check = e.Check(typed)
	return out
}

// version changes with every change to the parts or the switch, and says
// nothing about them.
func (e ChaptersOf) version() string {
	h := sha256.New()
	if e.t.has {
		_, _ = fmt.Fprintf(h, "%s %t\n", e.t.stored.ID, e.t.stored.Track)
		for _, p := range e.t.stored.Parts {
			_, _ = fmt.Fprintf(h, "%s %d\n", p.ID, p.Version)
		}
	}
	return hex.EncodeToString(h.Sum(nil))[:16]
}

// --- The check ----------------------------------------------------------------

// known are the parts a sent ID may name: the stored ones and, for a story, the
// prepared book's it takes, as they may be shown.
func (e ChaptersOf) known() map[string]Part {
	out := map[string]Part{}
	for _, p := range e.shownParts() {
		out[p.ID] = p
	}
	if e.t.volume == 0 {
		for _, b := range e.books() {
			for _, p := range b.Parts {
				if b.keeps {
					out[p.ID] = p
				}
			}
		}
	}
	return out
}

func digits(s string) int {
	n, _ := strconv.Atoi(s) // digits only and at most four: checked before
	return n
}

// asTyped turns what the page holds into the rules' parts. A label left out is
// the stored one's when that may show.
func asTyped(parts []api.ChapterTyped, known map[string]Part) []chapters.Typed {
	out := make([]chapters.Typed, len(parts))
	for i, p := range parts {
		label := known[deref(p.Id)].Label
		if p.Label != nil {
			label = strings.TrimSpace(*p.Label)
		}
		out[i] = chapters.Typed{Part: chapters.Part{Kind: chapterKinds[string(p.Kind)], Start: digits(p.Start)}, Filled: p.Start != ""}
		switch p.Kind {
		case api.ChapterKindChapter:
			out[i].Number = digits(deref(p.Number))
		case api.ChapterKindOther:
			out[i].Label = label
		}
	}
	return out
}

// Check is what the page shows for the parts as they are.
func (e ChaptersOf) Check(parts []api.ChapterTyped) api.ChapterCheck {
	known := e.known()
	typed := asTyped(parts, known)
	rows := chapters.Check(e.t.book, typed)
	out := api.ChapterCheck{Rows: make([]api.ChapterRow, len(rows)), CanSave: chapters.CanSave(rows), Count: "No parts yet"}
	filled, news := 0, 0
	plain := make([]chapters.Part, len(typed))
	for i, r := range rows {
		out.Rows[i] = api.ChapterRow{Name: r.Name, Bar: wire.NewDecimal(r.Bar), Problem: some(r.Problem)}
		if r.Size > 0 {
			out.Rows[i].Pages = some(pagesText(r.Size))
		}
		plain[i] = typed[i].Part
		if typed[i].Filled {
			filled++
			if stored := known[deref(parts[i].Id)]; stored.Start != typed[i].Start {
				news++
			}
		}
	}
	if len(rows) > 0 {
		out.Short = whole(filled) + " of " + whole(len(rows))
		out.Count = out.Short + " start " + plural(len(rows), "page") + " filled in"
	}
	if n := chapters.Problematic(rows); n > 0 {
		out.ToFix = some("Fix " + count(n, "problem") + " to save")
	}
	switch news {
	case 0:
		out.Leaving = "Your changes to the parts will be lost."
	case 1:
		out.Leaving = "You typed 1 start page. It will be lost."
	default:
		out.Leaving = "You typed " + whole(news) + " start pages. They will be lost."
	}
	at, next := chapters.NextPart(plain)
	number := pageText(next.Number)
	if len(number) > chapters.MaxPageDigits {
		number = ""
	}
	out.Next = api.ChapterNext{At: at, Part: api.ChapterEditorPart{Kind: api.ChapterKindChapter, Number: some(number)}}
	return out
}

func plural(n int, word string) string {
	if n == 1 {
		return word
	}
	return word + "s"
}

// Preview is the check, after the one line is split into the parts when there
// is one.
func (e ChaptersOf) Preview(b api.ChapterPreview) api.ChapterPreviewed {
	var out api.ChapterPreviewed
	parts := slices.Clone(b.Parts)
	if b.Line != nil {
		starts, problem := chapters.SplitLine(*b.Line, len(parts))
		if problem != "" {
			out.LineProblem = &problem
		} else {
			out.Starts = &starts
			for i := range parts {
				parts[i].Start = starts[i]
			}
		}
	}
	out.Check = e.Check(parts)
	return out
}

// --- The save -----------------------------------------------------------------

// ChapterFacts is what is stored of a part.
type ChapterFacts struct {
	Position, Number, Start int
	Kind, Label, Title      string
}

// PlannedPart is a part as the save leaves it. An empty ID is a new one.
type PlannedPart struct {
	ID       string
	Old, New ChapterFacts
}

// ChapterPlan is what a save writes. An empty Map is one to make.
type ChapterPlan struct {
	Work, Map         string
	OldTrack, Track   bool
	Removed           []string
	Parts             []PlannedPart
	highest           int
	hadMap, wantsSome bool
}

// Writes says whether anything has to be written.
func (p ChapterPlan) Writes() bool {
	if !p.hadMap {
		return p.wantsSome || p.Track
	}
	return p.OldTrack != p.Track || len(p.Removed) > 0 || slices.ContainsFunc(p.Parts, func(x PlannedPart) bool { return x.ID == "" || x.Old != x.New })
}

// Aside is a place past every stored one: the parts step aside to it when
// their order changes, because no two may stand in one place at any moment.
// It is 0 when nobody moves.
func (p ChapterPlan) Aside() int {
	if slices.ContainsFunc(p.Parts, func(x PlannedPart) bool { return x.ID != "" && x.Old.Position != x.New.Position }) {
		return max(p.highest, len(p.Parts)) + 1
	}
	return 0
}

// ChaptersDiffer is a save whose parts were changed on another device.
type ChaptersDiffer struct {
	Rows    []api.ChapterDifference
	Version string
}

func (e *ChaptersDiffer) Error() string { return "views: the chapters were changed elsewhere" }

// Plan works out a save. track is nil for a volume.
func (e ChaptersOf) Plan(version string, parts []api.ChapterTyped, track *bool) (ChapterPlan, error) {
	t := e.t
	plan := ChapterPlan{Work: t.book.ID, Map: t.stored.ID, hadMap: t.has, OldTrack: t.stored.Track, Track: t.stored.Track, wantsSome: len(parts) > 0}
	if track != nil {
		plan.Track = *track
	}
	known := e.known()
	if now := e.version(); version != now {
		if rows := e.differences(parts, known, track); len(rows) > 0 {
			return plan, &ChaptersDiffer{Rows: rows, Version: now}
		}
	}
	rows := chapters.Check(t.book, asTyped(parts, known))
	var bad []api.FieldError
	for i, r := range rows {
		if r.Problem != "" {
			bad = append(bad, api.FieldError{Field: "parts[" + strconv.Itoa(i) + "].start", Code: "out_of_range", Message: r.Problem})
		}
	}
	stored, source := map[string]Part{}, map[string]Part{}
	for _, p := range t.stored.Parts {
		stored[p.ID], source[p.ID] = p, p
		plan.highest = max(plan.highest, p.Position)
	}
	if t.volume == 0 {
		for _, b := range e.books() {
			if !b.keeps {
				continue
			}
			for _, m := range e.w.d.Parked {
				if m.ID == b.ID {
					for _, p := range m.Parts {
						source[p.ID] = p // with its title, which the page never saw
					}
				}
			}
		}
	}
	used := map[string]bool{}
	for i, p := range parts {
		id := deref(p.Id)
		if id != "" && used[id] {
			bad = append(bad, api.FieldError{Field: "parts[" + strconv.Itoa(i) + "].id", Code: "unknown", Message: "This part is in the list twice."})
			continue
		}
		used[id] = true
		from, shown := source[id], known[id]
		x := PlannedPart{New: ChapterFacts{Position: i, Kind: string(p.Kind), Start: digits(p.Start)}}
		if s, ok := stored[id]; ok {
			x.ID, x.Old = id, s.facts()
		}
		x.New.Title = keptText(p.Title, from.Title, shown.Title)
		switch p.Kind {
		case api.ChapterKindChapter:
			x.New.Number = digits(deref(p.Number))
		case api.ChapterKindOther:
			x.New.Label = keptText(p.Label, from.Label, shown.Label)
		}
		plan.Parts = append(plan.Parts, x)
	}
	for _, p := range t.stored.Parts {
		if !used[p.ID] {
			plan.Removed = append(plan.Removed, p.ID)
		}
	}
	if len(bad) > 0 {
		return plan, &Refused{Problems: bad}
	}
	return plan, nil
}

func (p Part) facts() ChapterFacts {
	return ChapterFacts{Position: p.Position, Number: p.Number, Start: p.Start, Kind: p.Kind, Label: p.Label, Title: p.Title}
}

// keptText is the text a save stores: the stored one when none was sent, or
// when an empty one was sent for a text the page never showed (it must not
// lose what he can't see, and must not say it is there).
func keptText(sent *string, stored, shown string) string {
	if sent == nil {
		return stored
	}
	text := strings.TrimSpace(*sent)
	if text == "" && shown == "" {
		return stored
	}
	return text
}

// differences are the parts that aren't the same on the page and in the
// database, as words. Titles that may not show are not among them.
func (e ChaptersOf) differences(parts []api.ChapterTyped, known map[string]Part, track *bool) []api.ChapterDifference {
	out := []api.ChapterDifference{}
	add := func(part, yours, other string) {
		if yours != other {
			out = append(out, api.ChapterDifference{Part: part, Yours: yours, Other: other})
		}
	}
	onOff := map[bool]string{true: "On", false: "Off"}
	if track != nil {
		add("Track chapters", onOff[*track], onOff[e.t.stored.Track])
	}
	theirs := e.shownParts()
	plain := make([]chapters.Part, len(theirs))
	for i, p := range theirs {
		plain[i] = p.rule()
	}
	theirMap := chapters.Build(e.t.book, plain)
	mine := chapters.Check(e.t.book, asTyped(parts, known))
	page := func(start string) string {
		if start == "" {
			return "Empty"
		}
		return "Page " + start
	}
	var myOrder, theirOrder []string
	at := map[string]int{}
	for i, p := range parts {
		if id := deref(p.Id); id != "" {
			at[id] = i
		}
	}
	here := map[int]bool{}
	for i, p := range theirs {
		j, ok := at[p.ID]
		name := theirMap.Parts[i].Name
		if !ok {
			add(name, "Not in the list", page(pageText(p.Start)))
			continue
		}
		here[j] = true
		theirOrder = append(theirOrder, p.ID)
		add(mine[j].Name, page(startText(parts[j].Start)), page(pageText(p.Start)))
		add("Name", mine[j].Name, name)
		if sent := parts[j].Title; sent != nil {
			add("Title of "+mine[j].Name, orNoTitle(strings.TrimSpace(*sent)), orNoTitle(p.Title))
		}
	}
	for j, p := range parts {
		if here[j] {
			myOrder = append(myOrder, deref(p.Id))
			continue
		}
		add(mine[j].Name, page(startText(p.Start)), "Not in the list")
	}
	if !slices.Equal(myOrder, theirOrder) {
		add("Order", "Your order", "Another order")
	}
	return out
}

// startText is a typed page without the zeros in front of it.
func startText(typed string) string {
	if typed == "" {
		return ""
	}
	return strconv.Itoa(digits(typed))
}

func orNoTitle(s string) string {
	if s == "" {
		return "No title"
	}
	return s
}
