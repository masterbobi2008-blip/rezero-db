package views

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
)

// onDay is the made-up journey as it stood on a day of it: only what was
// logged by then.
func onDay(day int) *World {
	d := MadeUp()
	date := journey.DateOf(d.Settings.JourneyStart, day)
	d.Sessions = slices.DeleteFunc(d.Sessions, func(s Session) bool { return s.Date.After(date) })
	return Build(d, time.Date(date.Year(), date.Month(), date.Day(), 10, 0, 0, 0, time.UTC))
}

func topicOf(t *testing.T, v api.GuideView, id string) api.GuideTopic {
	t.Helper()
	for _, topic := range v.Topics {
		if topic.Id == id {
			return topic
		}
	}
	t.Fatalf("no topic %s", id)
	return api.GuideTopic{}
}

// ends says whether a line of maths ends in an answer.
func ends(t *testing.T, topic api.GuideTopic, line int, answer string) {
	t.Helper()
	if line >= len(topic.Lines) || !strings.HasSuffix(topic.Lines[line], " = "+answer) {
		t.Errorf("%s: line %d of %q should end in %q", topic.Id, line, topic.Lines, answer)
	}
}

// Every example shows the number of the page it explains (the run's plan,
// phase 65), on every day of the made-up journey.
func TestTheGuidesExamplesAreThePagesNumbers(t *testing.T) {
	for day := 1; day <= 164; day++ {
		w := onDay(day)
		v, stats, log := w.Guide(), w.Stats(), w.DailyLog()
		home := w.Home()

		ends(t, topicOf(t, v, "journey-day"), 0, whole(home.JourneyDay))

		pages, pace, week, streaks := topicOf(t, v, "pages-read"), topicOf(t, v, "pace"), topicOf(t, v, "home-and-stats"), topicOf(t, v, "streaks")
		if !stats.Started {
			for _, topic := range []api.GuideTopic{pages, pace, week, streaks} {
				if topic.Waiting == nil || topic.Drawing != nil || len(topic.Lines) > 0 {
					t.Errorf("day %d: %s has an example of nothing", day, topic.Id)
				}
			}
			continue
		}
		ends(t, pages, 0, stats.Pages)
		perDay, perReadingDay, _ := strings.Cut(stats.Line, " pages a day, ")
		ends(t, pace, 0, perDay+" a day")
		ends(t, pace, 1, strings.TrimSuffix(perReadingDay, " per reading day"))
		if want := log.Strip.Today.Lines[1]; !strings.HasSuffix(want, ": "+strings.TrimSuffix(lastPart(week.Lines[0]), " a day")+" pages a day") {
			t.Errorf("day %d: the last 7 days are %q, the Daily Log says %q", day, week.Lines[0], want)
		}
		ends(t, streaks, len(streaks.Lines)-1, log.Strip.Days.Lines[0])
		if now := log.Strip.Streaks.Value; now == "0" {
			if streaks.Drawing.Ring != nil || len(streaks.Lines) != 1 {
				t.Errorf("day %d: a streak without one", day)
			}
		} else if *streaks.Drawing.Ring.Label != now+" in a row" || !strings.Contains(streaks.Lines[0], " = "+now+" day") {
			t.Errorf("day %d: the streak is %q and %q, the Daily Log says %s", day, *streaks.Drawing.Ring.Label, streaks.Lines[0], now)
		}

		if book := topicOf(t, v, "started-finished-days"); book.Waiting == nil {
			number := digits(strings.TrimPrefix(*book.About, "Volume "))
			page, err := w.Volume(number)
			if err != nil {
				t.Fatal(err)
			}
			taken := strings.TrimSuffix(strings.TrimSuffix(lastPart(book.Lines[0]), "s"), " reading day")
			if !slices.ContainsFunc(page.Facts, func(f api.PageFact) bool { return f.Label == "Days read" && f.Value == taken }) {
				t.Errorf("day %d: %s took %s days here, and its page says %v", day, *book.About, taken, page.Facts)
			}
		}
		if arc := topicOf(t, v, "arcs"); arc.Waiting == nil {
			want := *arc.About + ", " + lastPart(arc.Lines[0])
			if !slices.ContainsFunc(w.Journey().Arcs, func(a api.JourneyArc) bool { return a.Label == want && !a.Current }) {
				t.Errorf("day %d: Journey has no finished %q", day, want)
			}
		}
		for _, topic := range v.Topics {
			drawn(t, day, topic)
		}
	}
}

func lastPart(line string) string { return line[strings.LastIndex(line, " = ")+3:] }

