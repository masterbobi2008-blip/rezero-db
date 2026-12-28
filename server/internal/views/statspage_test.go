package views

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
)

// The Stats page (phase 52), on journeys written out by hand. 1 Jul 2026 is a
// Wednesday, so day 6 is the first Monday.

func TestAWeekSaysWhatWasReadInIt(t *testing.T) {
	v := journeyOf(16,
		read{1, "v1", 1, 60, false}, read{6, "v1", 61, 100, false}, read{7, "s1", 1, 9, false}, read{8, "v1", 1, 10, true},
		read{9, "s1", 1, 5, true}, read{10, "x", 1, 7, false}, read{14, "v2", 1, 3, false},
	).Stats()
	if len(v.Weeks.Weeks) != 3 {
		t.Fatalf("%d weeks", len(v.Weeks.Weeks))
	}
	got := func(w api.StatsWeek) string {
		var sources []string
		for _, s := range w.Sources {
			sources = append(sources, s.Name+" "+s.Pages)
		}
		return fmt.Sprintf("%s | %s | %s | part %t | %s/%s/%s | %s | %s | log %s", w.Monday, w.Dates, w.TipDates, w.Part,
			w.All.Pages, w.Volumes.Pages, w.Side.Pages, w.All.Line, strings.Join(sources, ", "), w.LogDay)
	}
	for i, want := range []string{
		"2026-06-29 | 1 Jul – 5 Jul 2026 | 1 Jul – 5 Jul 2026 | part true | 60/60/0 | 60 pages, 1 reading day | Volume 1 60 pages | log 2026-07-01",
		// A re-read counts with its own kind, something else only under everything.
		"2026-07-06 | 6 Jul – 12 Jul 2026 | 6 Jul – 12 Jul 2026 | part false | 71/50/14 | 71 pages, 5 reading days | Volume 1 50 pages, Side stories 14 pages, Something else 7 pages | log 2026-07-10",
		"2026-07-13 | 13 Jul – 16 Jul 2026 | 13 Jul – 16 Jul 2026, so far | part true | 3/3/0 | 3 pages so far, 1 reading day | Volume 2 3 pages | log 2026-07-14",
	} {
		if g := got(v.Weeks.Weeks[i]); g != want {
			t.Errorf("week %d:\n%s\nwant\n%s", i, g, want)
		}
	}
	second := v.Weeks.Weeks[1]
	if second.Side.Line != "14 pages, 2 reading days" || second.Volumes.Line != "50 pages, 2 reading days" {
		t.Errorf("%q, %q", second.Side.Line, second.Volumes.Line)
	}
	if want := "Mon 40 pages, Tue 9 pages, Wed 10 pages, Thu 5 pages, Fri 7 pages, Sat rest day, Sun rest day"; second.All.DaysLabel != want {
		t.Errorf("%q", second.All.DaysLabel)
	}
	if want := "Mon not counted, Tue not counted, Wed rest day, Thu rest day, Fri rest day, Sat rest day, Sun rest day"; v.Weeks.Weeks[0].Side.DaysLabel != want {
		t.Errorf("%q", v.Weeks.Weeks[0].Side.DaysLabel)
	}
	// The best week of each kind, and the best day as the full height of a day.
	var best []string
	for i, w := range v.Weeks.Weeks {
		best = append(best, fmt.Sprintf("%d:%t/%t/%t", i, w.All.Best, w.Volumes.Best, w.Side.Best))
	}
	if g := strings.Join(best, " "); g != "0:false/true/false 1:true/false/true 2:false/false/false" {
		t.Errorf("best weeks %s", g)
	}
	if h := v.Weeks.Weeks[0].Days[2].All.Height.String(); h != "100" {
		t.Errorf("the best day stands at %s", h)
	}
	if v.Weeks.Weeks[2].Side.Label != "13 Jul – 16 Jul 2026, so far: 0 pages" || v.Weeks.Weeks[2].Side.Tip != "No pages" {
		t.Errorf("%q, %q", v.Weeks.Weeks[2].Side.Label, v.Weeks.Weeks[2].Side.Tip)
	}
}

func TestTheHeadlineAndTheFourFigures(t *testing.T) {
	v := journeyOf(16, read{1, "v1", 1, 60, false}, read{7, "s1", 1, 9, false}, read{8, "v1", 1, 10, true}).Stats()
	if v.Title != "79 pages read in 16 days" || v.Line != "4.9 pages a day, 26.3 per reading day" || *v.Best != "60 best week" || *v.SoFar != "79 so far" {
		t.Errorf("%q, %q, %q, %q", v.Title, v.Line, *v.Best, *v.SoFar)
	}
	var figures []string
	for _, f := range v.Figures {
		figures = append(figures, f.Value+" "+f.Label)
	}
	if got := strings.Join(figures, "; "); got != "16 days so far; 3 reading days, 13 rest days; 79 pages; 26.3 pages per reading day" {
		t.Error(got)
	}
}

