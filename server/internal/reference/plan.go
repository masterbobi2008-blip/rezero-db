package reference

import (
	"regexp"
	"strconv"
	"strings"
)

// The kinds of names the master lists hold (core.entity.kind).
const (
	KindCharacter = "character"
	KindLocation  = "location"
)

// MasterRow is one row of a master list, read from a file (see source.go).
type MasterRow struct {
	Kind        string
	File        string // the file's role, for errors
	Line        int    // the row's number in its file, for errors
	Name        string
	Aliases     []string
	FirstVolume int // 0 when the row has none
}

// ResearchPart is one part (prologue, chapter…) of a researched chapter map.
type ResearchPart struct {
	Kind   string // prologue, chapter, interlude, epilogue, other
	Number *int   // chapters only
	Label  string // "other" parts only
	Title  string // may be empty
}

// ResearchMap is one researched chapter map.
type ResearchMap struct {
	File  string
	Line  int
	Key   string // the research key, unique ignoring case
	Name  string // may be empty
	Parts []ResearchPart
}

// HaveEntity is a row already in the database (deleted ones too: a name Bobi
// deleted is never brought back).
type HaveEntity struct {
	ID          string
	Kind        string
	Name        string
	FirstVolume int // 0 when none
	Aliases     []string
}

// HaveMap is a chapter map already in the database (deleted ones too).
type HaveMap struct {
	Key       string
	PartCount int // parts that are not deleted
}

// State is what the plan is made against.
type State struct {
	Entities []HaveEntity
	Maps     []HaveMap
	// VolumeWork is each main volume's work ID, by number.
	VolumeWork map[int]string
	// MappedWorks holds the works that already have a map that is not deleted
	// (one map per work: chapter_map_work_key).
	MappedWorks map[string]bool
	// Position is the last finished volume, and Listed the entity IDs reveal
	// lists now. Both only feed the report's counts; they decide nothing.
	Position int
	Listed   map[string]bool
}

// NewEntity is a name to add.
type NewEntity struct {
	Kind        string
	Name        string
	FirstVolume int // 0 = none
	Aliases     []string
}

// NewMap is a chapter map to add. WorkID is empty for a parked map.
type NewMap struct {
	Key    string
	Name   string
	WorkID string
	Parts  []ResearchPart
}

// KindCounts is what happened to one kind of name.
type KindCounts struct {
	Before             int // rows of this kind in the database before
	Read               int // rows in the master list
	Present            int // already there (by name or alias)
	Repeats            int // the list names it again; the first row wins
	Added              int
	AddedWithVolume    int
	AddedWithoutVolume int
	AliasesAdded       int
	AliasesDropped     int // empty, repeated, or already another name's
	// Differences on a row that was already there. Counted, never changed.
	FirstVolumeMissing int // the database has none, the list has one
	FirstVolumeDiffers int // both have one, and they differ
	AliasesMissing     int // aliases in the list the database row lacks
	// LaterButListed counts rows the list puts after the reading position (or
	// gives no volume) that reveal lists anyway: names met through a side
	// story, which phase 1's guard list took for hidden.
	LaterButListed int
	// ResearchRead and ResearchOnly count the research file's names: how many
	// it holds, and how many are in neither the database nor the master list.
	// They are guarded, never loaded (Bobi's pick 3A).
	ResearchRead int
	ResearchOnly int
}

// Counts is every number the plan knows. Counts only: it goes into the
// report and into ops.job_run.
type Counts struct {
	Characters KindCounts
	Locations  KindCounts
	MapsBefore int
	MapsRead   int
	MapsPresent,
	MapsAttached,
	MapsParked,
	PartsAdded,
	MapsDiffer int
}

// Plan is what the loader will write.
type Plan struct {
	Entities []NewEntity
	Maps     []NewMap
	Counts   Counts
}

// Added is how many rows the plan inserts into the database in all
// (entities, aliases, maps and parts).
func (p Plan) Added() int {
	n := len(p.Entities) + len(p.Maps)
	for _, e := range p.Entities {
		n += len(e.Aliases)
	}
	for _, m := range p.Maps {
		n += len(m.Parts)
	}
	return n
}

