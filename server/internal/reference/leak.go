package reference

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// LeakHit says that an answer held hidden text: the route it came from, the
// field it sat in (a name from the answer's fixed shape, never data), the kind
// of name ("entity", "alias", "title"…) and the phrase's size, never the text.
// Excuse is empty for a real hit. "shown name" means the text was only part of
// a longer name Bobi is shown, and "own text" that it sat in a note he wrote
// himself: neither tells him anything new, so neither fails the check. "series
// name and number" is a prepared book called only that (preparedEXBook).
type LeakHit struct {
	Route   string
	Field   string
	Class   string
	Words   int
	Letters int
	Excuse  string
}

// LeakReport is leakcheck's result, counts only.
type LeakReport struct {
	Position int
	Answers  int
	Phrases  int // hidden phrases searched for
	Dropped  int // left out: also shown, or shorter than 3 letters (as the guard does)
	Hits     []LeakHit
}

// Failures is how many hits have no excuse: those fail the check.
func (r LeakReport) Failures() int {
	n := 0
	for _, h := range r.Hits {
		if h.Excuse == "" {
			n++
		}
	}
	return n
}

// Lines is the report as text: counts, routes, fields, kinds and sizes, never a name.
func (r LeakReport) Lines() []string {
	out := []string{
		fmt.Sprintf("Leak check at reading position Volume %d finished.", r.Position),
		fmt.Sprintf("Searched %d answers for %d hidden phrases (%d left out as also shown or shorter than 3 letters).", r.Answers, r.Phrases, r.Dropped),
	}
	type group struct {
		route, field, class string
		excuse              string
	}
	counts := map[group]int{}
	shapes := map[group]map[string]int{}
	for _, h := range r.Hits {
		g := group{h.Route, h.Field, h.Class, h.Excuse}
		counts[g]++
		if shapes[g] == nil {
			shapes[g] = map[string]int{}
		}
		shapes[g][fmt.Sprintf("%dw/%dl", h.Words, h.Letters)]++
	}
	keys := make([]group, 0, len(counts))
	for g := range counts {
		keys = append(keys, g)
	}
	sort.Slice(keys, func(i, j int) bool {
		a, b := keys[i], keys[j]
		switch {
		case a.excuse != b.excuse:
			return a.excuse > b.excuse
		case a.route != b.route:
			return a.route < b.route
		case a.field != b.field:
			return a.field < b.field
		}
		return a.class < b.class
	})
	for _, g := range keys {
		sh := make([]string, 0, len(shapes[g]))
		for k, n := range shapes[g] {
			sh = append(sh, fmt.Sprintf("%s x%d", k, n))
		}
		sort.Strings(sh)
		what := "FOUND"
		if g.excuse != "" {
			what = "excused (" + g.excuse + ")"
		}
		out = append(out, fmt.Sprintf("%s in %s, field %s: %d hidden %s phrase(s) (words/letters: %s).", what, g.route, g.field, counts[g], g.class, strings.Join(sh, ", ")))
	}
	excused := len(r.Hits) - r.Failures()
	if r.Failures() == 0 {
		out = append(out, fmt.Sprintf("PASS: 0 hidden phrases found on their own (%d excused: inside a shown name, in his own notes, or only the series name and a number).", excused))
	} else {
		out = append(out, fmt.Sprintf("FAIL: %d hits on their own (and %d excused, which don't count). A hit can be an ordinary word that is also a name: look at the route and field, not the word.", r.Failures(), excused))
	}
	return out
}

// shortestText is the fewest letters a hidden note or Drive ID is searched
// with.
const shortestText = 12

// Search looks for every hidden phrase in the text of every answer's values
// (keys are left out, so a field called "status" can't match a name). A
// phrase also shown, or shorter than 3 letters, is left out, as the guard
// does: that is the only way a name Bobi has met can be told from one he
// hasn't. A value where the phrase appears only inside a longer shown name is
// excused, and so is a value in a note he wrote himself.
func Search(sets views.NameSets, answers []views.ViewAnswer, position int) (LeakReport, error) {
	rep := LeakReport{Position: position, Answers: len(answers)}
	shown := map[string]bool{}
	var shownList []string
	for _, g := range sets.Shown {
		p := Phrase(g.Text)
		if p != "" && !shown[p] {
			shown[p] = true
			if letters(p) >= 3 {
				shownList = append(shownList, p)
			}
		}
	}
	// Longest first, so a long shown name is masked before a shorter one inside it.
	sort.Slice(shownList, func(i, j int) bool { return len(shownList[i]) > len(shownList[j]) })
	type hidden struct{ phrase, class string }
	var phrases []hidden
	seen := map[string]bool{}
	for _, g := range sets.Hidden {
		p := Phrase(g.Text)
		switch {
		case p == "" || seen[p+"|"+g.Class]:
			continue
		case shown[p] || letters(p) < 3:
			if !seen[p+"|dropped"] {
				seen[p+"|dropped"] = true
				rep.Dropped++
			}
			continue
		}
		seen[p+"|"+g.Class] = true
		phrases = append(phrases, hidden{p, g.Class})
	}
	// The library's hidden notes, credits and Drive IDs (phase 39.2): whole
	// texts, so a short one ("T/N: a coin") is no evidence of anything.
	for _, g := range sets.Texts {
		p := Phrase(g.Text)
		if shown[p] || seen[p+"|"+g.Class] {
			continue
		}
		seen[p+"|"+g.Class] = true
		if letters(p) < shortestText {
			rep.Dropped++
			continue
		}
		phrases = append(phrases, hidden{p, g.Class})
	}
	rep.Phrases = len(phrases)
	var notes []string
	for _, n := range sets.OwnNotes {
		if p := Phrase(n); p != "" {
			notes = append(notes, p)
		}
	}
	// Longest first, so a note inside a longer one doesn't break it up.
	sort.Slice(notes, func(i, j int) bool { return len(notes[i]) > len(notes[j]) })
	for _, a := range answers {
		values, err := valuesOf(a.JSON)
		if err != nil {
			return rep, fail("leak.bad_answer", "", 0, "")
		}
		for _, v := range values {
			padded := " " + v.text + " "
			var masked, rest string
			for _, h := range phrases {
				needle := " " + h.phrase + " "
				if !strings.Contains(padded, needle) {
					continue
				}
				if masked == "" {
					masked = mask(padded, shownList)
				}
				why := excuse(v.field, masked, needle)
				if why == "" && preparedEXBook(a.Route, v, h.class, h.phrase) {
					why = "series name and number"
				}
				if why == "" && searchLine(a.Route, v.field) {
					if rest == "" {
						rest = mask(mask(padded, notes), shownList)
					}
					// Gone without his notes: it was only in his own words.
					if !strings.Contains(rest, needle) {
						why = "own text"
					}
				}
				rep.Hits = append(rep.Hits, LeakHit{
					Route: a.Route, Field: v.field, Class: h.class,
					Words: len(strings.Fields(h.phrase)), Letters: letters(h.phrase),
					Excuse: why,
				})
			}
		}
	}
	return rep, nil
}

