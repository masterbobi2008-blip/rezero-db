package views

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// Pull from the Google Sheet (phase 72, D9 W1; docs/spec/06-sheet-link.md, "Pull"):
// what stands in Bobi's Sidecontent tab against the app and against what Pull saw
// before. Everything here is pure: the rows and the memory in, the offers out. The
// jobs service hands the cells over as they stand; every rule is here.
//
// Only three things are ever offered: a rating on the Current version that differs,
// a row the app doesn't know, and a row without an App Id whose name is a story's.
// Any other change to a story is made in the app.

// SheetCell is one cell as it stands: empty, a text, or a number.
type SheetCell struct {
	Text   string // a number's exact decimal, or the text
	Number bool
}

// UnmarshalJSON reads null, a text, or {"n":"1.25"}.
func (c *SheetCell) UnmarshalJSON(b []byte) error {
	*c = SheetCell{}
	if len(b) > 0 && b[0] == '{' {
		var n struct{ N string }
		if err := json.Unmarshal(b, &n); err != nil {
			return err
		}
		c.Text, c.Number = n.N, true
		return nil
	}
	var s *string
	if err := json.Unmarshal(b, &s); err != nil {
		return err
	}
	if s != nil {
		c.Text = *s
	}
	return nil
}

func (c SheetCell) empty() bool { return strings.TrimSpace(c.Text) == "" }

// PullMemory is what Pull remembers of the linked sheet.
type PullMemory struct {
	Seen   map[string]string // a story → its rating's parts as last seen there
	Left   map[string]string // a row's name, folded → its fingerprint when it was left
	ToLink map[string]bool   // stories whose App Id the next push writes
}

// PullOffer is one offer with what taking it, or leaving it, writes.
type PullOffer struct {
	api.PullOffer
	Work   string              // the story of a rating or a link
	Values api.StoryFormValues // a new row's story, as the form would send it
	Parts  string              // a rating's parts, as the memory keeps them
	Name   string              // the row's name, folded
	Row    string              // the row's fingerprint
}

// Pull is what a look into the sheet found.
type Pull struct {
	Code    string // why the tab can't be read as it is; empty when it can
	Columns []api.PullColumn
	Offers  []PullOffer
	Refused []api.PullRefusal
	// Same are the ratings that need no offer, a story → its parts there: the
	// memory takes them over with the next Pull.
	Same map[string]string
	// Linked are the stories whose App Id stands in the sheet.
	Linked []string
}

// Sidecontent's columns that aren't found by the rubric's words (06b), with a word
// the heading must hold: a moved column must not be read as another one.
const (
	pullName, pullPeriod, pullPlacement, pullStatus = 0, 8, 9, 11
	pullPages, pullSafeAfter, pullSource            = 12, 13, 17
	pullFocus, pullAppID                            = 18, 23
)

var pullHeadings = map[int]string{
	pullPeriod: "chrono", pullPlacement: "reading", pullStatus: "status", pullPages: "page", pullSource: "source", pullFocus: "focus", pullAppID: "app id",
}

const (
	sheetNoParts      = "sheet.no_parts"
	sheetHeadingMoved = "sheet.header_sidecontent"
)

var (
	pullBanner = regexp.MustCompile(`^arc ([0-9]{1,2})\b`)
	pullID     = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)
	// "Afterr Volume 7" stood in the sheet once (06, "Import").
	pullAfter = regexp.MustCompile(`^after+r* volume ([0-9]{1,2})$`)
	pullNone  = regexp.MustCompile(`^(skip.*|non[- ]?canon.*|[-–—]*)$`)
)

func oneSpaced(s string) string { return strings.Join(strings.Fields(s), " ") }

// folded is a name as it is compared (jobs/, anchors.folded): without capitals,
// any run of spaces as one.
func folded(s string) string { return strings.ToLower(oneSpaced(s)) }

func fingerprint(parts ...string) string {
	sum := sha256.Sum256([]byte(strings.Join(parts, "\x00")))
	return hex.EncodeToString(sum[:8])
}

