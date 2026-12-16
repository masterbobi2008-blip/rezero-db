package golden

import (
	"fmt"
	"sort"
	"strconv"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The app-data checks (phase 22; docs/spec/10-golden-checks.md, "App data"):
// Bobi's own data, moved from gen 1, against gen 1's numbers of 5 to 7 Dec
// 2026. Unlike every other section they need the database, so they are made
// per request, only for a signed-in visitor, and they are not part of the
// page's "487 of 487": the section has its own count.
//
// Everything is worked out through views.World, so it is what the API shows:
// a count never includes anything hidden (D8, 1a), and no name, title or ID
// is printed. A row that has no number to compare against ("look") shows the
// value gen 2 gives, for Bobi to hold against gen 1's page on the same day.

// What gen 1 showed, from docs/spec/10 (5 to 6 Dec 2026) and ROADMAP phase 22
// (the Characters and Locations pages, 7 Dec 2026). Bobi had read nothing
// more by 15 Dec 2026, so these still hold; when he reads on in gen 1 before
// the switch, re-take them (doc 10 says so).
const (
	appEntries          = 106
	appArc1             = 9
	appArc2             = 60
	appArc3             = 37
	appRated            = 102
	appUnscored         = 4
	appAtTen            = 6
	appQueueItems       = 46
	appPosition         = 6
	appCoverVolumes     = 7 // covers shown for Volumes 1 to 7, placeholders from Volume 8
	appStoryBookCovers  = 19
	appCharacters       = 82
	appPlaces           = 19
	appFrequent         = "Subaru" // the one name doc 10 counts ("Subaru in 45 entries")
	appFrequentStories  = 45
	appReadAfterVolume  = 6
	appReadAfterStories = 8
	appReadAfterFirst   = 39 // those eight are queue items 39 to 46, in the same order
	lookQueueMost       = 25 // the queue's dates listed for the eye, at most
)

// Look is a value with no number to compare against: gen 2's answer, shown for
// Bobi to check against gen 1's page on the same day.
type Look struct {
	Name  string
	Value string
}

// AppDataResult is the section, its looks and its own count.
type AppDataResult struct {
	Section Section
	Looks   []Look
	Passed  int
	Total   int
}

// AllGreen says whether every check is green.
func (r AppDataResult) AllGreen() bool { return r.Passed == r.Total }

// AppData works the section out for one World.
func AppData(w *views.World) AppDataResult {
	side := w.SideContent()
	home := w.Home()
	facts := w.AppFacts()
	var checks []Check
	add := func(name string, want, got any, note string) {
		e, a := fmt.Sprint(want), fmt.Sprint(got)
		checks = append(checks, Check{Name: name, Expected: e, Actual: a, Note: note, OK: e == a})
	}

	// Side content (the list's own counts).
	add("Side content entries", appEntries, len(side.Stories), "")
	byArc := map[int]int{}
	scored := 0
	for _, a := range side.Arcs {
		byArc[a.Arc.Number] = a.Stories
		scored += a.Scored
	}
	add("Arc 1 entries", appArc1, byArc[1], "")
	add("Arc 2 entries", appArc2, byArc[2], "")
	add("Arc 3 entries", appArc3, byArc[3], "")
	add("Rated entries (Current version)", appRated, scored, "")
	add("Unscored entries", appUnscored, len(side.Stories)-scored, "")
	atTen := 0
	for _, row := range side.Stories {
		if row.Score != nil && row.Score.Score.Shown == "10.00" {
			atTen++
		}
	}
	add("Entries held at 10.00", appAtTen, atTen, "")
	add(appFrequent+" is in entries", appFrequentStories, w.StoriesWithCharacter(appFrequent),
		"a listed name only: it counts nothing until the name is met")

	// The queue.
	add("Queue items", appQueueItems, len(facts.Queue), "")
	add(fmt.Sprintf("Volume %d's read-after stories are queue items %d to %d, in order",
		appReadAfterVolume, appReadAfterFirst, appReadAfterFirst+appReadAfterStories-1),
		"8 stories, same order", readAfterMatches(facts), "")

	// Where he is, and what the cover rule shows.
	add("Reading position", appPosition, home.ReadingPosition, "")
	shown, placeholders, volumes := 0, 0, 0
	for n, c := range facts.VolumeCovers {
		volumes++
		switch {
		case n <= appCoverVolumes && c.Shown:
			shown++
		case n > appCoverVolumes && !c.Shown && c.Placeholder == fmt.Sprintf("Vol. %d", n):
			placeholders++
		}
	}
	add(fmt.Sprintf("Volumes 1 to %d show their cover", appCoverVolumes), appCoverVolumes, shown, "")
	add(fmt.Sprintf("Volumes %d onward show a placeholder", appCoverVolumes+1),
		volumes-appCoverVolumes, placeholders, "")
	add("Stories showing a book's cover", appStoryBookCovers, facts.StoryCoversShown,
		"counts every cover the cover rule lets a story show")

	// Names.
	add("Characters listed", appCharacters, facts.ListedCharacters, "met names only")
	add("Places listed", appPlaces, facts.ListedPlaces, "met names only")

	passed := 0
	for _, c := range checks {
		if c.OK {
			passed++
		}
	}
	return AppDataResult{
		Section: Section{
			Title: "App data",
			Source: "docs/spec/10, \"App data\" (gen 1, 5 to 7 Dec 2026), ROADMAP phases 4, 5 and 22 · " +
				"green only with your real moved data",
			Checks: checks,
		},
		Looks:  looks(w, facts, home.JourneyDay),
		Passed: passed,
		Total:  len(checks),
	}
}

// readAfterMatches says whether the stories read after the volume are the
// expected number and are the queue's items from appReadAfterFirst on, in
// order. The IDs are only compared, never shown.
func readAfterMatches(f views.AppFacts) string {
	stories := f.ReadAfter[appReadAfterVolume]
	tail := f.Queue
	if appReadAfterFirst-1 <= len(tail) {
		tail = tail[appReadAfterFirst-1:]
	} else {
		tail = nil
	}
	same := len(stories) == appReadAfterStories && len(tail) >= len(stories)
	for i := 0; same && i < len(stories); i++ {
		same = stories[i] == tail[i].Work
	}
	if same {
		return fmt.Sprintf("%d stories, same order", len(stories))
	}
	return fmt.Sprintf("%d stories, not the queue's items", len(stories))
}

// looks are the values with no number to hold them against: gen 2's answer
// for the day, to compare with gen 1's pages on the same day.
func looks(w *views.World, f views.AppFacts, day int) []Look {
	out := []Look{
		{"Today", f.Today},
		{"Journey day", strconv.Itoa(day)},
	}
	home := w.Home()
	out = append(out, Look{"Queue finishes", orDash(f.Finish)})
	out = append(out, Look{"Finished volumes on the shelf", strconv.Itoa(len(home.Shelf.Volumes))})
	out = append(out, Look{"Completed side stories", strconv.Itoa(home.Shelf.CompletedStories)})
	if c := home.Current; c != nil {
		out = append(out, Look{"Current item", c.Title})
		if c.ChapterLine != nil {
			out = append(out, Look{"Its chapter line", *c.ChapterLine})
		}
	} else {
		out = append(out, Look{"Current item", "none"})
	}
	listed := 0
	for i, q := range f.Queue {
		if !q.Counted {
			continue
		}
		if listed == lookQueueMost {
			out = append(out, Look{"…", "more items to read follow"})
			break
		}
		listed++
		out = append(out, Look{fmt.Sprintf("Queue item %d: done by", i+1), orDash(q.Date)})
	}
	numbers := make([]int, 0, len(f.ChapterRows))
	for n := range f.ChapterRows {
		numbers = append(numbers, n)
	}
	sort.Ints(numbers)
	for _, n := range numbers {
		out = append(out, Look{fmt.Sprintf("Volume %d chapter rows", n), strconv.Itoa(f.ChapterRows[n])})
	}
	return out
}

func orDash(s string) string {
	if s == "" {
		return "—"
	}
	return s
}
