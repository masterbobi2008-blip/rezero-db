package views

import (
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// withDraft is the made-up journey with a Draft like v3, already rated:
// story-0 and story-1 with it, everything else with v3 only.
func withDraft(t *testing.T) *Data {
	t.Helper()
	d := MadeUp()
	typed := []api.RubricPartTyped{{From: "0", To: "5"}, {From: "0", To: "5"}, {From: "0", To: "5"}, {From: "-3", To: "1"}}
	r, err := Build(d, testNow).PlanAddRubric("v4", "A Made-up Draft", "v3", typed)
	if err != nil {
		t.Fatal(err)
	}
	r.ID = "v4"
	for i := range r.Components {
		r.Components[i].ID = "v4-" + r.Components[i].Code
	}
	d.Rubrics = append(d.Rubrics, r)
	rateOn(d, "story-0", "v4", "2026-12-01", "5", "5", "5", "1")
	rateOn(d, "story-1", "v4", "2026-12-01", "1", "1", "1", "0")
	return d
}

// problems are a refusal's fields and words; the test fails on anything else.
func problems(t *testing.T, err error) string {
	t.Helper()
	var bad *Refused
	if !errors.As(err, &bad) {
		t.Fatalf("not a refusal: %v", err)
	}
	var out []string
	for _, p := range bad.Problems {
		out = append(out, p.Field+": "+p.Message)
	}
	return strings.Join(out, "|")
}

func TestADraftLikeV3CopiesTheParts(t *testing.T) {
	d := withDraft(t)
	v3, v4 := Build(d, testNow).rubricByCode("v3"), Build(d, testNow).rubricByCode("v4")
	if v4.Status != "draft" || v4.Formula != "v3" || v4.Definition != v3.Definition || len(v4.Components) != 4 {
		t.Fatalf("%+v", v4)
	}
	for i, c := range v4.Components {
		of := v3.Components[i]
		if c.Name != of.Name || c.Code != of.Code || c.Role != of.Role || c.Note != of.Note || len(c.Items) != len(of.Items) || len(c.Items) == 0 {
			t.Errorf("%s isn't v3's", c.Code)
		}
	}
}

func TestADraftAsASum(t *testing.T) {
	r, err := Build(MadeUp(), testNow).PlanAddRubric(" v7 ", " A  Made-up Sum ", "sum", []api.RubricPartTyped{
		{Name: "The Mood", From: "0", To: "5.5"}, {Name: "the-mood", From: "−1", To: "1"}, {Name: "4", From: "0", To: "3"},
	})
	if err != nil {
		t.Fatal(err)
	}
	var codes []string
	for _, c := range r.Components {
		codes = append(codes, c.Code+" "+c.Role+" "+c.Min.String()+" "+c.Max.String())
	}
	if got := r.Code + ", " + r.Name + ", " + strings.Join(codes, ", "); got != "v7, A Made-up Sum, the-mood additive 0 5.5, the-mood-2 additive -1 1, part-4 additive 0 3" {
		t.Error(got)
	}
}

func TestWhatADraftNeeds(t *testing.T) {
	w := Build(withDraft(t), testNow)
	one := []api.RubricPartTyped{{Name: "Mood", From: "0", To: "5"}}
	const parts = "parts: Each part needs a name, and its To must be higher than its From."
	for _, c := range []struct {
		code, name string
		parts      []api.RubricPartTyped
		want       string
	}{
		{"V4", "A", one, "code: You already have a v4."},
		{"", "A", one, "code: Give it a short code, for example v5."},
		{"new", "A", one, "code: Give it a short code, for example v5."},
		{"v 5", "A", one, "code: Give it a short code, for example v5."},
		{"v5-and-much-more", "", one, "code: Give it a short code, for example v5.|name: Give it a name."},
		{"v5", "A", nil, parts},
		{"v5", "A", []api.RubricPartTyped{{Name: "", From: "0", To: "5"}}, parts},
		{"v5", "A", []api.RubricPartTyped{{Name: "Mood", From: "5", To: "5"}}, parts},
		{"v5", "A", []api.RubricPartTyped{{Name: "Mood", From: "0", To: "1.234"}}, parts},
		{"v5", "A", []api.RubricPartTyped{{Name: "Mood", From: "0", To: "101"}}, parts},
		{"v5", "A", append(slices.Clone(one), api.RubricPartTyped{Name: "mood", From: "0", To: "5"}), "parts: You already have a part called mood."},
	} {
		_, err := w.PlanAddRubric(c.code, c.name, "sum", c.parts)
		if got := problems(t, err); got != c.want {
			t.Errorf("%q: %s", c.code, got)
		}
	}
	if _, err := w.PlanAddRubric("v5", "A", "v3", one); err == nil {
		t.Error("like v3 with one part is taken")
	}
}

func TestTheFormulaOfATypedDraft(t *testing.T) {
	for _, c := range []struct {
		parts []api.RubricPartTyped
		want  string
	}{
		{nil, "|"},
		{[]api.RubricPartTyped{{Name: "Mood", From: "0", To: ""}}, "Score = Mood|"},
		{[]api.RubricPartTyped{{Name: "Mood", From: "0", To: "8"}, {Name: "", From: "−1", To: "2.5"}}, "Score = Mood|From −1 to 10.5, kept between 0 and 10."},
		{[]api.RubricPartTyped{{Name: "Mood", From: "0", To: "8"}, {Name: "Pace", From: "0", To: "2"}}, "Score = Mood + Pace|From 0 to 10, kept between 0 and 10."},
	} {
		if f := RubricDraftFormula(c.parts); f.Line+"|"+f.Range != c.want {
			t.Errorf("%s|%s", f.Line, f.Range)
		}
	}
}

func rubricCard(t *testing.T, w *World, code string) api.RubricVersionCard {
	t.Helper()
	all := w.Rubric().Versions
	at := slices.IndexFunc(all, func(c api.RubricVersionCard) bool { return c.Code == code })
	if at < 0 {
		t.Fatalf("no %s", code)
	}
	return all[at]
}

func TestMakeCurrentSaysWhatChanges(t *testing.T) {
	w := Build(withDraft(t), testNow)
	var rows []string
	for _, r := range rubricCard(t, w, "v4").Compare {
		rows = append(rows, r.Label+" "+r.Now+" "+r.After)
	}
	want := "Stories with a score 10 2|Stories without a score 6 14|Average score 5.26 6.00|At 10.00 0 1"
	if got := strings.Join(rows, "|"); got != want {
		t.Error(got)
	}
	if c := rubricCard(t, w, "v3"); len(c.Compare) != 0 || c.DeleteTitle != "" {
		t.Errorf("%+v", c)
	}
	if got := rubricCard(t, w, "v4").DeleteTitle; got != "Delete v4 and its 2 ratings?" {
		t.Error(got)
	}
}

func rubricJSON(t *testing.T, v api.RubricView) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

// switchTo does to the data what the save writes.
func switchTo(d *Data, p RubricSwitch) {
	for i := range d.Rubrics {
		switch r := &d.Rubrics[i]; r.ID {
		case p.From.ID:
			r.Status, r.Introduced = p.FromStatus, p.FromSince
		case p.To.ID:
			r.Status, r.Introduced = "current", p.ToSince
		}
	}
}

func TestMakeCurrentAndItsUndo(t *testing.T) {
	d := withDraft(t)
	w := Build(d, testNow)
	before := rubricJSON(t, w.Rubric())
	p, err := w.PlanMakeCurrent("V4", api.RubricMakeCurrent{Stamp: rubricCard(t, w, "v4").Stamp, Now: "v3"})
	if err != nil {
		t.Fatal(err)
	}
	if p.From.Code != "v3" || p.To.Code != "v4" || p.ToSince != w.today || p.FromSince != calendar.MustParse("2026-11-28") || p.Saved.Message != "v4 is Current" {
		t.Errorf("%+v", p)
	}
	undo := *p.Saved.Undo
	switchTo(d, p)
	w = Build(d, testNow)
	v := w.Rubric()
	if v.Code != "v4" || len(v.Stories) != 2 || rubricCard(t, w, "v3").Status != "archived" {
		t.Error("the page didn't follow")
	}
	if got := len(w.Rankings().Stories); got != 2 {
		t.Errorf("Rankings has %d stories", got)
	}
	back, err := w.PlanMakeCurrent(undo.Code, api.RubricMakeCurrent{Stamp: undo.Stamp, Now: undo.Now, Undo: true, Undated: undo.Undated, Draft: undo.Draft})
	if err != nil {
		t.Fatal(err)
	}
	if back.Saved.Message != "v3 is Current again" || back.Saved.Undo != nil {
		t.Errorf("%+v", back.Saved)
	}
	switchTo(d, back)
	if rubricJSON(t, Build(d, testNow).Rubric()) != before {
		t.Error("the undo left something behind")
	}
}

func TestSavesThatAreOutOfDate(t *testing.T) {
	w := Build(withDraft(t), testNow)
	stamp := rubricCard(t, w, "v4").Stamp
	for name, try := range map[string]func() error{
		"another Current": func() error {
			_, err := w.PlanMakeCurrent("v4", api.RubricMakeCurrent{Stamp: stamp, Now: "v2"})
			return err
		},
		"already Current": func() error {
			_, err := w.PlanMakeCurrent("v3", api.RubricMakeCurrent{Stamp: rubricCard(t, w, "v3").Stamp, Now: "v3"})
			return err
		},
		"rename": func() error { _, err := w.PlanRenameRubric("v4", "older", "A Name"); return err },
		"delete": func() error { _, err := w.PlanDeleteRubric("v4", "older"); return err },
	} {
		var changed *RubricChanged
		if err := try(); !errors.As(err, &changed) || !strings.HasSuffix(changed.Words, " was changed on another device.") {
			t.Errorf("%s: %v", name, err)
		}
	}
	if _, err := w.PlanDeleteRubric("v2", rubricCard(t, w, "v2").Stamp); problems(t, err) != "code: Only a Draft can be deleted." {
		t.Error(err)
	}
	if _, err := w.PlanDeleteRubric("v9", ""); !errors.Is(err, ErrNotFound) {
		t.Error(err)
	}
	if r, err := w.PlanRenameRubric("v2", rubricCard(t, w, "v2").Stamp, "  Another  Name "); err != nil || r.New != "Another Name" {
		t.Errorf("%+v, %v", r, err)
	}
	if _, err := w.PlanRenameRubric("v2", rubricCard(t, w, "v2").Stamp, " "); problems(t, err) != "name: Give it a name." {
		t.Error(err)
	}
}

func TestChangingAPart(t *testing.T) {
	w := Build(withDraft(t), testNow)
	r, was, err := w.RubricPart("v3", "Character")
	if err != nil {
		t.Fatal(err)
	}
	given := PartGiven{Version: 40, Any: true, Lowest: rounding.MustParse("0.5"), Highest: rounding.MustParse("4.75")}
	ask := func(fn func(*api.RubricPartChange)) api.RubricPartChange {
		e := w.partEdit(r, was)
		c := api.RubricPartChange{Stamp: e.Stamp, Name: e.Name, From: e.From, To: e.To, Items: e.Items, Note: e.Note, Text: e.Text}
		fn(&c)
		return c
	}
	same, err := PlanRubricPart(r, was, given, ask(func(*api.RubricPartChange) {}))
	if err != nil || partStamp(&same) != partStamp(was) {
		t.Errorf("saving it as it opens changes it: %v", err)
	}
	is, err := PlanRubricPart(r, was, given, ask(func(c *api.RubricPartChange) {
		c.From, c.To, c.Note = "0.5", "4,75", " A new note "
		c.Items = []api.RubricItemTyped{{Name: " One  thing", Worth: "0.5"}, {}, {Name: "Another", Worth: "−1"}}
	}))
	if err != nil {
		t.Fatal(err)
	}
	if is.Min.String() != "0.5" || is.Max.String() != "4.75" || is.Note != "A new note" || len(is.Items) != 2 || is.Items[0].Name != "One thing" || is.Items[1].Worth.String() != "-1" {
		t.Errorf("%+v", is)
	}
	const item = "items: Each item needs a name and what it’s worth, for example 0.5 or −1."
	for name, c := range map[string]struct {
		change func(*api.RubricPartChange)
		want   string
	}{
		"a value above":  {func(c *api.RubricPartChange) { c.To = "4" }, "to: You’ve already given 4.75, so this can’t be lower."},
		"a value below":  {func(c *api.RubricPartChange) { c.From = "1" }, "from: You’ve already given 0.50, so this can’t be higher."},
		"no number":      {func(c *api.RubricPartChange) { c.From, c.To = "x", "" }, "from: Type a number, for example 5.|to: Type a number, for example 5."},
		"its name":       {func(c *api.RubricPartChange) { c.Name = "Another" }, "name: Its name can’t change once a story is rated with v3."},
		"no name":        {func(c *api.RubricPartChange) { c.Name = " " }, "name: Give it a name."},
		"an empty item":  {func(c *api.RubricPartChange) { c.Items = []api.RubricItemTyped{{Name: "One"}} }, item},
		"worth nothing":  {func(c *api.RubricPartChange) { c.Items = []api.RubricItemTyped{{Name: "One", Worth: "0"}} }, item},
		"three decimals": {func(c *api.RubricPartChange) { c.Items = []api.RubricItemTyped{{Name: "One", Worth: "0.125"}} }, item},
	} {
		if _, err := PlanRubricPart(r, was, given, ask(c.change)); problems(t, err) != c.want {
			t.Errorf("%s: %s", name, problems(t, err))
		}
	}
	if _, err := PlanRubricPart(r, was, PartGiven{}, ask(func(c *api.RubricPartChange) { c.From, c.To = "5", "5" })); problems(t, err) != "to: To must be higher than From." {
		t.Error(err)
	}
	if _, err := PlanRubricPart(r, was, PartGiven{}, ask(func(c *api.RubricPartChange) { c.Name = "Craft" })); problems(t, err) != "name: You already have a part called Craft." {
		t.Error(err)
	}
	var changed *RubricChanged
	if _, err := PlanRubricPart(r, was, given, ask(func(c *api.RubricPartChange) { c.Stamp = "older" })); !errors.As(err, &changed) || changed.Stamp != partStamp(was) || changed.Words != "Character was changed on another device." {
		t.Errorf("%v", err)
	}
}