func cellAt(row []SheetCell, i int) SheetCell {
	if i < len(row) {
		return row[i]
	}
	return SheetCell{}
}

// pullRow is a row of the tab under its arc's banner.
type pullRow struct {
	number    int // as the sheet counts, from 1
	arc       int
	name, id  string
	cells     []SheetCell
	otherName bool // the name stands twice among the rows without an App Id
}

// pullRows cuts the tab into its rows: banners give the arc, rows without a name
// are nothing.
func pullRows(rows [][]SheetCell) []pullRow {
	var out []pullRow
	arc := 0
	names := map[string]int{}
	for i, cells := range rows {
		name := oneSpaced(cellAt(cells, pullName).Text)
		if i == 0 || name == "" {
			continue
		}
		if m := pullBanner.FindStringSubmatch(strings.ToLower(name)); m != nil && !slices.ContainsFunc(cells[1:min(len(cells), 13)], func(c SheetCell) bool { return !c.empty() }) {
			arc, _ = strconv.Atoi(m[1])
			continue
		}
		r := pullRow{number: i + 1, arc: arc, name: name, cells: cells}
		// Gen 1's numbers in this column are no IDs of the app.
		if id := strings.TrimSpace(cellAt(cells, pullAppID).Text); pullID.MatchString(id) {
			r.id = id
		} else {
			names[folded(name)]++
		}
		out = append(out, r)
	}
	for i := range out {
		out[i].otherName = out[i].id == "" && names[folded(out[i].name)] > 1
	}
	return out
}

// pullColumns finds the Current version's parts by their names, left of the
// columns that hold words.
func pullColumns(r *Rubric, heading []SheetCell) ([]int, string) {
	for at, word := range pullHeadings {
		if !strings.Contains(folded(cellAt(heading, at).Text), word) {
			return nil, sheetHeadingMoved
		}
	}
	if r == nil || len(r.Components) == 0 {
		return nil, sheetNoParts
	}
	var out []int
	for _, c := range r.Components {
		found := -1
		for i := 1; i < pullPeriod && found < 0; i++ {
			if folded(cellAt(heading, i).Text) == folded(c.Name) {
				found = i
			}
		}
		if found < 0 {
			return nil, sheetNoParts
		}
		out = append(out, found)
	}
	return out, ""
}

// pulledValues reads a row's rating: the typed values by the part's code, or why
// they can't be taken.
func pulledValues(r *Rubric, cells []SheetCell, columns []int) (typed map[string]string, why string) {
	typed = map[string]string{}
	var missing []string
	for i, c := range r.Components {
		cell := cellAt(cells, columns[i])
		if cell.empty() {
			missing = append(missing, c.Name)
			continue
		}
		d, err := decimal.NewFromString(cell.Text)
		switch {
		case !cell.Number || err != nil:
			return nil, c.Name + " holds words, not a number."
		case d.LessThan(c.Min) || d.GreaterThan(c.Max):
			return nil, c.Name + " goes from " + minus(c.Min.String()) + " to " + minus(c.Max.String()) + "."
		case !rounding.Round(d, valueDecimals).Equal(d):
			return nil, c.Name + " has more than two decimals."
		}
		typed[c.Code] = d.String()
	}
	switch {
	case len(typed) == 0:
		return typed, ""
	case len(missing) == 1:
		return nil, missing[0] + " is empty."
	case len(missing) > 1:
		return nil, andList(missing) + " are empty."
	}
	return typed, ""
}

// pullSide is one side's numbers. The sheet's say what changed against the app's.
func pullSide(r *Rubric, values, was map[string]decimal.Decimal, compare bool) api.PullSide {
	side := api.PullSide{Parts: []api.PullNumber{}}
	for _, c := range r.Components {
		v := values[c.ID]
		n := api.PullNumber{Shown: shownValue(v, valueDecimals)}
		if old, had := was[c.ID]; compare && (!had || !old.Equal(v)) {
			words := c.Name + " " + n.Shown + ", was empty"
			if had {
				words = c.Name + " " + n.Shown + ", was " + shownValue(old, valueDecimals)
			}
			n.Changed = &words
		}
		side.Parts = append(side.Parts, n)
	}
	if res, done := rate(r, values); done {
		s := score(res.Score, r.Decimals)
		side.Score = &s
	}
	return side
}