// drawn checks that a drawing stays inside its width and that its pieces fill it.
func drawn(t *testing.T, day int, topic api.GuideTopic) {
	t.Helper()
	d := topic.Drawing
	still := topic.Id == "characters" || topic.Id == "covers" || topic.Id == "sheet" // nothing to add up
	if (d == nil) == (topic.Waiting == nil) || (!still && (d == nil) != (len(topic.Lines) == 0)) {
		t.Errorf("day %d: %s has an example and waits for one, or neither", day, topic.Id)
	}
	if d == nil {
		return
	}
	full := decimal.NewFromInt(100)
	nearly := decimal.RequireFromString("0.1")
	filled := decimal.Zero
	for _, m := range d.Marks {
		upright := d.Kind == api.GuideDrawingKindBars || d.Kind == api.GuideDrawingKindSteps // the size is a height
		if m.At.Value().IsNegative() || (!upright && m.At.Value().Add(m.Size.Value()).GreaterThan(full.Add(nearly))) {
			t.Errorf("day %d: %s draws outside its width", day, topic.Id)
		}
		if m.Look == nil || *m.Look != api.GuideMarkLookAway {
			filled = filled.Add(m.Size.Value())
		}
	}
	if d.Kind == api.GuideDrawingKindPieces && filled.Sub(full).Abs().GreaterThan(nearly) {
		t.Errorf("day %d: the pieces of %s fill %s percent", day, topic.Id, filled)
	}
}

func TestTheGuideOnDayOne(t *testing.T) {
	d := MadeUp()
	first := d.Volumes[0].Work
	d.Sessions = []Session{{ID: "s", Work: first, Date: d.Settings.JourneyStart, From: 1, To: 17}}
	w := Build(d, time.Date(2026, 7, 1, 10, 0, 0, 0, time.UTC))
	v := w.Guide()
	for id, want := range map[string]string{
		"journey-day": "1 Jul 2026 − 1 Jul 2026 + 1 = 1", "pages-read": "17 + 0 = 17",
		"pace": "17 ÷ 1 = 17.0 a day", "streaks": "1 Jul = 1 day in a row", "home-and-stats": "17 ÷ 7 = 2.4 a day",
	} {
		if got := topicOf(t, v, id).Lines; got[0] != want {
			t.Errorf("%s: %q, want %q", id, got[0], want)
		}
	}
	if line := topicOf(t, v, "journey-day").Drawing; line.To != nil || len(line.Marks) > 0 {
		t.Error("day 1 is one dot")
	}
	for _, id := range []string{"started-finished-days", "arcs"} {
		if topicOf(t, v, id).Waiting == nil {
			t.Errorf("%s has an example on day 1", id)
		}
	}
}

// "Something else" is neither a volume's nor a side story's, and the sum still
// holds.
func TestTheGuideCountsSomethingElse(t *testing.T) {
	d := MadeUp()
	d.Works["other-1"] = Work{ID: "other-1", Title: "A made-up book", Kind: "other"}
	d.Sessions = append(d.Sessions, Session{ID: "o", Work: "other-1", Date: calendar.MustParse("2026-12-10"), From: 1, To: 10})
	w := Build(d, testNow)
	pages := topicOf(t, w.Guide(), "pages-read")
	if want := "1,681 + 479 + 10 = 2,170"; pages.Lines[0] != want {
		t.Errorf("got %q, want %q", pages.Lines[0], want)
	}
	if len(pages.Drawing.Marks) != 3 || pages.Drawing.Key == nil || pages.Drawing.From != nil {
		t.Error("the third piece isn't drawn or named")
	}
}

func TestFromTo(t *testing.T) {
	for _, c := range [][3]string{
		{"2026-12-13", "2026-12-17", "13 to 17 Dec"}, {"2026-11-28", "2026-12-03", "28 Nov to 3 Dec"},
		{"2026-12-30", "2027-01-02", "30 Dec 2026 to 2 Jan 2027"}, {"2026-12-17", "2026-12-17", "17 Dec"},
	} {
		if got := fromTo(calendar.MustParse(c[0]), calendar.MustParse(c[1])); got != c[2] {
			t.Errorf("%s: %q, want %q", c[0], got, c[2])
		}
	}
}