// searchLine says whether a field is a story's search line (views.storySearch):
// his focus note and the names he may see, in one text. Only the note is his own
// words, so only what stands in it is excused. The side content's is searchText,
// the one behind a volume's "add a story" is called search.
func searchLine(route, field string) bool {
	return strings.HasSuffix(field, ".searchText") ||
		route == "GET /views/volumes/{number}" && field == "addable[].search"
}

// bareEX is a name that is only the series' own, "EX Volume" and a number.
var bareEX = regexp.MustCompile(`^re zero ex volume [0-9]{1,2}$`)

// preparedEXBook excuses the name of a prepared book in the chapter editor when
// the whole name is the series' own, "EX Volume" and a number, which tells
// nothing (Bobi, 2 Jan 2027). Such a book is in his list without a story, so
// nothing else counts its name as shown. The field has to hold exactly that
// name, and the phrase has to be all of it: one word more, and it is found.
func preparedEXBook(route string, v answerValue, class, phrase string) bool {
	if route != "GET /views/stories/{id}/chapters" || class != "map" && class != "research" || !bareEX.MatchString(phrase) {
		return false
	}
	switch v.field {
	case "story.books[].name":
		return v.text == phrase
	case "story.books[].said":
		return v.text == "parts from "+phrase
	}
	return false
}

// mask replaces each of the texts, as whole words, so what is inside it
// doesn't count.
func mask(padded string, texts []string) string {
	for _, s := range texts {
		padded = strings.ReplaceAll(padded, " "+s+" ", " # ")
	}
	return padded
}

// ownText are the answer fields that hold what Bobi typed himself; the app
// shows him his own words back, and they are no row reveal could hide. The
// stories' search line is not one of these fields: it holds names too, so only
// the notes inside it are excused (searchLine).
var ownText = map[string]bool{"focusNote": true, "ratingNote": true, "notes": true, "noteUnscored": true, "noteRated": true}

// excuse says why a hit tells Bobi nothing new, or "" if it does.
func excuse(field, masked, needle string) string {
	last := field
	if i := strings.LastIndex(field, "."); i >= 0 {
		last = field[i+1:]
	}
	switch {
	case ownText[last], last == "text" && strings.Contains(field, "focus"):
		return "own text"
	case !strings.Contains(masked, needle):
		return "shown name"
	}
	return ""
}

type answerValue struct{ field, text string }

// fieldName keeps a key only if it looks like a fixed field name of the
// answer's shape (letters, digits, underscore); anything else could be data.
func fieldName(k string) string {
	if k == "" || (k[0] < 'A' || k[0] > 'Z') && (k[0] < 'a' || k[0] > 'z') {
		return "?"
	}
	for _, c := range k {
		if (c < 'A' || c > 'Z') && (c < 'a' || c > 'z') && (c < '0' || c > '9') && c != '_' {
			return "?"
		}
	}
	return k
}

// valuesOf is every string value in a JSON answer with its field path
// ("sections[].rows[].note"), in a stable order.
func valuesOf(b []byte) ([]answerValue, error) {
	var v any
	if err := json.Unmarshal(b, &v); err != nil {
		return nil, err
	}
	var out []answerValue
	var walk func(any, string)
	walk = func(x any, path string) {
		switch t := x.(type) {
		case string:
			out = append(out, answerValue{path, Phrase(t)})
		case []any:
			for _, e := range t {
				walk(e, path+"[]")
			}
		case map[string]any:
			keys := make([]string, 0, len(t))
			for k := range t {
				keys = append(keys, k)
			}
			sort.Strings(keys)
			for _, k := range keys {
				p := fieldName(k)
				if path != "" {
					p = path + "." + p
				}
				walk(t[k], p)
			}
		}
	}
	walk(v, "")
	return out, nil
}

// LeakCheck builds every view the API sends from the real data, as signed in,
// in memory, and searches each for the hidden phrases (phase 23). It reads
// only; it never sends anything anywhere.
func LeakCheck(ctx context.Context, db database.DB, now time.Time, research []string) (LeakReport, error) {
	tx, err := db.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return LeakReport{}, Guarded(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	names, w, err := namesAndWorld(ctx, store.New(tx), now, research)
	if err != nil {
		return LeakReport{}, err
	}
	answers, err := w.EveryView()
	if err != nil {
		return LeakReport{}, fail("leak.build_failed", "", 0, "")
	}
	return Search(names.Sets, answers, names.Position)
}
