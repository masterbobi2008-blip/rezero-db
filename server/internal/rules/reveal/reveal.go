// Package reveal decides what may be shown at Bobi's reading position (03,
// "Spoiler rules"; D6, "The reveal mechanism"): which names are listed,
// "first seen", which aliases match, which covers show, which chapter
// titles show, which volume details show, and the names of arcs and story
// periods. Every API answer goes through it (D8), so the rules exist once.
//
// It is pure, like the rest of the rules engine: the reading position
// (journey.ReadingPosition), the queue's current item (queue.Plan.Current)
// and every row come in as a World. Nothing is stored (D7).
//
// Choices beyond 03 (phase 5, Bobi's picks):
//   - no count of unmet names is ever given (1a, D8's differential test);
//   - a story that borrows a volume's cover also needs that volume reached
//     (2a);
//   - a book with no stories shows no cover, and a main volume's book
//     follows the volume (3a);
//   - "the next item to read in the queue" is the queue's current item (4a);
//   - an arc's name shows once its first volume is reached; a story
//     period's with its arc; Prequel and IF route always (5a).
package reveal

import (
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/shopspring/decimal"
)

// Visibility is how a name is shown (02): Auto follows the met rule, Met is
// set by hand (typed on a form, or a side-story-only name from the master
// list), Hidden is hidden by Bobi.
type Visibility string

// The visibilities.
const (
	Auto   Visibility = "Auto"
	Met    Visibility = "Met"
	Hidden Visibility = "Hidden"
)

// EntityKind is what an entity is (D6).
type EntityKind string

// The entity kinds.
const (
	Character EntityKind = "Character"
	Location  EntityKind = "Location"
	Camp      EntityKind = "Camp"
)

// Entity is a character, location or camp.
type Entity struct {
	ID      string
	Kind    EntityKind
	Name    string
	Aliases []string
	// FirstVolume is the volume it first appears in; 0 when none (a
	// side-story-only name, or one typed in the app).
	FirstVolume    int
	Visibility     Visibility
	FromMasterList bool
}

// Story is what reveal needs to know about a side story.
type Story struct {
	Work   string // the story's work ID
	Status queue.Status
	// Placement is "after Volume N"; 0 when none.
	Placement int
	// Book is its publication's ID; empty when none.
	Book string
	// Cover says whether the story has its own cover file (used only when
	// its book's cover and its volume's are missing).
	Cover bool
	// Entities are the IDs of the characters, locations and camps linked to
	// it, in their order.
	Entities []string
}

// Book is a publication: a book or product that holds the cover for the
// works inside it (D6).
type Book struct {
	ID string
	// Volume is the main volume this is the book of; 0 for other books.
	Volume int
	// CameWith is "came with Volume N"; 0 when none.
	CameWith int
	// Cover says whether it has a cover file.
	Cover bool
}

// Volume is a main volume.
type Volume struct {
	Number int
	Arc    int
	Work   string // the volume's work ID
}

// Arc is a story arc. Name is empty when not loaded yet.
type Arc struct {
	Number      int
	Name        string
	FirstVolume int
}

// PeriodKind is a story period's kind (D6).
type PeriodKind string

// The period kinds.
const (
	Prequel   PeriodKind = "Prequel"
	ArcPeriod PeriodKind = "Arc"
	Interlude PeriodKind = "Interlude"
	IfRoute   PeriodKind = "IF route"
)

// Period is a story period (chronological placement).
type Period struct {
	Name    string
	Kind    PeriodKind
	SortKey decimal.Decimal // 4.5 for the interlude after Arc 4
}

// World is everything the rules read.
type World struct {
	// Position is the reading position: the highest volume whose last page
	// is logged (journey.ReadingPosition); 0 before any.
	Position int
	// ShowAllCovers is the setting that turns the cover rule off. It touches
	// covers only, never names or titles.
	ShowAllCovers bool
	// NextInQueue is the work ID of the queue's current item (the first item
	// still counted, queue.Plan.Current); empty when none.
	NextInQueue string
	Volumes     []Volume
	Arcs        []Arc
	Books       []Book
	Stories     []Story
	Entities    []Entity
}

