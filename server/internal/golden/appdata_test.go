package golden

import (
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

func madeUpJourney() *views.World {
	return views.Build(views.MadeUp(), time.Date(2026, 12, 15, 10, 0, 0, 0, time.UTC))
}

// The section's checks are pinned like every other section's: a check can't
// be dropped by accident.
func TestTheAppDataSectionHasItsChecks(t *testing.T) {
	r := AppData(madeUpJourney())
	var names []string
	for _, c := range r.Section.Checks {
		names = append(names, c.Name)
	}
	want := []string{
		"Side content entries", "Arc 1 entries", "Arc 2 entries", "Arc 3 entries",
		"Rated entries (Current version)", "Unscored entries", "Entries held at 10.00",
		"Subaru is in entries", "Queue items",
		"Volume 6's read-after stories are queue items 39 to 46, in order",
		"Reading position", "Volumes 1 to 7 show their cover", "Volumes 8 onward show a placeholder",
		"Stories showing a book's cover", "Characters listed", "Places listed",
	}
	if strings.Join(names, "|") != strings.Join(want, "|") {
		t.Errorf("checks:\n got %q\nwant %q", names, want)
	}
	if r.Total != len(want) || r.Passed > r.Total {
		t.Errorf("counts %d of %d", r.Passed, r.Total)
	}
}

// Expected values are gen 1's (docs/spec/10), whatever the data is.
func TestTheAppDataExpectedNumbersAreGen1s(t *testing.T) {
	got := map[string]string{}
	for _, c := range AppData(madeUpJourney()).Section.Checks {
		got[c.Name] = c.Expected
	}
	for name, want := range map[string]string{
		"Side content entries": "106", "Arc 1 entries": "9", "Arc 2 entries": "60", "Arc 3 entries": "37",
		"Rated entries (Current version)": "102", "Unscored entries": "4", "Entries held at 10.00": "6",
		"Subaru is in entries": "45", "Queue items": "46", "Reading position": "6",
		"Stories showing a book's cover": "19", "Characters listed": "82", "Places listed": "19",
		"Volumes 1 to 7 show their cover": "7",
	} {
		if got[name] != want {
			t.Errorf("%s: expected %q, want gen 1's %q", name, got[name], want)
		}
	}
}

// The made-up journey hides values behind canaries; neither a check nor a
// look may carry one, and none shows a title past the position.
func TestTheAppDataSectionHoldsNoHiddenValue(t *testing.T) {
	r := AppData(madeUpJourney())
	var all []string
	for _, c := range r.Section.Checks {
		all = append(all, c.Name, c.Expected, c.Actual, c.Note)
	}
	for _, l := range r.Looks {
		all = append(all, l.Name, l.Value)
	}
	all = append(all, r.Section.Title, r.Section.Source)
	if strings.Contains(strings.ToUpper(strings.Join(all, "\n")), "CANARY#") {
		t.Error("a hidden value reached the app-data section")
	}
}

func TestTheLooksNameTheDayAndTheQueue(t *testing.T) {
	r := AppData(madeUpJourney())
	seen := map[string]string{}
	for _, l := range r.Looks {
		seen[l.Name] = l.Value
	}
	if seen["Today"] != "2026-12-15" {
		t.Errorf("today %q", seen["Today"])
	}
	for _, name := range []string{"Journey day", "Queue finishes", "Finished volumes on the shelf", "Current item"} {
		if _, ok := seen[name]; !ok {
			t.Errorf("no look for %q", name)
		}
	}
}

func TestReadAfterMatchesTheQueueTail(t *testing.T) {
	queue := func(n int) []views.QueueFact {
		var q []views.QueueFact
		for i := 1; i <= n; i++ {
			q = append(q, views.QueueFact{Work: "w" + string(rune('A'+i%26)) + strings.Repeat("x", i)})
		}
		return q
	}
	q := queue(46)
	var tail []string
	for _, f := range q[38:] {
		tail = append(tail, f.Work)
	}
	if got := readAfterMatches(views.AppFacts{Queue: q, ReadAfter: map[int][]string{6: tail}}); got != "8 stories, same order" {
		t.Errorf("same: %q", got)
	}
	swapped := append([]string(nil), tail...)
	swapped[0], swapped[1] = swapped[1], swapped[0]
	if got := readAfterMatches(views.AppFacts{Queue: q, ReadAfter: map[int][]string{6: swapped}}); !strings.Contains(got, "not the queue") {
		t.Errorf("swapped: %q", got)
	}
	if got := readAfterMatches(views.AppFacts{Queue: q[:20], ReadAfter: map[int][]string{6: tail}}); !strings.Contains(got, "not the queue") {
		t.Errorf("a short queue: %q", got)
	}
	if got := readAfterMatches(views.AppFacts{}); !strings.Contains(got, "0 stories") {
		t.Errorf("nothing: %q", got)
	}
}