// The second half (phase 66): a score, a Shift, the queue and the side stories,
// against the pages that show them.
func TestTheGuidesOtherExamplesAreThePagesNumbers(t *testing.T) {
	w := Build(MadeUp(), testNow)
	v := w.Guide()

	scores := topicOf(t, v, "scores")
	at := slices.IndexFunc(w.d.Stories, func(s Story) bool { return w.d.Works[s.Work].Title == *scores.About })
	if at < 0 || w.d.Stories[at].Status != "completed" {
		t.Fatalf("Scores is about %q, no finished story", *scores.About)
	}
	id := w.d.Stories[at].Work
	page, err := w.Story(id)
	if err != nil {
		t.Fatal(err)
	}
	if got, want := scores.Score.Shown, page.Page.Rating.Total.Score.Shown; got != want {
		t.Errorf("Scores shows %s, the story %s", got, want)
	}
	if page.Page.Rating.Info.Line != scores.Lines[0] {
		t.Errorf("the story's icon says %q, the guide %q", page.Page.Rating.Info.Line, scores.Lines[0])
	}

	shift := topicOf(t, v, "shift")
	if shift.Waiting != nil {
		t.Fatal("no example of a Shift in the made-up data")
	}
	seen := 0
	for _, s := range w.d.Stories {
		page, err := w.Story(s.Work)
		if err != nil {
			t.Fatal(err)
		}
		for _, o := range page.Page.Others {
			if (o.Info == nil) != (o.Shift == nil) {
				t.Errorf("%s: a Shift without its icon, or the other way round", s.Work)
			}
			if o.Info == nil {
				continue
			}
			seen++
			if want := strings.TrimPrefix(*o.Shift, "Shift "); !strings.HasSuffix(o.Info.Line, ", shown as "+want) {
				t.Errorf("%s: %q, and the page says %q", s.Work, o.Info.Line, want)
			}
		}
	}
	if seen == 0 {
		t.Error("no story shows a Shift")
	}

	plan := w.Queue(nil)
	line := topicOf(t, v, "queue").Lines
	if plan.Info == nil || plan.Info.Line != line[0] || !strings.HasSuffix(*plan.Finish, strings.TrimPrefix(line[1], "The last day is ")) {
		t.Errorf("the queue says %v, the guide %q", plan.Finish, line)
	}
	if want := "so " + count(w.plan.FinishDay-163, "day"); !strings.HasSuffix(line[0], want) { // today is day 164
		t.Errorf("%q should end in %q", line[0], want)
	}

	finished := 0
	for _, c := range w.listed() {
		page, err := w.Volume(c.Number)
		if err != nil {
			t.Fatal(err)
		}
		if page.Stories == nil {
			continue
		}
		for _, item := range page.Stories.Items {
			if item.Kind == api.VolumeAfterItemKindFinished && item.Word == "Finished" && w.storyByWork[item.Id].Work != "" {
				finished++
			}
		}
	}
	ends(t, topicOf(t, v, "volumes-and-side-stories"), 0, whole(finished)+" finished")
}

// Every icon says the number it stands beside (the run's plan, 6).
func TestTheInfoIconsSayTheirNumbers(t *testing.T) {
	for _, day := range []int{1, 2, 13, 54, 90, 101, 164} {
		w := onDay(day)
		stats, log, home := w.Stats(), w.DailyLog(), w.Home()
		if home.Info == nil || !strings.HasSuffix(home.Info.Line, " = "+whole(home.JourneyDay)) {
			t.Errorf("day %d: Home's icon says %v", day, home.Info)
		}
		if (stats.PaceInfo != nil) != stats.Started || (stats.DaysInfo != nil) != stats.Started {
			t.Errorf("day %d: Stats' icons don't fit a journey with started = %v", day, stats.Started)
		}
		if stats.Started {
			perDay, _, _ := strings.Cut(stats.Line, " pages a day")
			if !strings.HasSuffix(stats.PaceInfo.Line, " = "+perDay+" a day") {
				t.Errorf("day %d: pace %q beside %q", day, stats.PaceInfo.Line, stats.Line)
			}
			if days := stats.Figures[1]; !strings.Contains(stats.DaysInfo.Line, " − "+days.Value+" reading day") {
				t.Errorf("day %d: %q beside %s %s", day, stats.DaysInfo.Line, days.Value, days.Label)
			}
			if perDay := strings.TrimSuffix(lastPart(log.Strip.Today.Info.Line), " a day"); !strings.Contains(log.Strip.Today.Lines[1], ": "+perDay+" pages") {
				t.Errorf("day %d: %q beside %q", day, log.Strip.Today.Info.Line, log.Strip.Today.Lines[1])
			}
		}
		if streak := log.Strip.Streaks; (streak.Info != nil) != (streak.Value != "0") {
			t.Errorf("day %d: a streak of %s with the icon %v", day, streak.Value, streak.Info)
		} else if streak.Info != nil && !strings.Contains(streak.Info.Line, " = "+streak.Value+" day") {
			t.Errorf("day %d: %q beside a streak of %s", day, streak.Info.Line, streak.Value)
		}
		for _, a := range w.Journey().Arcs {
			if (a.Info != nil) != a.Current {
				t.Errorf("day %d: only the current arc has the icon", day)
			}
			if a.Info != nil && a.Label != a.Name+", "+lastPart(a.Info.Line)+" so far" {
				t.Errorf("day %d: %q beside %q", day, a.Info.Line, a.Label)
			}
		}
		for _, c := range w.listed() {
			page, err := w.Volume(c.Number)
			if err != nil {
				t.Fatal(err)
			}
			if (page.DaysInfo != nil) != c.begun() {
				t.Errorf("day %d: %s begun is %v, its icon %v", day, c.name(), c.begun(), page.DaysInfo)
				continue
			}
			if page.DaysInfo == nil {
				continue
			}
			for _, f := range page.Facts {
				if f.Label == "Days read" && !strings.HasPrefix(lastPart(page.DaysInfo.Line), f.Value+" reading day") {
					t.Errorf("day %d: %s says %q beside %s", day, c.name(), page.DaysInfo.Line, f.Value)
				}
			}
		}
	}
}

