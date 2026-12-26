package views

import (
	"slices"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The rating on the story form (phase 37), on the made-up journey with one
// story rated 2.50, 1.10, 2.60 and 0.30 and a made-up Draft version.

func ratingWorld(t *testing.T) (*World, string) {
	t.Helper()
	d := MadeUp()
	id := d.Stories[0].Work
	v3 := d.Rubrics[1]
	values := map[string]decimal.Decimal{}
	for i, v := range []string{"2.50", "1.10", "2.60", "0.30"} {
		values[v3.Components[i].ID] = decimal.RequireFromString(v)
	}
	old := map[string]decimal.Decimal{"v2-psychology": decimal.RequireFromString("3")}
	d.Ratings[id] = []Rating{{Rubric: "v2", Values: old}, {Rubric: "v3", RatedOn: testNowDate().AddDays(-30), Values: values, Note: "A made-up reason"}}
	draft := v3
	draft.ID, draft.Code, draft.Status = "v4", "v4", "draft"
	draft.Components = slices.Clone(v3.Components)
	for i := range draft.Components {
		draft.Components[i].ID = "v4-" + draft.Components[i].Code
	}
	d.Rubrics = append(d.Rubrics, draft)
	d.Stories[0].RatingNote = "A made-up note for no score"
	return Build(d, testNow), id
}

func form(t *testing.T, w *World, id string) api.StoryFormValues {
	t.Helper()
	v, _, ok := w.StoryForm(id)
	if !ok {
		t.Fatal("no form")
	}
	return v
}

// with copies the form with one value of the rating changed.
func with(v api.StoryFormValues, code, value string) api.StoryFormValues {
	rating := *v.Rating
	rating.Values = api.StoryFormRatingValues{}
	for k, x := range v.Rating.Values {
		rating.Values[k] = x
	}
	rating.Values[code] = value
	v.Rating = &rating
	return v
}

func TestTheFormOpensWithTheStoredRating(t *testing.T) {
	w, id := ratingWorld(t)
	v := form(t, w, id)
	want := api.StoryFormRatingValues{"character": "2.50", "world": "1.10", "reach": "2.60", "craft": "0.30"}
	for code, x := range want {
		if v.Rating.Values[code] != x {
			t.Errorf("%s: %q, want %q", code, v.Rating.Values[code], x)
		}
	}
	if deref(v.NoteRated) != "A made-up reason" || deref(v.NoteUnscored) != "A made-up note for no score" {
		t.Error("the two notes")
	}
	if v.Drafts == nil || len(*v.Drafts) != 1 || (*v.Drafts)[0].Values["craft"] != "" {
		t.Error("the draft, empty")
	}
	c := w.FormChoices()
	if c.Rating == nil || len(c.Rating.Components) != 4 || (*c.Drafts)[0].Label != "v4 · Draft" {
		t.Error("the choices")
	}
}

func TestTheRatingDate(t *testing.T) {
	w, id := ratingWorld(t)
	start := form(t, w, id)
	stored := *start.Rating.RatedOn
	today := testNowDate().String()
	date := func(v api.StoryFormValues) string {
		t.Helper()
		c := w.FormCheck(id, v)
		if c.RatingDate == nil {
			t.Fatal("no date")
		}
		return c.RatingDate.Date
	}
	check := func(name string, v api.StoryFormValues, want string) {
		t.Helper()
		if got := date(v); got != want {
			t.Errorf("%s: %q, want %q", name, got, want)
		}
	}
	check("as opened", start, stored)
	check("a value changed", with(start, "craft", "0.35"), today)
	check("put back, typed another way", with(start, "craft", "0,3"), stored)
	other := start
	other.Pages = "55"
	check("another field changed", other, stored)
	if plan := w.FormPlan(id, other, ChangedFields(start, other)); len(plan.Ratings) != 0 {
		t.Error("editing the pages writes the rating")
	}

	picked := with(start, "craft", "0.35")
	day := testNowDate().AddDays(-2).String()
	picked.Rating.DatePicked, picked.Rating.RatedOn = true, &day
	check("picked", picked, day)

	cleared := start
	cleared.Rating = &api.StoryFormRating{Values: api.StoryFormRatingValues{}}
	check("cleared", cleared, "")
	plan := w.FormPlan(id, cleared, ChangedFields(start, cleared))
	if len(plan.Ratings) != 1 || len(plan.Ratings[0].Values) != 0 || !plan.Ratings[0].RatedOn.IsZero() || plan.Ratings[0].Note != "A made-up reason" {
		t.Errorf("clearing keeps the note and drops the date: %+v", plan.Ratings)
	}

	changed := with(start, "craft", "0.35")
	plan = w.FormPlan(id, changed, ChangedFields(start, changed))
	if len(plan.Ratings) != 1 || plan.Ratings[0].Rubric != "v3" || plan.Ratings[0].RatedOn.String() != today {
		t.Errorf("only the current version, dated today: %+v", plan.Ratings)
	}
}

func TestRatingProblems(t *testing.T) {
	w, id := ratingWorld(t)
	start := form(t, w, id)
	words := func(v api.StoryFormValues) []string {
		out := []string{}
		for _, p := range w.FormCheck(id, v).Problems {
			if p.Field == "rating" || p.Field == "drafts" {
				out = append(out, p.Message)
			}
		}
		return out
	}
	half := with(with(start, "reach", ""), "craft", "")
	bad := with(with(start, "world", "6"), "craft", "-4")
	precise := with(start, "world", "1.234")
	future := with(start, "world", "2")
	later := testNowDate().AddDays(1).String()
	future.Rating.DatePicked, future.Rating.RatedOn = true, &later
	draft := start
	draft.Drafts = &[]api.StoryFormDraft{{Version: "v4", Values: api.StoryFormRatingValues{"character": "2"}}}
	for _, tc := range []struct {
		name string
		v    api.StoryFormValues
		want []string
	}{
		{"as opened", start, []string{}},
		{"half", half, []string{"Fill in Reach and Craft, or clear the rating."}},
		{"out of range", bad, []string{"World goes from 0 to 5.", "Craft goes from −3 to 1."}},
		{"too precise", precise, []string{"Enter a number for World, with at most two decimals."}},
		{"a later date", future, []string{"The rating date can’t be after today."}},
		{"half a draft", draft, []string{"v4: Fill in World, Reach and Craft, or clear the rating."}},
	} {
		if got := words(tc.v); !slices.Equal(got, tc.want) {
			t.Errorf("%s: %q, want %q", tc.name, got, tc.want)
		}
	}
}

func TestARatingIsOneRowOfAConflict(t *testing.T) {
	w, id := ratingWorld(t)
	start := form(t, w, id)
	day := testNowDate().String()
	theirs := with(start, "craft", "1")
	theirs.Rating.RatedOn = &day

	mine := start
	mine.Pages = "77"
	rows := w.FormConflicts(start, mine, theirs)
	var rating *api.StoryFormConflictRow
	for i := range rows {
		if rows[i].Field == "rating" {
			rating = &rows[i]
		}
	}
	if rating == nil || rating.Changed || !strings.Contains(rating.Theirs, "Craft 1") || !strings.Contains(rating.Yours, "5.08 · Character 2.50") {
		t.Errorf("the rating's row: %+v", rows)
	}
	// The same new values on both devices: nothing to choose.
	if rows := w.FormConflicts(start, with(start, "craft", "1.00"), theirs); rows != nil {
		t.Errorf("both made the same change: %+v", rows)
	}
	// Different values: one row, whole.
	rows = w.FormConflicts(start, with(start, "world", "2"), theirs)
	if len(rows) != 1 || rows[0].Field != "rating" {
		t.Errorf("one rating row: %+v", rows)
	}
}

func TestTheLiveLine(t *testing.T) {
	w, _ := ratingWorld(t)
	preview := func(values map[string]string) api.ScorePreview {
		typed := map[string]wire.Decimal{}
		for code, v := range values {
			typed[code] = wire.NewDecimal(decimal.RequireFromString(v))
		}
		return ScorePreview(w.d.Rubrics, api.ScorePreviewRequest{Values: &typed})
	}
	got := preview(map[string]string{"character": "2.50", "world": "1.10", "reach": "2.60", "craft": "0.30"})
	if got.Line == nil || got.Line.Score.Shown != "5.08" || deref(got.Sum) != "4.78 + 0.30" || got.Message != nil || len(*got.Bars) != 4 {
		t.Errorf("complete: %+v", got)
	}
	got = preview(map[string]string{"character": "2.50", "world": "1.10", "reach": "2.60", "craft": "-1"})
	if deref(got.Sum) != "4.78 − 1.00" {
		t.Errorf("a negative craft: %q", deref(got.Sum))
	}
	got = preview(map[string]string{"character": "5", "world": "5", "reach": "5", "craft": "0.43"})
	if deref(got.UncappedWords) == "" {
		t.Error("over ten")
	}
	got = preview(map[string]string{"character": "2", "world": "6"})
	if got.Message != nil || len(*got.Bars) != 2 {
		t.Errorf("out of range: no half-filled sentence, both lights: %+v", got)
	}
	got = preview(map[string]string{"character": "2", "world": "1"})
	if deref(got.Message) != "Fill in Reach and Craft to get a score. A half-filled rating can’t be saved." {
		t.Errorf("half: %q", deref(got.Message))
	}
	if got := preview(nil); got.Message != nil {
		t.Error("nothing typed yet says nothing")
	}
}

func testNowDate() calendar.Date { return calendar.InSofia(testNow) }
