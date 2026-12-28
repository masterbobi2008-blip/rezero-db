package golden

import (
	"strconv"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
)

// The Stats page on gen 1's log, day 153 (30 Nov 2026): the golden daily stats
// (10), and every week, month and finished volume added up a second way, straight
// from the rows of daily-log.tsv.
func TestTheStatsPageIsGenOnesNumbers(t *testing.T) {
	rows, err := loadLog()
	if err != nil {
		t.Fatal(err)
	}
	v := goldenWorld(t, statsDay).Stats()
	if v.Title != "2,032 pages read in 153 days" || v.Line != "13.3 pages a day, 18.5 per reading day" {
		t.Errorf("%q, %q", v.Title, v.Line)
	}
	var figures []string
	for _, f := range v.Figures {
		figures = append(figures, f.Value+" "+f.Label)
	}
	if got := strings.Join(figures, "; "); got != "153 days so far; 110 reading days, 43 rest days; 2,032 pages; 18.5 pages per reading day" {
		t.Error(got)
	}

	type three struct{ all, volumes, side int }
	weeks, months := map[string]*three{}, map[string]*three{}
	put := func(m map[string]*three, key string, s journey.Session) {
		if m[key] == nil {
			m[key] = &three{}
		}
		n := s.To - s.From + 1
		m[key].all += n
		switch s.Kind {
		case journey.Mainline:
			m[key].volumes += n
		case journey.SideContent:
			m[key].side += n
		default:
			t.Fatalf("a row of another kind on %s", s.Date)
		}
	}
	for _, r := range rows {
		put(weeks, r.session.Date.Monday().String(), r.session)
		put(months, r.session.Date.MonthKey(), r.session)
	}
	text := func(n int) string {
		s := strconv.Itoa(n)
		if n >= 1000 {
			s = s[:len(s)-3] + "," + s[len(s)-3:]
		}
		return s
	}
	want := func(m map[string]*three, key string) three {
		if m[key] == nil {
			return three{}
		}
		return *m[key]
	}
	// 1 Jul to 30 Nov 2026 touches 23 weeks: the first from a Wednesday, the last a Monday alone.
	if n := len(v.Weeks.Weeks); n != 23 || !v.Weeks.Weeks[0].Part || !v.Weeks.Weeks[22].Part || v.Weeks.Weeks[1].Part {
		t.Fatalf("%d weeks", n)
	}
	best := 0
	for i, w := range v.Weeks.Weeks {
		monday := calendar.MustParse("2026-06-29").AddDays(7 * i)
		n := want(weeks, monday.String())
		if w.Monday.String() != monday.String() || w.All.Pages != text(n.all) || w.Volumes.Pages != text(n.volumes) || w.Side.Pages != text(n.side) {
			t.Errorf("week %s: %s/%s/%s, want %+v", w.Monday, w.All.Pages, w.Volumes.Pages, w.Side.Pages, n)
		}
		best = max(best, n.all)
	}
	for _, w := range v.Weeks.Weeks {
		if w.All.Pages == text(best) {
			if !w.All.Best {
				t.Errorf("%s has the most pages and isn't the best week", w.Dates)
			}
			break
		}
	}
	sum := 0
	for _, m := range v.Total.Months {
		n := want(months, m.Id)
		sum += n.all
		if m.All.Pages != text(n.all) || m.Volumes.Pages != text(n.volumes) || m.Side.Pages != text(n.side) || m.All.Total != text(sum) {
			t.Errorf("month %s: %s/%s/%s, %s in all; want %+v, %d", m.Id, m.All.Pages, m.Volumes.Pages, m.Side.Pages, m.All.Total, n, sum)
		}
	}
	// Each volume stands on the day its last page was logged, at everything read by then.
	at := 0
	for _, b := range v.Total.Books {
		var last calendar.Date
		for _, r := range rows {
			if r.session.Kind == journey.Mainline && r.session.Work == volumes()[b.Number-1].Work {
				last = r.session.Date
			}
		}
		total := 0
		for _, r := range rows {
			if !r.session.Date.After(last) {
				total += r.session.To - r.session.From + 1
			}
		}
		if want := "finished " + last.Display() + ", at " + text(total) + " pages"; b.Words != want {
			t.Errorf("Volume %d: %q, want %q", b.Number, b.Words, want)
		}
		at++
	}
	if at != 6 {
		t.Errorf("%d books on the shelf, want 6", at)
	}
}
