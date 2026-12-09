package golden

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// There is no golden file for the queue (phase 4): its checks are 10's one
// real number (the pace on 5 Dec), the real log under a made-up queue, and
// 03's rules worked out by hand on made-up books. Made-up titles only.

// queueDay is the day the queue checks are worked out on: 5 Dec 2026, the
// day of 10's "overall pace 12.9".
const queueDay = 158

func queueSections(sessions []journey.Session, vols []journey.Volume) []Section {
	return []Section{queueReal(sessions, vols), queueExamples()}
}

// days writes an unrounded number of days with one decimal: "9.6".
func days(d decimal.NullDecimal) string {
	if !d.Valid {
		return "—"
	}
	return rounding.Fixed(d.Decimal, 1)
}

// projected writes a row's projection: "day 167, 14 Dec 2026", or "no date".
func projected(r queue.Row) string {
	if !r.Projected() {
		return "no date"
	}
	return fmt.Sprintf("day %d, %s", r.ProjectedDay, dateText(r.ProjectedDate))
}

// heading writes a folded group's heading as 03 does: "N items · read" or
// "N items · X pages left · done by {date}".
func heading(g queue.Group) string {
	text := strconv.Itoa(g.Items()) + " items"
	if g.Items() == 1 {
		text = "1 item"
	}
	if g.Read() {
		return text + " · read"
	}
	text += " · " + thousands(g.PagesLeft) + " pages left"
	if !g.DoneBy.IsZero() {
		text += " · done by " + dateText(g.DoneBy)
	}
	return text
}

func made(id string, status queue.Status, lastPage int) queue.Item {
	return queue.Item{Kind: queue.Story, Work: journey.Work{ID: id, LastPage: lastPage}, Status: status}
}

func madeTyped(id string, pages int) queue.Item {
	return queue.Item{Kind: queue.Typed, Work: journey.Work{ID: id}, PagesOverride: pages}
}

