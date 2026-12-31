package golden

import (
	"strconv"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
)

// The push into the Google Sheet on gen 1's numbers (phase 69).

// TestAPushHoldsTheGoldenNumbers: the Dashboard's values on day 158 (doc 10).
func TestAPushHoldsTheGoldenNumbers(t *testing.T) {
	now := time.Date(2026, 7, 158, 12, 0, 0, 0, time.UTC) // 5 Dec 2026
	d := goldenWorld(t, 158).Sheet(now)
	m := d.Meta
	for _, c := range []struct {
		what      string
		got, want int
	}{
		{"journey day", m.Today, 158}, {"last logged day", *m.LastLoggedDay, 141},
		{"volumes finished", m.VolumesFinished, 6}, {"last finished volume", *m.LastFinishedVolume, 6},
		{"mainline pages", m.MainlinePages, 1437}, {"side pages", m.SidePages, 595}, {"all pages", m.TotalPages, 2032},
	} {
		if c.got != c.want {
			t.Errorf("%s: %d, want %d", c.what, c.got, c.want)
		}
	}
	// The cell holds 2,032 ÷ 158 unrounded, as gen 1's does; shown, it is doc 10's 12.9.
	exact := rounding.Div(rounding.MustParse("2032"), rounding.MustParse("158"))
	if got := rounding.MustParse(m.PagesPerDay.String()); !got.Equal(exact) || rounding.Fixed(got, 1) != "12.9" {
		t.Errorf("pages per day %s, want %s, shown as 12.9", got, exact)
	}
	if m.JourneyStart != "1 Jul 2026" || m.PushedAt != "5 Dec 2026, 14:00" {
		t.Errorf("%q, %q", m.JourneyStart, m.PushedAt)
	}
	for i, want := range []int{213, 272, 270, 231, 222, 229} {
		if v := d.Volumes[i]; v.PagesRead == nil || *v.PagesRead != want {
			t.Errorf("Volume %d: pages read %v, want %d", i+1, v.PagesRead, want)
		}
	}
	rows, err := loadLog()
	if err != nil {
		t.Fatal(err)
	}
	if len(d.Sessions) != len(rows) {
		t.Fatalf("%d sessions, want %d", len(d.Sessions), len(rows))
	}
	for i, r := range rows {
		s := d.Sessions[i]
		if s.Day != r.overallDay || s.From != r.session.From || s.To != r.session.To || string(s.Type) != string(r.session.Kind) || s.Arc == nil {
			t.Errorf("session %d: day %d, %d to %d, %s", i+1, s.Day, s.From, s.To, s.Type)
		}
		if r.session.Kind == journey.Mainline && s.Item != r.session.Work {
			t.Errorf("session %d: %q", i+1, s.Item)
		}
	}
}

// TestAPushHoldsTheGoldenTimeline: every block's days as Bobi typed them in the
// sheet's Journey Timeline (journey-timeline.tsv), and the lengths (phase 70).
func TestAPushHoldsTheGoldenTimeline(t *testing.T) {
	table, err := readTable("journey-timeline.tsv", "Arc", "Block", "ReadOwnArc", "ReadOverall",
		"NotReadOwnArc", "NotReadOverall", "Active", "Inactive", "From", "To")
	if err != nil {
		t.Fatal(err)
	}
	line := goldenWorld(t, timelineDay).Sheet(time.Date(2026, 7, timelineDay, 12, 0, 0, 0, time.UTC)).Timeline
	if line.Days != 150 || len(line.Arcs) != 3 {
		t.Fatalf("%d days, %d arcs", line.Days, len(line.Arcs))
	}
	days := map[string]string{}
	total := 0
	for _, a := range line.Arcs {
		total += a.Length
		for _, b := range a.Blocks {
			if b.Days != nil {
				days[strconv.Itoa(a.Number)+" "+b.Name] = *b.Days
			}
		}
	}
	if total != 150 {
		t.Errorf("the arcs are %d days long together, want 150", total)
	}
	read := 0
	for _, row := range table.rows {
		if row["ReadOwnArc"] == "—" {
			continue
		}
		read++
		if got := days[row["Arc"]+" "+row["Block"]]; got != row["ReadOwnArc"] {
			t.Errorf("Arc %s, %s: %q, want %q", row["Arc"], row["Block"], got, row["ReadOwnArc"])
		}
	}
	if read != len(days) {
		t.Errorf("%d blocks with days, want %d", len(days), read)
	}
}

// TestAPushHoldsTheGoldenScores: every rated story's score, v2 score, Shift and
// Worth it as gen 1's sheet has them (sidecontent-v3.tsv).
func TestAPushHoldsTheGoldenScores(t *testing.T) {
	w, rows := rubricWorld(t)
	d := w.Sheet(time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC))
	for i, r := range rows {
		s := d.Stories[i]
		if s.Id != "story-"+strconv.Itoa(i) || s.Score == nil || s.WorthIt == nil {
			t.Fatalf("row %d isn't its story", i)
		}
		score := rounding.MustParse(s.Score.String())
		if !score.Equal(r.result.Score) || !rounding.Round(score, v3Decimals).Equal(r.sheetScore) || string(*s.WorthIt) != r.sheetWorthIt {
			t.Errorf("%s: %s, %s", r.name, s.Score, *s.WorthIt)
		}
		if r.sheetV2.Valid != (s.V2Score != nil) || (s.Shift != nil) != (s.V2Score != nil) {
			t.Errorf("%s: a v2 score or a Shift without the other", r.name)
			continue
		}
		if s.V2Score == nil {
			continue
		}
		v2 := rounding.MustParse(s.V2Score.String())
		if !rounding.Round(v2, v2Decimals).Equal(r.sheetV2.Decimal) || s.Shift.String() != scoring.Shift(score, v2).Value.String() {
			t.Errorf("%s: v2 %s, Shift %s", r.name, s.V2Score, s.Shift)
		}
	}
	for _, s := range d.Stories[len(rows):] {
		if s.Score != nil || s.WorthIt != nil || len(s.Parts) != 0 {
			t.Error("a story without a rating has a score")
		}
	}
}
