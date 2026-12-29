package views

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

func versionPage(t *testing.T, d *Data, code string) api.RubricVersionView {
	t.Helper()
	v, err := Build(d, testNow).RubricVersion(code)
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func rowsOf(v api.RubricVersionView, way api.RubricChangeWay) []string {
	var out []string
	for _, g := range v.Groups {
		if g.Way == way {
			for _, s := range g.Stories {
				out = append(out, s.Id+" "+s.Mine+" "+s.Score.Shown+" "+s.Shift+" "+s.Said)
			}
		}
	}
	return out
}

func TestADraftsShiftIsDraftMinusCurrent(t *testing.T) {
	d := withDraft(t)
	d.Ratings["story-0"], d.Ratings["story-1"] = nil, nil
	rateOn(d, "story-0", "v3", "2026-11-28", "2", "2", "2", "0")
	rateOn(d, "story-1", "v3", "2026-11-28", "2", "2", "2", "0")
	rateOn(d, "story-0", "v4", "2026-12-01", "5", "5", "5", "1")  // 11, kept at 10
	rateOn(d, "story-1", "v4", "2026-12-01", "1", "1", "1", "-3") // below 0, kept at 0
	v := versionPage(t, d, "v4")
	if v.Shape != api.RubricVersionViewShapeCards || v.Line != "v4, Draft" || v.Words.Older != "Today" || v.Words.Today != "Today, with v3" ||
		v.Words.Key != "Filled: today, with v3. Outlined: with v4." {
		t.Errorf("%s %q %+v", v.Shape, v.Line, v.Words)
	}
	if got := strings.Join(append(rowsOf(v, api.RubricChangeWayUp), rowsOf(v, api.RubricChangeWayDown)...), "|"); got !=
		"story-0 10.00 4.00 ▲ 6.00 up 6.00|story-1 0.00 4.00 ▼ 4.00 down 4.00" {
		t.Error(got)
	}
	if len(v.Cards) != 2 || v.Cards[0].Id != "story-0" {
		t.Errorf("%+v", v.Cards)
	}
	parts := v.Groups[0].Stories[0]
	if len(parts.MineParts) != 4 || parts.MineParts[3].Value != "1.00" || parts.NowParts[0].Value != "2.00" || parts.MineParts[3].Bar.Below {
		t.Errorf("%+v", parts)
	}
	if below := v.Groups[1].Stories[0].MineParts[3]; below.Value != "−3.00" || !below.Bar.Below {
		t.Errorf("%+v", below)
	}
}

// The next story is the best one of Rankings that the Draft doesn't rate, and a
// half rating isn't one.
func TestTheNextStoryToRateFollowsRankings(t *testing.T) {
	d := withDraft(t)
	w := Build(d, testNow)
	var order []string
	for _, s := range w.Rankings().Stories {
		if s.Id != "story-0" && s.Id != "story-1" {
			order = append(order, s.Id)
		}
	}
	v := versionPage(t, d, "v4")
	if v.Next == nil || v.Next.Id != order[0] || !strings.HasPrefix(v.Rated, "2 of ") || !strings.HasSuffix(v.Rated, " stories rated with v4") {
		t.Fatalf("%+v, %q", v.Next, v.Rated)
	}
	rateOn(d, order[0], "v4", "2026-12-02", "3", "3", "3", "0")
	full := d.Ratings[order[1]]
	d.Ratings[order[1]] = append(slices.Clone(full), Rating{Rubric: "v4", Values: map[string]decimal.Decimal{"v4-character": ten}})
	if v = versionPage(t, d, "v4"); v.Next == nil || v.Next.Id != order[1] {
		t.Errorf("%+v", v.Next)
	}
	d.Ratings[order[1]] = full
	for _, id := range order[1:] {
		rateOn(d, id, "v4", "2026-12-03", "3", "3", "3", "0")
	}
	v = versionPage(t, d, "v4")
	if v.Next != nil || v.Shape != api.RubricVersionViewShapeGroups && len(order) > fewRated {
		t.Errorf("%+v, %s", v.Next, v.Shape)
	}
}

func TestAVersionWithNothingToCompare(t *testing.T) {
	d := withDraft(t)
	for work, list := range d.Ratings {
		d.Ratings[work] = slices.DeleteFunc(slices.Clone(list), func(r Rating) bool { return r.Rubric == "v4" })
	}
	v := versionPage(t, d, "v4")
	if v.Shape != api.RubricVersionViewShapeEmpty || v.Words.Empty != "Nothing rated with v4 yet" || v.First != nil || v.Next == nil || len(v.Parts) != 4 {
		t.Errorf("%s, %+v, %v, %v", v.Shape, v.Words, v.First, v.Next)
	}
	// Rated with the Draft only: it has no Shift, and it doesn't count as "3 of 27".
	unscored := ""
	for _, s := range d.Stories {
		if _, done := Build(d, testNow).currentScore(s.Work); !done {
			unscored = s.Work
		}
	}
	rateOn(d, unscored, "v4", "2026-12-01", "3", "3", "3", "0")
	v = versionPage(t, d, "v4")
	if v.Shape != api.RubricVersionViewShapeCards || v.WithoutLine != "1 story without a Shift" || v.Without[0].Words != "Not rated with v3" ||
		v.Without[0].Mine != "6.00" || !strings.HasPrefix(v.Rated, "0 of ") {
		t.Errorf("%s, %q, %+v, %q", v.Shape, v.WithoutLine, v.Without, v.Rated)
	}
	// The Current version's own code leads to the Rubric: nothing is compared.
	if v = versionPage(t, d, "v3"); v.Card.Status != api.RubricVersionCardStatusCurrent || len(v.Without) != 0 || v.First != nil {
		t.Errorf("%+v", v.Card)
	}
	if _, err := Build(d, testNow).RubricVersion("v9"); !errors.Is(err, ErrNotFound) {
		t.Error(err)
	}
}