func onlyWords(words string) api.PullSide {
	return api.PullSide{Words: &words, Parts: []api.PullNumber{}}
}

const noRatingWords = "No rating yet"

// Pull compares the tab with the app. fits says whether a new story's texts keep
// to the form's limits.
func (w *World) Pull(rows [][]SheetCell, m PullMemory, fits func(api.StoryFormValues) bool) Pull {
	out := Pull{Same: map[string]string{}, Refused: []api.PullRefusal{}}
	var heading []SheetCell
	if len(rows) > 0 {
		heading = rows[0]
	}
	columns, code := pullColumns(w.current, heading)
	if code != "" {
		out.Code = code
		return out
	}
	for _, c := range w.current.Components {
		out.Columns = append(out.Columns, api.PullColumn{Name: c.Name, Short: shortColumn(c.Name)})
	}
	byName := map[string]string{}
	for _, s := range w.d.Stories {
		byName[folded(w.d.Works[s.Work].Title)] = s.Work
	}
	list := pullRows(rows)
	ids := map[string]int{}
	for _, r := range list {
		ids[r.id]++
	}
	for _, r := range list {
		refuse := func(why string) {
			out.Refused = append(out.Refused, api.PullRefusal{Row: r.number, Name: r.name, Why: why})
		}
		work, known := byName[folded(r.name)]
		if r.id != "" {
			work, known = r.id, false
			if _, ok := w.storyOf(r.id); ok {
				known = true
			}
			switch {
			case ids[r.id] > 1:
				refuse("Its App Id stands twice in the sheet.")
				continue
			case !known:
				refuse("Its App Id isn’t one of your stories.")
				continue
			}
			out.Linked = append(out.Linked, work)
		}
		switch {
		case r.otherName:
			refuse("This name stands twice in the sheet.")
			continue
		case r.id == "" && known && ids[work] > 0:
			refuse("This story has another row, with its App Id.")
			continue
		case r.id == "" && known && !m.ToLink[work]:
			o := w.pullLink(r, work)
			if m.Left[o.Name] != o.Row {
				out.Offers = append(out.Offers, o)
			}
			continue
		}
		typed, why := pulledValues(w.current, r.cells, columns)
		if why != "" {
			refuse(why)
			continue
		}
		if known {
			w.pullRating(&out, work, typed, m)
			continue
		}
		o, why := w.pullNew(r, typed, fits)
		switch {
		case m.Left[o.Name] != "" && m.Left[o.Name] == o.Row: // left before, and unchanged
		case why != "":
			refuse(why)
		default:
			out.Offers = append(out.Offers, o)
		}
	}
	// As drawn: the changed ratings, the first ones, then what isn't in the app.
	order := func(o PullOffer) int {
		switch {
		case o.Kind == api.PullOfferKindRating && o.Note == nil:
			return 0
		case o.Kind == api.PullOfferKindRating:
			return 1
		case o.Kind == api.PullOfferKindByName:
			return 2
		}
		return 3
	}
	slices.SortStableFunc(out.Offers, func(a, b PullOffer) int { return cmp.Compare(order(a), order(b)) })
	return out
}

// shortColumn is a part's name on the phone: "Char." for a long one, as drawn.
func shortColumn(name string) string {
	if letters := []rune(name); len(letters) > 6 {
		return string(letters[:4]) + "."
	}
	return name
}