// Gate answers what may be shown in one World. Build it with New once per
// request.
type Gate struct {
	w         World
	volByWork map[string]int
	volBook   map[int]Book
	books     map[string]Book
	bookOf    map[string][]Story // a book's stories
	stories   map[string]Story
	entities  map[string]Entity
	arcs      map[int]Arc
	met       map[string]bool
	byRule    map[string]bool   // met without a choice by hand
	lookup    map[string]string // lower-case name or alias → listed entity ID
}

// New works out the met names and the alias map of a World.
func New(w World) *Gate {
	g := &Gate{
		w:         w,
		volByWork: map[string]int{},
		volBook:   map[int]Book{},
		books:     map[string]Book{},
		bookOf:    map[string][]Story{},
		stories:   map[string]Story{},
		entities:  map[string]Entity{},
		arcs:      map[int]Arc{},
		met:       map[string]bool{},
		byRule:    map[string]bool{},
		lookup:    map[string]string{},
	}
	for _, v := range w.Volumes {
		g.volByWork[v.Work] = v.Number
	}
	for _, a := range w.Arcs {
		g.arcs[a.Number] = a
	}
	for _, b := range w.Books {
		g.books[b.ID] = b
		if b.Volume > 0 {
			g.volBook[b.Volume] = b
		}
	}
	for _, s := range w.Stories {
		g.stories[s.Work] = s
		if s.Book != "" {
			g.bookOf[s.Book] = append(g.bookOf[s.Book], s)
		}
	}
	// Met (03): marked Met by hand, or its first volume is finished, or it
	// is linked to a started story.
	for _, e := range w.Entities {
		g.entities[e.ID] = e
		g.byRule[e.ID] = e.FirstVolume > 0 && e.FirstVolume <= w.Position
	}
	for _, s := range w.Stories {
		if Started(s.Status) {
			for _, id := range s.Entities {
				if _, ok := g.entities[id]; ok {
					g.byRule[id] = true
				}
			}
		}
	}
	for _, e := range w.Entities {
		g.met[e.ID] = e.Visibility == Met || g.byRule[e.ID]
	}
	// The alias map holds only listed names (03, 08: an alias of an unmet
	// name could reveal who it is). Names win over aliases; otherwise the
	// first entity in the World's order wins.
	for _, e := range w.Entities {
		if g.Listed(e.ID) {
			if key := fold(e.Name); key != "" {
				g.lookup[key] = e.ID
			}
		}
	}
	for _, e := range w.Entities {
		if !g.Listed(e.ID) {
			continue
		}
		for _, a := range e.Aliases {
			if key := fold(a); key != "" {
				if _, taken := g.lookup[key]; !taken {
					g.lookup[key] = e.ID
				}
			}
		}
	}
	return g
}

