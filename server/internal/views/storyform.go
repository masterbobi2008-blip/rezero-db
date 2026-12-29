package views

import (
	"slices"
	"sort"
	"strconv"
	"strings"
	"unicode"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
)

// Add entry and Edit story (phase 36, docs/design/add-edit-entry-picks.md and
// 03, "Story form rules"). Everything here is pure: what the form opens with,
// the lists it offers, what would stop a save, the field-by-field comparison
// of a refused save, and what a save writes.
//
// People, places and camps that aren't listed (not met, or hidden) are in no
// answer: the form opens without them, a save leaves their links alone, and no
// count, warning or comparison includes them. A typed name that is one of
// theirs is reused and becomes met, and the answer is the same as for a new
// name.

// The most pages a story can be given.
const maxStoryPages = 100_000

var formStatuses = []api.StoryFormStatusChoice{
	{Id: "upcoming", Label: "Upcoming"}, {Id: "reading", Label: "Reading"}, {Id: "completed", Label: "Completed"},
	{Id: "bypassed", Label: "Bypassed"}, {Id: "dropped", Label: "Dropped"},
}

// formFields are the form's fields in page order, with the word a refused save
// shows for each.
var formFields = []struct {
	id    api.StoryFormField
	label string
}{
	{"name", "Name"}, {"arc", "Arc"}, {"status", "Status"}, {"placement", "Placement"}, {"pages", "Pages"},
	{"source", "Source"}, {"book", "Book"}, {"period", "When it happens"}, {"camp", "Camp"},
	{"focusNote", "Focus note"}, {"people", "People"}, {"places", "Places"}, {"rating", "Rating"}, {"noteUnscored", "Note while it has no score"},
	{"noteRated", "Note about the rating"}, {"drafts", "Drafts"}, {"notes", "Notes"},
}

// --- What the form offers ---------------------------------------------------

// FormChoices is every list the form offers.
func (w *World) FormChoices() api.StoryFormChoices {
	c := api.StoryFormChoices{
		Arcs: []api.StoryFormChoice{}, Statuses: formStatuses, Placements: []api.StoryFormChoice{},
		Periods: []api.StoryFormChoice{}, Sources: []api.StoryFormChoice{}, Books: []api.StoryFormChoice{},
		People: w.nameChoices(reveal.Character), Places: w.nameChoices(reveal.Location),
		Camps: w.nameChoices(reveal.Camp),
	}
	if w.current != nil {
		rating := ratingChoice(w.current, w.current.Code)
		c.Rating = &rating
	}
	drafts := []api.StoryFormRubric{}
	for _, r := range w.draftRubrics() {
		drafts = append(drafts, ratingChoice(r, r.Code+" · Draft"))
	}
	c.Drafts = &drafts
	for _, a := range w.d.Arcs {
		c.Arcs = append(c.Arcs, api.StoryFormChoice{Id: strconv.Itoa(a.Number), Label: w.arc(a.Number).Label})
	}
	for _, v := range w.d.Volumes {
		c.Placements = append(c.Placements, api.StoryFormChoice{Id: strconv.Itoa(v.Number), Label: afterVolume(v.Number)})
	}
	periods := make([]string, 0, len(w.d.Periods))
	for id := range w.d.Periods {
		periods = append(periods, id)
	}
	sort.Slice(periods, func(i, j int) bool {
		return w.d.Periods[periods[i]].SortKey.LessThan(w.d.Periods[periods[j]].SortKey)
	})
	for _, id := range periods {
		c.Periods = append(c.Periods, api.StoryFormChoice{Id: id, Label: *w.period(id)})
	}
	for _, id := range w.d.SourceOrder {
		c.Sources = append(c.Sources, api.StoryFormChoice{Id: id, Label: w.d.SourceTypes[id]})
	}
	for _, b := range w.offeredBooks() {
		c.Books = append(c.Books, api.StoryFormChoice{Id: b.ID, Label: b.Name})
	}
	sortChoices(c.Books)
	return c
}