// pullRating offers a story's rating when it differs from the app's and from what
// was seen before. One cleared in the sheet never takes the app's away.
func (w *World) pullRating(out *Pull, work string, typed map[string]string, m PullMemory) {
	key := valuesKey(typed)
	stored := w.storedRating(work, w.current)
	app := valuesKey(formValuesOf(w.current, stored))
	seen, remembered := m.Seen[work]
	if key == "" || key == app {
		if remembered || key != "" {
			out.Same[work] = key
		}
		return
	}
	if remembered && seen == key {
		return
	}
	o := PullOffer{Work: work, Parts: key}
	o.Kind, o.PullOffer.Name = api.PullOfferKindRating, w.d.Works[work].Title
	o.App = pullSide(w.current, stored.Values, nil, false)
	if app == "" {
		o.Note, o.App = some("Rated for the first time"), onlyWords(noRatingWords)
	}
	o.Sheet = pullSide(w.current, parsed(w.current, typed), stored.Values, true)
	o.Stamp = fingerprint("rating", work, w.current.ID, key, app)
	out.Offers = append(out.Offers, o)
}

// pullLink offers to write a story's App Id beside its name. Its rating can be
// pulled after that.
func (w *World) pullLink(r pullRow, work string) PullOffer {
	o := PullOffer{Work: work, Name: folded(r.name), Row: fingerprint("link", work)}
	o.Kind, o.PullOffer.Name, o.Note = api.PullOfferKindByName, w.d.Works[work].Title, some("Not linked yet")
	o.App, o.Sheet = onlyWords("In the app"), onlyWords("No App Id yet")
	o.Stamp = fingerprint("link", work, o.Name)
	return o
}

// pullNew turns a row the app doesn't know into a story to confirm, with the
// import's cleaning rules (06, "Import"). What the app has no place for is kept
// in the story's notes.
func (w *World) pullNew(r pullRow, typed map[string]string, fits func(api.StoryFormValues) bool) (o PullOffer, why string) {
	o.Name = folded(r.name)
	said := []string{"new", strconv.Itoa(r.arc), valuesKey(typed)}
	for _, i := range []int{pullPeriod, pullPlacement, pullStatus, pullPages, pullSafeAfter, pullSource, pullFocus} {
		said = append(said, strings.TrimSpace(cellAt(r.cells, i).Text))
	}
	o.Row = fingerprint(said...)
	o.Stamp = fingerprint("new", o.Name, o.Row, w.current.ID)
	o.Kind, o.PullOffer.Name, o.Note = api.PullOfferKindNew, r.name, some("New row")
	o.App, o.Sheet = onlyWords("Not in the app"), onlyWords(noRatingWords)
	if len(typed) > 0 {
		o.Sheet = pullSide(w.current, parsed(w.current, typed), nil, true)
	}
	choices := w.FormChoices()
	if r.arc == 0 {
		return o, "There is no arc above it."
	}
	arc := strconv.Itoa(r.arc)
	if choiceLabel(choices.Arcs, &arc) == "" {
		return o, "The app has no Arc " + arc + "."
	}

	v := w.BlankForm()
	v.Name, v.Arc, v.FocusNote = r.name, &arc, strings.TrimSpace(cellAt(r.cells, pullFocus).Text)
	v.People, v.Places = []api.StoryFormPerson{}, []api.StoryFormRef{}
	for code, value := range typed {
		v.Rating.Values[code] = value
	}
	var kept []string
	keep := func(what string, i int) { // what stands there and can't be a field
		kept = append(kept, what+" in the sheet: "+strings.TrimSpace(cellAt(r.cells, i).Text))
	}
	status := folded(cellAt(r.cells, pullStatus).Text)
	v.Status = "upcoming"
	switch {
	case status == "" || pullNone.MatchString(status):
		if len(typed) == 0 {
			v.NoteUnscored = some("Waiting for the full text")
		}
	case status == "read": // the word Clean Data shows
		v.Status = "completed"
	default:
		i := slices.IndexFunc(formStatuses, func(s api.StoryFormStatusChoice) bool { return folded(s.Label) == status })
		if i < 0 {
			keep("Status", pullStatus)
			break
		}
		v.Status = formStatuses[i].Id
	}
	placement := folded(cellAt(r.cells, pullPlacement).Text)
	if m := pullAfter.FindStringSubmatch(placement); m != nil && choiceLabel(choices.Placements, &m[1]) != "" {
		v.Placement = &m[1]
	} else if !pullNone.MatchString(placement) {
		keep("Reading placement", pullPlacement)
	}
	picked := func(list []api.StoryFormChoice, what string, i int) *string {
		words := folded(cellAt(r.cells, i).Text)
		for _, c := range list {
			if words != "" && folded(c.Label) == words { // a hidden period has no name here
				return &c.Id
			}
		}
		if !pullNone.MatchString(words) {
			keep(what, i)
		}
		return nil
	}
	v.Period = picked(choices.Periods, "Chronological placement", pullPeriod)
	v.Source = picked(choices.Sources, "Source", pullSource)
	pages := strings.TrimSpace(cellAt(r.cells, pullPages).Text)
	if _, ok := pagesNumber(pages); ok {
		v.Pages = pages
	} else if !pullNone.MatchString(pages) {
		keep("Pages", pullPages)
	}
	if !pullNone.MatchString(folded(cellAt(r.cells, pullSafeAfter).Text)) {
		keep("Safe after", pullSafeAfter)
	}
	v.Notes = strings.Join(kept, "\n")
	// Fill from Focus (03): the names he has met, a person as Supporting.
	for _, p := range w.FocusPieces(v.FocusNote) {
		if p.Kind == nil {
			continue
		}
		switch *p.Kind {
		case "person":
			v.People = append(v.People, api.StoryFormPerson{Id: p.Id, Name: *p.Name, Role: "supporting"})
		case "place":
			v.Places = append(v.Places, api.StoryFormRef{Id: p.Id, Name: *p.Name})
		case "camp":
			if v.Camp == nil {
				v.Camp = &api.StoryFormRef{Id: p.Id, Name: *p.Name}
			}
		}
	}
	if !fits(v) {
		return o, "A text in it is too long for the app."
	}
	if check := w.FormCheck("", v); len(check.Problems) > 0 {
		return o, check.Problems[0].Message
	}
	o.Values = v
	return o, ""
}

