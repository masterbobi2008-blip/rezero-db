// Package chapters is the chapter maps' maths (03, "Chapter maps"): each
// part's end from the start pages, the parts' names, the problems that stop
// a map being saved, the map's state, reading each part from the log (days
// split by pages), the current part, a session's parts and the ribbon marks.
//
// It is pure, like the rest of the rules engine. Chapter titles are not
// here: whether one may be shown is the reveal package's rule (phase 5), and
// a part's name ("Chapter 3", "Interlude 2") never holds a title.
package chapters

import (
	"fmt"
	"slices"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// Kind is what a part is (02).
type Kind string

// The kinds of part.
const (
	Prologue  Kind = "Prologue"
	Chapter   Kind = "Chapter"
	Interlude Kind = "Interlude"
	Epilogue  Kind = "Epilogue"
	Other     Kind = "Other"
)

// Part is one stored part, in the map's order. Only the start page is
// stored; the end is worked out (03).
type Part struct {
	Kind Kind
	// Number is a chapter's number; 0 for other kinds.
	Number int
	// Label names an Other part.
	Label string
	// Start is the page it starts on, in the log's numbering; 0 when not
	// typed yet.
	Start int
}

// Info is a part with its name and its worked-out end.
type Info struct {
	Part
	// Name is "Chapter 3", "Prologue", "Interlude 2"…
	Name string
	// End is the page before the next part's start, or the book's last page
	// for the last part; 0 when unknown.
	End int
}

// Known says whether the part's start and end are both known.
func (p Info) Known() bool { return p.Start > 0 && p.End >= p.Start }

// Size is the part's pages; 0 when unknown.
func (p Info) Size() int {
	if !p.Known() {
		return 0
	}
	return p.End - p.Start + 1
}

// State is the map's state (03).
type State string

// The map states.
const (
	Empty       State = "Empty"
	PagesToFill State = "Pages to fill" // some starts missing; saved as it is
	Problems    State = "Problems"      // can't be saved until fixed
	Complete    State = "Complete"
)

// ProblemKind is why a map can't be saved (03).
type ProblemKind string

// The problems.
const (
	GapBeforeFirst   ProblemKind = "gap before the first part"
	BeforeText       ProblemKind = "starts before the text"
	PastLastPage     ProblemKind = "starts past the last page"
	NotAfterPrevious ProblemKind = "starts not after the previous part"
)

// Problem is one problem, with a plain sentence saying what to do.
type Problem struct {
	Kind ProblemKind
	Part int // the part's index
	Text string
}

// Map is a book's chapter map, worked out.
type Map struct {
	// Book is the volume or story: its ID and kind (as its sessions name
	// them), last page and first text page.
	Book     journey.Work
	Parts    []Info
	Problems []Problem
	State    State
}

// Build works out a map from its stored parts (03).
func Build(book journey.Work, parts []Part) Map {
	m := Map{Book: book, Parts: make([]Info, len(parts))}
	names := names(parts)
	for i, p := range parts {
		info := Info{Part: p, Name: names[i]}
		if p.Start > 0 {
			switch {
			case i == len(parts)-1:
				info.End = book.LastPage
			case parts[i+1].Start > 0:
				info.End = parts[i+1].Start - 1
			}
			if info.End < p.Start {
				info.End = 0
			}
		}
		m.Parts[i] = info
	}
	m.Problems = problems(book, m.Parts)
	switch {
	case len(parts) == 0:
		m.State = Empty
	case len(m.Problems) > 0:
		m.State = Problems
	default:
		m.State = Complete
		for _, p := range parts {
			if p.Start == 0 {
				m.State = PagesToFill
			}
		}
	}
	return m
}

// names gives each part its name (03): "Chapter 3" for a numbered chapter;
// otherwise its kind (or an Other part's label), with a count when that
// name appears more than once ("Interlude 1", "Interlude 2").
func names(parts []Part) []string {
	base := make([]string, len(parts))
	total := map[string]int{}
	for i, p := range parts {
		switch {
		case p.Kind == Chapter && p.Number > 0:
			base[i] = "Chapter " + strconv.Itoa(p.Number)
			continue
		case p.Kind == Other && p.Label != "":
			base[i] = p.Label
		default:
			base[i] = string(p.Kind)
		}
		total[base[i]]++
	}
	out := make([]string, len(parts))
	seen := map[string]int{}
	for i, b := range base {
		out[i] = b
		if total[b] > 1 {
			seen[b]++
			out[i] = b + " " + strconv.Itoa(seen[b])
		}
	}
	return out
}

func firstText(w journey.Work) int { return max(w.FirstTextPage, 1) }

// page writes a page as 03 does: "p. 26".
func page(n int) string { return "p. " + strconv.Itoa(n) }

// problems lists what stops the map being saved (03), part by part.
func problems(book journey.Work, parts []Info) []Problem {
	var out []Problem
	add := func(k ProblemKind, i int, format string, args ...any) {
		out = append(out, Problem{Kind: k, Part: i, Text: fmt.Sprintf(format, args...)})
	}
	text := firstText(book)
	prev := -1 // the last part before this one with a start page
	for i, p := range parts {
		if p.Start == 0 {
			continue
		}
		if i == 0 && p.Start > text {
			add(GapBeforeFirst, i, "%s starts on %s, but the text starts on %s: start it on %s, or add a part before it.",
				p.Name, page(p.Start), page(text), page(text))
		}
		if p.Start < text {
			add(BeforeText, i, "%s starts on %s, before the text starts on %s: start it on %s or later.",
				p.Name, page(p.Start), page(text), page(text))
		}
		if book.LastPage > 0 && p.Start > book.LastPage {
			add(PastLastPage, i, "%s starts on %s, past the book's last page (%s): start it on %s or earlier.",
				p.Name, page(p.Start), page(book.LastPage), page(book.LastPage))
		}
		if prev >= 0 && p.Start <= parts[prev].Start {
			q := parts[prev]
			add(NotAfterPrevious, i, "%s starts on %s, not after %s (%s): start it after %s, or put the parts in order.",
				p.Name, page(p.Start), q.Name, page(q.Start), page(q.Start))
		}
		prev = i
	}
	return out
}

// Day is one day's share of a part.
type Day struct {
	Day  int // the journey day
	Date calendar.Date
	// Pages is the pages read in the part that day.
	Pages int
	// Share is the part's share of the day: its pages ÷ the pages read in
	// the whole map that day, unrounded.
	Share decimal.Decimal
}

// Reading is a part read from the log (03).
type Reading struct {
	// PagesRead is the overlap of each session's range with the part's.
	PagesRead int
	// Days are the days it was read on; a day that spans two parts is split
	// by pages, so the parts' shares add up to the book's reading days.
	Days []Day
	// DayShare is the sum of the days' shares.
	DayShare decimal.Decimal
	// FinishedDay is the earliest day of a session that reaches the part's
	// end page: one spanning it first, else any past it. 0 when not yet.
	FinishedDay  int
	FinishedDate calendar.Date
	// PagesDone is the furthest page − start + 1, between 0 and the size.
	PagesDone int
	// Pace is pages read ÷ day share; empty with no share.
	Pace decimal.NullDecimal
}

// Finished says whether the part has been read to its end.
func (r Reading) Finished() bool { return r.FinishedDay > 0 }

// overlap is how many pages two page ranges share.
func overlap(from, to, start, end int) int {
	return max(min(to, end)-max(from, start)+1, 0)
}

// own is the book's own sessions in log order: Mainline for a volume, Side
// content for a story; re-reads and Other never count.
func (m Map) own(sessions []journey.Session) []journey.Session {
	var out []journey.Session
	if m.Book.Kind != journey.Mainline && m.Book.Kind != journey.SideContent {
		return nil
	}
	for _, s := range sessions {
		if s.Work == m.Book.ID && s.Kind == m.Book.Kind {
			out = append(out, s)
		}
	}
	// Stable by date: the order they came in breaks ties within a day.
	slices.SortStableFunc(out, func(a, b journey.Session) int { return a.Date.Compare(b.Date) })
	return out
}

// Read reads every part from the log (03, "Reading a part from the log").
// A part whose range isn't known yet reads as nothing. A map with problems
// reads as nothing at all: it can't have been saved.
func (m Map) Read(start calendar.Date, sessions []journey.Session) []Reading {
	out := make([]Reading, len(m.Parts))
	if m.State == Problems || m.State == Empty {
		return out
	}
	own := m.own(sessions)
	furthest := 0
	// Pages read in each part, and in the whole map, per date.
	type dayPages struct {
		date  calendar.Date
		parts []int
		total int
	}
	var days []*dayPages
	byDate := map[calendar.Date]*dayPages{}
	for _, s := range own {
		furthest = max(furthest, s.To)
		d := byDate[s.Date]
		if d == nil {
			d = &dayPages{date: s.Date, parts: make([]int, len(m.Parts))}
			byDate[s.Date] = d
			days = append(days, d)
		}
		for i, p := range m.Parts {
			if p.Known() {
				n := overlap(s.From, s.To, p.Start, p.End)
				d.parts[i] += n
				d.total += n
			}
		}
	}
	for i, p := range m.Parts {
		if !p.Known() {
			continue
		}
		r := Reading{DayShare: decimal.Zero}
		for _, d := range days {
			if n := d.parts[i]; n > 0 {
				share := rounding.Div(decimal.NewFromInt(int64(n)), decimal.NewFromInt(int64(d.total)))
				r.Days = append(r.Days, Day{Day: journey.DayNumber(start, d.date), Date: d.date, Pages: n, Share: share})
				r.PagesRead += n
				r.DayShare = r.DayShare.Add(share)
			}
		}
		if r.DayShare.IsPositive() {
			r.Pace = decimal.NewNullDecimal(rounding.Div(decimal.NewFromInt(int64(r.PagesRead)), r.DayShare))
		}
		r.PagesDone = min(max(furthest-p.Start+1, 0), p.Size())
		r.FinishedDate = finished(own, p.End)
		if !r.FinishedDate.IsZero() {
			r.FinishedDay = journey.DayNumber(start, r.FinishedDate)
		}
		out[i] = r
	}
	return out
}

// finished is the date a part ending on page end was finished: the
// earliest session spanning its end page, else the earliest past it.
func finished(own []journey.Session, end int) calendar.Date {
	for _, s := range own {
		if s.From <= end && end <= s.To {
			return s.Date
		}
	}
	for _, s := range own {
		if s.From > end {
			return s.Date
		}
	}
	return calendar.Date{}
}

// Current is the part holding the next page (03); -1 when none does (the
// map is empty, the page falls in a part not filled in yet, or the book is
// read to its end).
func (m Map) Current(next int) int {
	for i, p := range m.Parts {
		if p.Known() && p.Start <= next && next <= p.End {
			return i
		}
	}
	return -1
}

// CurrentText is the current part's line (03): "Chapter 3 of 5 · 12 pages
// to its end", or the part's name outside numbered chapters ("Prologue · 7
// pages to its end"). Empty when no part holds the next page.
func (m Map) CurrentText(next int) string {
	i := m.Current(next)
	if i < 0 {
		return ""
	}
	p := m.Parts[i]
	name := p.Name
	if p.Kind == Chapter && p.Number > 0 {
		chapters := 0
		for _, q := range m.Parts {
			if q.Kind == Chapter {
				chapters++
			}
		}
		name += " of " + strconv.Itoa(chapters)
	}
	return name + " · " + pages(p.End-next+1) + " to its end"
}

func pages(n int) string {
	if n == 1 {
		return "1 page"
	}
	return strconv.Itoa(n) + " pages"
}

// SessionParts lists a session's parts (03): covered = the parts its range
// overlaps; finished = the parts whose end lies inside it. Indexes into
// Parts.
func (m Map) SessionParts(from, to int) (covered, finished []int) {
	for i, p := range m.Parts {
		if !p.Known() {
			continue
		}
		if overlap(from, to, p.Start, p.End) > 0 {
			covered = append(covered, i)
		}
		if from <= p.End && p.End <= to {
			finished = append(finished, i)
		}
	}
	return covered, finished
}

// SessionLine is a session's parts as the Daily Log writes them since phase
// 28 (Bobi's picks, docs/design/daily-log-picks.md): "Chapter 2–3 · finishes
// Chapter 2". A list that is entirely a run of consecutive numbered chapters
// is written as a range; any other list keeps its names, with commas. Empty
// when it covers none.
func (m Map) SessionLine(from, to int) string {
	covered, finished := m.SessionParts(from, to)
	text := m.partNames(covered)
	if len(finished) > 0 {
		text += " · finishes " + m.partNames(finished)
	}
	return text
}

// partNames lists parts by index: "Chapter 2–3" for a run of consecutive
// numbered chapters, otherwise their names with commas.
func (m Map) partNames(idx []int) string {
	var names []string
	run := len(idx) > 1
	for n, i := range idx {
		p := m.Parts[i]
		names = append(names, p.Name)
		if p.Kind != Chapter || p.Number <= 0 || (n > 0 && p.Number != m.Parts[idx[n-1]].Number+1) {
			run = false
		}
	}
	if run {
		return "Chapter " + strconv.Itoa(m.Parts[idx[0]].Number) + "–" + strconv.Itoa(m.Parts[idx[len(idx)-1]].Number)
	}
	return strings.Join(names, ", ")
}

// SessionText is a session's parts as gen 1's Daily Log wrote them (03,
// kept for the story page and the golden check): "Chapter 2, Chapter 3 ·
// finished Chapter 2". Empty when it covers none.
func (m Map) SessionText(from, to int) string {
	covered, finished := m.SessionParts(from, to)
	list := func(idx []int) string {
		var n []string
		for _, i := range idx {
			n = append(n, m.Parts[i].Name)
		}
		return strings.Join(n, ", ")
	}
	text := list(covered)
	if len(finished) > 0 {
		text += " · finished " + list(finished)
	}
	return text
}

// RibbonMarks are where each part after the first starts, as a % of the
// text pages, unrounded (03); only once the map is Complete and the book's
// last page is known.
func (m Map) RibbonMarks() []decimal.Decimal {
	if m.State != Complete || m.Book.LastPage <= 0 {
		return nil
	}
	text := firstText(m.Book)
	textPages := decimal.NewFromInt(int64(m.Book.LastPage - text + 1))
	var out []decimal.Decimal
	for _, p := range m.Parts[1:] {
		out = append(out, rounding.Div(decimal.NewFromInt(int64(p.Start-text)*100), textPages))
	}
	return out
}