// offeredBooks is the books whose names may be shown: the ones a story he
// keeps comes from, so nothing his pages don't show already. Another book's
// name can say what he hasn't read, a main volume's too, so it is never
// offered; typing its name still finds it, as for a person he hasn't met.
func (w *World) offeredBooks() map[string]Book {
	out := map[string]Book{}
	for _, s := range w.d.Stories {
		id := w.d.Works[s.Work].Book
		if b, ok := w.d.Books[id]; ok {
			out[id] = b
		}
	}
	return out
}

func afterVolume(n int) string { return "after Volume " + strconv.Itoa(n) }

func sortChoices(list []api.StoryFormChoice) {
	sort.Slice(list, func(i, j int) bool {
		a, b := strings.ToLower(list[i].Label), strings.ToLower(list[j].Label)
		if a != b {
			return a < b
		}
		return list[i].Id < list[j].Id
	})
}

// nameChoices is the listed entities of a kind, with a person's aliases.
func (w *World) nameChoices(kind reveal.EntityKind) []api.StoryFormChoice {
	out := []api.StoryFormChoice{}
	for _, e := range w.gate.ListedEntities(kind) {
		c := api.StoryFormChoice{Id: e.ID, Label: e.Name}
		if aliases := w.gate.Aliases(e.ID); kind == reveal.Character && len(aliases) > 0 {
			also := slices.Clone(aliases)
			c.Also = &also
		}
		out = append(out, c)
	}
	sortChoices(out)
	return out
}

// --- What the form opens with -----------------------------------------------

func (w *World) storyOf(work string) (Story, bool) {
	s, ok := w.storyByWork[work]
	return s, ok
}

// StoryForm is a story in the form's own shape, and whether it is still to
// confirm. ok is false when there is no such story.
func (w *World) StoryForm(work string) (values api.StoryFormValues, toConfirm, ok bool) {
	s, ok := w.storyOf(work)
	if !ok {
		return api.StoryFormValues{}, false, false
	}
	facts := w.d.Works[work]
	arc := strconv.Itoa(s.BannerArc)
	v := api.StoryFormValues{
		Name: facts.Title, Arc: &arc, Status: api.StoryStatus(s.Status),
		Source: some(s.SourceType), Period: some(s.Period),
		FocusNote: s.FocusNote, Notes: facts.Notes,
		People: []api.StoryFormPerson{}, Places: []api.StoryFormRef{},
	}
	if s.Placement > 0 {
		p := strconv.Itoa(s.Placement)
		v.Placement = &p
	}
	if facts.Pages > 0 {
		v.Pages = strconv.Itoa(facts.Pages)
	}
	if b, ok := w.d.Books[facts.Book]; ok {
		id := b.ID
		v.Book = &api.StoryFormRef{Id: &id, Name: b.Name}
	}
	if camp := w.entity(s.Camp); camp != nil {
		id := camp.Id
		v.Camp = &api.StoryFormRef{Id: &id, Name: camp.Name}
	}
	for _, l := range w.d.Links[work] {
		e := w.entity(l.Entity)
		if e == nil {
			continue
		}
		id := e.Id
		if l.Kind == "location" {
			v.Places = append(v.Places, api.StoryFormRef{Id: &id, Name: e.Name})
			continue
		}
		v.People = append(v.People, api.StoryFormPerson{Id: &id, Name: e.Name, Role: api.StoryFormPersonRole(l.Role)})
	}
	w.formRating(work, &v)
	return v, !s.Confirmed, true
}

// --- Comparing two forms ----------------------------------------------------

