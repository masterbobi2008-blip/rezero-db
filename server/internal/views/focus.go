package views

import (
	"strings"
	"unicode"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
)

// Fill from Focus (phase 37, pick 6C; 03, "Fill from Focus"): the focus note
// cut into pieces, with the names in it marked so the page can make them
// buttons.
//
// Only listed people (and their aliases), places and camps are looked for.
// A name not met is never looked at, so it comes back as plain text in the
// same pieces as any other word the server doesn't know.
//
// How a note is read: "|" stands as its own piece; a comma, semicolon or new
// line ends a stretch of words; inside a stretch the longest known name wins;
// the words between names stay together. Words in brackets are left as they
// are, except in "(+ …)", which adds names.

// focusName is what some words of a note stand for.
type focusName struct {
	kind     api.StoryFormPieceKind
	id, name string
}

type focusWord struct {
	text  string // as written
	match bool   // whether a name may be read here
}

// focusKey is a word as names are compared: capitals, the kind of apostrophe
// and the punctuation around it don't count.
func focusKey(word string) string {
	word = strings.NewReplacer("’", "'", "‘", "'", "ʼ", "'").Replace(word)
	word = strings.TrimFunc(word, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) })
	return strings.ToLower(word)
}

func focusKeys(name string) []string {
	var out []string
	for _, f := range strings.Fields(name) {
		if k := focusKey(f); k != "" {
			out = append(out, k)
		}
	}
	return out
}

// focusNames is every listed name a note may hold, and the longest one's
// length in words. A person or place keeps its name against a camp: a camp
// is meant by "… camp", or by its bare name when nothing else has it.
func (w *World) focusNames() (map[string]focusName, int) {
	out := map[string]focusName{}
	longest := 0
	add := func(written string, x focusName) {
		keys := focusKeys(written)
		key := strings.Join(keys, " ")
		if _, taken := out[key]; taken || key == "" {
			return
		}
		out[key] = x
		longest = max(longest, len(keys))
	}
	people := w.gate.ListedEntities(reveal.Character)
	for _, e := range people {
		add(e.Name, focusName{"person", e.ID, e.Name})
	}
	for _, e := range w.gate.ListedEntities(reveal.Location) {
		add(e.Name, focusName{"place", e.ID, e.Name})
	}
	for _, e := range people {
		for _, a := range w.gate.Aliases(e.ID) {
			add(a, focusName{"person", e.ID, e.Name})
		}
	}
	for _, e := range w.gate.ListedEntities(reveal.Camp) {
		camp := focusName{"camp", e.ID, e.Name}
		keys := focusKeys(e.Name)
		if len(keys) > 1 && keys[len(keys)-1] == "camp" {
			add(e.Name, camp)
			add(strings.Join(keys[:len(keys)-1], " "), camp)
			continue
		}
		add(e.Name+" camp", camp)
		add(e.Name, camp)
	}
	return out, longest
}

// lookupFocus finds the name some words stand for, with or without a
// possessive on the last one.
func lookupFocus(names map[string]focusName, words []focusWord) (focusName, bool) {
	keys := make([]string, len(words))
	for i, word := range words {
		if !word.match {
			return focusName{}, false
		}
		keys[i] = focusKey(word.text)
	}
	if x, ok := names[strings.Join(keys, " ")]; ok {
		return x, true
	}
	last := len(keys) - 1
	bare, possessive := strings.CutSuffix(keys[last], "'s")
	if !possessive {
		return focusName{}, false
	}
	keys[last] = bare
	x, ok := names[strings.Join(keys, " ")]
	return x, ok
}

// trimName drops the punctuation around a name's words, for its button.
func trimName(s string) string {
	return strings.TrimFunc(s, func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsNumber(r) && r != ')' && r != '('
	})
}

// FocusPieces cuts a focus note into words and names, in order.
func (w *World) FocusPieces(note string) []api.StoryFormPiece {
	names, longest := w.focusNames()
	out := []api.StoryFormPiece{}
	var run []focusWord
	var word strings.Builder
	var plain []string
	brackets, adding := 0, false

	flushPlain := func() {
		if len(plain) > 0 {
			out = append(out, api.StoryFormPiece{Text: strings.Join(plain, " ")})
			plain = nil
		}
	}
	endWord := func() {
		if word.Len() > 0 {
			run = append(run, focusWord{text: word.String(), match: brackets == 0 || adding})
			word.Reset()
		}
	}
	endRun := func() {
		endWord()
		for i := 0; i < len(run); {
			found := 0
			var x focusName
			for n := min(longest, len(run)-i); n > 0; n-- {
				if hit, ok := lookupFocus(names, run[i:i+n]); ok {
					found, x = n, hit
					break
				}
			}
			if found == 0 {
				plain = append(plain, run[i].text)
				i++
				continue
			}
			flushPlain()
			written := make([]string, found)
			for j := range written {
				written[j] = run[i+j].text
			}
			kind, id, name := x.kind, x.id, x.name
			out = append(out, api.StoryFormPiece{
				Text: trimName(strings.Join(written, " ")), Kind: &kind, Id: &id, Name: &name,
			})
			i += found
		}
		flushPlain()
		run = nil
	}

	runes := []rune(note)
	for i := 0; i < len(runes); i++ {
		switch r := runes[i]; {
		case r == '|':
			endRun()
			out = append(out, api.StoryFormPiece{Text: "|"})
		case r == ',' || r == ';' || r == '\n':
			endRun()
		case r == '(':
			endWord()
			brackets++
			rest := strings.TrimLeft(string(runes[i+1:]), " ")
			if brackets == 1 && strings.HasPrefix(rest, "+") {
				// "(+ …)": its names are read, its bracket and plus dropped.
				adding = true
				for runes[i] != '+' {
					i++
				}
				continue
			}
			word.WriteRune(r)
		case r == ')':
			if adding && brackets == 1 {
				endWord()
				adding, brackets = false, 0
				continue
			}
			word.WriteRune(r)
			endWord()
			brackets = max(brackets-1, 0)
		case unicode.IsSpace(r):
			// A bracket stays with the word after it.
			if word.String() != "(" {
				endWord()
			}
		default:
			word.WriteRune(r)
		}
	}
	endRun()
	return out
}