func fold(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

// Started says whether a story counts as started: Reading, Completed or
// Dropped (03). Upcoming and Bypassed are not.
func Started(s queue.Status) bool {
	return s == queue.Reading || s == queue.Completed || s == queue.Dropped
}

// Reached says whether a volume is reached: at most one past the reading
// position (03, journey.Reached).
func (g *Gate) Reached(volume int) bool { return journey.Reached(volume, g.w.Position) }

// Finished says whether a volume's last page is logged, as far as the
// reading position tells: its number is at most the position.
func (g *Gate) Finished(volume int) bool { return volume > 0 && volume <= g.w.Position }

// --- Names ---------------------------------------------------------------

// Met says whether an entity is met (03, "Met names").
func (g *Gate) Met(id string) bool { return g.met[id] }

// Listed says whether an entity may be shown: met and not hidden by Bobi.
// An unlisted entity is left out of lists, suggestions, the alias map, the
// sheet mirror and every count (phase 5, 1a).
func (g *Gate) Listed(id string) bool {
	e, ok := g.entities[id]
	return ok && g.met[id] && e.Visibility != Hidden
}

// MetByRule says whether an entity would be met without Bobi's own choice: its
// first volume is finished, or a story it is in is started.
func (g *Gate) MetByRule(id string) bool { return g.byRule[id] }

// HiddenByHim says whether a hidden name is one Bobi knows: he met it, or
// typed it, and hid it himself (phase 54, "Hidden by you"). A hidden name of
// the master lists whose volume he hasn't finished is not: it is as unmet as
// any other and leaves no trace.
func (g *Gate) HiddenByHim(id string) bool {
	e, ok := g.entities[id]
	return ok && e.Visibility == Hidden && (g.byRule[id] || e.FirstVolume == 0 || !e.FromMasterList)
}

// ListedEntities is the listed entities of a kind, in the World's order.
func (g *Gate) ListedEntities(kind EntityKind) []Entity {
	var out []Entity
	for _, e := range g.w.Entities {
		if e.Kind == kind && g.Listed(e.ID) {
			out = append(out, e)
		}
	}
	return out
}

// FirstSeenVolume is the volume a listed entity was first seen in, only
// when that volume is finished; 0 otherwise. The Locations volume ladder
// marks only this (03).
func (g *Gate) FirstSeenVolume(id string) int {
	e := g.entities[id]
	if !g.Listed(id) || !g.Finished(e.FirstVolume) {
		return 0
	}
	return e.FirstVolume
}

// FirstSeen is a listed entity's "first seen" tag (03): "Vol. N" only when
// Volume N is finished; otherwise "Side stories" for a master-list name, or
// a dash. It never hints where a name appears later. Empty for an unlisted
// entity.
func (g *Gate) FirstSeen(id string) string {
	if !g.Listed(id) {
		return ""
	}
	if n := g.FirstSeenVolume(id); n > 0 {
		return "Vol. " + strconv.Itoa(n)
	}
	if g.entities[id].FromMasterList {
		return "Side stories"
	}
	return "—"
}

// Aliases is a listed entity's aliases; none for an unlisted one.
func (g *Gate) Aliases(id string) []string {
	if !g.Listed(id) {
		return nil
	}
	return g.entities[id].Aliases
}

// Lookup finds the listed entity a typed name or alias stands for, ignoring
// case and the spaces around it. Only listed names and their aliases can
// match (03, "Aliases match only listed (met) names").
func (g *Gate) Lookup(text string) (id string, ok bool) {
	id, ok = g.lookup[fold(text)]
	return id, ok
}

// ListedOn is the listed entities linked to a story, in their order. The
// unlisted ones are left out without a trace: no "+ N names not met yet"
// (1a). The story's editor keeps them when saving.
func (g *Gate) ListedOn(storyWork string) []string {
	var out []string
	for _, id := range g.stories[storyWork].Entities {
		if g.Listed(id) {
			out = append(out, id)
		}
	}
	return out
}

// --- Covers --------------------------------------------------------------

// Source is whose cover file a cover is.
type Source string

// The cover sources.
const (
	NoSource   Source = ""
	FromVolume Source = "Volume" // a main volume's book
	FromBook   Source = "Book"
	FromOwn    Source = "Own" // a story's own cover
)

// NotReachedYet is the placeholder of a hidden book or story cover.
const NotReachedYet = "Not reached yet"

// Cover says whether a cover may be shown and whose file it is. When the
// rule hides it, only Placeholder is set ("Vol. 12", "Not reached yet"):
// nothing says whose cover it would be. When there's no file, it is empty.
type Cover struct {
	Show        bool
	From        Source
	Volume      int    // From == FromVolume
	Book        string // From == FromBook
	Placeholder string
}

func hidden(placeholder string) Cover { return Cover{Placeholder: placeholder} }

// VolumeCover is a volume's cover (03): it shows when the volume is
// reached, or with "Show all covers"; otherwise the placeholder "Vol. N".
func (g *Gate) VolumeCover(n int) Cover {
	if !g.SpineShows(n) {
		return hidden("Vol. " + strconv.Itoa(n))
	}
	if b, ok := g.volBook[n]; ok && b.Cover {
		return Cover{Show: true, From: FromVolume, Volume: n}
	}
	return Cover{}
}

// SpineShows is the rule for a volume's spine picture (phase 39.1): the
// cover rule's own.
func (g *Gate) SpineShows(n int) bool { return g.w.ShowAllCovers || g.Reached(n) }

// StorySpineShows is the rule for the spine of a story's own book (an EX
// volume, 2 Jan 2027): the rule of that book's cover, or of the story's when it
// has no book.
func (g *Gate) StorySpineShows(work string) bool {
	s, ok := g.stories[work]
	if !ok {
		return false
	}
	if b, hasBook := g.books[s.Book]; hasBook {
		return g.w.ShowAllCovers || g.bookShows(b)
	}
	return g.w.ShowAllCovers || g.storyShows(s)
}

// BookCover is a book's own cover: a main volume's book follows the volume
// (3a); any other book follows its stories (03).
func (g *Gate) BookCover(id string) Cover {
	b, ok := g.books[id]
	if !ok {
		return Cover{}
	}
	if b.Volume > 0 {
		return g.VolumeCover(b.Volume)
	}
	if !g.w.ShowAllCovers && !g.bookShows(b) {
		return hidden(NotReachedYet)
	}
	if b.Cover {
		return Cover{Show: true, From: FromBook, Book: id}
	}
	return Cover{}
}

// bookShows is 03's cover rule for a book that isn't a main volume's: any
// of its stories is started, or placed after a finished volume, or none of
// its stories has a placement. A book with no stories shows nothing (3a).
func (g *Gate) bookShows(b Book) bool {
	if b.Volume > 0 {
		return g.Reached(b.Volume)
	}
	list := g.bookOf[b.ID]
	if len(list) == 0 {
		return false
	}
	placed := false
	for _, s := range list {
		if Started(s.Status) || g.Finished(s.Placement) {
			return true
		}
		placed = placed || s.Placement > 0
	}
	return !placed
}

// storyShows is the same rule for a story on its own.
func (g *Gate) storyShows(s Story) bool {
	return Started(s.Status) || g.Finished(s.Placement) || s.Placement == 0
}

// StoryCover is the cover shown for a story (03): its book's cover, else
// the cover of the volume its book came with, else its own. Each is gated
// by its own rule: the book's by the book rule; the volume's by the book
// rule and the volume being reached (2a); its own by the rule on the story
// alone. "Show all covers" turns the gates off.
func (g *Gate) StoryCover(work string) Cover {
	s, ok := g.stories[work]
	if !ok {
		return Cover{}
	}
	all := g.w.ShowAllCovers
	b, hasBook := g.books[s.Book]
	switch {
	case hasBook && b.Volume > 0 && g.volBook[b.Volume].Cover:
		// The story's book is a main volume's book.
		if !all && !g.Reached(b.Volume) {
			return hidden(NotReachedYet)
		}
		return Cover{Show: true, From: FromVolume, Volume: b.Volume}
	case hasBook && b.Volume == 0 && b.Cover:
		if !all && !g.bookShows(b) {
			return hidden(NotReachedYet)
		}
		return Cover{Show: true, From: FromBook, Book: b.ID}
	case hasBook && b.CameWith > 0 && g.volBook[b.CameWith].Cover:
		if !all && (!g.bookShows(b) || !g.Reached(b.CameWith)) {
			return hidden(NotReachedYet)
		}
		return Cover{Show: true, From: FromVolume, Volume: b.CameWith}
	}
	if !all && !g.storyShows(s) {
		return hidden(NotReachedYet)
	}
	if s.Cover {
		return Cover{Show: true, From: FromOwn}
	}
	return Cover{}
}

// CoverHolder is whose cover StoryCover is about, whether or not it may be
// shown: what "Remove cover" unlinks (phase 38). The same order as
// StoryCover; From is zero when nothing holds one.
func (g *Gate) CoverHolder(work string) Cover {
	s, ok := g.stories[work]
	if !ok {
		return Cover{}
	}
	b, hasBook := g.books[s.Book]
	switch {
	case hasBook && b.Volume > 0 && g.volBook[b.Volume].Cover:
		return Cover{From: FromVolume, Volume: b.Volume}
	case hasBook && b.Volume == 0 && b.Cover:
		return Cover{From: FromBook, Book: b.ID}
	case hasBook && b.CameWith > 0 && g.volBook[b.CameWith].Cover:
		return Cover{From: FromVolume, Volume: b.CameWith}
	}
	if s.Cover {
		return Cover{From: FromOwn}
	}
	return Cover{}
}

// --- Chapter titles and volume details -----------------------------------

// Titles says whether a work's chapter titles (and its Other parts'
// labels) may be shown (03, "Chapter titles"): a volume's once it is
// reached; a side story's once it is started, or it is the queue's current
// item (4a), or it is placed after a finished volume. A parked map (no
// work) and any other work show none. "Show all covers" doesn't touch it.
func (g *Gate) Titles(work string) bool {
	if work == "" {
		return false
	}
	if n, ok := g.volByWork[work]; ok {
		return g.Reached(n)
	}
	s, ok := g.stories[work]
	if !ok {
		return false
	}
	return Started(s.Status) || work == g.w.NextInQueue || g.Finished(s.Placement)
}

// TitledPart is a stored chapter part with its title (from research).
type TitledPart struct {
	chapters.Part
	Title string
}

// Parts is a map's parts as they may be shown: when the work's titles are
// hidden, every title and every Other part's label is dropped, so only
// kind, number and pages remain (03). The parts come back as new values;
// the stored ones are untouched, so the editor can keep hidden titles.
func (g *Gate) Parts(work string, parts []TitledPart) []TitledPart {
	out := make([]TitledPart, len(parts))
	copy(out, parts)
	if g.Titles(work) {
		return out
	}
	for i := range out {
		out[i].Title = ""
		out[i].Label = ""
	}
	return out
}

// VolumeDetails says whether a volume's cover-adjacent details (notes,
// edition, dates) may be shown: only once it is reached. A volume past
// that shows only its number, a placeholder and its pages (03).
func (g *Gate) VolumeDetails(n int) bool { return g.Reached(n) }

// --- The story library ----------------------------------------------------

// openArcs are the arcs whose library stories always show (D18 L2, changed
// 27 Dec 2026).
const openArcs = 3

// ArcDone is the library's hiding rule (D18 L2): a library story, or a
// chapter by its own unlock arc, shows when its arc is done. Arcs 1 to 3
// always are. A later arc is once its last volume is finished, and that
// volume is known only when a later arc has one too: a new volume could still
// join the arc. No arc (0) never is. volumes are every main volume.
func ArcDone(volumes []Volume, position, arc int) bool {
	if arc < 1 {
		return false
	}
	if arc <= openArcs {
		return true
	}
	last, later := 0, false
	for _, v := range volumes {
		if v.Arc == arc {
			last = max(last, v.Number)
		}
		later = later || v.Arc > arc
	}
	return later && last > 0 && last <= position
}

// ArcDone is the same rule in this World.
func (g *Gate) ArcDone(arc int) bool { return ArcDone(g.w.Volumes, g.w.Position, arc) }

// --- Arc and story-period names ------------------------------------------

// ArcLabel is the plain label of an arc: "Arc 4".
func ArcLabel(n int) string { return "Arc " + strconv.Itoa(n) }

// ArcNameShown says whether an arc's name may be shown: once its first
// volume is reached (5a). Arcs not in the World never are.
func (g *Gate) ArcNameShown(n int) bool {
	a, ok := g.arcs[n]
	return ok && a.FirstVolume > 0 && g.Reached(a.FirstVolume)
}

// ArcName is an arc's name when it may be shown, else its plain label.
func (g *Gate) ArcName(n int) string {
	if a := g.arcs[n]; a.Name != "" && g.ArcNameShown(n) {
		return a.Name
	}
	return ArcLabel(n)
}

// PeriodName is a story period's name when it may be shown, else a plain
// label from its sort key ("Arc 4", "Arc 4.5"). Prequel and IF route are
// generic and always shown; an Arc or Interlude period shows with the arc
// its sort key falls in (Arc 4.5 with Arc 4) (5a).
func (g *Gate) PeriodName(p Period) string {
	switch p.Kind {
	case Prequel, IfRoute:
		return p.Name
	}
	arc := int(p.SortKey.Floor().IntPart())
	if p.Name != "" && g.ArcNameShown(arc) {
		return p.Name
	}
	return "Arc " + p.SortKey.String()
}
