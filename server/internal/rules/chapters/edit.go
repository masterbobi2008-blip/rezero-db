package chapters

import (
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// The chapter map editor (phase 47): what each row says while the start pages
// are typed. The rules are Build's (03, "Chapter maps"); only the words are the
// editor's own, one sentence per row (docs/design/chapter-editor-picks.md).
// CanSave and Build always agree on whether a map may be saved.

// Typed is a part as it is on the page. Filled says whether a start page is
// typed at all: a typed 0 is a page that can't be, not an empty field.
type Typed struct {
	Part
	Filled bool
}

// Row is what the editor shows for a part.
type Row struct {
	Name string
	// Size is its pages; 0 until its length is known, and for a row with a
	// problem and the row before it.
	Size int
	// Bar is its length as a share of the longest one, 0 to 1.
	Bar decimal.Decimal
	// Problem is the sentence under the row; empty when there is none.
	Problem string
}

// Check works out every row.
func Check(book journey.Work, parts []Typed) []Row {
	plain := make([]Part, len(parts))
	for i, p := range parts {
		plain[i] = p.Part
	}
	m := Build(book, plain)
	rows := make([]Row, len(parts))
	prev := -1 // the last part before this one with a page
	for i, p := range parts {
		rows[i].Name = m.Parts[i].Name
		if !p.Filled {
			continue
		}
		rows[i].Problem = sentence(book, parts, m.Parts, i, prev)
		prev = i
	}
	longest := 0
	for i := range rows {
		if rows[i].Problem != "" || (i+1 < len(rows) && rows[i+1].Problem != "") {
			continue
		}
		rows[i].Size = m.Parts[i].Size()
		longest = max(longest, rows[i].Size)
	}
	for i, r := range rows {
		if r.Size > 0 {
			rows[i].Bar = rounding.Round(rounding.Div(decimal.NewFromInt(int64(r.Size)), decimal.NewFromInt(int64(longest))), 4)
		}
	}
	return rows
}

// CanSave says whether no row has a problem. Empty pages are fine.
func CanSave(rows []Row) bool { return Problematic(rows) == 0 }

// Problematic is how many rows have a problem.
func Problematic(rows []Row) int {
	n := 0
	for _, r := range rows {
		if r.Problem != "" {
			n++
		}
	}
	return n
}

// the writes a part's name inside a sentence: the Prologue and the Epilogue
// take an article, everything else is a name of its own.
func the(p Info, start bool) string {
	if p.Name != string(Prologue) && p.Name != string(Epilogue) {
		return p.Name
	}
	if start {
		return "The " + p.Name
	}
	return "the " + p.Name
}

// sentence is the one problem a row shows. A page the book doesn't have comes
// first: it is wrong whatever stands around it.
func sentence(book journey.Work, typed []Typed, parts []Info, i, prev int) string {
	name, at, text := the(parts[i], true), typed[i].Start, firstText(book)
	on := func(n int) string { return "page " + strconv.Itoa(n) }
	switch {
	case book.LastPage > 0 && at > book.LastPage:
		return name + " starts on " + on(at) + ", but the last page is " + strconv.Itoa(book.LastPage) + ". Type a smaller page."
	case at < text:
		return name + " starts on " + on(at) + ", but the text starts on " + on(text) + ". Type " + strconv.Itoa(text) + " or more."
	case prev >= 0 && at == typed[prev].Start:
		return the(parts[prev], true) + " and " + the(parts[i], false) + " both start on " + on(at) + ". Change one of them."
	case prev >= 0 && at < typed[prev].Start:
		return name + " starts on " + on(at) + ", but " + the(parts[prev], false) + " starts on " + on(typed[prev].Start) + ". Change one of them."
	case i == 0 && at > text:
		return name + " is the first part, so it starts on " + on(text) + ", where the text starts. Type " + strconv.Itoa(text) + "."
	}
	return ""
}

// MaxPageDigits is how long a page number can be in the editor.
const MaxPageDigits = 4

// SplitLine reads the start pages typed in one line: every run of characters
// that aren't digits separates two numbers. problem is empty when they fit the
// parts; fewer numbers than parts fill the first ones.
func SplitLine(line string, parts int) (starts []string, problem string) {
	found := strings.FieldsFunc(line, func(r rune) bool { return r < '0' || r > '9' })
	for i, n := range found {
		if n = strings.TrimLeft(n, "0"); n == "" {
			n = "0"
		}
		if len(n) > MaxPageDigits {
			return nil, "One number is too long for a page. Put a space between the numbers."
		}
		found[i] = n
	}
	if over := len(found) - parts; over > 0 {
		out := counted(len(found), "number") + " for " + counted(parts, "part") + ". "
		if over == 1 {
			return nil, out + "Take one out or add a part."
		}
		return nil, out + "Take " + strconv.Itoa(over) + " out or add " + strconv.Itoa(over) + " parts."
	}
	starts = make([]string, parts)
	copy(starts, found)
	return starts, ""
}

func counted(n int, word string) string {
	if n != 1 {
		word += "s"
	}
	return strconv.Itoa(n) + " " + word
}

// NextPart is what "Add a part" adds, and where: a chapter with the next
// number, after the last chapter; with none yet, before an Epilogue.
func NextPart(parts []Part) (at int, next Part) {
	next = Part{Kind: Chapter, Number: 1}
	at = -1
	for i, p := range parts {
		if p.Kind == Chapter {
			at, next.Number = i+1, max(next.Number, p.Number+1)
		}
	}
	if at < 0 {
		at = len(parts)
		for at > 0 && parts[at-1].Kind == Epilogue {
			at--
		}
	}
	return at, next
}