func lower(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func refName(r *api.StoryFormRef) string {
	if r == nil {
		return ""
	}
	return r.Name
}

func sortedKey(words []string) string {
	sort.Strings(words)
	return strings.Join(words, "\x00")
}

// fieldKey is a field's value as two forms are compared (the page compares the
// same way): the order of people and places doesn't count.
func fieldKey(v api.StoryFormValues, field api.StoryFormField) string {
	switch field {
	case "name":
		return strings.TrimSpace(v.Name)
	case "arc":
		return deref(v.Arc)
	case "status":
		return string(v.Status)
	case "placement":
		return deref(v.Placement)
	case "pages":
		return strings.TrimSpace(v.Pages)
	case "source":
		return deref(v.Source)
	case "period":
		return deref(v.Period)
	case "book":
		return refName(v.Book)
	case "camp":
		return refName(v.Camp)
	case "focusNote":
		return strings.TrimSpace(v.FocusNote)
	case "people":
		out := make([]string, len(v.People))
		for i, p := range v.People {
			out[i] = string(p.Role) + ":" + lower(p.Name)
		}
		return sortedKey(out)
	case "places":
		out := make([]string, len(v.Places))
		for i, p := range v.Places {
			out[i] = lower(p.Name)
		}
		return sortedKey(out)
	case "rating":
		return ratingKey(v)
	case "noteUnscored":
		return strings.TrimSpace(deref(v.NoteUnscored))
	case "noteRated":
		return strings.TrimSpace(deref(v.NoteRated))
	case "drafts":
		return draftsKey(v)
	default:
		return strings.TrimSpace(v.Notes)
	}
}

// ChangedFields are the fields whose value differs between two forms.
func ChangedFields(start, now api.StoryFormValues) map[api.StoryFormField]bool {
	out := map[api.StoryFormField]bool{}
	for _, f := range formFields {
		if fieldKey(start, f.id) != fieldKey(now, f.id) {
			out[f.id] = true
		}
	}
	return out
}

func choiceLabel(list []api.StoryFormChoice, id *string) string {
	for _, c := range list {
		if c.Id == deref(id) {
			return c.Label
		}
	}
	return ""
}

func (w *World) fieldWords(v api.StoryFormValues, field api.StoryFormField, c api.StoryFormChoices) string {
	switch field {
	case "rating":
		return w.ratingWords(v)
	case "drafts":
		return w.draftWords(v)
	case "noteUnscored":
		return deref(v.NoteUnscored)
	case "noteRated":
		return deref(v.NoteRated)
	case "arc":
		return choiceLabel(c.Arcs, v.Arc)
	case "placement":
		return choiceLabel(c.Placements, v.Placement)
	case "source":
		return choiceLabel(c.Sources, v.Source)
	case "period":
		return choiceLabel(c.Periods, v.Period)
	case "status":
		for _, s := range c.Statuses {
			if s.Id == v.Status {
				return s.Label
			}
		}
		return ""
	case "people":
		var main, supporting []string
		for _, p := range v.People {
			if p.Role == "main" {
				main = append(main, p.Name)
			} else {
				supporting = append(supporting, p.Name)
			}
		}
		var lines []string
		if len(main) > 0 {
			lines = append(lines, "Main: "+strings.Join(main, ", "))
		}
		if len(supporting) > 0 {
			lines = append(lines, "Supporting: "+strings.Join(supporting, ", "))
		}
		return strings.Join(lines, "\n")
	case "places":
		out := make([]string, len(v.Places))
		for i, p := range v.Places {
			out[i] = p.Name
		}
		return strings.Join(out, ", ")
	case "name":
		return v.Name
	case "pages":
		return v.Pages
	case "book":
		return refName(v.Book)
	case "camp":
		return refName(v.Camp)
	case "focusNote":
		return v.FocusNote
	default:
		return v.Notes
	}
}

// FormConflicts compares a refused save field by field (pick 11B): start is
// what the form was opened with, mine what it holds, theirs what is stored.
// nil when nothing was changed elsewhere to something else, so the save may go
// through; otherwise a row for every field that differs. The rating is one row:
// its four values and its date are never mixed from the two sides.
func (w *World) FormConflicts(start, mine, theirs api.StoryFormValues) []api.StoryFormConflictRow {
	// The same new values put in on both devices: the other one's date is not a
	// change to choose between, unless a date was picked here.
	if mine.Rating != nil && !mine.Rating.DatePicked &&
		valuesKey(mine.Rating.Values) != valuesKey(ratingValuesOf(start)) &&
		valuesKey(mine.Rating.Values) == valuesKey(ratingValuesOf(theirs)) {
		rating := *mine.Rating
		rating.RatedOn = nil
		if theirs.Rating != nil {
			rating.RatedOn = theirs.Rating.RatedOn
		}
		mine.Rating = &rating
	}
	elsewhere := false
	for _, f := range formFields {
		t := fieldKey(theirs, f.id)
		if t != fieldKey(start, f.id) && t != fieldKey(mine, f.id) {
			elsewhere = true
		}
	}
	if !elsewhere {
		return nil
	}
	choices := w.FormChoices()
	var rows []api.StoryFormConflictRow
	for _, f := range formFields {
		if fieldKey(mine, f.id) == fieldKey(theirs, f.id) {
			continue
		}
		rows = append(rows, api.StoryFormConflictRow{
			Field: f.id, Label: f.label,
			Yours: w.fieldWords(mine, f.id, choices), Theirs: w.fieldWords(theirs, f.id, choices),
			Changed: fieldKey(mine, f.id) != fieldKey(start, f.id),
		})
	}
	return rows
}

// --- What stops a save ------------------------------------------------------

// looseName is a name as "similar" compares it: capitals, apostrophes,
// punctuation and "a", "an", "the" don't count.
func looseName(s string) string {
	s = strings.Map(func(r rune) rune {
		switch {
		case r == '\'' || r == '’' || r == '‘' || r == 'ʼ':
			return -1
		case unicode.IsLetter(r) || unicode.IsNumber(r):
			return unicode.ToLower(r)
		}
		return ' '
	}, s)
	var words []string
	for _, word := range strings.Fields(s) {
		if word != "a" && word != "an" && word != "the" {
			words = append(words, word)
		}
	}
	return strings.Join(words, " ")
}

// oneLetterApart says whether two names differ by one letter added, dropped or
// changed.
func oneLetterApart(a, b string) bool {
	x, y := []rune(a), []rune(b)
	if len(x) > len(y) {
		x, y = y, x
	}
	if len(y)-len(x) > 1 || len(x) < 4 {
		return false
	}
	i := 0
	for i < len(x) && x[i] == y[i] {
		i++
	}
	if len(x) == len(y) {
		return i < len(x) && slices.Equal(x[i+1:], y[i+1:])
	}
	return slices.Equal(x[i:], y[i+1:])
}

// SimilarNames says whether a typed name is close enough to another to be
// pointed out. The same name (ignoring capitals) is not "similar": it blocks.
func SimilarNames(a, b string) bool {
	if lower(a) == lower(b) {
		return false
	}
	x, y := looseName(a), looseName(b)
	return x != "" && (x == y || oneLetterApart(x, y))
}

const sameNameWords = "You already have a story with this name. Change the name to save."

func (w *World) bookByName(name string) (Book, bool) {
	var found Book
	for _, b := range w.d.Books {
		if lower(b.Name) == lower(name) && (found.ID == "" || b.ID < found.ID) {
			found = b
		}
	}
	return found, found.ID != ""
}

// pagesNumber reads the Pages box: 0 when empty, ok false when it isn't a
// whole number of pages.
func pagesNumber(typed string) (n int, ok bool) {
	typed = strings.TrimSpace(typed)
	if typed == "" {
		return 0, true
	}
	if strings.ContainsFunc(typed, func(r rune) bool { return r < '0' || r > '9' }) {
		return 0, false
	}
	n, err := strconv.Atoi(typed)
	return n, err == nil && n > 0 && n <= maxStoryPages
}

// FormCheck is what the server says about the form as it is: everything that
// stops a save in page order, the same or a similar name, and a quiet warning
// about Pages. id is the story being edited; empty when adding.
func (w *World) FormCheck(id string, v api.StoryFormValues) api.StoryFormCheck {
	out := api.StoryFormCheck{Problems: []api.StoryFormProblem{}}
	problem := func(field api.StoryFormField, message string) {
		out.Problems = append(out.Problems, api.StoryFormProblem{Field: field, Message: message})
	}
	choices := w.FormChoices()

	// Names: only the stories in the app, which are all shown.
	name := strings.TrimSpace(v.Name)
	for _, s := range w.d.Stories {
		if s.Work == id || name == "" {
			continue
		}
		title := w.d.Works[s.Work].Title
		if lower(title) == lower(name) {
			words := sameNameWords
			out.SameName = &words
		} else if out.Similar == nil && SimilarNames(name, title) {
			out.Similar = &struct {
				Id   string `json:"id"`
				Name string `json:"name"`
			}{Id: s.Work, Name: title}
		}
	}
	switch {
	case name == "":
		problem("name", "Enter a name.")
	case out.SameName != nil:
		out.Similar = nil
		problem("name", sameNameWords)
	}
	if !slices.ContainsFunc(formStatuses, func(s api.StoryFormStatusChoice) bool { return s.Id == v.Status }) {
		problem("status", "Pick a status.")
	}
	if slices.ContainsFunc(v.People, func(p api.StoryFormPerson) bool { return p.Role != "main" && p.Role != "supporting" }) {
		problem("people", "A person is Main or Supporting.")
	}
	if deref(v.Arc) == "" {
		problem("arc", "Pick an arc.")
	} else if choiceLabel(choices.Arcs, v.Arc) == "" {
		problem("arc", "Pick an arc from the list.")
	}
	if v.Placement != nil && choiceLabel(choices.Placements, v.Placement) == "" {
		problem("placement", "Pick a placement from the list.")
	}
	firstTextPage := 1
	if f := w.d.Works[id].FirstTextPage; id != "" && f > 0 {
		firstTextPage = f
	}
	pages, ok := pagesNumber(v.Pages)
	switch {
	case !ok:
		problem("pages", "Enter a whole number of pages.")
	case pages > 0 && pages < firstTextPage:
		problem("pages", "The text starts on page "+strconv.Itoa(firstTextPage)+". Enter at least that.")
	}
	newBook := false
	if v.Book != nil {
		// A name that isn't offered counts as new, also when a book has it:
		// the answer must not tell the two apart. The save reuses the book.
		b, known := w.bookByName(v.Book.Name)
		_, offered := w.offeredBooks()[b.ID]
		newBook = !known || !offered
	}
	switch {
	case v.Source != nil && choiceLabel(choices.Sources, v.Source) == "":
		problem("source", "Pick a source from the list.")
	case newBook && v.Source == nil:
		problem("source", "Pick a source for the new book.")
	}
	if v.Book != nil && strings.TrimSpace(v.Book.Name) == "" {
		problem("book", "Enter the book’s name.")
	}
	if v.Period != nil && choiceLabel(choices.Periods, v.Period) == "" {
		problem("period", "Pick when it happens from the list.")
	}
	if v.Camp != nil && strings.TrimSpace(v.Camp.Name) == "" {
		problem("camp", "Enter the camp’s name.")
	}
	if slices.ContainsFunc(v.People, func(p api.StoryFormPerson) bool { return strings.TrimSpace(p.Name) == "" }) {
		problem("people", "A person has no name.")
	}
	if slices.ContainsFunc(v.Places, func(p api.StoryFormRef) bool { return strings.TrimSpace(p.Name) == "" }) {
		problem("places", "A place has no name.")
	}
	w.checkRating(id, v, &out)
	if ok && id != "" {
		out.PagesWarning = w.pagesWarning(id, pages)
	}
	return out
}

// pagesWarning is the quiet line under Pages (Bobi's answer 2B, phase 36):
// the logged pages or a chapter start don't fit. It saves all the same.
func (w *World) pagesWarning(work string, pages int) *string {
	logged := 0
	for _, s := range w.d.Sessions {
		if s.Work == work {
			logged = max(logged, s.To)
		}
	}
	start := 0
	for _, p := range w.d.Maps[work].Parts {
		start = max(start, p.Start)
	}
	// Emptied: only worth a word when there was a number to take away.
	if pages == 0 && w.d.Works[work].Pages == 0 {
		return nil
	}
	var words string
	switch {
	case logged > 0 && pages < logged:
		words = "You have logged up to page " + strconv.Itoa(logged) + " of this story."
	case start > 0 && pages < start:
		words = "A chapter of this story starts on page " + strconv.Itoa(start) + "."
	default:
		return nil
	}
	return &words
}

// --- What a save writes -----------------------------------------------------

// PlanName is a person, place or camp as a save links it.
type PlanName struct {
	ID   string // empty: a new one
	Name string // as typed
	Role string // people only
	// Meet: it isn't listed yet, so it is marked met and takes the typed
	// spelling, which makes it look like any new name.
	Meet bool
	// Unmet: he has never met it, so its other names stay behind.
	Unmet bool
}

// PlanBook is the story's book: an existing one by ID, or a new one.
type PlanBook struct {
	ID, NewName, NewSource string
}

// FormPlan is a checked form ready to write.
type FormPlan struct {
	Changed          map[api.StoryFormField]bool
	Name             string
	Arc              int
	Status           string
	Placement, Pages int // 0: none
	Source, Period   string
	Book             *PlanBook
	Camp             *PlanName
	FocusNote, Notes string
	People, Places   []PlanName
	// The side story's note while it has no score, and the ratings to write.
	NoteUnscored string
	Ratings      []PlanRating
	// Library is the library story it is (its number; 0 for none), and
	// LibraryPages whether its pages are the library's (phase 39.2). On an
	// edit, Library is the one it was linked to by name, so a new name keeps
	// the link.
	Library      int
	LibraryPages bool
	// ToConfirm: the new story waits for "Confirm entry", as one from the sheet
	// does (phase 72).
	ToConfirm bool
}

// resolve finds what a typed name stands for: any entity of the kind with that
// name, else a listed person with that alias, else nothing.
func (w *World) resolve(kind string, typed string) PlanName {
	name := strings.TrimSpace(typed)
	for _, e := range w.d.Entities {
		if e.Kind == kind && lower(e.Name) == lower(name) {
			meet := !w.gate.Listed(e.ID)
			return PlanName{ID: e.ID, Name: name, Meet: meet, Unmet: meet && !w.gate.HiddenByHim(e.ID)}
		}
	}
	for _, e := range w.d.Entities {
		if e.Kind != kind {
			continue
		}
		for _, a := range w.gate.Aliases(e.ID) {
			if lower(a) == lower(name) {
				return PlanName{ID: e.ID, Name: e.Name}
			}
		}
	}
	return PlanName{Name: name}
}

// resolveAll resolves a list of names, each once.
func (w *World) resolveAll(kind string, names, roles []string) []PlanName {
	out := []PlanName{}
	seen := map[string]bool{}
	for i, name := range names {
		p := w.resolve(kind, name)
		key := p.ID
		if key == "" {
			key = "new:" + lower(p.Name)
		}
		if seen[key] {
			continue
		}
		seen[key] = true
		if roles != nil {
			p.Role = roles[i]
		}
		out = append(out, p)
	}
	return out
}

// FormPlan turns a form that passed FormCheck into what to write. id is the
// story being edited, empty when adding (then everything given is written);
// changed says which fields to write.
func (w *World) FormPlan(id string, v api.StoryFormValues, changed map[api.StoryFormField]bool) FormPlan {
	arc, _ := strconv.Atoi(deref(v.Arc))
	placement, _ := strconv.Atoi(deref(v.Placement))
	pages, _ := pagesNumber(v.Pages)
	p := FormPlan{
		Changed: changed, Name: strings.TrimSpace(v.Name), Arc: arc, Status: string(v.Status),
		Placement: placement, Pages: pages, Source: deref(v.Source), Period: deref(v.Period),
		FocusNote: v.FocusNote, Notes: v.Notes, NoteUnscored: deref(v.NoteUnscored),
		Ratings: w.planRatings(id, v, changed, id == ""),
	}
	if id == "" {
		p.Library, p.LibraryPages = w.pickedFromLibrary(v.Library, pages)
	} else {
		p.Library = w.libraryOf[id]
	}
	if v.Book != nil {
		if b, ok := w.bookByName(v.Book.Name); ok {
			p.Book = &PlanBook{ID: b.ID}
		} else {
			p.Book = &PlanBook{NewName: strings.TrimSpace(v.Book.Name), NewSource: deref(v.Source)}
		}
	}
	if v.Camp != nil {
		camp := w.resolve("camp", v.Camp.Name)
		p.Camp = &camp
	}
	people, roles := make([]string, len(v.People)), make([]string, len(v.People))
	for i, x := range v.People {
		people[i], roles[i] = x.Name, string(x.Role)
	}
	p.People = w.resolveAll("character", people, roles)
	places := make([]string, len(v.Places))
	for i, x := range v.Places {
		places[i] = x.Name
	}
	p.Places = w.resolveAll("location", places, nil)
	return p
}

// Listed says whether a person, place or camp is shown: a save removes only
// links the form could see.
func (w *World) Listed(entity string) bool { return w.gate.Listed(entity) }
