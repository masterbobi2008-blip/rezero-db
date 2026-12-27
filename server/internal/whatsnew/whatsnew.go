// Package whatsnew turns each finished phase's notes (docs/phase-notes/*.md)
// into the answer of GET /api/v1/whats-new (REL-2, HELP-2, phase 13).
//
// The notes are written for Bobi and for Claude in plain Markdown. This
// package reads only the small part of Markdown they use (bullets,
// numbered lines, nesting, **bold**, *italic* and `code`) into plain
// structure, so the web app shows it without a Markdown module and without
// putting any text into the page as HTML. A line it can't read is an error
// at generation time, never a surprise on the page.
//
// `go run ./server/cmd/whatsnew` writes notes.gen.json from the notes; the
// program embeds that file. A test fails when the file is older than the
// notes, so a phase can't be merged without its entry.
package whatsnew

import (
	_ "embed" // notes.gen.json
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

//go:embed notes.gen.json
var generated []byte

// JSON is the generated answer, ready to be read into the contract's types.
func JSON() []byte { return generated }

// Span is a piece of a line with one look: plain, bold, italic or code.
type Span struct {
	Text  string `json:"text"`
	Style string `json:"style"`
}

// Item is one list line. A line inside another has a larger Level; Number
// is its number in a numbered list, 0 for a bullet.
type Item struct {
	Level  int    `json:"level"`
	Number int    `json:"number"`
	Spans  []Span `json:"spans"`
}

// Section is one shown part of a phase's notes.
type Section struct {
	Title string `json:"title"`
	Items []Item `json:"items"`
}

// Phase is one finished phase.
type Phase struct {
	Number   string    `json:"number"`
	Title    string    `json:"title"`
	Finished string    `json:"finished"`
	Version  string    `json:"version"`
	Sections []Section `json:"sections"`
}

// maxLevel is the deepest nesting the contract allows.
const maxLevel = 5

var (
	headingRE = regexp.MustCompile(`^# Phase ([0-9]+(?:\.[0-9]+)?): (.+)$`)
	metaRE    = regexp.MustCompile(`^(?:Finished|Built): ([0-9]{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ([0-9]{4})\. Version ([0-9]+(?:\.[0-9]+)*)\.`)
	bulletRE  = regexp.MustCompile(`^( *)[-*] (.+)$`)
	numberRE  = regexp.MustCompile(`^( *)([0-9]+)\. (.+)$`)
	fileRE    = regexp.MustCompile(`^([0-9]+(?:\.[0-9]+)?)\.md$`)
	months    = []string{"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"}
)

// shown says whether a "## " heading's section goes on the page. "What to
// check" and "Left over" are instructions that go stale once they're done.
func shown(title string) bool {
	return title == "What it built" || strings.HasPrefix(title, "Changed during phase ")
}

// Parse reads one notes file. name is its file name ("1.1.md"); the number
// in it must be the number in the first line.
func Parse(name, markdown string) (Phase, error) {
	m := fileRE.FindStringSubmatch(name)
	if m == nil {
		return Phase{}, fmt.Errorf("%s: the file name must be the phase's number, like 12.md or 1.1.md", name)
	}
	fail := func(line int, format string, args ...any) (Phase, error) {
		return Phase{}, fmt.Errorf("%s line %d: %s", name, line, fmt.Sprintf(format, args...))
	}

	p := Phase{Number: m[1]}
	lines := strings.Split(strings.ReplaceAll(markdown, "\r\n", "\n"), "\n")
	var (
		inShown bool
		current *rawSection
		stack   []int // the indent of each open list level
		last    *rawItem
		raws    []rawSection
	)
	for i, line := range lines {
		n := i + 1
		switch {
		case i == 0:
			h := headingRE.FindStringSubmatch(line)
			if h == nil {
				return fail(n, "the first line must be \"# Phase N: title\"")
			}
			if h[1] != p.Number {
				return fail(n, "says phase %s, but the file is %s", h[1], name)
			}
			p.Title = capitalise(strings.TrimSpace(h[2]))
			continue
		case strings.HasPrefix(line, "## "):
			title := strings.TrimSpace(strings.TrimPrefix(line, "## "))
			inShown = shown(title)
			stack, last = nil, nil
			if inShown {
				raws = append(raws, rawSection{title: title})
				current = &raws[len(raws)-1]
			}
			continue
		case !inShown && p.Finished == "":
			if mm := metaRE.FindStringSubmatch(line); mm != nil {
				day, _ := strconv.Atoi(mm[1])
				p.Finished = fmt.Sprintf("%s-%02d-%02d", mm[3], slices.Index(months, mm[2])+1, day)
				p.Version = mm[4]
			}
			continue
		case !inShown:
			continue
		case strings.TrimSpace(line) == "":
			continue
		}

		trimmed := strings.TrimSpace(line)
		switch {
		case strings.HasPrefix(trimmed, "```"), strings.HasPrefix(trimmed, ">"), strings.HasPrefix(trimmed, "|"), strings.HasPrefix(trimmed, "#"):
			return fail(n, "code blocks, quotes, tables and sub-headings aren't shown; move it out of this section or make it a bullet")
		}
		var indent int
		var text string
		var number int
		if b := bulletRE.FindStringSubmatch(line); b != nil {
			indent, text = len(b[1]), b[2]
		} else if d := numberRE.FindStringSubmatch(line); d != nil {
			indent, number, text = len(d[1]), atoi(d[2]), d[3]
		} else {
			// A line inside the item above, wrapped onto the next line.
			if last == nil || !strings.HasPrefix(line, " ") {
				return fail(n, "every line here must be a bullet or a numbered line (or continue the one above, indented)")
			}
			last.text += " " + trimmed
			continue
		}
		for len(stack) > 0 && stack[len(stack)-1] > indent {
			stack = stack[:len(stack)-1]
		}
		if len(stack) == 0 || stack[len(stack)-1] < indent {
			stack = append(stack, indent)
		}
		if len(stack)-1 > maxLevel {
			return fail(n, "lists nest more than %d levels deep", maxLevel)
		}
		current.items = append(current.items, rawItem{level: len(stack) - 1, number: number, text: text})
		last = &current.items[len(current.items)-1]
	}

	if p.Title == "" || p.Finished == "" {
		return Phase{}, fmt.Errorf("%s: needs \"# Phase N: title\" and a line like \"Finished: 9 Dec 2026. Version 0.2.\" (or \"Built:\") before its first \"## \" heading", name)
	}
	for _, r := range raws {
		s := Section{Title: r.title}
		for _, it := range r.items {
			s.Items = append(s.Items, Item{Level: it.level, Number: it.number, Spans: inline(it.text, false)})
		}
		if len(s.Items) == 0 {
			return Phase{}, fmt.Errorf("%s: the section %q has no lines", name, r.title)
		}
		p.Sections = append(p.Sections, s)
	}
	if len(p.Sections) == 0 || p.Sections[0].Title != "What it built" {
		return Phase{}, fmt.Errorf("%s: needs a \"## What it built\" section first", name)
	}
	return p, nil
}

// capitalise starts a title with a capital ("rules engine 1" becomes
// "Rules engine 1"); the notes' headings were written as lower-case phrases.
func capitalise(s string) string {
	r, size := utf8.DecodeRuneInString(s)
	return string(unicode.ToUpper(r)) + s[size:]
}

type rawItem struct {
	level, number int
	text          string
}

type rawSection struct {
	title string
	items []rawItem
}

func atoi(s string) int {
	n, _ := strconv.Atoi(s)
	return n
}

// inline cuts a line into spans. Unmatched marks stay as plain text.
func inline(s string, bold bool) []Span {
	var out []Span
	var plain strings.Builder
	plainStyle := "plain"
	if bold {
		plainStyle = "bold"
	}
	flush := func() {
		if plain.Len() > 0 {
			out = append(out, Span{Text: plain.String(), Style: plainStyle})
			plain.Reset()
		}
	}
	for i := 0; i < len(s); {
		switch {
		case s[i] == '`':
			if j := strings.IndexByte(s[i+1:], '`'); j > 0 {
				flush()
				out = append(out, Span{Text: s[i+1 : i+1+j], Style: "code"})
				i += j + 2
				continue
			}
		case strings.HasPrefix(s[i:], "**"):
			if j := strings.Index(s[i+2:], "**"); j > 0 {
				flush()
				out = append(out, inline(s[i+2:i+2+j], true)...)
				i += j + 4
				continue
			}
		case s[i] == '*' && i+1 < len(s) && s[i+1] != ' ' && s[i+1] != '*':
			if j := strings.IndexByte(s[i+1:], '*'); j > 0 && s[i+j] != ' ' && (i+j+2 >= len(s) || s[i+j+2] != '*') {
				flush()
				style := "italic"
				if bold {
					style = "bold"
				}
				out = append(out, Span{Text: s[i+1 : i+1+j], Style: style})
				i += j + 2
				continue
			}
		}
		plain.WriteByte(s[i])
		i++
	}
	flush()
	return merge(out)
}

// merge joins neighbours with the same look.
func merge(spans []Span) []Span {
	var out []Span
	for _, sp := range spans {
		if n := len(out); n > 0 && out[n-1].Style == sp.Style {
			out[n-1].Text += sp.Text
			continue
		}
		out = append(out, sp)
	}
	return out
}

// Generate reads every notes file in dir and returns the file the program
// embeds: newest phase first, one phase to a line so a new phase is a small
// change in git.
func Generate(dir string) ([]byte, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var phases []Phase
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") {
			continue
		}
		if strings.HasPrefix(e.Name(), "run-") {
			continue // the log of a run of several phases; each has its own notes
		}
		b, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			return nil, err
		}
		p, err := Parse(e.Name(), string(b))
		if err != nil {
			return nil, err
		}
		phases = append(phases, p)
	}
	if len(phases) == 0 {
		return nil, fmt.Errorf("no notes in %s", dir)
	}
	slices.SortFunc(phases, func(a, b Phase) int { return compareNumbers(b.Number, a.Number) })
	return encode(phases)
}

// compareNumbers orders phase numbers by their parts: 1.1 after 1, 10 after 9.
func compareNumbers(a, b string) int {
	pa, pb := strings.Split(a, "."), strings.Split(b, ".")
	for i := 0; i < len(pa) && i < len(pb); i++ {
		if c := atoi(pa[i]) - atoi(pb[i]); c != 0 {
			return c
		}
	}
	return len(pa) - len(pb)
}
