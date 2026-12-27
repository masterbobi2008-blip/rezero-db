package views

import (
	"context"
	"maps"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"unicode"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// The story library (phase 39.2, D18 L1 to L6). It waits in tables of its own
// and is in no list, count or stat. It reaches an answer in two ways only:
//
//   - as a suggestion while a name is typed on Add entry (LibrarySuggestions);
//   - on a story of his that is a library story, picked from the library or in
//     the app before it (linkLibrary): its Open link, the translator's notes, a
//     mark on a machine translation, and a chapter map when it has none.
//
// What may show is reveal's ArcDone, for a story by its arc and for a chapter
// by its unlock arc. Anything else leaves no trace: no count, no gap, and an
// answer that is the same as if the row weren't there.

// LibraryStory is one story of the library.
type LibraryStory struct {
	Number      int    // the tool's own; it never leaves the server
	ID          string // the random one the API uses
	Title       string
	Arc         int    // 0 when none: hidden
	Translation string // human, edited, machine
	AppTitle    string // his story it is, when that was in the app first
	Chapters    []LibraryChapter
	PDFs        []LibraryPDF
	Texts       []LibraryText
}

// LibraryChapter is a chapter's title and the arc that unlocks it.
type LibraryChapter struct {
	Title string
	Arc   int
}

// LibraryPDF is one step's PDF: every chapter up to it.
type LibraryPDF struct {
	Arc, Chapters, Pages int
	Estimate             bool
	Starts               []int
	DriveID              string
}

// LibraryText is a translator's note or credit, by chapter (from 1).
type LibraryText struct {
	Credit  bool
	Chapter int
	Text    string
}

// LibraryFrom reads the whole library, in the order of its numbers.
func LibraryFrom(ctx context.Context, q *store.Queries) ([]LibraryStory, error) {
	rows, err := q.ListLibraryStories(ctx)
	if err != nil || len(rows) == 0 {
		return nil, err
	}
	out := make([]LibraryStory, len(rows))
	at := map[int32]*LibraryStory{}
	for i, r := range rows {
		out[i] = LibraryStory{
			Number: int(r.Number), ID: r.ID, Title: r.Title, Arc: num16(r.Arc),
			Translation: r.Translation, AppTitle: text(r.AppTitle),
		}
		at[r.Number] = &out[i]
	}
	chapterRows, err := q.ListLibraryChapters(ctx)
	if err != nil {
		return nil, err
	}
	for _, r := range chapterRows {
		if s := at[r.Story]; s != nil {
			s.Chapters = append(s.Chapters, LibraryChapter{Title: r.Title, Arc: num16(r.UnlockArc)})
		}
	}
	pdfs, err := q.ListLibraryPDFs(ctx)
	if err != nil {
		return nil, err
	}
	for _, r := range pdfs {
		if s := at[r.Story]; s != nil {
			p := LibraryPDF{
				Arc: num16(r.StepArc), Chapters: int(r.Chapters), Pages: int(r.Pages), Estimate: r.Estimate, DriveID: text(r.DriveID),
			}
			for _, n := range r.Starts {
				p.Starts = append(p.Starts, int(n))
			}
			s.PDFs = append(s.PDFs, p)
		}
	}
	texts, err := q.ListLibraryTexts(ctx)
	if err != nil {
		return nil, err
	}
	for _, r := range texts {
		if s := at[r.Story]; s != nil {
			s.Texts = append(s.Texts, LibraryText{Credit: r.Kind == "credit", Chapter: int(r.Chapter), Text: r.Text})
		}
	}
	return out, nil
}

// --- What is unlocked ---------------------------------------------------------

func (w *World) arcDone(arc int) bool {
	volumes := make([]reveal.Volume, len(w.d.Volumes))
	for i, v := range w.d.Volumes {
		volumes[i] = reveal.Volume{Number: v.Number, Arc: v.Arc}
	}
	return reveal.ArcDone(volumes, w.position, arc)
}

// chaptered says whether the story has chapters. It goes by the chapters
// themselves, so a short story that a newer list continues becomes one.
func (s *LibraryStory) chaptered() bool { return len(s.Chapters) > 0 }

// unlocked is how many of a story's chapters are unlocked. They come in
// reading order, so the first locked one ends it: nothing after a gap shows.
func (s *LibraryStory) unlocked(done func(int) bool) int {
	n := 0
	for n < len(s.Chapters) && done(s.Chapters[n].Arc) {
		n++
	}
	return n
}

// step is the fullest PDF whose arc is done; ok is false when none is.
func (s *LibraryStory) step(done func(int) bool) (best LibraryPDF, ok bool) {
	for _, p := range s.PDFs {
		if done(p.Arc) && (!ok || p.Chapters > best.Chapters) {
			best, ok = p, true
		}
	}
	return best, ok
}

// shows says whether the library itself may show the story: its arc is done,
// and a story with chapters has one to show.
func (s *LibraryStory) shows(done func(int) bool) bool {
	return done(s.Arc) && (!s.chaptered() || s.unlocked(done) > 0)
}

// --- His stories that are library stories -------------------------------------

// libraryLink is what one of his stories gets from the library.
type libraryLink struct {
	story    *LibraryStory
	done     bool // its arc is done; false only for a short story that was in the app first
	chapters int  // unlocked ones; 0 for a short story
	step     LibraryPDF
	hasStep  bool
}

// linkLibrary finds which of his stories are library stories, and gives those
// what the library adds to the data: a chapter map where there is none, and
// the reached step's pages where the pages are still the library's. It works
// on copies: the data that was loaded stays as it is.
func (w *World) linkLibrary() {
	w.library, w.libraryOf = map[string]libraryLink{}, map[string]int{}
	if len(w.d.Library) == 0 {
		return
	}
	done := map[int]bool{}
	for arc := range 100 {
		done[arc] = w.arcDone(arc)
	}
	w.arcsDone = func(arc int) bool { return done[arc] }

	byNumber, byTitle := map[int]*LibraryStory{}, map[string]*LibraryStory{}
	for i := range w.d.Library {
		l := &w.d.Library[i]
		byNumber[l.Number] = l
		if l.AppTitle != "" {
			byTitle[lower(l.AppTitle)] = l
		}
	}
	picked := map[int]bool{}
	for _, s := range w.d.Stories {
		if byNumber[s.Library] != nil {
			picked[s.Library] = true
			w.libraryOf[s.Work] = s.Library
		}
	}
	for _, s := range w.d.Stories {
		if s.Library > 0 {
			continue
		}
		if l := byTitle[lower(w.d.Works[s.Work].Title)]; l != nil && !picked[l.Number] {
			w.libraryOf[s.Work] = l.Number
		}
	}

	d := *w.d
	d.Works, d.Maps = maps.Clone(w.d.Works), maps.Clone(w.d.Maps)
	for _, s := range w.d.Stories {
		l := byNumber[w.libraryOf[s.Work]]
		if l == nil {
			continue
		}
		link := libraryLink{story: l, done: l.shows(w.arcsDone), chapters: l.unlocked(w.arcsDone)}
		link.step, link.hasStep = l.step(w.arcsDone)
		if !link.done {
			// A story already in the app keeps today's rules, so a short one
			// can be opened whatever its arc. One with chapters waits for them.
			if l.chaptered() {
				continue
			}
			link.step, link.hasStep = l.step(func(int) bool { return true })
		}
		w.library[s.Work] = link
		work := d.Works[s.Work]
		if s.LibraryPages && link.done && link.hasStep {
			work.Pages = link.step.Pages
			d.Works[s.Work] = work
		}
		if _, has := d.Maps[s.Work]; !has && link.chapters > 0 {
			d.Maps[s.Work] = link.chapterMap(work)
		}
	}
	w.d = &d
}

// chapterMap is the map a story gets from its library chapters: the unlocked
// ones only. The start pages are the PDF's, so they hold only when the story
// has the PDF's page count; without that the chapters have names and no pages.
func (l libraryLink) chapterMap(work Work) Map {
	m := Map{Track: true, FromLibrary: true, Parts: libraryParts(l.story.Chapters[:l.chapters])}
	p := l.step
	if !l.hasStep || p.Estimate || p.Pages != work.Pages || p.Chapters != l.chapters ||
		len(p.Starts) != l.chapters || work.FirstTextPage > 1 {
		return m
	}
	for i, start := range p.Starts {
		if (i == 0 && start != 1) || (i > 0 && start <= p.Starts[i-1]) || start > p.Pages {
			return m
		}
	}
	for i, start := range p.Starts {
		m.Parts[i].Start = start
	}
	return m
}

var (
	numberedTitle = regexp.MustCompile(`(?i)^chapter\s+(\d{1,3})(?:\s*[:\-–—]\s*|\.\s+|\s*$)(.*)$`)
	namedTitle    = regexp.MustCompile(`(?i)^(prologue|epilogue|interlude)(?:\s*[:\-–—]\s*|\.\s+|\s*$)(.*)$`)
)

// libraryParts reads what each chapter is from its title: "Chapter 3: A Door"
// is chapter 3 with the title "A Door", "Prologue" a prologue. Any other title
// is the next numbered chapter, with the whole of it as its title.
func libraryParts(list []LibraryChapter) []Part {
	out := make([]Part, len(list))
	last := 0
	for i, c := range list {
		title := strings.TrimSpace(c.Title)
		if m := numberedTitle.FindStringSubmatch(title); m != nil {
			if n, _ := strconv.Atoi(m[1]); n > 0 {
				last = n
				out[i] = Part{Kind: "chapter", Number: n, Title: strings.TrimSpace(m[2])}
				continue
			}
		}
		if m := namedTitle.FindStringSubmatch(title); m != nil {
			out[i] = Part{Kind: strings.ToLower(m[1]), Title: strings.TrimSpace(m[2])}
			continue
		}
		last++
		out[i] = Part{Kind: "chapter", Number: last, Title: title}
	}
	return out
}

// --- On the story's page --------------------------------------------------------

// The marks on a translation nobody made by hand; a person's has none.
var translationMarks = map[string]string{
	"machine": "Machine translation",
	"edited":  "Edited machine translation",
}

// driveID is what a Google Drive file's ID may look like: an address is made
// from it, so nothing else goes in one.
var driveID = regexp.MustCompile(`^[A-Za-z0-9_-]{10,200}$`)

func openLink(p LibraryPDF) *string {
	if !driveID.MatchString(p.DriveID) {
		return nil
	}
	return some("https://drive.google.com/file/d/" + p.DriveID + "/view")
}

// pageLibrary is what the library adds to a story's page; nil when nothing.
func (w *World) pageLibrary(work string) *api.PageLibrary {
	link, ok := w.library[work]
	if !ok {
		return nil
	}
	out := &api.PageLibrary{Notes: w.libraryNotes(work, link), Translation: some(translationMarks[link.story.Translation])}
	if link.hasStep {
		out.Open = openLink(link.step)
	}
	if out.Open == nil && out.Translation == nil && len(out.Notes) == 0 {
		return nil
	}
	return out
}

// libraryNotes is the translator's notes and credits of what is unlocked, by
// chapter. A note that names someone or somewhere he hasn't met is left out:
// the translator knew the whole series.
func (w *World) libraryNotes(work string, link libraryLink) []api.PageLibraryNotes {
	out := []api.PageLibraryNotes{}
	if !link.done && !w.gate.Titles(work) {
		return out // a short story he hasn't come to: its notes could tell of it
	}
	var names []string
	parts := libraryParts(link.story.Chapters[:link.chapters])
	if len(parts) > 0 {
		plain := make([]chapters.Part, len(parts))
		for i, p := range parts {
			plain[i] = chapters.Part{Kind: chapterKinds[p.Kind], Number: p.Number}
		}
		for _, p := range chapters.Build(journey.Work{}, plain).Parts {
			names = append(names, p.Name)
		}
	}
	unmet := w.unmetNames()
	at := map[int]int{}
	for _, t := range link.story.Texts {
		if link.story.chaptered() && t.Chapter > link.chapters {
			continue
		}
		if namesAny(t.Text, unmet) {
			continue
		}
		i, seen := at[t.Chapter]
		if !seen {
			i = len(out)
			at[t.Chapter] = i
			group := api.PageLibraryNotes{Notes: []string{}, Credits: []string{}}
			if t.Chapter <= len(names) {
				group.Name = some(names[t.Chapter-1])
				if w.gate.Titles(work) {
					group.Title = some(parts[t.Chapter-1].Title)
				}
			}
			out = append(out, group)
		}
		if t.Credit {
			out[i].Credits = append(out[i].Credits, t.Text)
		} else {
			out[i].Notes = append(out[i].Notes, t.Text)
		}
	}
	order := make([]int, 0, len(at))
	for chapter := range at {
		order = append(order, chapter)
	}
	slices.Sort(order)
	sorted := make([]api.PageLibraryNotes, len(order))
	for i, chapter := range order {
		sorted[i] = out[at[chapter]]
	}
	return sorted
}

// plainWords is a text as names are looked for in it: lower case, single
// spaces for everything but letters and digits, a space at each end.
func plainWords(s string) string {
	fields := strings.FieldsFunc(strings.ToLower(s), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
	return " " + strings.Join(fields, " ") + " "
}

// unmetNames is every name and alias that isn't listed, as plainWords.
func (w *World) unmetNames() []string {
	var out []string
	for _, e := range w.d.Entities {
		if w.gate.Listed(e.ID) {
			continue
		}
		for _, name := range append([]string{e.Name}, e.Aliases...) {
			if p := plainWords(name); len(p) > 4 {
				out = append(out, p)
			}
		}
	}
	return out
}

func namesAny(text string, names []string) bool {
	plain := plainWords(text)
	return slices.ContainsFunc(names, func(n string) bool { return strings.Contains(plain, n) })
}

// --- Suggestions while a name is typed ------------------------------------------

// The most rows shown under the name, and the fewest letters worth searching.
const (
	maxSuggestions  = 5
	minSearchLetter = 2
)

// suggestable is the library stories Add entry may offer: they may show and
// aren't his already, by link or by name.
func (w *World) suggestable() []*LibraryStory {
	if len(w.d.Library) == 0 {
		return nil
	}
	taken, names := map[int]bool{}, map[string]bool{}
	for _, n := range w.libraryOf {
		taken[n] = true
	}
	for _, s := range w.d.Stories {
		names[looseName(w.d.Works[s.Work].Title)] = true
	}
	var out []*LibraryStory
	for i := range w.d.Library {
		l := &w.d.Library[i]
		if l.shows(w.arcsDone) && !taken[l.Number] && !names[looseName(l.Title)] {
			out = append(out, l)
		}
	}
	return out
}

// LibrarySuggestions is up to five library stories whose title has every typed
// word, or a word that begins with it. Only what may show is searched, so a
// hidden title answers like one that doesn't exist, in the same time.
func (w *World) LibrarySuggestions(typed string) api.LibrarySuggestions {
	out := api.LibrarySuggestions{Suggestions: []api.LibrarySuggestion{}}
	words := strings.Fields(plainWords(apostrophes.Replace(typed)))
	if len([]rune(strings.Join(words, ""))) < minSearchLetter {
		return out
	}
	type match struct {
		story  *LibraryStory
		begins bool
	}
	var found []match
	for _, l := range w.suggestable() {
		plain := plainWords(apostrophes.Replace(l.Title))
		if !slices.ContainsFunc(words, func(word string) bool { return !strings.Contains(plain, " "+word) }) {
			begins := strings.HasPrefix(" "+looseName(l.Title), " "+looseName(typed))
			found = append(found, match{l, begins})
		}
	}
	sort.SliceStable(found, func(i, j int) bool {
		a, b := found[i], found[j]
		if a.begins != b.begins {
			return a.begins
		}
		x, y := looseName(a.story.Title), looseName(b.story.Title)
		if x != y {
			return x < y
		}
		return a.story.Number < b.story.Number
	})
	for _, m := range found[:min(len(found), maxSuggestions)] {
		out.Suggestions = append(out.Suggestions, w.librarySuggestion(m.story))
	}
	return out
}

func (w *World) librarySuggestion(l *LibraryStory) api.LibrarySuggestion {
	s := api.LibrarySuggestion{
		Id: l.ID, Title: l.Title, Arc: strconv.Itoa(l.Arc), Translation: some(translationMarks[l.Translation]),
	}
	line := []string{reveal.ArcLabel(l.Arc)}
	if p, ok := l.step(w.arcsDone); ok {
		s.Pages, s.About = strconv.Itoa(p.Pages), p.Estimate
		pages := pagesText(p.Pages)
		if p.Estimate {
			pages = "about " + pages
		}
		line = append(line, pages)
	}
	s.Line = strings.Join(line, " · ")
	return s
}

// pickedFromLibrary is what a save from Add entry keeps of the library story
// the form was filled from: its number, and whether the pages are the
// library's. An ID that isn't on offer is as good as none, whatever the reason.
func (w *World) pickedFromLibrary(id *string, pages int) (number int, libraryPages bool) {
	if deref(id) == "" {
		return 0, false
	}
	for _, l := range w.suggestable() {
		if l.ID == *id {
			p, ok := l.step(w.arcsDone)
			return l.Number, ok && pages == p.Pages
		}
	}
	return 0, false
}

// LibraryCounts is what the importer reports: how many of his stories are
// library stories, by name and picked, and how many library stories may show.
func (w *World) LibraryCounts() (byName, picked, showing int) {
	for _, s := range w.d.Stories {
		switch {
		case w.libraryOf[s.Work] == 0:
		case s.Library > 0:
			picked++
		default:
			byName++
		}
	}
	for i := range w.d.Library {
		if w.d.Library[i].shows(w.arcsDone) {
			showing++
		}
	}
	return byName, picked, showing
}

// --- For the spoiler guard and the leak check -------------------------------------

// libraryNames sorts the library's titles and chapter titles into what may
// show and what is hidden, and lists the hidden notes, credits and Drive IDs
// for the leak check. A chapter unlocked in a story he hasn't added is in no
// answer and is no secret either, so it is in neither list.
func (w *World) libraryNames(put func(shown bool, text, class string)) (hidden []GuardName) {
	workOf := map[int]string{}
	for work, n := range w.libraryOf {
		workOf[n] = work
	}
	open := map[string]bool{}
	type secret struct{ text, class string }
	var secrets []secret
	keep := func(shown bool, text, class string) {
		if shown {
			open[text] = true
		} else if text != "" {
			secrets = append(secrets, secret{text, class})
		}
	}
	for i := range w.d.Library {
		l := &w.d.Library[i]
		shows := l.shows(w.arcsDone)
		put(shows, l.Title, "library")
		n := l.unlocked(w.arcsDone)
		work, his := workOf[l.Number]
		for i, p := range libraryParts(l.Chapters) {
			switch {
			case i >= n:
				put(false, p.Title, "library chapter")
			case his:
				put(w.gate.Titles(work), p.Title, "library chapter")
			}
		}
		for _, t := range l.Texts {
			class := "library note"
			if t.Credit {
				class = "library credit"
			}
			keep(shows && (!l.chaptered() || t.Chapter <= n), t.Text, class)
		}
		for _, p := range l.PDFs {
			keep(w.arcsDone(p.Arc) || his && !l.chaptered(), p.DriveID, "library file")
		}
	}
	for _, s := range secrets {
		if !open[s.text] {
			hidden = append(hidden, GuardName{Text: s.text, Class: s.class})
		}
	}
	return hidden
}

// libraryAnswers is every different answer the suggestions can give to the
// words of any title in the library, hidden ones too: the leak check's search.
func (w *World) libraryAnswers() []api.LibrarySuggestions {
	var out []api.LibrarySuggestions
	seen := map[string]bool{}
	for _, l := range w.d.Library {
		for _, typed := range append(strings.Fields(l.Title), l.Title) {
			a := w.LibrarySuggestions(typed)
			key := ""
			for _, s := range a.Suggestions {
				key += s.Id + " "
			}
			if !seen[key] {
				seen[key] = true
				out = append(out, a)
			}
		}
	}
	return out
}