func queueReal(sessions []journey.Session, vols []journey.Volume) Section {
	s := Section{
		Title:  "Queue: your real log",
		Source: "10-golden-checks.md and 03-rules-and-maths.md, over daily-log.tsv; the queued stories after Volume 6 are made up",
	}
	add := func(name, expected, actual, note string) {
		s.Checks = append(s.Checks, Check{Name: name, Expected: expected, Actual: actual, Note: note, OK: expected == actual})
	}
	// The pages are summed here, apart from the engine; the pace is the
	// engine's.
	read := 0
	for _, se := range sessions {
		if se.Kind == journey.Mainline || se.Kind == journey.SideContent {
			read += se.Pages()
		}
	}
	paceOn := func(day int) string {
		p := queue.Measured(journeyStart, journey.DateOf(journeyStart, day), sessions)
		return fmt.Sprintf("%s ÷ %d → %s", thousands(read), day, rounding.Fixed(p.Value(), journey.PaceDecimals))
	}
	add("Measured pace on 5 Dec 2026 (day 158)", "2,032 ÷ 158 → 12.9", paceOn(queueDay),
		"10's overall pace: Mainline and Side content pages ÷ today's journey day")
	add("Measured pace on 30 Nov 2026 (day 153)", "2,032 ÷ 153 → 13.3", paceOn(statsDay), "")

	// Volumes 1–6, then made-up stories after Volume 6.
	var items []queue.Item
	for _, v := range vols[:6] {
		items = append(items, queue.Item{Kind: queue.Volume, Volume: v.Number, Work: v.AsWork()})
	}
	items = append(items,
		made("Made-up Story Willow", queue.Completed, 50), // read: stays in place, faint
		made("Made-up Story Alder", queue.Upcoming, 40),
		made("Made-up Story Birch", queue.Upcoming, 75),
		madeTyped("Made-up typed item", 30),
	)
	plan := queue.Project(queue.Input{
		Start: journeyStart, Today: journey.DateOf(journeyStart, queueDay), Items: items, Sessions: sessions,
	})
	finished := 0
	for _, r := range plan.Rows[:6] {
		if !r.Counted && !r.Projected() {
			finished++
		}
	}
	add("Volumes 1–6 in the queue on 5 Dec 2026", "6 of 6 finished: not counted, no date",
		fmt.Sprintf("%d of 6 finished: not counted, no date", finished), "finished items stay in place as history")
	add("A Completed story", "not counted, no date",
		map[bool]string{false: "not counted, no date", true: "counted"}[plan.Rows[6].Counted || plan.Rows[6].Projected()], "")

	// 40 × 158 ÷ 2,032 = 3.11 → 157 + 4 = day 161; total 115 pages → 8.94 →
	// day 166; total 145 → 11.27 → day 169.
	row := func(i int) string {
		r := plan.Rows[i]
		return fmt.Sprintf("%d pages · %s days · total %s · %s", r.Pages, days(r.DaysNeeded), days(r.CumulativeDays), projected(r))
	}
	add("Made-up Story Alder (40 pages) at 12.9 a day", "40 pages · 3.1 days · total 3.1 · day 161, 8 Dec 2026", row(7),
		"projected day = yesterday's day (157) + the total rounded up")
	add("Made-up Story Birch (75 pages)", "75 pages · 5.8 days · total 8.9 · day 166, 13 Dec 2026", row(8), "")
	add("Made-up typed item (30 pages)", "30 pages · 2.3 days · total 11.3 · day 169, 16 Dec 2026", row(9), "")
	add("Plan totals", "145 pages left · done by 16 Dec 2026 · 12 reading days",
		fmt.Sprintf("%d pages left · done by %s · %d reading days", plan.PagesLeft, dateText(plan.FinishDate), plan.ReadingDays), "")
	add("The current item", "Made-up Story Alder · about 4 reading days",
		fmt.Sprintf("%s · about %d reading days", items[plan.Current].Work.ID, plan.Rows[plan.Current].AboutDays),
		"the first counted item; its 3.1 days rounded up")

	var groups []string
	for _, g := range plan.Groups {
		open := ""
		if g.Open {
			open = " (open)"
		}
		groups = append(groups, fmt.Sprintf("Volume %d: %s%s", g.Volume, heading(g), open))
	}
	add("Groups", "Volume 1: 1 item · read; Volume 2: 1 item · read; Volume 3: 1 item · read; Volume 4: 1 item · read; "+
		"Volume 5: 1 item · read; Volume 6: 5 items · 145 pages left · done by 16 Dec 2026 (open)",
		strings.Join(groups, "; "), "a volume starts a group; only the current item's group is open")
	return s
}

