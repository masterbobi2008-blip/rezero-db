package golden

import (
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// goldenWorld is the golden log as the app would hold it, on the timeline's
// day 150: the volumes' facts, and every story by its number in the log.
func goldenWorld(t *testing.T, day int) *views.World {
	t.Helper()
	rows, err := loadLog()
	if err != nil {
		t.Fatal(err)
	}
	d := &views.Data{
		Settings: views.Settings{JourneyStart: journeyStart, StatsFromDay: 1, EnglishVolumes: 30},
		Works:    map[string]views.Work{}, Books: map[string]views.Book{}, Maps: map[string]views.Map{},
	}
	for _, v := range volumes() {
		d.Volumes = append(d.Volumes, views.Volume{Number: v.Number, Arc: v.Arc, Work: v.Work, Pages: v.LastPage, FirstTextPage: v.FirstTextPage})
	}
	for i, r := range rows {
		s := r.session
		if s.Kind == journey.SideContent {
			if _, ok := d.Works[s.Work]; !ok {
				d.Works[s.Work] = views.Work{ID: s.Work, Kind: "side_story", Title: "Story " + strconv.Itoa(len(d.Works)+1)}
				d.Stories = append(d.Stories, views.Story{Work: s.Work, Status: "completed"})
			}
		}
		d.Sessions = append(d.Sessions, views.Session{
			ID: strconv.Itoa(i), Work: s.Work, Date: s.Date, From: s.From, To: s.To, Reread: s.Kind == journey.ReRead,
		})
	}
	now := time.Date(2026, 7, day, 12, 0, 0, 0, time.UTC)
	return views.Build(d, now)
}

// The Journey page's blocks are journey-timeline.tsv's, one for one (phase 49),
// and so are their day lists in both numberings (phase 50).
func TestTheJourneyPageShowsEveryBlockOfTheTimeline(t *testing.T) {
	table, err := readTable("journey-timeline.tsv", "Arc", "Block", "ReadOwnArc", "ReadOverall",
		"NotReadOwnArc", "NotReadOverall", "Active", "Inactive", "From", "To")
	if err != nil {
		t.Fatal(err)
	}
	v := goldenWorld(t, timelineDay).Journey()
	if v.Day != "150" || v.Line != "27 Nov 2026, started on 1 Jul 2026" || len(v.Arcs) != 3 {
		t.Fatalf("day %s, %q, %d arcs", v.Day, v.Line, len(v.Arcs))
	}
	at := 0
	rows := v.Rows
	for _, arc := range v.Arcs {
		for _, b := range arc.Blocks {
			if at == len(table.rows) {
				t.Fatalf("%s is one block too many", b.Id)
			}
			want := table.rows[at]
			at++
			name := "Volume " + strconv.Itoa(b.Number)
			if b.Kind == "side" {
				name = "Side content after " + name
			}
			row := rows[0]
			rows = rows[1:]
			got := []string{strings.TrimPrefix(arc.Id, "arc-"), name, row.Read, row.NotRead, strconv.Itoa(b.Day)}
			for i, key := range []string{"Arc", "Block", "Active", "Inactive", "From"} {
				if got[i] != want[key] {
					t.Errorf("block %d, %s: %q, want %q", at, key, got[i], want[key])
				}
			}
			// The day lists, in both numberings (phase 50). The sheet typed a hyphen in one
			// column, and an em dash for none.
			same := func(list string) string {
				return strings.NewReplacer(journey.SheetDash, journey.ScreenDash, "—", "–").Replace(list)
			}
			n := b.Panel.Numbers
			for key, list := range map[string]string{
				"ReadOwnArc": n.Own.Read, "ReadOverall": n.Whole.Read,
				"NotReadOwnArc": n.Own.NotRead, "NotReadOverall": n.Whole.NotRead,
			} {
				if list != same(want[key]) {
					t.Errorf("block %d, %s: %q, want %q", at, key, list, same(want[key]))
				}
			}
			if n.Arc != arc.Name || !strings.HasPrefix(n.Read, "Read, "+want["Active"]+" day") {
				t.Errorf("block %d: %q, %q", at, n.Arc, n.Read)
			}
			if row.Id != b.Id {
				t.Errorf("block %d: the table says %s, the picture %s", at, row.Id, b.Id)
			}
			// Its last day, from the table's dates.
			to, _ := strconv.Atoi(want["To"])
			last := journey.DateOf(journeyStart, to).Short()
			if !strings.HasSuffix(row.Dates, last) && !strings.HasPrefix(row.Dates, "since ") {
				t.Errorf("block %d: %q, want it to end on %s", at, row.Dates, last)
			}
		}
		if !rows[0].Total || rows[0].Id != arc.Id {
			t.Errorf("after %s comes %+v, want its total", arc.Id, rows[0])
		}
		rows = rows[1:]
	}
	if at != len(table.rows) || len(rows) != 0 {
		t.Errorf("%d blocks and %d rows left, want %d and 0", at, len(rows), len(table.rows))
	}
	// The arcs' own numbers (10, "The timeline").
	for i, want := range []string{"6 days", "45 days", "99 days so far"} {
		if !strings.HasSuffix(v.Arcs[i].Label, ", "+want) {
			t.Errorf("%q, want %s", v.Arcs[i].Label, want)
		}
	}
	// Nine days off since day 141, so his line ends in a cut.
	breaks := v.Arcs[2].Breaks
	if len(breaks) != 1 || !breaks[0].Now || breaks[0].Words != "9 days" || breaks[0].Day != 142 {
		t.Errorf("breaks %+v", breaks)
	}
	if v.Next == nil || v.Next.Number != 7 || !v.Waiting {
		t.Errorf("next %+v, waiting %v", v.Next, v.Waiting)
	}
}
