package reference

import (
	"context"
	"encoding/json"
	"sort"
	"strings"
	"time"
	"unicode"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// NamesFileVersion is the names file's format; the guard's `build --names`
// refuses another.
const NamesFileVersion = 1

// NamesFile is what `guard-names` writes for the spoiler guard (phase 23,
// D6 DB4): every name, alias, chapter title, map name and arc or period name
// reveal hides at the reading position, and every one it shows. It holds
// real names: it lives in data/sealed/reference/ (never committed, never
// opened by Claude) and only the guard's build reads it.
type NamesFile struct {
	Version  int      `json:"version"`
	Position int      `json:"position"`
	Hidden   []string `json:"hidden"`
	Shown    []string `json:"shown"`
}

// Names is the reveal sets plus the position they were made at.
type Names struct {
	Position int
	Sets     views.NameSets
}

// ReadNames loads the database in one read-only snapshot and sorts every name
// by what reveal says at the reading position. research is the chapter-map
// file's texts (MapsRead.GuardTexts): all hidden unless the database shows them.
func ReadNames(ctx context.Context, db database.DB, now time.Time, research []string) (Names, error) {
	tx, err := db.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return Names{}, Guarded(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	n, _, err := namesAndWorld(ctx, store.New(tx), now, research)
	return n, err
}

// namesAndWorld is ReadNames' work on a snapshot the caller holds, so
// leakcheck can search the very same World's views.
func namesAndWorld(ctx context.Context, q *store.Queries, now time.Time, research []string) (Names, *views.World, error) {
	w, err := world(ctx, q, now)
	if err != nil {
		return Names{}, nil, err
	}
	mapRows, err := q.RefListMapNames(ctx)
	if err != nil {
		return Names{}, nil, Guarded(err)
	}
	partRows, err := q.RefListPartTitles(ctx)
	if err != nil {
		return Names{}, nil, Guarded(err)
	}
	var maps []views.GuardMap
	for _, m := range mapRows {
		g := views.GuardMap{ID: m.ID}
		if m.WorkID != nil {
			g.Work = *m.WorkID
		}
		if m.ResearchName != nil {
			g.Name = *m.ResearchName
		}
		maps = append(maps, g)
	}
	var parts []views.GuardPart
	for _, p := range partRows {
		g := views.GuardPart{Map: p.ChapterMapID}
		if p.Title != nil {
			g.Title = *p.Title
		}
		if p.Label != nil {
			g.Label = *p.Label
		}
		parts = append(parts, g)
	}
	sets := w.GuardNames(maps, parts)
	// The research file's own texts (left-out parts' titles too) are hidden
	// unless the database shows the same text: the guard's build drops any
	// phrase that is also shown.
	for _, t := range research {
		sets.Hidden = append(sets.Hidden, views.GuardName{Text: t, Class: "research"})
	}
	return Names{Position: w.Position(), Sets: sets}, w, nil
}

// File makes the names file's content: each text once, sorted, trimmed.
func (n Names) File() NamesFile {
	f := NamesFile{Version: NamesFileVersion, Position: n.Position, Hidden: []string{}, Shown: []string{}}
	f.Hidden = uniqueTexts(n.Sets.Hidden)
	f.Shown = uniqueTexts(n.Sets.Shown)
	return f
}

// JSON is the file's bytes.
func (f NamesFile) JSON() ([]byte, error) { return json.MarshalIndent(f, "", " ") }

func uniqueTexts(in []views.GuardName) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, g := range in {
		t := strings.TrimSpace(g.Text)
		if t != "" && !seen[t] {
			seen[t] = true
			out = append(out, t)
		}
	}
	sort.Strings(out)
	return out
}

// Phrase is how a name is compared with an answer's text: lower case, every
// run of anything but letters and digits one space. (The guard's own rule
// also joins "First-Last", "first_last" and "FirstLast"; leakcheck searches
// plain answers, where names appear as they were stored.)
func Phrase(s string) string {
	var b strings.Builder
	space := true
	for _, r := range strings.ToLower(s) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			space = false
		} else if !space {
			b.WriteByte(' ')
			space = true
		}
	}
	return strings.TrimSpace(b.String())
}

func letters(s string) int {
	n := 0
	for _, r := range s {
		if unicode.IsLetter(r) {
			n++
		}
	}
	return n
}
