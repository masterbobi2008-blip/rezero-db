package views

import (
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strconv"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// What the reference loader needs from the World (phase 23, D6 DB4). The
// gate stays private: the loader asks views for the two things it needs and
// never decides what is hidden itself.

// GuardName is a piece of text reveal decides about. Class says where it
// came from ("entity", "alias", "arc", "period", "map", "title"); it is for
// leakcheck's counts and never holds the text.
type GuardName struct {
	Text  string
	Class string
}

// NameSets is every name reveal shows at the reading position, and every
// one it hides: the spoiler guard's names file and leakcheck's phrases.
type NameSets struct {
	Shown, Hidden []GuardName
	// OwnNotes is each story's focus note as the side content search carries
	// it: his own words, which leakcheck excuses there and nowhere else in
	// that line. Never printed or written out.
	OwnNotes []string
	// Texts are the library's hidden notes, credits and Drive IDs, for the
	// leak check only: they are no names, so the guard's file leaves them out.
	Texts []GuardName
}

// GuardMap is a chapter map as the loader reads it: parked maps too, which
// Data leaves out (a parked map shows nothing until attached).
type GuardMap struct {
	ID, Work, Name string // Work is empty for a parked map
}

// GuardPart is a part's title and label (an Other part's), by map.
type GuardPart struct {
	Map, Title, Label string
}

// GuardNames sorts every name, alias, arc name, story-period name, map name
// and chapter title into what reveal shows and what it hides at this
// position. A name hidden by Bobi by hand counts as hidden. Maps and parts
// not in the lists given are not looked at: the caller passes every one it
// can read, deleted ones' parts included (a part whose map isn't in maps
// is hidden).
func (w *World) GuardNames(maps []GuardMap, parts []GuardPart) NameSets {
	var s NameSets
	put := func(shown bool, text, class string) {
		if text == "" {
			return
		}
		g := GuardName{Text: text, Class: class}
		if shown {
			s.Shown = append(s.Shown, g)
		} else {
			s.Hidden = append(s.Hidden, g)
		}
	}
	for _, e := range w.d.Entities {
		listed := w.gate.Listed(e.ID)
		put(listed, e.Name, "entity")
		for _, a := range e.Aliases {
			put(listed, a, "alias")
		}
	}
	for _, a := range w.d.Arcs {
		put(w.gate.ArcNameShown(a.Number), a.Name, "arc")
	}
	for id, p := range w.d.Periods {
		label := w.period(id)
		put(label != nil && *label == p.Name, p.Name, "period")
	}
	// Words the app writes itself, and the titles and books of the stories
	// Bobi keeps: the views show these whatever the position, so a research
	// name that is the same text is no secret.
	for _, word := range []string{"Chapter", "Prologue", "Interlude", "Epilogue"} {
		put(true, word, "structure")
	}
	for _, st := range w.d.Stories {
		wk := w.d.Works[st.Work]
		put(true, wk.Title, "work")
		put(true, w.d.Books[wk.Book].Name, "book")
		if st.FocusNote != "" {
			s.OwnNotes = append(s.OwnNotes, searchText([]string{st.FocusNote}))
		}
	}
	workOf := map[string]string{}
	for _, m := range maps {
		workOf[m.ID] = m.Work
		put(w.gate.Titles(m.Work), m.Name, "map")
	}
	for _, p := range parts {
		work, known := workOf[p.Map]
		shown := known && w.gate.Titles(work)
		put(shown, p.Title, "title")
		put(shown, p.Label, "title")
	}
	s.Texts = w.libraryNames(put)
	return s
}

// ViewAnswer is one answer the API sends, as JSON, with the route it came
// from (the route's pattern, never an address with an ID in it).
type ViewAnswer struct {
	Route string
	JSON  []byte
}

// EveryView builds every view that carries data, as the API would send it
// signed in: Home, Side content, every story, and the pages preview of every
// volume and story. It is what leakcheck searches (phase 23).
func (w *World) EveryView() ([]ViewAnswer, error) {
	var out []ViewAnswer
	add := func(route string, v any) error {
		b, err := json.Marshal(v)
		if err != nil {
			return fmt.Errorf("views.marshal: %w", err)
		}
		out = append(out, ViewAnswer{Route: route, JSON: b})
		return nil
	}
	if err := add("GET /views/home", w.Home()); err != nil {
		return nil, err
	}
	if err := add("GET /views/spines", w.Spines()); err != nil {
		return nil, err
	}
	side := w.SideContent()
	if err := add("GET /views/side-content", side); err != nil {
		return nil, err
	}
	if err := add("GET /views/rankings", w.Rankings()); err != nil {
		return nil, err
	}
	if err := add("GET /views/story-form", w.FormChoices()); err != nil {
		return nil, err
	}
	for _, a := range w.libraryAnswers() {
		if err := add("POST /previews/library", a); err != nil {
			return nil, err
		}
	}
	if err := add("GET /views/stats", w.Stats()); err != nil {
		return nil, err
	}
	if err := add("GET /views/settings", w.Settings()); err != nil {
		return nil, err
	}
	if err := add("GET /views/guide", w.Guide()); err != nil {
		return nil, err
	}
	if err := add("GET /views/journey", w.Journey()); err != nil {
		return nil, err
	}
	if err := add("GET /views/volumes", w.Volumes()); err != nil {
		return nil, err
	}
	for _, v := range w.d.Volumes {
		page, err := w.Volume(v.Number)
		if errors.Is(err, ErrNotFound) {
			continue // not out in English
		}
		if err != nil {
			return nil, fmt.Errorf("views.volume: %w", err)
		}
		if err := add("GET /views/volumes/{number}", page); err != nil {
			return nil, err
		}
	}
	// The chapter editor (phase 47), wherever there is one.
	for _, v := range w.d.Volumes {
		if e, err := w.VolumeChaptersOf(v.Number); err == nil {
			if err := add("GET /views/volumes/{number}/chapters", e.Editor()); err != nil {
				return nil, err
			}
		}
	}
	for _, s := range w.d.Stories {
		if e, err := w.StoryChaptersOf(s.Work); err == nil {
			if err := add("GET /views/stories/{id}/chapters", e.Editor()); err != nil {
				return nil, err
			}
		}
	}
	// The Reading Queue (phase 43): the page, a tried pace, every item's places
	// and what a search finds.
	queued := w.Queue(nil)
	if err := add("GET /views/queue", queued); err != nil {
		return nil, err
	}
	for _, pace := range []string{"", "20"} {
		if err := add("POST /previews/queue-pace", w.TryPace(pace)); err != nil {
			return nil, err
		}
	}
	for _, typed := range []string{"", "a", "Volume 7", "Volume 40"} {
		if err := add("POST /previews/queue-search", w.QueueSearch(typed)); err != nil {
			return nil, err
		}
	}
	for _, it := range queued.Items {
		places, err := w.QueuePlaces(it.Id)
		if err != nil {
			return nil, fmt.Errorf("views.queue: %w", err)
		}
		if err := add("GET /views/queue/{item}/places", places); err != nil {
			return nil, err
		}
	}
	works := make([]string, 0, len(w.d.Volumes)+len(side.Stories))
	for _, v := range w.d.Volumes {
		works = append(works, v.Work)
	}
	for _, row := range side.Stories {
		works = append(works, row.Id)
		story, err := w.Story(row.Id)
		if err != nil {
			return nil, fmt.Errorf("views.story: %w", err)
		}
		if err := add("GET /views/stories/{id}", story); err != nil {
			return nil, err
		}
		values, _, ok := w.StoryForm(row.Id)
		if !ok {
			continue
		}
		if err := add("GET /views/story-form/{id}", values); err != nil {
			return nil, err
		}
		if err := add("POST /previews/story", w.FormCheck(row.Id, values)); err != nil {
			return nil, err
		}
	}
	sort.Strings(works)
	one, pages, many := 1, 40, 9999
	for _, work := range works {
		for _, to := range []*int{&pages, &many} {
			p, err := w.PagesPreview(api.PagesPreviewRequest{Work: work, PagesFrom: &one, PagesTo: to})
			if err != nil {
				return nil, fmt.Errorf("views.pages: %w", err)
			}
			if err := add("POST /previews/pages", p); err != nil {
				return nil, err
			}
		}
	}
	// Log reading (phase 25): the opening view on every listed item, and a
	// preview of a typical form for each, so a hidden name or a later
	// chapter title in either is found.
	logOpen := func(story, volume string) error {
		v, err := w.LogView(story, volume)
		if errors.Is(err, ErrNotFound) {
			return nil // a volume past the position + 1 isn't listed
		}
		if err != nil {
			return fmt.Errorf("views.log: %w", err)
		}
		return add("GET /views/log", v)
	}
	if err := logOpen("", ""); err != nil {
		return nil, err
	}
	for _, v := range w.d.Volumes {
		if err := logOpen("", strconv.Itoa(v.Number)); err != nil {
			return nil, err
		}
	}
	for _, row := range side.Stories {
		if err := logOpen(row.Id, ""); err != nil {
			return nil, err
		}
	}
	for _, work := range append(works, OtherWork) {
		for _, f := range []LogForm{
			{Work: work, From: "1", To: "40", DateMode: "today", OtherTitle: "A made-up book", OtherPages: "100"},
			{Work: work, From: "1", To: "9999", DateMode: "yesterday", Reread: true, Estimated: true, Offline: true, Tried: true},
		} {
			p, _, err := w.LogCheck(f, false)
			if errors.Is(err, ErrNotFound) {
				continue
			}
			if err != nil {
				return nil, fmt.Errorf("views.log: %w", err)
			}
			if err := add("POST /previews/log", p); err != nil {
				return nil, err
			}
		}
	}
	return out, nil
}

// Position is the last finished volume, for the loader's report.
func (w *World) Position() int { return w.position }

// ListedIDs is the IDs of the entities reveal lists now, for the loader's
// report (counts only: it decides nothing).
func (w *World) ListedIDs() map[string]bool {
	out := map[string]bool{}
	for _, e := range w.d.Entities {
		if w.gate.Listed(e.ID) {
			out[e.ID] = true
		}
	}
	return out
}