func TestDayOneBeforeAnythingIsLogged(t *testing.T) {
	v := journeyOf(1).Stats()
	if v.Started || v.More != nil || v.Best != nil || v.Title != "0 pages so far, on day 1" || v.Line != "The journey starts today, 1 Jul 2026" {
		t.Errorf("%+v", v)
	}
	if v.Figures[0].Label != "day so far" || v.Figures[1].Label != "reading days, 1 rest day" || v.Figures[3].Value != "–" {
		t.Errorf("%+v", v.Figures)
	}
	if len(v.Weeks.Weeks) != 1 || len(v.Total.Months) != 1 || v.Total.All != "0,100 1.67,100" {
		t.Errorf("%d weeks, %d months, line %q", len(v.Weeks.Weeks), len(v.Total.Months), v.Total.All)
	}
	if later := journeyOf(5).Stats(); later.Line != "The journey started on 1 Jul 2026" || later.Title != "0 pages so far, on day 5" {
		t.Errorf("%q, %q", later.Title, later.Line)
	}
}

func TestTheTotalHasAPointForEachMonthAndABookForEachFinishedVolume(t *testing.T) {
	v := journeyOf(40, read{2, "v1", 1, 60, false}, read{10, "v1", 61, 100, false}, read{31, "s1", 1, 20, false}, read{33, "v2", 1, 50, false}).Stats()
	var months []string
	for _, m := range v.Total.Months {
		months = append(months, m.Id+" "+m.All.Label+" | "+m.TableTitle+" "+m.Side.Pages)
	}
	if got := strings.Join(months, "\n"); got != "2026-07 July: 120 pages, 120 in all | July 2026 20\n2026-08 August so far: 50 pages, 170 in all | August 2026, so far 0" {
		t.Error(got)
	}
	if len(v.Total.Books) != 1 {
		t.Fatalf("%d books", len(v.Total.Books))
	}
	if b := v.Total.Books[0]; b.Label != "Volume 1, finished 10 Jul 2026, at 100 pages" || b.Link != "Open Volume 1" || b.At.String() != "16.67" {
		t.Errorf("%+v", b)
	}
	// 100 pages on a scale up to 176.8; day 40 of the 60 the width stands for.
	if want := "0,100 1.67,100 3.33,66.06 15,66.06 16.67,43.44 50,43.44 51.67,32.13 53.33,32.13 55,3.85 66.67,3.85"; v.Total.All != want {
		t.Errorf("line %q", v.Total.All)
	}
	if !strings.HasSuffix(v.Total.Side, "66.67,88.69") {
		t.Errorf("side stories' line %q", v.Total.Side)
	}
	// A book stands where the line is.
	if got := hundred.Sub(decimal.RequireFromString(v.Total.Books[0].All.String())).String(); got != "43.44" {
		t.Errorf("the book's thread ends at %s", got)
	}
}

func TestNinetyWeeks(t *testing.T) {
	var log []read
	for day := 1; day <= 626; day += 2 {
		log = append(log, read{day, "x", 1, day%30 + 1, false})
	}
	v := journeyOf(626, log...).Stats()
	n := len(v.Weeks.Weeks)
	if n != 90 {
		t.Fatalf("%d weeks", n)
	}
	windows, sum := 0, 0
	for _, w := range v.Weeks.Weeks {
		if w.Window != nil {
			windows++
		}
		pages, _ := strconv.Atoi(w.All.Pages)
		sum += pages
	}
	if windows != 65 || *v.Weeks.Weeks[0].Window != "1 Jul – 27 Dec 2026" || *v.Weeks.Weeks[64].Window != "20 Sep 2027 – 17 Mar 2028" {
		t.Errorf("%d windows, %q, %q", windows, *v.Weeks.Weeks[0].Window, *v.Weeks.Weeks[64].Window)
	}
	if want := strings.ReplaceAll(v.Pages, ",", ""); strconv.Itoa(sum) != want {
		t.Errorf("the weeks add up to %d, not %s", sum, want)
	}
	if m := v.Total.Months; len(m) != 21 || m[20].Title != "March 2028 so far" || !m[6].January || m[6].All.Label[:13] != "January 2027:" {
		t.Errorf("%d months, the last %q", len(m), m[len(m)-1].Title)
	}
	if v.Weeks.Weeks[89].ShortDates != "13 Mar – 17 Mar 2028, so far" {
		t.Errorf("%q", v.Weeks.Weeks[89].ShortDates)
	}
}