func queueExamples() Section {
	s := Section{
		Title:  "Queue: worked examples (made-up books)",
		Source: "03-rules-and-maths.md, worked out by hand; today is 5 Dec 2026 (day 158)",
	}
	add := func(name, expected, actual, note string) {
		s.Checks = append(s.Checks, Check{Name: name, Expected: expected, Actual: actual, Note: note, OK: expected == actual})
	}
	today := journey.DateOf(journeyStart, queueDay)
	on := func(day int) calendar.Date { return journey.DateOf(journeyStart, day) }
	project := func(items []queue.Item, log []journey.Session, pace string) queue.Plan {
		in := queue.Input{Start: journeyStart, Today: today, Items: items, Sessions: log}
		if pace != "" {
			in.PaceOverride = decimal.NewNullDecimal(rounding.MustParse(pace))
		}
		return queue.Project(in)
	}

	// Which items count.
	doneLog := []journey.Session{{Date: on(100), Work: "Made-up finished volume", Kind: journey.Mainline, From: 1, To: 100}}
	kinds := []struct {
		label string
		item  queue.Item
	}{
		{"Upcoming", made("a", queue.Upcoming, 10)},
		{"Reading", made("b", queue.Reading, 10)},
		{"Completed", made("c", queue.Completed, 10)},
		{"Bypassed", made("d", queue.Bypassed, 10)},
		{"Dropped", made("e", queue.Dropped, 10)},
		{"unfinished volume", queue.Item{Kind: queue.Volume, Volume: 1, Work: journey.Work{ID: "Made-up volume", LastPage: 100}}},
		{"finished volume", queue.Item{Kind: queue.Volume, Volume: 2, Work: journey.Work{ID: "Made-up finished volume", LastPage: 100}}},
		{"typed", madeTyped("f", 10)},
	}
	var items []queue.Item
	for _, k := range kinds {
		items = append(items, k.item)
	}
	var counted, not []string
	for i, r := range project(items, doneLog, "10").Rows {
		if r.Counted {
			counted = append(counted, kinds[i].label)
		} else {
			not = append(not, kinds[i].label)
		}
	}
	add("Which items count", "counted: Upcoming, Reading, unfinished volume, typed · not: Completed, Bypassed, Dropped, finished volume",
		"counted: "+strings.Join(counted, ", ")+" · not: "+strings.Join(not, ", "), "")

	// Pages left.
	pagesOf := func(it queue.Item, log []journey.Session) string {
		r := project([]queue.Item{it}, log, "10").Rows[0]
		if !r.PagesKnown {
			return "unknown"
		}
		return strconv.Itoa(r.Pages) + " pages"
	}
	startedLog := []journey.Session{{Date: on(150), Work: "Made-up Story Hazel", Kind: journey.SideContent, From: 1, To: 15}}
	add("A started story counts what it has left", "182 pages", pagesOf(made("Made-up Story Hazel", queue.Reading, 197), startedLog),
		"197 text pages, read to p. 15 (\"15 / 197\")")
	add("A volume counts from its first text page", "272 pages",
		pagesOf(queue.Item{Kind: queue.Volume, Volume: 1, Work: journey.Work{ID: "Made-up volume", LastPage: 284, FirstTextPage: 13}}, nil),
		"284 pages, text from p. 13, not started")
	add("A typed item uses its pages override", "30 pages", pagesOf(madeTyped("Made-up typed item", 30), nil), "")
	noCountLog := []journey.Session{{Date: on(150), Work: "Made-up Story Rowan", Kind: journey.SideContent, From: 1, To: 20}}
	add("The override stands in for a book with no page count", "80 pages",
		pagesOf(queue.Item{Kind: queue.Story, Status: queue.Reading, Work: journey.Work{ID: "Made-up Story Rowan"}, PagesOverride: 100}, noCountLog),
		"override 100, read to p. 20 (phase 4)")
	add("No page count and no override", "unknown", pagesOf(made("Made-up Story Elm", queue.Upcoming, 0), nil), "no projection")

	// Pace.
	realish := []journey.Session{{Date: on(5), Work: "x", Kind: journey.Mainline, From: 1, To: 2032}}
	p := project([]queue.Item{madeTyped("t", 10)}, realish, "12.5").Pace
	add("The planning pace wins over the measured one", "12.5 (planning pace)",
		rounding.Fixed(p.Value(), journey.PaceDecimals)+map[bool]string{true: " (measured)", false: " (planning pace)"}[p.Measured],
		"12.9 measured")
	none := project([]queue.Item{madeTyped("t", 10)}, nil, "")
	add("Nothing read yet", "no pace · no date", map[bool]string{true: "pace " + rounding.Fixed(none.Pace.Value(), 1), false: "no pace"}[none.Pace.Valid()]+
		" · "+projected(none.Rows[0]), "")

	// Projection: A 120 → 9.6; B 5 → total 10.0; C 50 → total 14.0.
	abc := []queue.Item{madeTyped("Made-up Book A", 120), madeTyped("Made-up Book B", 5), madeTyped("Made-up Book C", 50)}
	plan := project(abc, nil, "12.5")
	add("Made-up Book A: 120 pages at 12.5 a day", "9.6 days → day 167, 14 Dec 2026",
		days(plan.Rows[0].DaysNeeded)+" days → "+projected(plan.Rows[0]), "157 + 10 (9.6 rounded up)")
	add("Made-up Book B: 5 more pages", "0.4 days · total 10.0 → day 167, 14 Dec 2026",
		days(plan.Rows[1].DaysNeeded)+" days · total "+days(plan.Rows[1].CumulativeDays)+" → "+projected(plan.Rows[1]),
		"the running total, not the item, is rounded up")
	add("Plan totals (A, B, then C: 50 pages)", "175 pages left · done by 18 Dec 2026 · 14 reading days",
		fmt.Sprintf("%d pages left · done by %s · %d reading days", plan.PagesLeft, dateText(plan.FinishDate), plan.ReadingDays), "")
	add("The current item (A)", "about 10 reading days", fmt.Sprintf("about %d reading days", plan.Rows[plan.Current].AboutDays),
		"9.6 rounded up, the same as its projected day (phase 4)")
	rev := project([]queue.Item{abc[2], abc[1], abc[0]}, nil, "12.5")
	add("Reordering: C first", "done by 18 Dec 2026 still · C moves from 18 Dec 2026 to 8 Dec 2026",
		fmt.Sprintf("done by %s still · C moves from %s to %s", dateText(rev.FinishDate), dateText(plan.Rows[2].ProjectedDate),
			dateText(rev.Rows[0].ProjectedDate)), "the overall finish date never changes; each item's own date does")

	today5 := project([]queue.Item{madeTyped("Made-up short read", 5)}, nil, "12.5")
	add("Today is the first projected day", "5 pages: 0.4 days → day 158, 5 Dec 2026",
		fmt.Sprintf("%d pages: %s days → %s", today5.Rows[0].Pages, days(today5.Rows[0].DaysNeeded), projected(today5.Rows[0])), "")

	whole := project([]queue.Item{madeTyped("x", 10), madeTyped("y", 10), madeTyped("z", 10)}, nil, "15")
	add("Three 10-page items at 15 a day", "0.7 days each · 2 reading days · done by 6 Dec 2026",
		fmt.Sprintf("%s days each · %d reading days · done by %s", days(whole.Rows[0].DaysNeeded), whole.ReadingDays, dateText(whole.FinishDate)),
		"exactly 2 days: the running total is one division, so it stays whole (D7 R1, phase 4); adding each 0.666…7 would give a third day")

	unknown := project([]queue.Item{madeTyped("p", 25), made("Made-up Story Elm", queue.Upcoming, 0), madeTyped("q", 25)}, nil, "10")
	var ds []string
	for _, r := range unknown.Rows {
		ds = append(ds, projected(r))
	}
	add("An item with no page count in the middle", "day 160, 7 Dec 2026 · no date · day 162, 9 Dec 2026",
		strings.Join(ds, " · "), "it adds nothing; the items after it still get dates (phase 4)")

	// Groups before the first volume, and the folded headings.
	glog := []journey.Session{{Date: on(100), Work: "Made-up volume 1", Kind: journey.Mainline, From: 1, To: 100}}
	vol := func(n int) queue.Item {
		return queue.Item{Kind: queue.Volume, Volume: n, Work: journey.Work{ID: "Made-up volume " + strconv.Itoa(n), LastPage: 100}}
	}
	first := madeTyped("Made-up opener", 5)
	first.Heading = "Read first"
	gs := []queue.Item{first, vol(1), made("g", queue.Completed, 30), vol(2), made("h", queue.Upcoming, 30)}
	g := project(gs, glog, "10").Groups
	add("The group before the first volume", "Read first", g[0].Title, "its first item's bridge label")
	gs[0].Heading = ""
	add("… without a bridge label", queue.UpFirst, project(gs, glog, "10").Groups[0].Title, "")
	add("Folded headings", "2 items · read | 2 items · 130 pages left · done by 18 Dec 2026",
		heading(g[1])+" | "+heading(g[2]), "Volume 2 (100) and a story (30) after a 5-page opener: 135 ÷ 10 → 157 + 14 = day 171")
	return s
}
