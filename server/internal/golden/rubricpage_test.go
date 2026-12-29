package golden

import (
	"slices"
	"strconv"
	"testing"
	"time"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// rubricWorld is gen 1's 102 ratings on both versions and four stories
// without one, as the golden files hold them.
func rubricWorld(t *testing.T) (*views.World, []v3Row) {
	t.Helper()
	rows, err := loadV3()
	if err != nil {
		t.Fatal(err)
	}
	old, err := loadV2()
	if err != nil {
		t.Fatal(err)
	}
	five, one := decimal.NewFromInt(5), decimal.NewFromInt(1)
	low, half := decimal.NewFromInt(-3), rounding.MustParse("4.5")
	d := &views.Data{
		Settings: views.Settings{JourneyStart: journeyStart, StatsFromDay: 1, EnglishVolumes: 30},
		Works:    map[string]views.Work{}, Books: map[string]views.Book{}, Maps: map[string]views.Map{}, Ratings: map[string][]views.Rating{},
		Rubrics: []views.Rubric{
			{ID: "v2", Code: "v2", Name: "The Observer's Refined Index v2", Status: "archived", Formula: "v2", Decimals: v2Decimals, Components: []views.Component{
				{ID: "p", Code: "psychology", Name: "Psychology", Role: "additive", Max: half},
				{ID: "l", Code: "lore", Name: "Lore", Role: "additive", Max: half},
				{ID: "d", Code: "delivery", Name: "Delivery", Role: "additive", Min: low, Max: one},
			}},
			{ID: "v3", Code: "v3", Name: "Sidecontent Rating Index v3", Status: "current", Formula: "v3", Decimals: v3Decimals, Introduced: calendar.MustParse("2026-11-28"), Components: []views.Component{
				{ID: "c", Code: "character", Name: "Character", Role: "yield", Max: five},
				{ID: "w", Code: "world", Name: "World", Role: "yield", Max: five},
				{ID: "r", Code: "reach", Name: "Reach", Role: "yield", Max: five},
				{ID: "x", Code: "craft", Name: "Craft", Role: "modifier", Min: low, Max: one},
			}},
		},
	}
	story := func(id, title string) {
		d.Works[id] = views.Work{ID: id, Kind: "side_story", Title: title}
		d.Stories = append(d.Stories, views.Story{Work: id, Status: "completed", BannerArc: 1})
	}
	for i, r := range rows {
		id := "story-" + strconv.Itoa(i)
		story(id, r.name)
		name := r.name
		if s, ok := v2Spelling[name]; ok {
			name = s
		}
		if at := slices.IndexFunc(old, func(o v2Row) bool { return o.name == name }); at >= 0 {
			o := old[at]
			d.Ratings[id] = append(d.Ratings[id], views.Rating{Rubric: "v2", Values: map[string]decimal.Decimal{"p": o.psychology, "l": o.lore, "d": o.delivery}})
		}
		d.Ratings[id] = append(d.Ratings[id], views.Rating{Rubric: "v3", Values: map[string]decimal.Decimal{"c": r.character, "w": r.world, "r": r.reach, "x": r.craft}})
	}
	for i := range 4 {
		story("unrated-"+strconv.Itoa(i), "Unrated "+strconv.Itoa(i))
	}
	return views.Build(d, time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)), rows
}

// The Rubric page on gen 1's ratings (phase 60): the counts of doc 10, and
// each part's lowest, average and highest worked out a second way, straight
// from the rows of sidecontent-v3.tsv.
func TestTheRubricPageIsGenOnesNumbers(t *testing.T) {
	w, rows := rubricWorld(t)
	v := w.Rubric()
	if v.Title != "Sidecontent Rating Index" || v.Line != "v3, Current since 28 Nov 2026" {
		t.Errorf("%q, %q", v.Title, v.Line)
	}
	s := v.Scoring
	if s.Rated != "102" || s.Ten != "6" || s.Worth.Value != "102" || s.Worth.Label != "worth it, all of them" || len(s.Worth.Not) != 0 {
		t.Errorf("%s rated, %s at 10.00, %s %s", s.Rated, s.Ten, s.Worth.Value, s.Worth.Label)
	}
	if s.Unscored.Heading != "4 stories without a score" || len(s.Unscored.Reasons) != 1 || s.Unscored.Reasons[0].Kind != api.RubricReasonKindNone {
		t.Errorf("%+v", s.Unscored)
	}
	sum := decimal.Zero
	for _, r := range rows {
		sum = sum.Add(r.result.Score)
	}
	count := decimal.NewFromInt(int64(len(rows)))
	if want := fixed(rounding.Div(sum, count), 2); s.Average == nil || *s.Average != want {
		t.Errorf("the average is %v, want %s", s.Average, want)
	}
	counted := 0
	for _, g := range s.Groups {
		counted += g.Count
	}
	if counted != 102 {
		t.Errorf("the groups hold %d stories", counted)
	}

	for i, value := range []func(v3Row) decimal.Decimal{
		func(r v3Row) decimal.Decimal { return r.character }, func(r v3Row) decimal.Decimal { return r.world },
		func(r v3Row) decimal.Decimal { return r.reach }, func(r v3Row) decimal.Decimal { return r.craft },
	} {
		low, high, sum := value(rows[0]), value(rows[0]), decimal.Zero
		for _, r := range rows {
			low, high, sum = decimal.Min(low, value(r)), decimal.Max(high, value(r)), sum.Add(value(r))
		}
		show := func(d decimal.Decimal) string {
			if d.IsNegative() {
				return "−" + fixed(d.Abs(), 2)
			}
			return fixed(d, 2)
		}
		got := v.Parts[i].Spread[0]
		if got.Lowest.Value != show(low) || got.Highest.Value != show(high) || got.Mean != show(rounding.Div(sum, count)) {
			t.Errorf("%s: %s, %s, %s; want %s, %s, %s", v.Parts[i].Name, got.Lowest.Value, got.Mean, got.Highest.Value,
				show(low), show(rounding.Div(sum, count)), show(high))
		}
	}

	if len(v.Stories) != 102 {
		t.Fatalf("%d stories in the formula", len(v.Stories))
	}
	for _, story := range v.Stories {
		at := slices.IndexFunc(rows, func(r v3Row) bool { return r.name == story.Title })
		if want := fixed(rows[at].sheetScore, 2); story.Score.Shown != want {
			t.Errorf("a story shows %s, the sheet %s", story.Score.Shown, want)
		}
		switch story.Title {
		case awkwardDuo:
			if story.Sum != "5.075" || story.How != api.RubricStoryHowShownAs || story.Score.Shown != "5.08" || story.Fraction.Yield != "4.775" {
				t.Errorf("%+v", story)
			}
		case bondsOfIce:
			if story.How != api.RubricStoryHowKeptAt || story.Score.Shown != "10.00" {
				t.Errorf("%+v", story)
			}
		}
	}
}
