package views

import (
	"slices"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The page of a version that isn't Current (phase 63,
// docs/design/rubric-version-picks.md): what it did to every score. Nothing on
// it counts anywhere else in the app.

// fewRated is how many stories a Draft shows as cards; from one more on it has
// the three groups.
const fewRated = 9

// changed is one story rated with this version and with the Current one.
type changed struct {
	row   api.RubricChange
	shift scoring.ShiftResult
}

// RubricVersion is a version's page, by its code. The Current version's own
// page is the Rubric, so its answer compares nothing.
func (w *World) RubricVersion(code string) (api.RubricVersionView, error) {
	r, err := w.findRubric(code)
	if err != nil {
		return api.RubricVersionView{}, err
	}
	v := api.RubricVersionView{
		Title: rubricTitle(r), Line: r.Code + ", " + map[string]string{"current": "Current", "draft": "Draft", "archived": "Archived"}[r.Status],
		Formula: rubricFormula(r), Parts: []api.RubricPart{}, Shape: api.RubricVersionViewShapeEmpty,
		Cards: []api.RubricChange{}, Groups: []api.RubricChangeGroup{}, Without: []api.RubricNoShift{},
	}
	for _, card := range w.rubricCards() {
		if card.Code == r.Code {
			v.Card = card
		}
	}
	now := ""
	if w.current != nil {
		now = w.current.Code
		v.Now = &now
	}
	v.Words = versionWords(r, now)

	mine := w.ratedWith(r)
	for _, c := range r.Components {
		v.Parts = append(v.Parts, w.rubricPart(r, c, mine))
	}
	var shifts []changed
	if r != w.current {
		for _, g := range mine {
			if cur, done := w.currentScore(g.work); done {
				shifts = append(shifts, w.changed(r, g, cur))
				continue
			}
			words := "Has no score now"
			if now != "" {
				words = "Not rated with " + now
			}
			v.Without = append(v.Without, api.RubricNoShift{
				Id: g.work, Title: w.d.Works[g.work].Title, Mine: rounding.Fixed(g.result.Score, r.Decimals), Words: words,
			})
		}
	}
	if n := len(v.Without); n > 0 {
		v.WithoutLine = storiesText(n) + " without a Shift"
	}
	v.Groups, v.First = changeGroups(shifts)
	switch {
	case len(mine) == 0:
	case len(shifts) == 0, r.Status == "draft" && len(shifts) <= fewRated:
		v.Shape = api.RubricVersionViewShapeCards
		for _, s := range shifts { // in the order the groups were put in
			v.Cards = append(v.Cards, s.row)
		}
	default:
		v.Shape = api.RubricVersionViewShapeGroups
	}
	if r.Status == "draft" {
		w.nextToRate(&v, r, len(shifts))
	}
	return v, nil
}

// ratedWith is every story with a complete rating on a version, by name.
func (w *World) ratedWith(r *Rubric) []gave {
	var out []gave
	for _, s := range w.d.Stories {
		rating := w.storedRating(s.Work, r)
		if res, done := rate(r, rating.Values); done {
			out = append(out, gave{work: s.Work, rating: rating, result: res})
		}
	}
	title := func(g gave) string { return w.d.Works[g.work].Title }
	slices.SortFunc(out, func(a, b gave) int { return byTitle(title(a), a.work, title(b), b.work) })
	return out
}

// changed is a story's row: a Draft's Shift is Draft − Current, an Archived
// version's Current − Archived (03, "Shift").
func (w *World) changed(r *Rubric, g gave, cur scoring.Result) changed {
	from, to := cur.Score, g.result.Score
	if r.Status == "draft" {
		from, to = to, from
	}
	out := changed{shift: scoring.Shift(from, to)}
	out.row = api.RubricChange{
		Id: g.work, Title: w.d.Works[g.work].Title, Mine: rounding.Fixed(g.result.Score, r.Decimals), Score: score(cur.Score, w.current.Decimals),
		MineParts: givenParts(r, g.rating.Values), NowParts: givenParts(w.current, w.storedRating(g.work, w.current).Values),
	}
	out.row.Shift, out.row.Said = shiftWords(out.shift)
	return out
}

// shiftWords is a Shift as it shows and as it is read out: "▲ 2.99", "up 2.99".
func shiftWords(s scoring.ShiftResult) (shown, said string) {
	value := rounding.Fixed(s.Value.Abs(), 2)
	switch s.Direction {
	case scoring.Up:
		return "▲ " + value, "up " + value
	case scoring.Down:
		return "▼ " + value, "down " + value
	}
	return "=", "no change"
}

func givenParts(r *Rubric, values map[string]decimal.Decimal) []api.RubricGiven {
	out := make([]api.RubricGiven, 0, len(r.Components))
	for _, c := range r.Components {
		part := api.RubricGiven{Name: c.Name, Value: shownValue(values[c.ID], r.Decimals)}
		// A value always has its bar; a missing one never comes this far.
		if bar := pageComponent(c, values).Bar; bar != nil {
			part.Bar = *bar
		} else {
			part.Bar = api.PageBar{Start: wire.NewDecimal(position(decimal.Zero)), Length: wire.NewDecimal(decimal.Zero)}
		}
		out = append(out, part)
	}
	return out
}

// changeGroups are the three groups, the biggest Shift first (by name within a
// tie), and the first one that isn't empty.
func changeGroups(shifts []changed) ([]api.RubricChangeGroup, *api.RubricChangeWay) {
	slices.SortStableFunc(shifts, func(a, b changed) int { return b.shift.Value.Abs().Cmp(a.shift.Value.Abs()) })
	var first *api.RubricChangeWay
	out := make([]api.RubricChangeGroup, 0, 3)
	for _, g := range []struct {
		way   api.RubricChangeWay
		of    scoring.Direction
		label string
	}{{api.RubricChangeWayUp, scoring.Up, "went up"}, {api.RubricChangeWayDown, scoring.Down, "went down"}, {api.RubricChangeWayStayed, scoring.Same, "stayed"}} {
		group := api.RubricChangeGroup{Way: g.way, Label: g.label, Stories: []api.RubricChange{}}
		for _, s := range shifts {
			if s.shift.Direction == g.of {
				group.Stories = append(group.Stories, s.row)
			}
		}
		group.Count = whole(len(group.Stories))
		if first == nil && len(group.Stories) > 0 {
			first = some(g.way)
		}
		out = append(out, group)
	}
	return out, first
}

// nextToRate says how many of the stories with a score a Draft rates, and which
// one comes next: the best one without a rating on it, in the order of Rankings.
func (w *World) nextToRate(v *api.RubricVersionView, r *Rubric, rated int) {
	ranked, _, _ := w.ranked()
	v.Rated = whole(rated) + " of " + storiesText(len(ranked)) + " rated with " + r.Code
	for _, x := range ranked {
		if _, done := rate(r, w.storedRating(x.ID, r).Values); !done {
			v.Next = some(w.storyRef(x.ID))
			return
		}
	}
}

func versionWords(r *Rubric, now string) api.RubricVersionWords {
	with, said := "With "+r.Code, "with "+r.Code
	if r.Status == "draft" {
		return api.RubricVersionWords{
			Mine: with, Today: "Today, with " + now, Older: "Today", Newer: with, OlderSaid: "today", NewerSaid: said,
			Key:   "Filled: today, with " + now + ". Outlined: " + said + ".",
			Empty: "Nothing rated with " + r.Code + " yet", Invite: "Rate a story with it and see what it does to your scores.",
		}
	}
	return api.RubricVersionWords{
		Mine: with, Today: "Now, with " + now, Older: with, Newer: "Now", OlderSaid: said, NewerSaid: "now",
		Key:   "Outlined: " + said + ". Filled: now, with " + now + ".",
		Empty: "Nothing rated with " + r.Code, Invite: "It has no ratings, so there is nothing to compare.",
	}
}