var partKinds = map[string]bool{"prologue": true, "chapter": true, "interlude": true, "epilogue": true, "other": true}

var volumeKey = regexp.MustCompile(`^volume-(\d+)$`)

// norm is how two names are compared: ignoring case and runs of spaces.
func norm(s string) string { return strings.ToLower(strings.Join(strings.Fields(s), " ")) }

// kindIndex finds the rows of one kind by every name they go by. A name
// beats an alias (as reveal does).
type kindIndex struct {
	byName  map[string]int // normalised name → index into have
	byAlias map[string]int
	have    []HaveEntity
	// claimed holds every name and alias in use, existing or planned.
	claimed map[string]bool
	// planned holds the names (not aliases) of rows the plan adds.
	planned map[string]bool
}

func newKindIndex(all []HaveEntity, kind string) *kindIndex {
	ix := &kindIndex{
		byName: map[string]int{}, byAlias: map[string]int{},
		claimed: map[string]bool{}, planned: map[string]bool{},
	}
	for _, e := range all {
		if e.Kind != kind {
			continue
		}
		i := len(ix.have)
		ix.have = append(ix.have, e)
		if _, taken := ix.byName[norm(e.Name)]; !taken {
			ix.byName[norm(e.Name)] = i
		}
		ix.claimed[norm(e.Name)] = true
		for _, a := range e.Aliases {
			if _, taken := ix.byAlias[norm(a)]; !taken {
				ix.byAlias[norm(a)] = i
			}
			ix.claimed[norm(a)] = true
		}
	}
	return ix
}

func (ix *kindIndex) find(n string) (HaveEntity, bool) {
	if i, ok := ix.byName[n]; ok {
		return ix.have[i], true
	}
	if i, ok := ix.byAlias[n]; ok {
		return ix.have[i], true
	}
	return HaveEntity{}, false
}

// Compute works out what to add. It is pure: the same files and state always
// give the same plan, and nothing is read from or written to anywhere.
//
// A name is missing when no row of its kind, deleted ones included, has it
// as a name or an alias (case and runs of spaces ignored). A missing name is
// added with visibility auto, its first volume from the list, "from master
// list" set and its aliases in order, minus any alias that is empty, a
// repeat or already another name's. A name that is there is never changed:
// where the list and the database differ, the difference is only counted
// (DB4, Bobi's pick 3A, 17 Dec 2026).
//
// A chapter map is missing when no map, deleted ones included, has its
// research key. It is attached to a main volume's work when its key is
// "volume-N" and that volume has no map yet; otherwise it is parked (no
// work), and reveal shows no titles for a parked map (phase 5).
func Compute(have State, master, research []MasterRow, maps []ResearchMap) (Plan, error) {
	var p Plan
	idx := map[string]*kindIndex{
		KindCharacter: newKindIndex(have.Entities, KindCharacter),
		KindLocation:  newKindIndex(have.Entities, KindLocation),
	}
	counts := map[string]*KindCounts{KindCharacter: &p.Counts.Characters, KindLocation: &p.Counts.Locations}
	for k, ix := range idx {
		counts[k].Before = len(ix.have)
	}

	for _, r := range master {
		ix, ok := idx[r.Kind]
		if !ok {
			return Plan{}, fail("master.bad_kind", r.File, r.Line, "")
		}
		c := counts[r.Kind]
		c.Read++
		name := norm(r.Name)
		if name == "" {
			return Plan{}, fail("master.empty_name", r.File, r.Line, "name")
		}
		if r.FirstVolume < 0 || r.FirstVolume > 46 {
			return Plan{}, fail("master.bad_volume", r.File, r.Line, "first_volume")
		}

		if e, found := ix.find(name); found {
			c.Present++
			switch {
			case e.FirstVolume == 0 && r.FirstVolume > 0:
				c.FirstVolumeMissing++
			case e.FirstVolume > 0 && r.FirstVolume > 0 && e.FirstVolume != r.FirstVolume:
				c.FirstVolumeDiffers++
			}
			if aliasesMissing(e, r) {
				c.AliasesMissing++
			}
			if (r.FirstVolume == 0 || r.FirstVolume > have.Position) && have.Listed[e.ID] {
				c.LaterButListed++
			}
			continue
		}
		if ix.planned[name] || ix.claimed[name] { // an earlier row of this list used it
			c.Repeats++
			continue
		}

		ix.planned[name] = true
		ix.claimed[name] = true
		add := NewEntity{Kind: r.Kind, Name: r.Name, FirstVolume: r.FirstVolume}
		for _, a := range r.Aliases {
			n := norm(a)
			if n == "" || ix.claimed[n] {
				c.AliasesDropped++
				continue
			}
			ix.claimed[n] = true
			add.Aliases = append(add.Aliases, a)
			c.AliasesAdded++
		}
		p.Entities = append(p.Entities, add)
		c.Added++
		if r.FirstVolume > 0 {
			c.AddedWithVolume++
		} else {
			c.AddedWithoutVolume++
		}
	}

	for _, r := range research {
		ix, ok := idx[r.Kind]
		if !ok {
			return Plan{}, fail("research.bad_kind", r.File, r.Line, "")
		}
		c := counts[r.Kind]
		c.ResearchRead++
		name := norm(r.Name)
		if name == "" {
			return Plan{}, fail("research.empty_name", r.File, r.Line, "name")
		}
		if _, found := ix.find(name); !found && !ix.claimed[name] {
			c.ResearchOnly++
		}
	}

	if err := planMaps(&p, have, maps); err != nil {
		return Plan{}, err
	}
	return p, nil
}

