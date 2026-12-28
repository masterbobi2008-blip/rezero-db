package queue

import (
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// Test data uses made-up works only (server/CLAUDE.md). Every expected
// value is worked out by hand from 03 in the comments.

var start = calendar.MustParse("2026-07-01")

// today is 5 Dec 2026, journey day 158, so yesterday is day 157.
var today = journey.DateOf(start, 158)

func on(n int) calendar.Date { return journey.DateOf(start, n) }

func sess(day int, work string, kind journey.Kind, from, to int) journey.Session {
	return journey.Session{Date: on(day), Work: work, Kind: kind, From: from, To: to}
}

func pace(s string) decimal.NullDecimal { return decimal.NewNullDecimal(rounding.MustParse(s)) }

func story(id string, status Status, lastPage int) Item {
	return Item{Kind: Story, Work: journey.Work{ID: id, LastPage: lastPage}, Status: status}
}

func typed(id string, pages int) Item {
	return Item{Kind: Typed, Work: journey.Work{ID: id}, PagesOverride: pages}
}

func volume(n int, id string, lastPage, firstText int) Item {
	return Item{Kind: Volume, Volume: n, Work: journey.Work{ID: id, LastPage: lastPage, FirstTextPage: firstText}}
}

func project(items []Item, sessions []journey.Session, override decimal.NullDecimal) Plan {
	return Project(Input{Start: start, Today: today, Items: items, Sessions: sessions, PaceOverride: override})
}

// An item counts unless it is a side story that is Completed, Bypassed or
// Dropped, or a finished volume; typed items always count.
func TestCounted(t *testing.T) {
	log := []journey.Session{sess(10, "vol-done", journey.Mainline, 1, 100)}
	items := []Item{
		story("s-up", Upcoming, 50),
		story("s-reading", Reading, 50),
		story("s-done", Completed, 50),
		story("s-bypassed", Bypassed, 50),
		story("s-dropped", Dropped, 50),
		volume(1, "vol-done", 100, 0), // last page logged: finished
		volume(2, "vol-new", 100, 0),
		typed("t", 10),
	}
	want := []bool{true, true, false, false, false, false, true, true}
	plan := project(items, log, pace("10"))
	for i, r := range plan.Rows {
		if r.Counted != want[i] {
			t.Errorf("%s: counted %v, want %v", items[i].Work.ID, r.Counted, want[i])
		}
		if !r.Counted && r.Projected() {
			t.Errorf("%s isn't counted but has a date", items[i].Work.ID)
		}
	}
}

// Pages of a counted item = pages left (03).
func TestPagesLeft(t *testing.T) {
	log := []journey.Session{
		sess(150, "s-started", journey.SideContent, 1, 15),
		sess(151, "s-started", journey.ReRead, 16, 100), // a re-read never moves progress
		sess(150, "s-nocount", journey.SideContent, 1, 20),
	}
	tests := []struct {
		name  string
		item  Item
		known bool
		pages int
	}{
		// 197 text pages, read to page 15: 197 − 15 = 182 left ("15 / 197").
		{"a started story counts what it has left", story("s-started", Reading, 197), true, 182},
		// 284 pages, text from page 13: 284 − 13 + 1 = 272.
		{"a volume counts from its first text page", volume(1, "v", 284, 13), true, 272},
		{"a typed item uses its pages override", typed("t", 30), true, 30},
		// No page count, override 100, read 1–20: 100 − 20 = 80.
		{"the override stands in for a book with no page count",
			Item{Kind: Story, Status: Reading, Work: journey.Work{ID: "s-nocount"}, PagesOverride: 100}, true, 80},
		{"no page count and no override: unknown", story("s-unknown", Upcoming, 0), false, 0},
		{"a typed item without an override: unknown", typed("t0", 0), false, 0},
		// A volume's page count wins over an override.
		{"an override doesn't replace a known page count",
			Item{Kind: Volume, Volume: 1, Work: journey.Work{ID: "v2", LastPage: 50}, PagesOverride: 999}, true, 50},
	}
	for _, tt := range tests {
		r := project([]Item{tt.item}, log, pace("10")).Rows[0]
		if r.PagesKnown != tt.known || r.Pages != tt.pages {
			t.Errorf("%s: known %v, %d pages; want %v, %d", tt.name, r.PagesKnown, r.Pages, tt.known, tt.pages)
		}
	}
}

// Pace = the planning pace override, else (Mainline + Side content pages
// read) ÷ today's journey day.
func TestPace(t *testing.T) {
	log := []journey.Session{
		sess(1, "v", journey.Mainline, 1, 200),     // 200
		sess(20, "s", journey.SideContent, 1, 116), // 116
		sess(30, "v", journey.ReRead, 1, 500),      // not counted
		sess(31, "x", journey.Other, 1, 500),       // not counted
		sess(159, "v", journey.Mainline, 201, 900), // after today: not counted
	}
	// 316 ÷ 158 = 2.0 exactly.
	m := Measured(start, today, log)
	if !m.Measured || !m.Value().Equal(rounding.MustParse("2")) {
		t.Errorf("measured pace = %s (measured %v), want 2", m.Value(), m.Measured)
	}
	plan := project([]Item{typed("t", 10)}, log, pace("12.5"))
	if plan.Pace.Measured || rounding.Fixed(plan.Pace.Value(), 1) != "12.5" {
		t.Errorf("override pace = %s, want 12.5", plan.Pace.Value())
	}
	// 2,032 ÷ 158 = 12.860… → 12.9; ÷ 153 = 13.281… → 13.3 (10).
	real := []journey.Session{sess(5, "v", journey.Mainline, 1, 1437), sess(6, "s", journey.SideContent, 1, 595)}
	if got := rounding.Fixed(Measured(start, today, real).Value(), 1); got != "12.9" {
		t.Errorf("pace on day 158 = %s, want 12.9", got)
	}
	if got := rounding.Fixed(Measured(start, on(153), real).Value(), 1); got != "13.3" {
		t.Errorf("pace on day 153 = %s, want 13.3", got)
	}
	// Nothing read yet: no pace, no projection.
	none := project([]Item{typed("t", 10)}, nil, decimal.NullDecimal{})
	if none.Pace.Valid() || none.Rows[0].Projected() || none.FinishDay != 0 {
		t.Error("with nothing read the queue must not project")
	}
	if !none.Rows[0].Current || none.PagesLeft != 10 {
		t.Error("without a pace the current item and the pages left still show")
	}
}

// Days needed = pages ÷ pace, unrounded; the running total over counted
// items; projected day = yesterday's day + the running total rounded up.
func TestProjection(t *testing.T) {
	items := []Item{
		typed("a", 120),               // 120 ÷ 12.5 = 9.6; total 9.6 → 157 + 10 = day 167, 14 Dec
		story("done", Completed, 300), // not counted, no date
		typed("b", 5),                 // 0.4; total 10.0 → 157 + 10 = day 167
		typed("c", 50),                // 4.0; total 14.0 → 157 + 14 = day 171, 18 Dec
	}
	plan := project(items, nil, pace("12.5"))
	want := []struct {
		days, total string
		day         int
		date        string
	}{
		{"9.6", "9.6", 167, "2026-12-14"},
		{"", "", 0, ""},
		{"0.4", "10", 167, "2026-12-14"},
		{"4", "14", 171, "2026-12-18"},
	}
	for i, w := range want {
		r := plan.Rows[i]
		if w.day == 0 {
			if r.Projected() || r.DaysNeeded.Valid {
				t.Errorf("row %d: projected, want none", i)
			}
			continue
		}
		if r.DaysNeeded.Decimal.String() != w.days || r.CumulativeDays.Decimal.String() != w.total ||
			r.ProjectedDay != w.day || r.ProjectedDate != calendar.MustParse(w.date) {
			t.Errorf("row %d: %s days, total %s, day %d, %s; want %s, %s, %d, %s", i, r.DaysNeeded.Decimal,
				r.CumulativeDays.Decimal, r.ProjectedDay, r.ProjectedDate, w.days, w.total, w.day, w.date)
		}
	}
	// Plan totals: 175 pages left, done by 18 Dec 2026, 14 reading days.
	if plan.PagesLeft != 175 || plan.FinishDate != calendar.MustParse("2026-12-18") || plan.ReadingDays != 14 {
		t.Errorf("plan: %d pages, %s, %d days; want 175, 2026-12-18, 14", plan.PagesLeft, plan.FinishDate, plan.ReadingDays)
	}
	// The current item is the first counted one: 9.6 → about 10 reading days.
	if plan.Current != 0 || plan.Rows[0].AboutDays != 10 || plan.Rows[2].AboutDays != 0 {
		t.Errorf("current %d, about %d days; want 0, 10", plan.Current, plan.Rows[0].AboutDays)
	}
}

// Today is the first projected day: anything under a day lands today,
// even an item with no pages left whose story isn't set Completed yet.
func TestTodayIsTheFirstDay(t *testing.T) {
	log := []journey.Session{sess(150, "s", journey.SideContent, 1, 40)}
	plan := project([]Item{story("s", Reading, 40), typed("t", 5)}, log, pace("12.5"))
	for i, r := range plan.Rows {
		if r.ProjectedDay != 158 {
			t.Errorf("row %d: day %d, want 158 (today)", i, r.ProjectedDay)
		}
	}
	if plan.Rows[0].AboutDays != 1 {
		t.Errorf("about %d reading days, want 1", plan.Rows[0].AboutDays)
	}
}

// Three 10-page items at 15 a day are exactly 2 days. Adding each item's
// 0.666…7 would give 2.000…1 and a third day; one division keeps it whole
// (D7 R1, phase 4).
func TestWholeDaysStayWhole(t *testing.T) {
	plan := project([]Item{typed("a", 10), typed("b", 10), typed("c", 10)}, nil, pace("15"))
	if plan.ReadingDays != 2 || plan.FinishDay != 159 {
		t.Errorf("%d reading days, finish day %d; want 2, 159", plan.ReadingDays, plan.FinishDay)
	}
	if got := rounding.Fixed(plan.Rows[0].DaysNeeded.Decimal, 1); got != "0.7" {
		t.Errorf("each item's days show %s, want 0.7", got)
	}
	// The same at a measured pace: 2,032 pages over 158 days, and 2,032
	// pages left, is exactly 158 days → 157 + 158 = day 315.
	real := []journey.Session{sess(5, "v", journey.Mainline, 1, 1437), sess(6, "s", journey.SideContent, 1, 595)}
	plan = project([]Item{typed("a", 1000), typed("b", 1032)}, real, decimal.NullDecimal{})
	if plan.ReadingDays != 158 || plan.FinishDay != 315 {
		t.Errorf("%d reading days, finish day %d; want 158, 315", plan.ReadingDays, plan.FinishDay)
	}
}

// An item with unknown pages gets no date and adds nothing; the items
// after it still get dates (Bobi's choice, phase 4).
func TestUnknownPages(t *testing.T) {
	plan := project([]Item{typed("a", 25), story("u", Upcoming, 0), typed("b", 25)}, nil, pace("10"))
	// a: 2.5 → day 160; u: none; b: total 5.0 → day 162.
	got := [3]int{plan.Rows[0].ProjectedDay, plan.Rows[1].ProjectedDay, plan.Rows[2].ProjectedDay}
	if got != [3]int{160, 0, 162} {
		t.Errorf("days %v, want [160 0 162]", got)
	}
	if plan.WithoutPages != 1 || plan.PagesLeft != 50 {
		t.Errorf("%d without pages, %d pages left; want 1, 50", plan.WithoutPages, plan.PagesLeft)
	}
	// The current item with unknown pages has no "about N days".
	plan = project([]Item{story("u", Upcoming, 0), typed("b", 25)}, nil, pace("10"))
	if plan.Current != 0 || plan.Rows[0].AboutDays != 0 || plan.FinishDay != 160 {
		t.Errorf("current %d, about %d, finish %d; want 0, 0, 160", plan.Current, plan.Rows[0].AboutDays, plan.FinishDay)
	}
}

// Groups (03): a volume starts a group; the items before the first volume
// are titled by the bridge label, else "Up first"; only the current item's
// group is open.
func TestGroups(t *testing.T) {
	log := []journey.Session{sess(100, "v1", journey.Mainline, 1, 100)}
	items := []Item{
		{Kind: Typed, Work: journey.Work{ID: "t"}, PagesOverride: 5, Heading: "Before it all"},
		volume(1, "v1", 100, 0), // finished
		story("s1", Completed, 30),
		volume(2, "v2", 100, 0), // current: 100 ÷ 10 = 10 → day 167
		story("s2", Upcoming, 30),
		volume(3, "v3", 100, 0),
	}
	plan := project(items[1:], log, pace("10"))
	if len(plan.Groups) != 3 {
		t.Fatalf("%d groups, want 3", len(plan.Groups))
	}
	g1, g2 := plan.Groups[0], plan.Groups[1]
	// Volume 1's group: 2 items · read.
	if g1.Volume != 1 || g1.Items() != 2 || !g1.Read() || g1.Open || !g1.DoneBy.IsZero() {
		t.Errorf("group 1: %+v", g1)
	}
	// Volume 2's group: 2 items · 130 pages left · done by day 157 + 13 =
	// 170, 17 Dec; open.
	if g2.Volume != 2 || g2.Items() != 2 || g2.PagesLeft != 130 || g2.DoneBy != calendar.MustParse("2026-12-17") || !g2.Open {
		t.Errorf("group 2: %+v", g2)
	}
	if plan.Groups[2].Open {
		t.Error("only the current item's group is open")
	}

	// Before the first volume: the first item's bridge label, else "Up first".
	withLabel := project(items, log, pace("10"))
	if g := withLabel.Groups[0]; g.Volume != 0 || g.Title != "Before it all" || g.Items() != 1 {
		t.Errorf("first group: %+v", g)
	}
	items[0].Heading = ""
	if g := project(items, log, pace("10")).Groups[0]; g.Title != UpFirst {
		t.Errorf("first group title %q, want %q", g.Title, UpFirst)
	}
}

// Reordering never changes the overall finish date (same total); each
// item's own date does.
func TestReorderKeepsTheFinishDate(t *testing.T) {
	items := []Item{typed("a", 120), typed("b", 5), typed("c", 50)}
	reversed := []Item{items[2], items[1], items[0]}
	p1, p2 := project(items, nil, pace("12.5")), project(reversed, nil, pace("12.5"))
	if p1.FinishDate != p2.FinishDate || p1.ReadingDays != p2.ReadingDays {
		t.Errorf("finish %s vs %s", p1.FinishDate, p2.FinishDate)
	}
	// c first: 50 ÷ 12.5 = 4 → day 161; it was day 171.
	if p2.Rows[0].ProjectedDay != 161 || p1.Rows[2].ProjectedDay != 171 {
		t.Errorf("c's own day: %d then %d, want 171 then 161", p1.Rows[2].ProjectedDay, p2.Rows[0].ProjectedDay)
	}
}

// Something typed by hand counts until its last page is logged, and once
// started only what it has left (Bobi, 28 Dec 2026).
func TestATypedItemIsDoneOnItsLastPage(t *testing.T) {
	other := func(to int) []journey.Session { return []journey.Session{sess(5, "a", journey.Other, 1, to)} }
	cases := []struct {
		name    string
		item    Item
		log     []journey.Session
		counted bool
		known   bool
		pages   int
	}{
		{"not started", typed("a", 40), nil, true, true, 40},
		{"started", typed("a", 40), other(15), true, true, 25},
		{"its last page logged", typed("a", 40), other(40), false, false, 0},
		{"past its last page", typed("a", 40), other(44), false, false, 0},
		{"another item's sessions", typed("b", 40), other(40), true, true, 40},
		{"a re-read", typed("a", 40), []journey.Session{sess(5, "a", journey.ReRead, 1, 40)}, true, true, 40},
		{"no pages known", typed("a", 0), other(40), true, false, 0},
		{"the pages it was logged with", Item{Kind: Typed, Work: journey.Work{ID: "a", LastPage: 12}}, other(12), false, false, 0},
	}
	for _, c := range cases {
		r := project([]Item{c.item}, c.log, pace("10")).Rows[0]
		if r.Counted != c.counted || r.PagesKnown != c.known || r.Pages != c.pages {
			t.Errorf("%s: counted %v, known %v, %d pages; want %v, %v, %d", c.name, r.Counted, r.PagesKnown, r.Pages, c.counted, c.known, c.pages)
		}
	}
}

// An item starts on the day the ones before it end, or on the next one when
// that day is full; and a place in the queue gives the date it would have there.
func TestStartsAndPlaces(t *testing.T) {
	plan := project([]Item{typed("a", 25), typed("b", 5), typed("c", 12)}, nil, pace("10"))
	var days [3]int
	for i, r := range plan.Rows {
		days[i] = journey.DayNumber(plan.start, r.StartDate)
	}
	// a: today (158) to 160; b: day 160 too; a and b fill 3 days, so c: 161.
	if days != [3]int{158, 160, 161} {
		t.Errorf("starts %v, want [158 160 161]", days)
	}
	for i, pages := range []int{25, 30, 42} {
		if d, ok := plan.DateAfter(pages); !ok || d != plan.Rows[i].ProjectedDate {
			t.Errorf("after %d pages %s, want %s", pages, d, plan.Rows[i].ProjectedDate)
		}
	}
	if _, ok := project([]Item{typed("a", 25)}, nil, decimal.NullDecimal{}).DateAfter(1); ok {
		t.Error("a date without a pace")
	}
}
