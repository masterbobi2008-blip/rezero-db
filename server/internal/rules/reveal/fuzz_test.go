package reveal

import (
	"fmt"
	"strconv"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
)

// worldFrom turns fuzzed bytes into a made-up World: a reading position,
// books (some for main volumes, some "came with" a volume), stories with
// statuses, placements and links, and entities with first volumes and
// visibilities.
func worldFrom(data []byte) World {
	at := func(i int) int {
		if len(data) == 0 {
			return 0
		}
		return int(data[i%len(data)])
	}
	statuses := []queue.Status{queue.Upcoming, queue.Reading, queue.Completed, queue.Bypassed, queue.Dropped}
	vis := []Visibility{Auto, Auto, Met, Hidden}
	w := World{Position: at(0) % 12, ShowAllCovers: false, Volumes: volumes(), Books: volumeBooks()}
	for n := 1; n <= 10; n++ {
		w.Arcs = append(w.Arcs, Arc{Number: n, Name: "Made-up arc " + strconv.Itoa(n), FirstVolume: 1 + 2*(n-1)})
	}
	for i := 0; i < 6; i++ {
		w.Books = append(w.Books, Book{ID: "b" + strconv.Itoa(i), CameWith: at(i+1) % 14, Cover: at(i+2)%2 == 0})
	}
	for i := 0; i < 8; i++ {
		s := Story{
			Work:      "s" + strconv.Itoa(i),
			Status:    statuses[at(3*i+3)%5],
			Placement: at(3*i+4) % 14,
			Cover:     at(3*i+5)%3 == 0,
		}
		if k := at(3*i+4) % 8; k < 6 {
			s.Book = "b" + strconv.Itoa(k)
		}
		for j := 0; j < 3; j++ {
			s.Entities = append(s.Entities, "e"+strconv.Itoa(at(i+j+30)%10))
		}
		w.Stories = append(w.Stories, s)
	}
	w.NextInQueue = "s" + strconv.Itoa(at(40)%8)
	for i := 0; i < 10; i++ {
		w.Entities = append(w.Entities, Entity{
			ID: "e" + strconv.Itoa(i), Kind: Character, Name: "Made-up name " + strconv.Itoa(i),
			Aliases:     []string{"Made-up alias " + strconv.Itoa(i%4)},
			FirstVolume: at(i+50) % 14, Visibility: vis[at(i+60)%4], FromMasterList: at(i+70)%2 == 0,
		})
	}
	return w
}

// shownSet lists everything a World reveals, as facts that can only be
// added as Bobi reads on: listed names, matching aliases, shown covers,
// shown titles and volume details, and real arc names.
func shownSet(w World) map[string]bool {
	g := New(w)
	out := map[string]bool{}
	for _, e := range w.Entities {
		if g.Listed(e.ID) {
			out["listed "+e.ID] = true
		}
		if n := g.FirstSeenVolume(e.ID); n > 0 {
			out["first seen "+e.ID] = true
		}
		for _, a := range e.Aliases {
			if _, ok := g.Lookup(a); ok {
				out["alias "+a] = true
			}
		}
	}
	for _, s := range w.Stories {
		if g.StoryCover(s.Work).Show {
			out["cover "+s.Work] = true
		}
		if g.Titles(s.Work) {
			out["titles "+s.Work] = true
		}
		for _, id := range g.ListedOn(s.Work) {
			out["on "+s.Work+" "+id] = true
		}
	}
	for _, b := range w.Books {
		if g.BookCover(b.ID).Show {
			out["cover "+b.ID] = true
		}
	}
	for _, v := range w.Volumes {
		if g.VolumeDetails(v.Number) {
			out["details "+v.Work] = true
		}
		if g.Titles(v.Work) {
			out["titles "+v.Work] = true
		}
	}
	for _, a := range w.Arcs {
		if g.ArcName(a.Number) != ArcLabel(a.Number) {
			out["arc "+strconv.Itoa(a.Number)] = true
		}
	}
	return out
}

func lost(before, after map[string]bool) string {
	for k := range before {
		if !after[k] {
			return k
		}
	}
	return ""
}

// Reveals only grow (D7, R3): finishing one more volume, or starting a
// story, never hides anything that was shown. And "Show all covers" never
// reveals a name, a title or an arc name.
func FuzzRevealsOnlyGrow(f *testing.F) {
	f.Add([]byte{6, 1, 2, 3, 4, 5, 6, 7, 8, 9})
	f.Add([]byte{0})
	f.Add([]byte{11, 200, 13, 0, 7, 7, 1, 99, 250, 3, 3, 3, 12})
	f.Fuzz(func(t *testing.T, data []byte) {
		w := worldFrom(data)
		before := shownSet(w)

		next := w
		next.Position++
		if k := lost(before, shownSet(next)); k != "" {
			t.Fatalf("finishing Volume %d hid %q", next.Position, k)
		}

		for i, s := range w.Stories {
			if Started(s.Status) {
				continue
			}
			started := w
			started.Stories = append([]Story(nil), w.Stories...)
			started.Stories[i].Status = queue.Reading
			if k := lost(before, shownSet(started)); k != "" {
				t.Fatalf("starting %s hid %q", s.Work, k)
			}
		}

		all := w
		all.ShowAllCovers = true
		withAll := shownSet(all)
		for k := range withAll {
			if !before[k] && !strings.HasPrefix(k, "cover ") {
				t.Fatalf("Show all covers revealed %q", k)
			}
		}
		if k := lost(before, withAll); k != "" {
			t.Fatalf("Show all covers hid %q", k)
		}
	})
}

func TestWorldFromIsStable(t *testing.T) {
	a := fmt.Sprint(worldFrom([]byte{1, 2, 3}))
	if a != fmt.Sprint(worldFrom([]byte{1, 2, 3})) {
		t.Fatal("the same bytes must give the same World")
	}
}
