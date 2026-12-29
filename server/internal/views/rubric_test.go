package views

import (
	"slices"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

func rubricPart(t *testing.T, v api.RubricView, code string) api.RubricPart {
	t.Helper()
	at := slices.IndexFunc(v.Parts, func(p api.RubricPart) bool { return p.Code == code })
	if at < 0 {
		t.Fatalf("no part %s", code)
	}
	return v.Parts[at]
}

func rateOn(d *Data, story, rubric, day string, typed ...string) {
	r := d.Rubrics[slices.IndexFunc(d.Rubrics, func(r Rubric) bool { return r.ID == rubric })]
	values := map[string]decimal.Decimal{}
	for i, v := range typed {
		values[r.Components[i].ID] = rounding.MustParse(v)
	}
	d.Ratings[story] = append(d.Ratings[story], Rating{Rubric: rubric, RatedOn: calendar.MustParse(day), Values: values})
}

func TestTheRulesOfTheCurrentVersion(t *testing.T) {
	v := Build(MadeUp(), testNow).Rubric()
	if v.Code != "v3" || v.Title != "Sidecontent Rating Index" || v.Line != "v3, Current since 28 Nov 2026" {
		t.Errorf("%q, %q, %q", v.Code, v.Title, v.Line)
	}
	if v.Formula.Form != api.RubricFormulaFormFraction || v.Formula.Line != "Score = Yield + Craft" || len(v.Rules) != 2 {
		t.Errorf("%+v, %q", v.Formula, v.Rules)
	}
	if v.Tabs.Parts != "4 parts" || v.Tabs.Current != "v3 Current" {
		t.Errorf("%+v", v.Tabs)
	}
	c, craft := rubricPart(t, v, "character"), rubricPart(t, v, "craft")
	if c.Range != "0 to 5" || craft.Range != "−3 to +1" {
		t.Errorf("%q, %q", c.Range, craft.Range)
	}
	words := func(p api.RubricPart) string {
		var out []string
		for _, i := range p.Items {
			out = append(out, i.Name+" "+i.Worth+" "+i.Share.Value().String())
		}
		return strings.Join(out, "; ")
	}
	if got := words(c); got != "Focus 0.50 10; Interiority 0.75 15; New (canon) 1.00 20; Pressure 1.25 25; Origin 1.50 30" {
		t.Error(got)
	}
	if got := words(craft); got != "Fanservice premise −1.0 25; Out of character −1.0 25; Tropes, up to −1.0 25; Amplified +0.5 12.5; Elevated +0.5 12.5" {
		t.Error(got)
	}
	for _, p := range v.Parts {
		if len(p.Text) != 0 || p.Note == nil || len(p.Spread) != 1 || !strings.HasPrefix(p.Gave, "You gave ") {
			t.Errorf("%s: %+v", p.Code, p)
		}
	}
}

func TestAStoryInTheFormula(t *testing.T) {
	d := MadeUp()
	d.Ratings = map[string][]Rating{}
	rateOn(d, "story-0", "v3", "2026-07-02", "2.40", "1.20", "2.70", "0.20")
	rateOn(d, "story-1", "v3", "2026-07-03", "5", "5", "4.72", "0.5")
	rateOn(d, "story-2", "v3", "2026-07-03", "1", "1", "1", "-3")
	rateOn(d, "story-3", "v3", "2026-07-01", "2", "2", "2", "-1.50")
	v := Build(d, testNow).Rubric()
	story := func(id string) api.RubricStory {
		return v.Stories[slices.IndexFunc(v.Stories, func(s api.RubricStory) bool { return s.Id == id })]
	}
	s := story("story-0")
	f := *s.Fraction
	if f.Top != "2.70" || f.Mid != "2.40" || f.Low != "1.20" || f.Yield != "4.875" || f.Craft != "0.20" || f.Minus {
		t.Errorf("%+v", f)
	}
	if s.Sum != "5.075" || s.How != api.RubricStoryHowShownAs || s.Score.Shown != "5.08" || s.WorthIt != "Worth it: Yes" {
		t.Errorf("%+v", s)
	}
	if s.Parts[0].Line != "2.40, its Mid" || s.Parts[2].Place != api.RubricStoryPartPlaceTop || s.Parts[3].Line != "0.20" {
		t.Errorf("%+v", s.Parts)
	}
	if want := "Score equals 5 times 2.70 plus 2 times 2.40 plus 1.20, divided by 4, plus 0.20. Yield is 4.875. Shown as 5.08."; s.Said != want {
		t.Error(s.Said)
	}
	if s = story("story-1"); s.Sum != "10.43" || s.How != api.RubricStoryHowKeptAt || s.Score.Shown != "10.00" {
		t.Errorf("%+v", s)
	}
	if s = story("story-2"); s.Sum != "−1.00" || s.How != api.RubricStoryHowKeptAt || s.Score.Shown != "0.00" || s.WorthIt != "Worth it: No" || !s.Fraction.Minus || s.Fraction.Craft != "3.00" {
		t.Errorf("%+v, %+v", s, s.Fraction)
	}
	// Equal parts: the first in the version's order stands higher.
	if s = story("story-3"); s.Sum != "" || s.How != api.RubricStoryHowEmpty || s.Parts[0].Place != api.RubricStoryPartPlaceTop || s.Parts[2].Place != api.RubricStoryPartPlaceLow {
		t.Errorf("%+v", s)
	}

	// Two were rated on the last day: the first by name.
	want := "story-1"
	if d.Works["story-2"].Title < d.Works["story-1"].Title {
		want = "story-2"
	}
	if v.Latest == nil || *v.Latest != want {
		t.Errorf("rated last: %v, want %s", v.Latest, want)
	}
	if got := v.Scoring; got.Rated != "4" || got.Ten != "1" || got.Worth.Value != "3" || got.Worth.Label != "worth it, 1 not" || got.Worth.Not[0].Id != "story-2" {
		t.Errorf("%+v", got)
	}

	// 1.00 in World: the lowest is story-2; Reach 1 to 4.72; Craft crosses zero.
	craft := rubricPart(t, v, "craft").Spread[0]
	if len(craft.Bars) != 2 || !craft.Bars[0].Below || craft.Bars[1].Below || craft.Lowest.Value != "−3.00" || craft.Highest.Value != "0.50" || craft.Mean != "−0.95" {
		t.Errorf("%+v", craft)
	}
	if craft.Bars[0].Start.Value().String() != "0" || craft.Bars[0].Length.Value().String() != "37.5" || craft.Bars[1].Length.Value().String() != "6.25" {
		t.Errorf("%+v", craft.Bars)
	}
	reach := rubricPart(t, v, "reach")
	if reach.Gave != "You gave 1.00 to 4.72, 2.61 on average." || reach.Spread[0].Lowest.Story != "story-2" ||
		reach.Spread[0].Highest.Label != "4.72 highest, open "+d.Works["story-1"].Title {
		t.Errorf("%q, %+v", reach.Gave, reach.Spread[0])
	}
}

// Of several stories with the same lowest value the one rated last opens.
func TestTheLowestIsTheOneRatedLast(t *testing.T) {
	d := MadeUp()
	d.Ratings = map[string][]Rating{}
	rateOn(d, "story-0", "v3", "2026-07-02", "1", "2", "2", "0")
	rateOn(d, "story-1", "v3", "2026-07-09", "1", "2", "2", "0")
	rateOn(d, "story-2", "v3", "2026-07-05", "1", "2", "2", "0")
	s := rubricPart(t, Build(d, testNow).Rubric(), "character").Spread[0]
	if s.Lowest.Story != "story-1" || s.Highest.Story != "story-1" {
		t.Errorf("%+v", s)
	}
}

func TestStoriesWithoutAScoreByReason(t *testing.T) {
	v := Build(MadeUp(), testNow).Rubric().Scoring.Unscored
	var got []string
	total := 0
	for _, r := range v.Reasons {
		got = append(got, string(r.Kind)+": "+r.Reason+" ("+r.Words+")")
		total += len(r.Stories)
	}
	want := "noted: Waiting for the full text. (2 stories); noted: Skipped, so there is nothing to score. (1 story); none: No reason noted (3 stories)"
	if s := strings.Join(got, "; "); s != want {
		t.Error(s)
	}
	if v.Heading != storiesText(total)+" without a score" {
		t.Error(v.Heading)
	}

	// Without its note, the one rated only with v2 has a group of its own.
	d := MadeUp()
	d.Stories[5].RatingNote = ""
	reasons := Build(d, testNow).Rubric().Scoring.Unscored.Reasons
	at := len(reasons) - 2
	if r := reasons[at]; r.Kind != api.RubricReasonKindUnrated || r.Reason != "Not rated with v3 yet" || r.Stories[0].Id != "story-5" {
		t.Errorf("%+v", r)
	}
}

func TestTheRubricWithoutRatings(t *testing.T) {
	d := MadeUp()
	d.Ratings = map[string][]Rating{}
	v := Build(d, testNow).Rubric()
	if v.Latest != nil || len(v.Stories) != 0 || v.Scoring.Average != nil || v.Scoring.Rated != "0" {
		t.Errorf("%+v", v.Scoring)
	}
	for _, p := range v.Parts {
		if len(p.Spread) != 0 || p.Gave != "You haven’t rated anything with it yet." {
			t.Errorf("%+v", p)
		}
	}
	if v.Versions[0].Line != "No ratings yet, since 28 Nov 2026" {
		t.Error(v.Versions[0].Line)
	}
}

// Another formula as the Current one: its parts on one line, no Top, no
// Yield and no Worth it anywhere.
func TestASumAsTheCurrentVersion(t *testing.T) {
	d := MadeUp()
	d.Rubrics[0].Status, d.Rubrics[1].Status = "current", "archived"
	d.Rubrics[0].Components[0].Definition = "Made-up words about it.\n\nAnd more."
	v := Build(d, testNow).Rubric()
	if v.Formula.Form != api.RubricFormulaFormLine || v.Formula.Line != "Score = Psychology + Lore + Delivery" || v.Line != "v2, Current" || v.Title != "The Observer's Refined Index" {
		t.Errorf("%+v, %q, %q", v.Formula, v.Line, v.Title)
	}
	if p := v.Parts[0]; len(p.Items) != 0 || len(p.Text) != 2 {
		t.Errorf("%+v", p)
	}
	if len(v.Stories) != 8 {
		t.Fatalf("%d stories", len(v.Stories))
	}
	for _, s := range v.Stories {
		if s.Fraction != nil || s.WorthIt != "" || !strings.HasPrefix(s.Line, "Score = ") || strings.Contains(s.Line, "+ −") {
			t.Errorf("%+v", s)
		}
	}
	if v.Scoring.Worth.Value != "" || v.Scoring.Worth.Label != "" {
		t.Errorf("%+v", v.Scoring.Worth)
	}
}

func TestTheVersionsInOrder(t *testing.T) {
	d := MadeUp()
	for _, code := range []string{"v9", "v10"} {
		d.Rubrics = append(d.Rubrics, Rubric{ID: code, Code: code, Name: "Made-up " + code, Status: "draft", Formula: "sum", Decimals: 2,
			Components: []Component{{ID: code + "-a", Code: "a", Name: "Mood", Role: "additive", Max: decimal.NewFromInt(5)}}})
	}
	var got []string
	for _, c := range Build(d, testNow).Rubric().Versions {
		got = append(got, c.Code+" "+string(c.Status)+", "+c.Line+", "+c.Formula)
	}
	want := "v3 current, 10 ratings, since 28 Nov 2026, Score = Yield + Craft|v10 draft, No ratings yet, Score = Mood|v9 draft, No ratings yet, Score = Mood|" +
		"v2 archived, 8 ratings, Score = Psychology + Lore + Delivery"
	if s := strings.Join(got, "|"); s != want {
		t.Error(s)
	}
}
