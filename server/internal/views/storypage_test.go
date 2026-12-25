package views

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// The Story page's words and sums (phase 34), on the made-up journey.

// storyData is the made-up journey with one story of its own to shape.
func storyData(t *testing.T) (*Data, string) {
	t.Helper()
	d := MadeUp()
	id := "page-story"
	d.Works[id] = Work{ID: id, Kind: "side_story", Title: "A Made-Up Night", Pages: 100, FirstTextPage: 1, Notes: "One.\n\nTwo."}
	d.Stories = append(d.Stories, Story{Work: id, Version: 1, Status: "upcoming", BannerArc: 3, Placement: 4, Camp: "camp-a"})
	return d, id
}

func pageOf(t *testing.T, d *Data, id string) api.StoryPage {
	t.Helper()
	v, err := Build(d, testNow).Story(id)
	if err != nil {
		t.Fatal(err)
	}
	return v.Page
}

func TestAStoryWithNothingInIt(t *testing.T) {
	d, id := storyData(t)
	p := pageOf(t, d, id)
	if p.Detail != "Side story · Arc 3 · after Volume 4 · Camp A" {
		t.Errorf("detail %q", p.Detail)
	}
	if len(p.Blockers) != 0 || p.BlockedWords != nil || p.Rating != nil || p.Score != nil || p.Chapters != nil {
		t.Errorf("an empty story: %+v", p)
	}
	if p.Reading.Pages == nil && len(p.Reading.Sessions) != 0 {
		t.Error("sessions on a story never read")
	}
	if strings.Join(p.Notes, "|") != "One.|Two." || p.Cover.Kind != api.PageCoverKindNone {
		t.Errorf("notes %q, cover %q", p.Notes, p.Cover.Kind)
	}
}

func TestSessionsGapsAndBlockers(t *testing.T) {
	d, id := storyData(t)
	for i, day := range []int{10, 11, 14, 15, 16, 17, 20} {
		d.Sessions = append(d.Sessions, Session{
			ID: "p" + whole(i), Date: calendar.New(2026, 12, 1).AddDays(day - 10), Work: id, From: i*5 + 1, To: i*5 + 5,
		})
	}
	d.Queue = append(d.Queue, QueueEntry{Work: id})
	d.Files[id] = []File{{ID: "f", Name: "made-up.pdf", Type: "application/pdf", Size: 2_500_000, Added: calendar.New(2026, 12, 6)}}
	p := pageOf(t, d, id)
	var words []string
	for _, e := range p.Reading.Sessions {
		if e.Kind == api.Gap {
			words = append(words, *e.Words)
		}
	}
	if got := strings.Join(words, ","); got != "2 days not read,2 days not read" {
		t.Errorf("gaps %q", got)
	}
	if p.Reading.SessionCount != "7" || p.Reading.FirstShown != 6 { // 5 sessions and 1 gap
		t.Errorf("count %s, shown %d", p.Reading.SessionCount, p.Reading.FirstShown)
	}
	if p.Reading.Sessions[0].Id != "p6" || *p.Reading.Sessions[0].Range != "Pages 31–35" {
		t.Errorf("newest first: %+v", p.Reading.Sessions[0])
	}
	want := "You can’t delete this story. It has 7 logged sessions, a place in the queue and 1 attached file."
	if p.BlockedWords == nil || *p.BlockedWords != want || len(p.Blockers) != 3 {
		t.Errorf("blocked %v", p.BlockedWords)
	}
	f := p.Files[0]
	if f.Size != "2.4 MB" || f.Added != "Added 6 Dec 2026" || f.Kind != api.File {
		t.Errorf("file %+v", f)
	}
	if *p.Reading.Pages != "35 / 100 pages" {
		t.Errorf("pages %q", *p.Reading.Pages)
	}
}

