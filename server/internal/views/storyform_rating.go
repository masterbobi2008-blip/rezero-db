package views

import (
	"regexp"
	"slices"
	"sort"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The rating on the Add / edit form (phase 37,
// docs/design/add-edit-entry-picks.md; 03, "The v3 formula" and "Version
// rules"). A rating value travels as text both ways and is never a float. The
// form holds the Current version's four values, the date, and the values of
// each Draft version; Archived versions are not on the form and are never
// written.

var typedValue = regexp.MustCompile(`^-?(\d{1,3}(\.\d*)?|\.\d+)$`)

// tidyValue is a typed value with a point for a comma and a plain minus.
func tidyValue(s string) string {
	return strings.NewReplacer(",", ".", "−", "-").Replace(strings.TrimSpace(s))
}

// parseValue reads a typed value; ok is false when it isn't a number.
func parseValue(typed string) (decimal.Decimal, bool) {
	s := tidyValue(typed)
	if !typedValue.MatchString(s) {
		return decimal.Zero, false
	}
	d, err := decimal.NewFromString(strings.TrimSuffix(s, "."))
	return d, err == nil
}

// valueText is a stored value in its box: two decimals, or exactly as stored
// when it has more.
func valueText(v decimal.Decimal) string {
	if !rounding.Round(v, valueDecimals).Equal(v) {
		return v.String()
	}
	return rounding.Fixed(v, valueDecimals)
}

// canonValue is a typed value as two are compared: "2.4" and "2.40" are the
// same.
func canonValue(typed string) string {
	if d, ok := parseValue(typed); ok {
		return d.String()
	}
	return strings.TrimSpace(typed)
}

// valuesKey is a set of values as compared: empty ones are left out.
func valuesKey(values map[string]string) string {
	out := make([]string, 0, len(values))
	for code, typed := range values {
		if c := canonValue(typed); c != "" {
			out = append(out, code+"="+c)
		}
	}
	sort.Strings(out)
	return strings.Join(out, ";")
}

func ratingValuesOf(v api.StoryFormValues) map[string]string {
	if v.Rating == nil {
		return nil
	}
	return v.Rating.Values
}

func ratedOnOf(v api.StoryFormValues) string {
	if v.Rating == nil {
		return ""
	}
	return deref(v.Rating.RatedOn)
}

func ratingKey(v api.StoryFormValues) string {
	return valuesKey(ratingValuesOf(v)) + "|" + ratedOnOf(v)
}

func draftsOf(v api.StoryFormValues) []api.StoryFormDraft {
	if v.Drafts == nil {
		return nil
	}
	return *v.Drafts
}

func draftValuesOf(v api.StoryFormValues, version string) map[string]string {
	for _, d := range draftsOf(v) {
		if d.Version == version {
			return d.Values
		}
	}
	return nil
}

func draftsKey(v api.StoryFormValues) string {
	var out []string
	for _, d := range draftsOf(v) {
		if key := valuesKey(d.Values); key != "" {
			out = append(out, d.Version+":"+key)
		}
	}
	sort.Strings(out)
	return strings.Join(out, "|")
}

// --- What the form offers ---------------------------------------------------

func ratingChoice(r *Rubric, label string) api.StoryFormRubric {
	out := api.StoryFormRubric{Version: r.Code, Label: label, Components: []api.StoryFormComponent{}}
	for _, c := range r.Components {
		row := pageComponent(c, nil)
		out.Components = append(out.Components, api.StoryFormComponent{
			Code: c.Code, Name: c.Name, Range: row.Range, Span: row.RangeSpan,
			Min: wire.NewDecimal(c.Min), Max: wire.NewDecimal(c.Max),
		})
	}
	return out
}

func (w *World) draftRubrics() []*Rubric {
	var out []*Rubric
	for i := range w.d.Rubrics {
		if w.d.Rubrics[i].Status == "draft" {
			out = append(out, &w.d.Rubrics[i])
		}
	}
	return out
}

func (w *World) rubricByCode(code string) *Rubric {
	for i := range w.d.Rubrics {
		if w.d.Rubrics[i].Code == code {
			return &w.d.Rubrics[i]
		}
	}
	return nil
}

// --- What the form opens with -----------------------------------------------

// storedRating is a story's rating on a version; the zero Rating without one.
func (w *World) storedRating(work string, r *Rubric) Rating {
	for _, x := range w.d.Ratings[work] {
		if x.Rubric == r.ID {
			return x
		}
	}
	return Rating{}
}

func formValuesOf(r *Rubric, stored Rating) api.StoryFormRatingValues {
	out := api.StoryFormRatingValues{}
	for _, c := range r.Components {
		out[c.Code] = ""
		if v, ok := stored.Values[c.ID]; ok {
			out[c.Code] = valueText(v)
		}
	}
	return out
}

// formRating fills the rating, the drafts and the two notes of a story's form;
// with an unknown story, those of an empty one.
func (w *World) formRating(work string, v *api.StoryFormValues) {
	rating := api.StoryFormRating{Values: api.StoryFormRatingValues{}}
	drafts := []api.StoryFormDraft{}
	var noteRated, noteUnscored string
	if s, ok := w.storyOf(work); ok {
		noteUnscored = s.RatingNote
	}
	if w.current != nil {
		stored := w.storedRating(work, w.current)
		rating.Values = formValuesOf(w.current, stored)
		if !stored.RatedOn.IsZero() {
			on := stored.RatedOn.String()
			rating.RatedOn = &on
		}
		noteRated = stored.Note
	}
	for _, r := range w.draftRubrics() {
		drafts = append(drafts, api.StoryFormDraft{Version: r.Code, Values: formValuesOf(r, w.storedRating(work, r))})
	}
	v.Rating, v.Drafts, v.NoteRated, v.NoteUnscored = &rating, &drafts, &noteRated, &noteUnscored
}

// FillForm completes a form sent without the phase-37 fields (a tab opened
// before the update) from another, so leaving them out changes nothing.
func FillForm(v *api.StoryFormValues, from api.StoryFormValues) {
	if v.Rating == nil {
		v.Rating = from.Rating
	}
	if v.Drafts == nil {
		v.Drafts = from.Drafts
	}
	if v.NoteRated == nil {
		v.NoteRated = from.NoteRated
	}
	if v.NoteUnscored == nil {
		v.NoteUnscored = from.NoteUnscored
	}
}

// BlankForm is what an empty form holds of the phase-37 fields.
func (w *World) BlankForm() api.StoryFormValues {
	var v api.StoryFormValues
	w.formRating("", &v)
	return v
}

// --- The words of a refused save --------------------------------------------

// valueWords is "Character 2.50, World 1.10" and, when complete, the score.
func valueWords(r *Rubric, typed map[string]string) (words, shown string) {
	var parts []string
	values := map[string]decimal.Decimal{}
	for _, c := range r.Components {
		t := strings.TrimSpace(typed[c.Code])
		if t == "" {
			continue
		}
		parts = append(parts, c.Name+" "+minus(t))
		if d, ok := parseValue(t); ok {
			values[c.ID] = d
		}
	}
	if res, done := rate(r, values); done {
		shown = rounding.Fixed(res.Score, r.Decimals)
	}
	return strings.Join(parts, ", "), shown
}

// ratingWords is the rating as one row: score, values and date together.
func (w *World) ratingWords(v api.StoryFormValues) string {
	if w.current == nil {
		return "No rating"
	}
	words, shown := valueWords(w.current, ratingValuesOf(v))
	if words == "" {
		return "No rating"
	}
	out := []string{}
	if shown != "" {
		out = append(out, shown)
	}
	out = append(out, words, dateWords(ratedOnOf(v)))
	return strings.Join(out, " · ")
}

func (w *World) draftWords(v api.StoryFormValues) string {
	var lines []string
	for _, r := range w.draftRubrics() {
		words, shown := valueWords(r, draftValuesOf(v, r.Code))
		if words == "" {
			continue
		}
		if shown != "" {
			words = shown + " · " + words
		}
		lines = append(lines, r.Code+": "+words)
	}
	if len(lines) == 0 {
		return "No draft ratings"
	}
	return strings.Join(lines, "\n")
}

func dateWords(date string) string {
	d, err := calendar.Parse(date)
	if err != nil {
		return "No rating date"
	}
	return "Rated on " + d.Display()
}

// --- What stops a save ------------------------------------------------------

// ratingDate is the date the save would write: today when the values change,
// unless one was picked; the stored one when they are as they were.
func (w *World) ratingDate(stored, v api.StoryFormValues) (date string) {
	values := valuesKey(ratingValuesOf(v))
	switch {
	case values == "":
		return ""
	case v.Rating.DatePicked:
		return ratedOnOf(v)
	case values != valuesKey(ratingValuesOf(stored)):
		return w.today.String()
	default:
		return ratedOnOf(stored)
	}
}

// earliestRatingYear keeps a mistyped year out of the database.
const earliestRatingYear = 2000

// checkValues is what stops one version's values from being saved.
func checkValues(r *Rubric, typed map[string]string, add func(component, message string, atOnce bool)) {
	known := map[string]bool{}
	bad := false
	var filled int
	var missing []Component
	for _, c := range r.Components {
		known[c.Code] = true
		t := strings.TrimSpace(typed[c.Code])
		if t == "" {
			missing = append(missing, c)
			continue
		}
		filled++
		d, ok := parseValue(t)
		switch {
		case !ok || !rounding.Round(d, valueDecimals).Equal(d):
			bad = true
			add(c.Code, "Enter a number for "+c.Name+", with at most two decimals.", true)
		case d.LessThan(c.Min) || d.GreaterThan(c.Max):
			bad = true
			add(c.Code, c.Name+" goes from "+minus(c.Min.String())+" to "+minus(c.Max.String())+".", true)
		}
	}
	for code, t := range typed {
		if !known[code] && strings.TrimSpace(t) != "" {
			add("", "A value names a part this version doesn’t have.", false)
			return
		}
	}
	if !bad && filled > 0 && len(missing) > 0 {
		names := make([]string, len(missing))
		for i, c := range missing {
			names[i] = c.Name
		}
		add(missing[0].Code, "Fill in "+andList(names)+", or clear the rating.", false)
	}
}

// checkRating adds the rating's and the drafts' problems, and the date and the
// focus note's pieces. Only what differs from what is stored is checked: a
// stored value is never held against a save that leaves it alone.
func (w *World) checkRating(id string, v api.StoryFormValues, out *api.StoryFormCheck) {
	if strings.TrimSpace(v.FocusNote) != "" {
		pieces := w.FocusPieces(v.FocusNote)
		out.Focus = &pieces
	}
	stored := w.BlankForm()
	if _, ok := w.storyOf(id); ok {
		w.formRating(id, &stored)
	}
	problem := func(p api.StoryFormProblem) { out.Problems = append(out.Problems, p) }
	if v.Rating != nil && w.current != nil {
		values := v.Rating.Values
		if valuesKey(values) != valuesKey(ratingValuesOf(stored)) {
			checkValues(w.current, values, func(component, message string, atOnce bool) {
				p := api.StoryFormProblem{Field: "rating", Message: message, Component: some(component)}
				if atOnce {
					p.AtOnce = &atOnce
				}
				problem(p)
			})
		}
		date := w.ratingDate(stored, v)
		if v.Rating.DatePicked && date != "" {
			component := "date"
			d, err := calendar.Parse(date)
			switch {
			case err != nil, d.Year() < earliestRatingYear && date != ratedOnOf(stored):
				problem(api.StoryFormProblem{Field: "rating", Component: &component, Message: "Pick a date."})
			case d.After(w.today) && date != ratedOnOf(stored):
				problem(api.StoryFormProblem{Field: "rating", Component: &component, Message: "The rating date can’t be after today."})
			}
		}
		out.RatingDate = &api.StoryFormDate{Date: date, Today: wire.NewDate(w.today), Words: dateWords(date)}
	}
	seen := map[string]bool{}
	for _, d := range draftsOf(v) {
		r := w.rubricByCode(d.Version)
		if seen[d.Version] {
			version := d.Version
			problem(api.StoryFormProblem{Field: "drafts", Version: &version, Message: "A draft is there twice."})
			continue
		}
		seen[d.Version] = true
		if valuesKey(d.Values) == valuesKey(draftValuesOf(stored, d.Version)) {
			continue
		}
		version := d.Version
		if r == nil || r.Status != "draft" {
			problem(api.StoryFormProblem{Field: "drafts", Version: &version, Message: "That version isn’t a draft."})
			continue
		}
		checkValues(r, d.Values, func(component, message string, atOnce bool) {
			p := api.StoryFormProblem{Field: "drafts", Version: &version, Message: r.Code + ": " + message, Component: some(component)}
			if atOnce {
				p.AtOnce = &atOnce
			}
			problem(p)
		})
	}
}

// --- What a save writes -----------------------------------------------------

// PlanRating is what a story's rating on one version holds after the save. An
// empty one with no note is removed.
type PlanRating struct {
	Rubric  string // the version's ID
	Values  map[string]decimal.Decimal
	RatedOn calendar.Date
	Note    string
}

func parsed(r *Rubric, typed map[string]string) map[string]decimal.Decimal {
	out := map[string]decimal.Decimal{}
	for _, c := range r.Components {
		if d, ok := parseValue(typed[c.Code]); ok {
			out[c.ID] = d
		}
	}
	return out
}

// planRatings is the ratings a save writes: only the versions that changed.
func (w *World) planRatings(id string, v api.StoryFormValues, changed map[api.StoryFormField]bool, adding bool) []PlanRating {
	var out []PlanRating
	stored := w.BlankForm()
	if !adding {
		w.formRating(id, &stored)
	}
	if w.current != nil && (adding || changed["rating"] || changed["noteRated"]) {
		was := w.storedRating(id, w.current)
		p := PlanRating{Rubric: w.current.ID, Values: was.Values, RatedOn: was.RatedOn, Note: was.Note}
		if (adding || changed["noteRated"]) && v.NoteRated != nil {
			p.Note = *v.NoteRated
		}
		if (adding || changed["rating"]) && v.Rating != nil {
			p.Values = parsed(w.current, v.Rating.Values)
			p.RatedOn = calendar.Date{}
			if d, err := calendar.Parse(w.ratingDate(stored, v)); err == nil {
				p.RatedOn = d
			}
		}
		if !adding || len(p.Values) > 0 || p.Note != "" {
			out = append(out, p)
		}
	}
	if adding || changed["drafts"] {
		for _, d := range draftsOf(v) {
			r := w.rubricByCode(d.Version)
			if r == nil || r.Status != "draft" || valuesKey(d.Values) == valuesKey(draftValuesOf(stored, d.Version)) {
				continue
			}
			p := PlanRating{Rubric: r.ID, Values: parsed(r, d.Values), Note: w.storedRating(id, r).Note}
			if len(p.Values) > 0 {
				p.RatedOn = w.today
			}
			out = append(out, p)
		}
	}
	return slices.Clip(out)
}