// RatingPlan is a pulled rating as the form's save writes it: the sheet's parts,
// dated today, its note kept.
func (w *World) RatingPlan(o PullOffer) FormPlan {
	v, _, _ := w.StoryForm(o.Work)
	v.Rating = &api.StoryFormRating{Values: api.StoryFormRatingValues{}}
	for _, part := range strings.Split(o.Parts, ";") {
		code, value, _ := strings.Cut(part, "=")
		v.Rating.Values[code] = value
	}
	return w.FormPlan(o.Work, v, map[api.StoryFormField]bool{"rating": true})
}

// PullCounts are how many of each kind.
type PullCounts struct{ Ratings, New, Links int }

// Count counts some offers.
func (c *PullCounts) Count(o PullOffer) {
	switch o.Kind {
	case api.PullOfferKindRating:
		c.Ratings++
	case api.PullOfferKindNew:
		c.New++
	default:
		c.Links++
	}
}

// All is how many there are.
func (c PullCounts) All() int { return c.Ratings + c.New + c.Links }

func (c PullCounts) words(rating string) string {
	var out []string
	for _, x := range []struct {
		n           int
		one, plural string
	}{{c.Ratings, rating, rating + "s"}, {c.New, "new row", "new rows"}, {c.Links, "row to link", "rows to link"}} {
		if x.n == 1 {
			out = append(out, "1 "+x.one)
		} else if x.n > 1 {
			out = append(out, strconv.Itoa(x.n)+" "+x.plural)
		}
	}
	return strings.Join(out, ", ")
}