func TestTheRibbonAndTheCurrentChapter(t *testing.T) {
	d, id := storyData(t)
	d.Sessions = append(d.Sessions, Session{ID: "p", Date: calendar.New(2026, 12, 1), Work: id, From: 1, To: 10})
	d.Maps[id] = Map{Track: true, Parts: []Part{
		{Kind: "prologue", Start: 1}, {Kind: "chapter", Number: 1, Start: 4}, {Kind: "chapter", Number: 2, Start: 53},
	}}
	p := pageOf(t, d, id)
	if len(p.Reading.Ribbon) != 3 || p.Reading.Ribbon[1].Pages != 49 || !p.Reading.Ribbon[1].Current || p.Reading.Ribbon[0].Short != nil {
		t.Fatalf("ribbon %+v", p.Reading.Ribbon)
	}
	lead := p.Chapters.Lead
	if lead == nil || lead.Place != "1 of 2 · pages 4–52" || lead.Done != "7 of 49 pages" || lead.Left != "42 pages to its end" {
		t.Errorf("lead %+v", lead)
	}
	if *p.Reading.RibbonLine != "42 pages to the end of Chapter 1" {
		t.Errorf("line %q", *p.Reading.RibbonLine)
	}

	// Pages out of order: one plain ribbon, no lead card, and the problem on its part.
	d.Maps[id].Parts[2].Start = 3
	p = pageOf(t, d, id)
	if len(p.Reading.Ribbon) != 1 || p.Chapters.Lead != nil || p.Chapters.State != api.PageChaptersStateProblems || p.Chapters.Parts[2].Problem == nil {
		t.Errorf("with a problem: %+v", p.Chapters)
	}

	// A start page missing: "from" where only the start is known.
	d.Maps[id].Parts[2].Start = 0
	p = pageOf(t, d, id)
	if !p.Chapters.Parts[2].NeedsStart || *p.Chapters.Parts[1].Pages != "from 4" || len(p.Reading.Ribbon) != 1 {
		t.Errorf("pages to fill: %+v", p.Chapters.Parts)
	}
}

func TestTheRatingBuiltUpLikeASum(t *testing.T) {
	d, id := storyData(t)
	full := map[string]decimal.Decimal{
		"v3-character": rounding.MustParse("5"), "v3-world": rounding.MustParse("4.8"),
		"v3-reach": rounding.MustParse("4.2"), "v3-craft": rounding.MustParse("0.73"),
	}
	d.Ratings[id] = []Rating{{Rubric: "v3", Values: full}}
	r := pageOf(t, d, id).Rating
	if r == nil || r.Craft == nil || len(r.Parts) != 3 || r.Total == nil {
		t.Fatalf("rating %+v", r)
	}
	if r.Parts[0].Value != "5.00" || r.Parts[0].Range != "0 to 5" || r.Craft.Range != "−3 to +1" {
		t.Errorf("rows %+v %+v", r.Parts[0], r.Craft)
	}
	b, _ := json.Marshal(r.Craft)
	for _, want := range []string{`"rangeSpan":{"length":"50","start":"0"}`, `"bar":{"below":false,"length":"9.125","start":"37.5"}`} {
		if !strings.Contains(string(b), want) {
			t.Errorf("the craft bar %s lacks %s", b, want)
		}
	}
	if r.RatedOn != "Rated on an unknown date (before dates were kept)" || r.Uncapped == nil || r.Total.Capped == nil {
		t.Errorf("capped: %+v", r)
	}

	below := map[string]decimal.Decimal{}
	for k, v := range full {
		below[k] = v
	}
	below["v3-craft"] = rounding.MustParse("-2.11")
	d.Ratings[id] = []Rating{{Rubric: "v3", RatedOn: calendar.New(2026, 12, 3), Values: below}}
	r = pageOf(t, d, id).Rating
	if r.Craft.Value != "−2.11" || !r.Craft.Bar.Below || r.RatedOn != "Rated on 3 Dec 2026" {
		t.Errorf("below zero: %+v %q", r.Craft, r.RatedOn)
	}

	delete(below, "v3-craft")
	d.Ratings[id] = []Rating{{Rubric: "v3", Values: below}}
	p := pageOf(t, d, id)
	r = p.Rating
	if r.Total != nil || r.Yield == nil || r.NoScore == nil || *r.NoScore != "Craft is missing. You can add it on the edit page." || r.Craft.Bar != nil || r.Craft.Value != "–" || p.Score != nil {
		t.Errorf("partly rated: %+v", r)
	}

	// A Draft's Shift is Draft − Current (03).
	d.Rubrics = append(d.Rubrics, Rubric{ID: "v4", Code: "v4", Name: "Made-up draft", Status: "draft", Formula: "sum", Decimals: 2,
		Components: []Component{{ID: "v4-one", Code: "one", Name: "One", Role: "additive", Max: decimal.NewFromInt(10)}}})
	d.Ratings[id] = []Rating{
		{Rubric: "v3", Values: map[string]decimal.Decimal{
			"v3-character": rounding.MustParse("2"), "v3-world": rounding.MustParse("2"),
			"v3-reach": rounding.MustParse("2"), "v3-craft": rounding.MustParse("0"),
		}},
		{Rubric: "v4", Values: map[string]decimal.Decimal{"v4-one": rounding.MustParse("5")}},
	}
	o := pageOf(t, d, id).Others
	if len(o) != 1 || o[0].Tag != api.PageOtherVersionTagDraft || o[0].Shift == nil || *o[0].Shift != "Shift ▲ 1.00" || *o[0].ShiftSaid != "Shift up 1.00" || o[0].Values != "One 5.00" {
		t.Errorf("others %+v", o)
	}
}
