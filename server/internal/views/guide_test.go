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
	if (d == nil) == (topic.Waiting == nil) || (d == nil) != (len(topic.Lines) == 0) {
		t.Errorf("day %d: %s has an example and waits for one, or neither", day, topic.Id)
	}
	if d == nil {
		return
	}
	full := decimal.NewFromInt(100)
	nearly := decimal.RequireFromString("0.1")
	filled := decimal.Zero
	for _, m := range d.Marks {
		if m.At.Value().IsNegative() || (d.Kind != api.GuideDrawingKindBars && m.At.Value().Add(m.Size.Value()).GreaterThan(full.Add(nearly))) {
			t.Errorf("day %d: %s draws outside its width", day, topic.Id)
		}
		filled = filled.Add(m.Size.Value())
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