func v3With(numbers ...string) (*Rubric, map[string]decimal.Decimal) {
	r := &Rubric{Formula: "v3", Decimals: 2}
	values := map[string]decimal.Decimal{}
	for i, name := range []string{"Character", "World", "Reach", "Craft"} {
		role := "yield"
		if name == "Craft" {
			role = "modifier"
		}
		r.Components = append(r.Components, Component{ID: name, Name: name, Role: role})
		values[name] = decimal.RequireFromString(numbers[i])
	}
	return r, values
}

// The sentences follow the example (the picks, "What the server sends").
func TestTheGuidesScores(t *testing.T) {
	for _, c := range []struct {
		name, line string
		values     []string
		sentences  []string
	}{
		{
			"the picks' own story", "3.375 + 1.20 + 0.30 + 0.20 = 5.075", []string{"2.4", "1.2", "2.7", "0.2"},
			[]string{"The two small pieces here are World and Craft, which is added at the end.", "5.075 lies exactly between two values, so it’s rounded up to 5.08."},
		},
		{
			"Craft takes away", "3.375 + 1.20 + 0.30 − 0.50 = 4.375", []string{"2.4", "1.2", "2.7", "-0.5"},
			[]string{"The small piece here is World.", "Craft is below 0 here, so it takes a piece away at the end.", "4.375 lies exactly between two values, so it’s rounded up to 4.38."},
		},
		{
			"kept at 10", "6.25 + 2.50 + 1.25 + 0.75 = 10.75", []string{"5", "5", "5", "0.75"},
			[]string{"The two small pieces here are Reach and Craft, which is added at the end.", "The sum is above 10, so the score is kept at 10.00."},
		},
		{
			"no Craft, rounded", "2.5125 + 1.00 + 0.50 + 0.00 = 4.0125", []string{"2.01", "2", "2", "0"},
			[]string{"The small piece here is Reach.", "Craft is 0 here, so it adds nothing.", "4.0125 is rounded to 4.01."},
		},
		{
			"nothing to round, one part alone", "1.25 + 0.00 + 0.00 + 1.00 = 2.25", []string{"1", "0", "0", "1"},
			[]string{"Craft is added at the end."},
		},
	} {
		r, values := v3With(c.values...)
		res, done := rate(r, values)
		if !done {
			t.Fatal(c.name)
		}
		parts := scoreParts(r, values)
		sum := decimal.Zero
		for _, p := range parts {
			sum = sum.Add(p.counts)
		}
		if !sum.Equal(res.Uncapped) {
			t.Errorf("%s: the parts add up to %s, the score is %s", c.name, sum, res.Uncapped)
		}
		if got := scoreMaths(parts, res, 2); got != c.line {
			t.Errorf("%s: %q, want %q", c.name, got, c.line)
		}
		marks, small := scoreMarks(parts, res)
		if got := append(aboutParts(parts, small), aboutRounding(res, 2)...); !slices.Equal(got, c.sentences) {
			t.Errorf("%s: %q, want %q", c.name, got, c.sentences)
		}
		drawn(t, 0, api.GuideTopic{Id: c.name, Lines: []string{c.line}, Drawing: &api.GuideDrawing{Kind: api.GuideDrawingKindPieces, Marks: marks}})
	}
	sum := &Rubric{Formula: "sum", Decimals: 1, Components: []Component{{ID: "a", Name: "One"}, {ID: "b", Name: "Two"}, {ID: "c", Name: "Three"}}}
	values := map[string]decimal.Decimal{"a": decimal.RequireFromString("2.5"), "b": decimal.RequireFromString("3"), "c": decimal.RequireFromString("-1")}
	res, _ := rate(sum, values)
	if got := scoreMaths(scoreParts(sum, values), res, 1); got != "2.5 + 3.0 − 1.0 = 4.5" {
		t.Errorf("a sum: %q", got)
	}
	if got := scoreSentences(sum); !slices.Equal(got, []string{"One, Two and Three are added up."}) {
		t.Errorf("a sum: %q", got)
	}
}

