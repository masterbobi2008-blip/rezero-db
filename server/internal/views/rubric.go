package views

import (
	"cmp"
	"slices"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The Rubric page (phase 60, docs/design/rubric-picks.md): the Current
// version's rules, what was given with it and every version, in one answer.
// The page does no sum: every number, place and sentence is made here, with
// the same rules every other page's scores come from.

// Rubric is the Rubric page.
func (w *World) Rubric() api.RubricView {
	v := api.RubricView{
		Title: "Rubric", Rules: []string{}, Parts: []api.RubricPart{}, Stories: []api.RubricStory{},
		Formula: api.RubricFormula{Form: api.RubricFormulaFormLine}, Versions: w.rubricCards(), Like: w.rubricLike(),
	}
	if w.current == nil {
		v.Scoring = api.RubricScoring{
			Rated: "0", Ten: "0", Groups: []api.RubricGroup{},
			Worth: api.RubricWorth{Not: []api.RubricStoryRef{}}, Unscored: api.RubricUnscored{Reasons: []api.RubricReason{}},
		}
		return v
	}
	r := w.current
	ranked, _, unscored := w.ranked()
	v.Code, v.Title, v.Line = r.Code, rubricTitle(r), r.Code+", Current"
	if !r.Introduced.IsZero() {
		v.Line += " since " + r.Introduced.Display()
	}
	v.Formula, v.Rules = rubricFormula(r), rubricRules(r)
	v.Tabs = api.RubricTabs{
		Parts: whole(len(r.Components)) + " " + plural(len(r.Components), "part"),
		Rated: whole(len(ranked)) + " rated", Current: r.Code + " Current",
	}
	given := w.given(r, ranked)
	for _, c := range r.Components {
		v.Parts = append(v.Parts, w.rubricPart(r, c, given))
	}
	for _, g := range given {
		v.Stories = append(v.Stories, w.rubricStory(r, g))
	}
	if len(given) > 0 {
		v.Latest = some(slices.MinFunc(given, w.ratedLast).work)
	}
	v.Scoring = w.rubricScoring(ranked, given, unscored)
	return v
}

// gave is one story's complete rating on a version.
type gave struct {
	work   string
	rating Rating
	result scoring.Result
}

// given is the ratings on a version behind a list of scored stories, in its
// order; the stories without a complete one are left out.
func (w *World) given(r *Rubric, ranked []scoring.Ranked) []gave {
	out := make([]gave, 0, len(ranked))
	for _, x := range ranked {
		rating := w.storedRating(x.ID, r)
		if res, done := rate(r, rating.Values); done {
			out = append(out, gave{work: x.ID, rating: rating, result: res})
		}
	}
	return out
}

// ratedLast puts the story rated last first; the ones rated on the same day,
// or on an unknown one, go by name.
func (w *World) ratedLast(a, b gave) int {
	title := func(g gave) string { return w.d.Works[g.work].Title }
	return cmp.Or(b.rating.RatedOn.DaysSince(a.rating.RatedOn), byTitle(title(a), a.work, title(b), b.work))
}

func (w *World) storyRef(work string) api.RubricStoryRef {
	return api.RubricStoryRef{Id: work, Title: w.d.Works[work].Title}
}

// rubricTitle is a version's name without its code at the end; a name that
// doesn't end in the code stays whole.
func rubricTitle(r *Rubric) string {
	at := len(r.Name) - len(r.Code)
	if at > 1 && r.Name[at-1] == ' ' && strings.EqualFold(r.Name[at:], r.Code) {
		return strings.TrimSpace(r.Name[:at])
	}
	return r.Name
}

func partNames(r *Rubric) []string {
	names := make([]string, len(r.Components))
	for i, c := range r.Components {
		names[i] = c.Name
	}
	return names
}

func formulaLine(r *Rubric) string {
	if r.Formula == "v3" {
		return "Score = Yield + " + modifierName(r)
	}
	return "Score = " + strings.Join(partNames(r), " + ")
}

// modifierName is what v3's formula adds to the Yield: Craft.
func modifierName(r *Rubric) string {
	for _, c := range r.Components {
		if c.Role != "yield" {
			return c.Name
		}
	}
	return "Craft"
}

func rubricFormula(r *Rubric) api.RubricFormula {
	if r.Formula == "v3" {
		return api.RubricFormula{
			Form: api.RubricFormulaFormFraction, Line: formulaLine(r),
			Said: "Score equals 5 times Top plus 2 times Mid plus Low, divided by 4, plus " + modifierName(r) + ". The fraction is called Yield.",
		}
	}
	return api.RubricFormula{
		Form: api.RubricFormulaFormLine, Line: formulaLine(r), Said: "Score equals " + strings.Join(partNames(r), " plus ") + ".",
	}
}

// rubricRules are the sentences under the parts (03, "v3").
func rubricRules(r *Rubric) []string {
	if r.Formula != "v3" {
		return []string{"The parts are added up. The score is kept between 0 and 10."}
	}
	var sorted []string
	for _, c := range r.Components {
		if c.Role == "yield" {
			sorted = append(sorted, c.Name)
		}
	}
	craft := modifierName(r)
	return []string{
		"Top, Mid and Low are " + andList(sorted) + ", sorted from high to low. The score is kept between 0 and 10.",
		"Worth it is No only when " + craft + " is −2 or lower and Yield is under 3. Otherwise it is Yes.",
	}
}

// --- The parts ----------------------------------------------------------------

// rubricPart is a part with what was given to it; one decimal on a version
// that shows one, two when a value has more.
func (w *World) rubricPart(r *Rubric, c Component, given []gave) api.RubricPart {
	row := pageComponent(c, nil)
	part := api.RubricPart{
		Id: c.ID, Code: c.Code, Name: c.Name, Range: row.Range, Items: rubricItemsOf(c.Items), Note: some(c.Note),
		Text: []string{}, Gave: "You haven’t rated anything with it yet.", Track: row.RangeSpan, Spread: []api.RubricSpread{},
		Edit: w.partEdit(r, &c),
	}
	if len(c.Items) == 0 {
		part.Text = paragraphs(c.Definition)
	}
	if len(given) == 0 {
		return part
	}
	sum := decimal.Zero
	for _, g := range given {
		sum = sum.Add(g.rating.Values[c.ID])
	}
	// Of several stories with the same value the one rated last stands for it.
	last := slices.SortedFunc(slices.Values(given), w.ratedLast)
	value := func(g gave) decimal.Decimal { return g.rating.Values[c.ID] }
	low := slices.MinFunc(last, func(a, b gave) int { return value(a).Cmp(value(b)) })
	high := slices.MinFunc(last, func(a, b gave) int { return value(b).Cmp(value(a)) })
	average := rounding.Div(sum, decimal.NewFromInt(int64(len(given))))
	mean := minus(rounding.Fixed(average, 2))
	extreme := func(word string, g gave) api.RubricExtreme {
		shown := shownValue(value(g), r.Decimals)
		return api.RubricExtreme{Value: shown, Story: g.work, Label: shown + " " + word + ", open " + w.d.Works[g.work].Title}
	}
	spread := api.RubricSpread{
		Bars: spreadBars(value(low), value(high)), Average: wire.NewDecimal(position(average)), Mean: mean,
		Lowest: extreme("lowest", low), Highest: extreme("highest", high),
	}
	part.Spread = append(part.Spread, spread)
	part.Gave = "You gave " + spread.Lowest.Value + " to " + spread.Highest.Value + ", " + mean + " on average."
	return part
}

// spreadBars is the stretch from the lowest to the highest value on the
// shared scale, cut at zero.
func spreadBars(low, high decimal.Decimal) []api.PageBar {
	bars := []api.PageBar{}
	add := func(from, to decimal.Decimal, below bool) {
		at := position(from)
		bars = append(bars, api.PageBar{Start: wire.NewDecimal(at), Length: wire.NewDecimal(position(to).Sub(at)), Below: below})
	}
	if low.IsNegative() {
		add(low, decimal.Min(high, decimal.Zero), true)
	}
	if !high.IsNegative() {
		add(decimal.Max(low, decimal.Zero), high, false)
	}
	return bars
}

// rubricItemsOf is a part's bar: one piece per item, as wide as it is worth,
// the ones below zero first. With such a piece every worth carries its sign,
// and one decimal when none of them needs two.
func rubricItemsOf(items []RubricItem) []api.RubricItem {
	total, signed, places := decimal.Zero, false, int32(1)
	for _, i := range items {
		if !rounding.Round(i.Worth, 1).Equal(i.Worth) {
			places = 2
		}
		total = total.Add(i.Worth.Abs())
		signed = signed || i.Worth.IsNegative()
	}
	out := make([]api.RubricItem, 0, len(items))
	for _, below := range []bool{true, false} {
		for _, i := range items {
			if i.Worth.IsNegative() != below {
				continue
			}
			worth := shownValue(i.Worth, 2)
			if signed {
				worth = shownValue(i.Worth, places)
				if !below {
					worth = "+" + worth
				}
			}
			out = append(out, api.RubricItem{
				Name: i.Name, Worth: worth, Below: below, Share: wire.NewDecimal(journey.Share(i.Worth.Abs(), total)),
			})
		}
	}
	return out
}

// --- A story in the formula -----------------------------------------------------

func (w *World) rubricStory(r *Rubric, g gave) api.RubricStory {
	out := api.RubricStory{
		Id: g.work, Title: w.d.Works[g.work].Title, Score: score(g.result.Score, r.Decimals), Parts: []api.RubricStoryPart{},
	}
	out.Sum, out.How = scoreSum(g.result, r.Decimals)
	if g.result.WorthIt != scoring.WorthItNone {
		out.WorthIt = "Worth it: " + string(g.result.WorthIt)
	}
	end := " Shown as " + out.Score.Shown + "."
	if out.How == api.RubricStoryHowKeptAt {
		end = " Kept at " + out.Score.Shown + "."
	}
	places := partPlaces(r, g.rating.Values)
	var numbers []string
	for i, c := range r.Components {
		value := shownValue(g.rating.Values[c.ID], 2)
		part := api.RubricStoryPart{Value: value, Place: places[i], Line: value}
		if part.Place != api.RubricStoryPartPlaceEmpty {
			part.Line += ", its " + string(part.Place)
		}
		out.Parts = append(out.Parts, part)
		numbers = append(numbers, value)
	}
	if r.Formula != "v3" {
		out.Line = "Score = " + joinSigned(numbers)
		out.Said = "Score equals " + strings.Join(numbers, " plus ") + "." + end
		return out
	}
	f := api.RubricFraction{Yield: shownValue(g.result.Yield.Decimal, 2)}
	for i, c := range r.Components {
		switch places[i] {
		case api.RubricStoryPartPlaceTop:
			f.Top = numbers[i]
		case api.RubricStoryPartPlaceMid:
			f.Mid = numbers[i]
		case api.RubricStoryPartPlaceLow:
			f.Low = numbers[i]
		default:
			value := g.rating.Values[c.ID]
			f.Craft, f.Minus = shownValue(value.Abs(), 2), value.IsNegative()
		}
	}
	sign := " plus "
	if f.Minus {
		sign = " minus "
	}
	out.Fraction = &f
	out.Said = "Score equals 5 times " + f.Top + " plus 2 times " + f.Mid + " plus " + f.Low + ", divided by 4," + sign + f.Craft +
		". Yield is " + f.Yield + "." + end
	return out
}

// scoreSum is the exact sum behind a shown score and how it became it: cut to
// 0 or 10, rounded, or nothing at all.
func scoreSum(res scoring.Result, places int32) (string, api.RubricStoryHow) {
	switch {
	case !res.Uncapped.Equal(res.Score):
		return shownValue(res.Uncapped, 2), api.RubricStoryHowKeptAt
	case !rounding.Round(res.Score, places).Equal(res.Score):
		return shownValue(res.Uncapped, 2), api.RubricStoryHowShownAs
	}
	return "", api.RubricStoryHowEmpty
}

// joinSigned writes "2.70 + 1.40 − 0.50".
func joinSigned(numbers []string) string {
	var b strings.Builder
	for i, n := range numbers {
		rest, below := strings.CutPrefix(n, "−")
		switch {
		case i == 0:
			b.WriteString(n)
		case below:
			b.WriteString(" − " + rest)
		default:
			b.WriteString(" + " + n)
		}
	}
	return b.String()
}

// partPlaces says which part is the fraction's Top, Mid and Low; of two equal
// ones the first in the version's order stands higher (the sum is the same).
func partPlaces(r *Rubric, values map[string]decimal.Decimal) []api.RubricStoryPartPlace {
	out := make([]api.RubricStoryPartPlace, len(r.Components))
	if r.Formula != "v3" {
		return out
	}
	var order []int
	for i, c := range r.Components {
		if c.Role == "yield" {
			order = append(order, i)
		}
	}
	slices.SortStableFunc(order, func(a, b int) int { return values[r.Components[b].ID].Cmp(values[r.Components[a].ID]) })
	words := []api.RubricStoryPartPlace{api.RubricStoryPartPlaceTop, api.RubricStoryPartPlaceMid, api.RubricStoryPartPlaceLow}
	for i, part := range order {
		if i < len(words) {
			out[part] = words[i]
		}
	}
	return out
}

// --- Your scoring ---------------------------------------------------------------

func (w *World) rubricScoring(ranked []scoring.Ranked, given []gave, unscored []Story) api.RubricScoring {
	r := w.current
	out := api.RubricScoring{
		Rated: whole(len(given)), RatedLabel: "rated with " + r.Code, Groups: []api.RubricGroup{},
		Worth: api.RubricWorth{Not: []api.RubricStoryRef{}}, Unscored: w.rubricUnscored(unscored),
	}
	if len(ranked) > 0 {
		out.Average = some(w.averageScore(ranked))
	}
	at10, worth := 0, 0
	for _, g := range given {
		if rounding.Round(g.result.Score, r.Decimals).Equal(ten) {
			at10++
		}
		switch g.result.WorthIt {
		case scoring.WorthItYes:
			worth++
		case scoring.WorthItNo:
			out.Worth.Not = append(out.Worth.Not, w.storyRef(g.work))
		}
	}
	out.Ten = whole(at10)
	if r.Formula == "v3" {
		out.Worth.Value, out.Worth.Label = whole(worth), "worth it, all of them"
		if n := len(out.Worth.Not); n > 0 {
			out.Worth.Label = "worth it, " + whole(n) + " not"
		}
	}
	for _, g := range w.statsScores().Groups {
		out.Groups = append(out.Groups, api.RubricGroup{
			Key: g.Key, Range: g.Range, Band: g.Band, Count: g.Count, Share: g.Share, Label: g.Range + ": " + storiesText(g.Count) + ". Open on Stats",
		})
	}
	return out
}

// rubricUnscored groups the stories without a score by their reason, the
// story's own note while it has none (02). Behind the noted reasons come the
// stories rated only with another version, and last the ones with nothing noted.
func (w *World) rubricUnscored(unscored []Story) api.RubricUnscored {
	out := api.RubricUnscored{Reasons: []api.RubricReason{}}
	if n := len(unscored); n > 0 {
		out.Heading = storiesText(n) + " without a score"
	}
	noted := map[string]*api.RubricReason{}
	other := api.RubricReason{Kind: api.RubricReasonKindUnrated, Reason: "Not rated with " + w.current.Code + " yet"}
	none := api.RubricReason{Kind: api.RubricReasonKindNone, Reason: "No reason noted"}
	for _, s := range unscored {
		to := &none
		reason := strings.TrimSpace(s.RatingNote)
		switch {
		case reason != "":
			key := strings.ToLower(reason)
			if noted[key] == nil {
				noted[key] = &api.RubricReason{Kind: api.RubricReasonKindNoted, Reason: reason}
			}
			to = noted[key]
		case w.ratedElsewhere(s.Work):
			to = &other
		}
		ref := w.storyRef(s.Work)
		if to == &none {
			ref.Version = some2(s.Version)
		}
		to.Stories = append(to.Stories, ref)
	}
	for _, r := range noted {
		out.Reasons = append(out.Reasons, *r)
	}
	slices.SortFunc(out.Reasons, func(a, b api.RubricReason) int {
		return cmp.Or(cmp.Compare(len(b.Stories), len(a.Stories)), byTitle(a.Reason, "", b.Reason, ""))
	})
	for _, r := range []api.RubricReason{other, none} {
		if len(r.Stories) > 0 {
			out.Reasons = append(out.Reasons, r)
		}
	}
	for i := range out.Reasons {
		out.Reasons[i].Words = storiesText(len(out.Reasons[i].Stories))
	}
	return out
}

// ratedElsewhere is true for a story with a complete rating on a version that
// isn't Current.
func (w *World) ratedElsewhere(work string) bool {
	return slices.ContainsFunc(w.d.Ratings[work], func(x Rating) bool {
		r := w.rubrics[x.Rubric]
		if r == nil || r == w.current {
			return false
		}
		_, done := rate(r, x.Values)
		return done
	})
}

// --- The versions -----------------------------------------------------------------

// rubricCards is every version as a plate: the Current one, then the Drafts,
// then the Archived ones, each the newest first.
func (w *World) rubricCards() []api.RubricVersionCard {
	counts := w.ratingCounts()
	order := map[string]int{"current": 0, "draft": 1, "archived": 2}
	sorted := slices.Clone(w.d.Rubrics)
	slices.SortStableFunc(sorted, func(a, b Rubric) int {
		// Codes count up ("v9", "v10"), so the longer one is the newer.
		return cmp.Or(cmp.Compare(order[a.Status], order[b.Status]), cmp.Compare(len(b.Code), len(a.Code)),
			cmp.Compare(strings.ToLower(b.Code), strings.ToLower(a.Code)))
	})
	cards := make([]api.RubricVersionCard, 0, len(sorted))
	for _, r := range sorted {
		n := counts[r.ID]
		line := whole(n) + " " + plural(n, "rating")
		if n == 0 {
			line = "No ratings yet"
		}
		if !r.Introduced.IsZero() {
			line += ", since " + r.Introduced.Display()
		}
		compare := []api.RubricCompare{}
		if r.Status != "current" {
			compare = w.compare(&r)
		}
		cards = append(cards, api.RubricVersionCard{
			Code: r.Code, Name: r.Name, Status: api.RubricVersionCardStatus(r.Status), Line: line, Formula: formulaLine(&r),
			Stamp: versionStamp(&r, r.Status, r.Introduced, n), Compare: compare, DeleteTitle: deleteTitle(&r, n),
		})
	}
	return cards
}
