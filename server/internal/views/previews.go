package views

import (
	"context"
	"slices"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The previews answer while Bobi types: half-typed values are not errors.
// They come back as problems inside a 200 answer, with complete false, and
// write no log line (phase 9, pick 4a).

// LoadRubrics reads only the rubric versions and their components: the
// score preview needs nothing else, and it runs on every keystroke.
// (Phase 9's first version read the ratings too, into a list it never
// made: the preview crashed on any database holding a rating.)
func LoadRubrics(ctx context.Context, pool store.DBTX) ([]Rubric, error) {
	rubrics, err := RubricsFrom(ctx, store.New(pool))
	if err != nil {
		return nil, oplog.Coded("views.rubrics", err)
	}
	return rubrics, nil
}

// valueDecimals is how many decimals a rating value may have: the database
// keeps numeric(5,2).
const valueDecimals = 2

// ScorePreview is the live "Yield + Craft = Score · Worth it" line (04,
// "Add / edit entry"): from component values as typed, on the version asked
// for, or the Current one.
func ScorePreview(rubrics []Rubric, req api.ScorePreviewRequest) api.ScorePreview {
	out := api.ScorePreview{Problems: []api.FieldError{}}
	problem := func(field, code, message string) {
		out.Problems = append(out.Problems, api.FieldError{Field: field, Code: code, Message: message})
	}
	var rub *Rubric
	for i := range rubrics {
		r := &rubrics[i]
		if (req.Rubric == nil && r.Status == "current") ||
			(req.Rubric != nil && strings.EqualFold(strings.TrimSpace(*req.Rubric), r.Code)) {
			rub = r
		}
	}
	if rub == nil {
		problem("rubric", "unknown", "There's no rubric version with that code.")
		return out
	}
	ref := rubricRef(rub)
	out.Rubric = &ref
	var typed map[string]wire.Decimal // nothing typed yet when left out
	if req.Values != nil {
		typed = *req.Values
	}
	values := map[string]decimal.Decimal{}
	bars := []api.ScoreBar{}
	var given int
	var missing []string
	known := map[string]bool{}
	for _, c := range rub.Components {
		known[strings.ToLower(c.Code)] = true
		field := "values." + c.Code
		x, sent := lookup(typed, c.Code)
		if !sent || x.Problem() == wire.Missing {
			missing = append(missing, c.Name)
		} else {
			given++
		}
		// A light for every value that can be read, in range or not.
		if sent && x.Problem() == wire.OK {
			row := pageComponent(c, map[string]decimal.Decimal{c.ID: x.Value()})
			bars = append(bars, api.ScoreBar{Code: c.Code, At: wire.NewDecimal(position(x.Value())), Bar: *row.Bar})
		}
		switch {
		case !sent || x.Problem() == wire.Missing:
			problem(field, "missing", "Fill this in.")
		case x.Problem() == wire.NotText:
			problem(field, "not_text", `Write it as text, such as "2.5".`)
		case x.Problem() != wire.OK:
			problem(field, "not_decimal", `Write a decimal such as "2.5", with a point and no comma.`)
		case x.Value().LessThan(c.Min) || x.Value().GreaterThan(c.Max):
			problem(field, "out_of_range", "Use a value from "+c.Min.String()+" to "+c.Max.String()+".")
		case !rounding.Round(x.Value(), valueDecimals).Equal(x.Value()):
			problem(field, "too_precise", "Use at most two decimals.")
		default:
			values[c.ID] = x.Value()
		}
	}
	for code := range typed {
		if !known[strings.ToLower(code)] {
			problem("values", "unknown", "A value names a component this version doesn't have.")
			break
		}
	}
	out.Bars = &bars
	if len(out.Problems) > 0 {
		onlyMissing := !slices.ContainsFunc(out.Problems, func(p api.FieldError) bool { return p.Code != "missing" })
		if onlyMissing && given > 0 && len(missing) > 0 {
			out.Message = some("Fill in " + andList(missing) + " to get a score. A half-filled rating can’t be saved.")
		}
		return out
	}
	res, done := rate(rub, values)
	if !done {
		return out
	}
	out.Complete = true
	l := line(res, rub.Decimals)
	out.Line = &l
	if res.Yield.Valid {
		y := number(res.Yield.Decimal, rub.Decimals)
		out.Yield = &y
	}
	out.Sum = some(sumWords(rub, values, res))
	if res.Uncapped.GreaterThan(res.Score) {
		out.UncappedWords = some(rounding.Fixed(res.Uncapped, rub.Decimals) + " uncapped")
	}
	switch res.WorthIt {
	case scoring.WorthItYes:
		out.WorthIt = some(api.ScorePreviewWorthItYes)
	case scoring.WorthItNo:
		out.WorthIt = some(api.ScorePreviewWorthItNo)
	}
	return out
}

// sumWords is what adds up to the score: "4.78 + 0.30" (v3: the Yield and
// Craft), or every value in turn.
func sumWords(r *Rubric, values map[string]decimal.Decimal, res scoring.Result) string {
	var out string
	add := func(v decimal.Decimal) {
		switch {
		case out == "":
			out = shownValue(v, r.Decimals)
		case v.IsNegative():
			out += " − " + shownValue(v.Abs(), r.Decimals)
		default:
			out += " + " + shownValue(v, r.Decimals)
		}
	}
	if res.Yield.Valid {
		out = rounding.Fixed(res.Yield.Decimal, r.Decimals)
	}
	for _, c := range r.Components {
		if !res.Yield.Valid || c.Role != "yield" {
			add(values[c.ID])
		}
	}
	return out
}

// lookup finds a component's value, ignoring the code's case.
func lookup(values map[string]wire.Decimal, code string) (wire.Decimal, bool) {
	if x, ok := values[code]; ok {
		return x, true
	}
	for k, x := range values {
		if strings.EqualFold(k, code) {
			return x, true
		}
	}
	return wire.Decimal{}, false
}

// PagesPreview is the live "N pages read · pages a–b · 24 / 197 after this"
// line of Log reading (04), with the chapters the session would cover and
// finish. ErrNotFound for a work that isn't there.
func (w *World) PagesPreview(req api.PagesPreviewRequest) (api.PagesPreview, error) {
	book, ok := w.asWork(req.Work)
	if !ok {
		return api.PagesPreview{}, ErrNotFound
	}
	out := api.PagesPreview{Problems: []api.FieldError{}, ChaptersCovered: []string{}, ChaptersFinished: []string{}}
	problem := func(field, code, message string) {
		out.Problems = append(out.Problems, api.FieldError{Field: field, Code: code, Message: message})
	}
	if book.LastPage > 0 {
		out.LastPage = &book.LastPage
		out.TextPages = some(book.LastPage - max(book.FirstTextPage, 1) + 1)
	}
	switch {
	case req.PagesFrom == nil:
		problem("pagesFrom", "missing", "Fill this in.")
	case *req.PagesFrom < 0:
		problem("pagesFrom", "out_of_range", "Pages start at 0.")
	}
	switch {
	case req.PagesTo == nil:
		problem("pagesTo", "missing", "Fill this in.")
	case req.PagesFrom != nil && *req.PagesTo < *req.PagesFrom:
		problem("pagesTo", "out_of_range", `"Pages to" can't be before "pages from".`)
	case book.LastPage > 0 && *req.PagesTo > book.LastPage:
		problem("pagesTo", "out_of_range", "That's past the book's last page.")
	}
	if len(out.Problems) > 0 {
		return out, nil
	}
	from, to := *req.PagesFrom, *req.PagesTo
	out.Complete = true
	out.From, out.To, out.PagesRead = &from, &to, some(to-from+1)
	out.ReachesEnd = book.LastPage > 0 && to >= book.LastPage
	if book.Kind == journey.Mainline || book.Kind == journey.SideContent {
		p := w.progress(book)
		done := max(max(p.FurthestPage, to)-max(book.FirstTextPage, 1)+1, 0)
		if p.TextPages > 0 {
			done = min(done, p.TextPages)
		}
		out.DoneAfter = &done
	}
	if m, _, ok := w.chapterMap(book); ok {
		covered, finished := m.SessionParts(from, to)
		for _, i := range covered {
			out.ChaptersCovered = append(out.ChaptersCovered, m.Parts[i].Name)
		}
		for _, i := range finished {
			out.ChaptersFinished = append(out.ChaptersFinished, m.Parts[i].Name)
		}
	}
	return out, nil
}