func TestTheGuidesShiftIsUnrounded(t *testing.T) {
	of := func(score string, places int32) scoreOf { return scoreOf{decimal.RequireFromString(score), places} }
	for _, c := range []struct {
		from, to scoreOf
		want     string
	}{
		{of("5.075", 2), of("4.6", 1), "5.075 − 4.6 = 0.475, shown as ▲ 0.48"},
		{of("4", 2), of("5.5", 1), "4.00 − 5.5 = −1.50, shown as ▼ 1.50"},
		{of("5.001", 2), of("5", 1), "5.001 − 5.0 = 0.001, shown as ="},
	} {
		if got := shiftMaths(c.from, c.to); got != c.want {
			t.Errorf("%q, want %q", got, c.want)
		}
	}
}

func TestTheGuidesQueue(t *testing.T) {
	d := MadeUp()
	d.Settings.PlanningPace = decimal.NewNullDecimal(decimal.NewFromInt(20))
	w := Build(d, testNow)
	topic := topicOf(t, w.Guide(), "queue")
	if !strings.Contains(topic.Lines[0], " ÷ 20 a day = ") || !strings.Contains(strings.Join(topic.Sentences, " "), "You set a planning pace") {
		t.Errorf("a pace of his own: %q, %q", topic.Lines[0], topic.Sentences)
	}
	d.Queue = nil
	if topic := topicOf(t, Build(d, testNow).Guide(), "queue"); topic.Waiting == nil || *topic.Waiting != waitForQueue {
		t.Error("an empty queue has an example")
	}
	d = MadeUp()
	d.Sessions = nil
	if topic := topicOf(t, Build(d, testNow).Guide(), "queue"); topic.Waiting == nil || *topic.Waiting != waitForPages {
		t.Error("a queue without a pace has an example")
	}
}

// Names and covers say nothing of his that could be somebody (the run's plan, 7).
func TestTheGuidesNamesAndCovers(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	if m := topicOf(t, w.Guide(), "characters").Drawing.Marks; *m[1].Label != "Name" {
		t.Errorf("a name in the drawing: %q", *m[1].Label)
	}
	covers := topicOf(t, w.Guide(), "covers")
	var got []string
	for _, m := range covers.Drawing.Marks {
		got = append(got, *m.Label+" "+*m.Under)
	}
	if want := []string{"6 finished", "7 next", "8 later"}; !slices.Equal(got, want) {
		t.Errorf("%q, want %q", got, want)
	}
	d.Settings.ShowAllCovers = true
	if s := topicOf(t, Build(d, testNow).Guide(), "covers").Sentences; !strings.Contains(s[len(s)-1], "show all covers") {
		t.Error("the setting isn't said")
	}
}

func TestTheGuideSaysTheLastPush(t *testing.T) {
	w := Build(MadeUp(), testNow)
	pushed := &SheetRun{At: time.Date(2026, 12, 16, 19, 38, 0, 0, time.UTC)}
	for name, c := range map[string]struct {
		sheet SheetNow
		want  []string
	}{
		"none linked":                       {SheetNow{Good: pushed}, nil},
		"never written":                     {SheetNow{Linked: true}, nil},
		"the day and the clock are Sofia's": {SheetNow{Linked: true, Good: pushed}, []string{"Last push: 16 Dec 2026, 21:38"}},
	} {
		if got := topicOf(t, GuidePushed(w.Guide(), c.sheet), "sheet").Lines; !slices.Equal(got, c.want) {
			t.Errorf("%s: %q, want %q", name, got, c.want)
		}
	}
}