// Report is a Pull as the log and the runs keep it: counts only (settled 17).
func (c PullCounts) Report(left, again, refused int) string {
	words := cmp.Or(c.words("rating"), "Nothing") + " taken"
	return words + "; " + strconv.Itoa(left) + " left, " + strconv.Itoa(again) + " changed meanwhile, " + strconv.Itoa(refused) + " not pulled"
}

// TakenWords is the snackbar's sentence.
func TakenWords(taken, again int) string {
	changes := strconv.Itoa(taken) + " " + plural(taken, "change")
	switch {
	case again == 0:
		return changes + " taken from your sheet"
	case taken == 0:
		return "Your sheet changed meanwhile. Look at it again."
	}
	return changes + " taken. " + strconv.Itoa(again) + " changed meanwhile, look again."
}

// View is the page: the offers, or the words instead of them.
func (p Pull) View(lastPull, now time.Time) api.PullView {
	out := api.PullView{State: api.PullViewStateUnchanged, Parts: p.Columns, Offers: []api.PullOffer{}, NotPulled: p.Refused}
	if len(p.Offers) > 0 {
		out.State = api.PullViewStateOffers
		var c PullCounts
		for _, o := range p.Offers {
			c.Count(o)
			out.Offers = append(out.Offers, o.PullOffer)
		}
		out.Summary = some(c.words("changed rating"))
		return out
	}
	out.Title = some("Nothing new in your sheet")
	text := "Your ratings there are the same as in the app."
	switch {
	case lastPull.IsZero() && len(p.Refused) > 0:
		text = "Some rows can’t be pulled. The reasons are below."
	case !lastPull.IsZero():
		when := clockWords(lastPull, now)
		if day, clock, dated := strings.Cut(when, ", "); dated {
			when = "on " + day + ", at " + clock
		}
		text = "Your last pull was " + when + ". Nothing changed since then."
	}
	out.Text = &text
	return out
}

func pullWords(state api.PullViewState, title, text string) api.PullView {
	return api.PullView{
		State: state, Title: &title, Text: &text,
		Parts: []api.PullColumn{}, Offers: []api.PullOffer{}, NotPulled: []api.PullRefusal{},
	}
}

// PullUnlinked is the page without a sheet.
func PullUnlinked() api.PullView {
	return pullWords(api.PullViewStateUnlinked, "No sheet linked yet", "Link your sheet first, then the app can read it.")
}

// PullFailed is the page when the sheet couldn't be read.
func PullFailed(code, errorID string, now time.Time) api.PullView {
	v := pullWords(api.PullViewStateFailed, "Your sheet couldn’t be read", PullWhy(code, now))
	v.ErrorId = some(errorID)
	return v
}

// PullWhy says why the sheet couldn't be read, by its code.
func PullWhy(code string, now time.Time) string {
	switch code {
	case "jobs.not_set_up", "google.no_key":
		return "The app has no Google key here."
	case "google.refused", "google.not_found":
		return "The app can’t open your sheet any more. Share it with the app again, as Editor."
	case SheetNotTheTestCopy:
		return "Only the live app opens a sheet whose name doesn’t end with (gen 2 test), and this isn’t the live app."
	case sheetHeadingMoved:
		return "A heading was moved or renamed in Sidecontent, so nothing was read."
	case sheetNoParts:
		return "Sidecontent has no columns named after the parts of your rubric, so nothing was read."
	case "sheet.tab_missing", "sheet.tab_too_small":
		return "The Sidecontent tab is missing or too small, so nothing was read."
	}
	if strings.HasPrefix(code, "google.") || SheetPasses(code) {
		return sheetWhy(code, clockWords(now, now)) + " Try again in a minute."
	}
	return "Reading it stopped " + clockWords(now, now) + ". Nothing was changed."
}

// CurrentRubric is the Current version's ID, empty before any.
func (w *World) CurrentRubric() string {
	if w.current == nil {
		return ""
	}
	return w.current.ID
}

// PartsOf is a form's rating as the memory keeps it.
func (w *World) PartsOf(v api.StoryFormValues) string { return valuesKey(ratingValuesOf(v)) }