// The scores and "More stats" on the made-up journey: the same stories in the
// same order as Rankings, and every number counted a second way.
func TestTheScoresAreRankings(t *testing.T) {
	d := MadeUp()
	// Some of the scored ones are still to read, as when he scores ahead.
	scored := map[string]bool{}
	for _, s := range Build(d, testNow).Rankings().Stories {
		scored[s.Id] = true
	}
	for i := range d.Stories {
		if scored[d.Stories[i].Work] && i%2 == 0 {
			d.Stories[i].Status = []string{"upcoming", "reading"}[i/2%2]
		}
	}
	w := Build(d, testNow)
	v, ranks := w.Stats(), w.Rankings()
	total, at := 0, 0
	for _, g := range v.Scores.Groups {
		total += g.Count
		for i, s := range g.Stories {
			want := ranks.Stories[at+i]
			if s.Id != want.Id || s.Score.Shown != want.Score.Score.Shown || s.Score.Band.Number != g.Band {
				t.Errorf("%s, place %d: %q %s; Rankings has %q", g.Heading, i+1, s.Title, s.Score.Shown, want.Title)
			}
		}
		if (g.Count > 8) != strings.HasPrefix(g.Link, "All ") {
			t.Errorf("%d stories, %q", g.Count, g.Link)
		}
		at += g.Count
	}
	if total != len(ranks.Stories) || *v.Scores.Scored != strconv.Itoa(total)+" scored" {
		t.Errorf("%d in the groups, %d ranked, %q", total, len(ranks.Stories), *v.Scores.Scored)
	}
	if (v.Scores.Unscored != nil) != (len(ranks.Unscored) > 0) {
		t.Errorf("%v; %d without a score", v.Scores.Unscored, len(ranks.Unscored))
	}
	// The first three still to read, by rank.
	var best []string
	still := map[string]int{}
	sum := decimal.Zero
	for _, s := range ranks.Stories {
		if s.Status == "upcoming" || s.Status == "reading" {
			best = append(best, s.Id)
			sum = sum.Add(decimal.RequireFromString(s.Score.Score.Exact.String()))
		}
	}
	for _, s := range w.SideContent().Stories {
		still[string(s.Status)]++
	}
	var got []string
	for _, b := range v.More.Best {
		got = append(got, b.Id)
	}
	if len(best) < 2 || !slices.Equal(got, best[:min(3, len(best))]) {
		t.Errorf("best %v, want the first of %v", got, best)
	}
	if n := strconv.Itoa(still["upcoming"] + still["reading"]); v.More.Facts[0].Value != n {
		t.Errorf("%s still to read, want %s", v.More.Facts[0].Value, n)
	}
	last := v.More.Facts[len(v.More.Facts)-1]
	if want := sum.DivRound(decimal.NewFromInt(int64(len(best))), 2).StringFixed(2); last.To != api.StatsFactToToReadRanked || last.Value != want {
		t.Errorf("average of the ones still to read %q, want %s", last.Value, want)
	}
}

func TestMoreStatsWithoutAScoreOrAFinishedVolume(t *testing.T) {
	v := journeyOf(3, read{1, "s1", 1, 12, false}, read{2, "s1", 1, 12, true}).Stats()
	var facts []string
	for _, f := range v.More.Facts {
		facts = append(facts, f.Value+" "+f.Label)
	}
	// Three stories of 30 pages being read: 12 of 90 read. A re-read moves none of it.
	if got := strings.Join(facts, "; "); got != "3 stories still to read; 78 side-story pages still to read; 12 side-story pages read, 13\u00a0%" {
		t.Error(got)
	}
	if len(v.More.Best) != 0 || v.More.BestLink != nil || v.Scores.Scored != nil || *v.Scores.Unscored != "3 stories without a score" {
		t.Errorf("%+v, %+v", v.More, v.Scores)
	}
}

// Every number of the weeks, the months and the figures agrees with the daily
// stats, whatever the journey.
func TestTheStatsAddUp(t *testing.T) {
	w := Build(MadeUp(), testNow)
	v := w.Stats()
	st := journey.DailyStats(w.start, 1, w.today, w.sessions)
	number := func(text string) int {
		n, err := strconv.Atoi(strings.ReplaceAll(text, ",", ""))
		if err != nil {
			t.Fatal(err)
		}
		return n
	}
	weeks, months := 0, 0
	for _, week := range v.Weeks.Weeks {
		weeks += number(week.All.Pages)
		if number(week.All.Pages) < number(week.Volumes.Pages)+number(week.Side.Pages) {
			t.Errorf("%s: more in its columns than in all", week.Dates)
		}
	}
	for _, m := range v.Total.Months {
		months += number(m.All.Pages)
	}
	if weeks != st.TotalPages || months != st.TotalPages || number(v.Total.Months[len(v.Total.Months)-1].All.Total) != st.TotalPages {
		t.Errorf("weeks %d, months %d, want %d", weeks, months, st.TotalPages)
	}
}