// aliasesMissing says whether the list gives an alias the database row lacks.
func aliasesMissing(e HaveEntity, r MasterRow) bool {
	own := map[string]bool{norm(e.Name): true}
	for _, a := range e.Aliases {
		own[norm(a)] = true
	}
	for _, a := range r.Aliases {
		if n := norm(a); n != "" && !own[n] {
			return true
		}
	}
	return false
}

func planMaps(p *Plan, have State, maps []ResearchMap) error {
	haveByKey := map[string]HaveMap{}
	for _, m := range have.Maps {
		haveByKey[norm(m.Key)] = m
	}
	p.Counts.MapsBefore = len(have.Maps)
	mapped := map[string]bool{}
	for w, v := range have.MappedWorks {
		mapped[w] = v
	}
	seen := map[string]bool{}

	for _, m := range maps {
		p.Counts.MapsRead++
		key := norm(m.Key)
		if key == "" {
			return fail("research.empty_key", m.File, m.Line, "key")
		}
		if seen[key] {
			return fail("research.repeat_key", m.File, m.Line, "key")
		}
		seen[key] = true
		for i, part := range m.Parts {
			if !partKinds[part.Kind] {
				return fail("research.bad_part_kind", m.File, m.Line, "parts."+strconv.Itoa(i)+".kind")
			}
			if part.Number != nil && (part.Kind != "chapter" || *part.Number < 0) {
				return fail("research.bad_number", m.File, m.Line, "parts."+strconv.Itoa(i)+".number")
			}
			if part.Label != "" && part.Kind != "other" {
				return fail("research.bad_label", m.File, m.Line, "parts."+strconv.Itoa(i)+".label")
			}
		}

		if h, ok := haveByKey[key]; ok {
			p.Counts.MapsPresent++
			if h.PartCount != len(m.Parts) {
				p.Counts.MapsDiffer++
			}
			continue
		}
		add := NewMap{Key: m.Key, Name: m.Name, Parts: m.Parts}
		if sub := volumeKey.FindStringSubmatch(key); sub != nil {
			n, _ := strconv.Atoi(sub[1])
			if w := have.VolumeWork[n]; w != "" && !mapped[w] {
				add.WorkID = w
				mapped[w] = true
			}
		}
		if add.WorkID == "" {
			p.Counts.MapsParked++
		} else {
			p.Counts.MapsAttached++
		}
		p.Counts.PartsAdded += len(m.Parts)
		p.Maps = append(p.Maps, add)
	}
	return nil
}
