package views

import (
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
)

// AppFacts are the numbers the golden app-data checks compare with gen 1's
// (docs/spec/10, "App data"; phase 22). Each is a count of Bobi's own entries
// or of what the reveal rules let through; none holds a name, and none counts
// what is hidden (D8, 1a): a person or place not met is not in a count, a
// volume past the reading position only ever shows its placeholder.
//
// Work IDs travel here only to be compared with each other, never shown.
type AppFacts struct {
	// Position is the reading position (the highest volume finished).
	Position int
	// Today is today's date in Sofia (ISO); Finish is the queue's finish date
	// (ISO, empty when nothing is projected).
	Today, Finish string
	// Queue holds one entry per queue item, in order.
	Queue []QueueFact
	// ReadAfter is the stories read after a volume, in order, by volume.
	ReadAfter map[int][]string
	// VolumeCovers is what the cover rule shows for each volume, by number.
	VolumeCovers map[int]CoverFact
	// StoryCoversShown is how many stories show a cover (a book's, a volume's
	// or their own), as the cover rule lets them.
	StoryCoversShown int
	// ListedCharacters and ListedPlaces are the listed (met and not hidden)
	// people and places.
	ListedCharacters, ListedPlaces int
	// ChapterRows is the number of chapter rows of each reached volume that
	// has a chapter map. Unreached volumes are left out.
	ChapterRows map[int]int
}

// QueueFact is one queue item as the golden page may show it: its place,
// whether it is still to read, and the date the plan gives it. No title.
type QueueFact struct {
	Work    string // compared with ReadAfter's, never shown
	Counted bool
	Date    string // ISO date; empty when it has none
}

// CoverFact is a cover as the rule shows it.
type CoverFact struct {
	Shown       bool
	Placeholder string
}

// AppFacts works the numbers out through the World's gate.
func (w *World) AppFacts() AppFacts {
	f := AppFacts{
		Position: w.position, Today: w.today.String(), Finish: w.plan.FinishDate.String(),
		ReadAfter: map[int][]string{}, VolumeCovers: map[int]CoverFact{}, ChapterRows: map[int]int{},
	}
	for i, it := range w.items {
		q := QueueFact{Work: it.Work.ID}
		if i < len(w.plan.Rows) {
			q.Counted = w.plan.Rows[i].Counted
			q.Date = w.plan.Rows[i].ProjectedDate.String()
		}
		f.Queue = append(f.Queue, q)
	}
	for volume, works := range w.readOrder {
		f.ReadAfter[volume] = append([]string(nil), works...)
	}
	for _, v := range w.d.Volumes {
		c := w.gate.VolumeCover(v.Number)
		f.VolumeCovers[v.Number] = CoverFact{Shown: c.Show, Placeholder: c.Placeholder}
		if !w.gate.Reached(v.Number) {
			continue
		}
		book, _ := w.asWork(v.Work)
		if m, _, ok := w.chapterMap(book); ok {
			f.ChapterRows[v.Number] = len(m.Parts)
		}
	}
	for _, s := range w.d.Stories {
		if w.gate.StoryCover(s.Work).Show {
			f.StoryCoversShown++
		}
	}
	f.ListedCharacters = len(w.gate.ListedEntities(reveal.Character))
	f.ListedPlaces = len(w.gate.ListedEntities(reveal.Location))
	return f
}

// StoriesWithCharacter is how many stories a listed person is in, by name or
// alias; 0 when the name isn't listed (it leaves no trace, 1a).
func (w *World) StoriesWithCharacter(name string) int {
	id, ok := w.gate.Lookup(name)
	if !ok {
		return 0
	}
	n := 0
	for _, s := range w.d.Stories {
		for _, listed := range w.gate.ListedOn(s.Work) {
			if listed == id {
				n++
				break
			}
		}
	}
	return n
}
