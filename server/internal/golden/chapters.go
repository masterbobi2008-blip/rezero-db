package golden

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// There is no golden file for the chapter maps (phase 4), and the real
// maps live only in gen 1's data: these checks are 03's rules worked out by
// hand on a made-up book with a made-up log.

// cedarBook is a made-up book: pages 1–120, text from page 5 (116 text
// pages).
var cedarBook = journey.Work{ID: "Made-up Book Cedar", Kind: journey.Mainline, LastPage: 120, FirstTextPage: 5}

func cedarParts() []chapters.Part {
	return []chapters.Part{
		{Kind: chapters.Prologue, Start: 5},
		{Kind: chapters.Chapter, Number: 1, Start: 15},
		{Kind: chapters.Chapter, Number: 2, Start: 40},
		{Kind: chapters.Interlude, Start: 62},
		{Kind: chapters.Chapter, Number: 3, Start: 70},
		{Kind: chapters.Interlude, Start: 95},
		{Kind: chapters.Epilogue, Start: 110},
	}
}

func cedarSession(day int, kind journey.Kind, from, to int) journey.Session {
	return journey.Session{Date: journey.DateOf(journeyStart, day), Work: cedarBook.ID, Kind: kind, From: from, To: to}
}

func chapterSection() Section {
	s := Section{
		Title: "Chapters: worked examples (a made-up book)",
		Source: "03-rules-and-maths.md, worked out by hand: a made-up book of 120 pages, text from p. 5, and a made-up log " +
			"(day 10: p. 5–20, day 11: p. 21–45, day 13: p. 46–61, day 14: p. 62–75, day 15: a re-read of p. 76–94)",
	}
	add := func(name, expected, actual, note string) {
		s.Checks = append(s.Checks, Check{Name: name, Expected: expected, Actual: actual, Note: note, OK: expected == actual})
	}
	m := chapters.Build(cedarBook, cedarParts())

	// Ends, names and the state.
	var spans []string
	covered := 0
	for _, p := range m.Parts {
		spans = append(spans, fmt.Sprintf("%s %d–%d (%d)", p.Name, p.Start, p.End, p.Size()))
		covered += p.Size()
	}
	add("Ends from the start pages", "Prologue 5–14 (10) · Chapter 1 15–39 (25) · Chapter 2 40–61 (22) · Interlude 1 62–69 (8) · "+
		"Chapter 3 70–94 (25) · Interlude 2 95–109 (15) · Epilogue 110–120 (11)", strings.Join(spans, " · "),
		"a part ends on the page before the next one starts; the last on the book's last page")
	add("The parts cover the text", "116 of 116 text pages · Complete",
		fmt.Sprintf("%d of %d text pages · %s", covered, cedarBook.LastPage-cedarBook.FirstTextPage+1, m.State), "")
	labelled := chapters.Build(cedarBook, []chapters.Part{
		{Kind: chapters.Other, Label: "Bonus Notes", Start: 5}, {Kind: chapters.Prologue, Start: 6},
		{Kind: chapters.Other, Label: "Bonus Notes", Start: 7}, {Kind: chapters.Other, Start: 8},
	})
	var names []string
	for _, p := range labelled.Parts {
		names = append(names, p.Name)
	}
	add("Names: a repeated label gets a count", "Bonus Notes 1, Prologue, Bonus Notes 2, Other", strings.Join(names, ", "),
		"made-up labels; a name never holds a chapter title")

	// The problems.
	problem := func(parts []chapters.Part) string {
		pm := chapters.Build(cedarBook, parts)
		if len(pm.Problems) == 0 {
			return "no problem (" + string(pm.State) + ")"
		}
		return pm.Problems[0].Text
	}
	add("Problem: a gap before the first part",
		"Prologue starts on p. 8, but the text starts on p. 5: start it on p. 5, or add a part before it.",
		problem([]chapters.Part{{Kind: chapters.Prologue, Start: 8}, {Kind: chapters.Chapter, Number: 1, Start: 15}}), "")
	add("Problem: a start before the first text page",
		"Prologue starts on p. 3, before the text starts on p. 5: start it on p. 5 or later.",
		problem([]chapters.Part{{Kind: chapters.Prologue, Start: 3}}), "")
	add("Problem: a start past the last page",
		"Epilogue starts on p. 130, past the book's last page (p. 120): start it on p. 120 or earlier.",
		problem([]chapters.Part{{Kind: chapters.Prologue, Start: 5}, {Kind: chapters.Epilogue, Start: 130}}), "")
	add("Problem: a start not after the previous one",
		"Chapter 3 starts on p. 35, not after Chapter 2 (p. 40): start it after p. 40, or put the parts in order.",
		problem([]chapters.Part{{Kind: chapters.Chapter, Number: 1, Start: 5}, {Kind: chapters.Chapter, Number: 2, Start: 40},
			{Kind: chapters.Chapter, Number: 3, Start: 35}}), "")
	missing := cedarParts()
	missing[2].Start = 0
	add("States", "Empty · Pages to fill · Problems · Complete",
		strings.Join([]string{string(chapters.Build(cedarBook, nil).State), string(chapters.Build(cedarBook, missing).State),
			string(chapters.Build(cedarBook, []chapters.Part{{Kind: chapters.Prologue, Start: 3}}).State), string(m.State)}, " · "),
		"no parts · Chapter 2's start missing · a problem · every start typed")

	// Reading each part from the log.
	log := []journey.Session{
		cedarSession(10, journey.Mainline, 5, 20),
		cedarSession(11, journey.Mainline, 21, 45),
		cedarSession(13, journey.Mainline, 46, 61),
		cedarSession(14, journey.Mainline, 62, 75),
		cedarSession(15, journey.ReRead, 76, 94),
	}
	readings := m.Read(journeyStart, log)
	reading := func(i int) string {
		r := readings[i]
		var ds []string
		for _, d := range r.Days {
			ds = append(ds, fmt.Sprintf("day %d (%s)", d.Day, rounding.Fixed(d.Share, 2)))
		}
		fin := "not finished"
		if r.Finished() {
			fin = "finished day " + strconv.Itoa(r.FinishedDay)
		}
		pace := "—"
		if r.Pace.Valid {
			pace = rounding.Fixed(r.Pace.Decimal, journey.PaceDecimals)
		}
		return fmt.Sprintf("%d pages · %s · %s · %d of %d done · %s a day", r.PagesRead, strings.Join(ds, ", "), fin,
			r.PagesDone, m.Parts[i].Size(), pace)
	}
	add("Prologue", "10 pages · day 10 (0.63) · finished day 10 · 10 of 10 done · 16.0 a day", reading(0),
		"day 10 read 16 pages, 10 of them here: a share of 10 ÷ 16; pace 10 ÷ 0.625")
	add("Chapter 1", "25 pages · day 10 (0.38), day 11 (0.76) · finished day 11 · 25 of 25 done · 22.0 a day", reading(1),
		"6 ÷ 16 and 19 ÷ 25; 25 ÷ 1.135")
	add("Chapter 2", "22 pages · day 11 (0.24), day 13 (1.00) · finished day 13 · 22 of 22 done · 17.7 a day", reading(2),
		"6 ÷ 25 and 16 ÷ 16; 22 ÷ 1.24")
	add("Interlude 1", "8 pages · day 14 (0.57) · finished day 14 · 8 of 8 done · 14.0 a day", reading(3), "8 ÷ 14")
	add("Chapter 3", "6 pages · day 14 (0.43) · not finished · 6 of 25 done · 14.0 a day", reading(4),
		"6 ÷ 14; the re-read of p. 76–94 doesn't count")
	total := decimal.Zero
	for _, r := range readings {
		total = total.Add(r.DayShare)
	}
	add("The day shares add up to the reading days", "4.00 = 4 reading days", rounding.Fixed(total, 2)+" = 4 reading days",
		"a day spanning two parts is split by pages")
	skipped := m.Read(journeyStart, []journey.Session{
		cedarSession(20, journey.Mainline, 5, 29), cedarSession(21, journey.Mainline, 46, 60),
	})[1]
	add("Finished past the end", "Chapter 1 finished day 21", fmt.Sprintf("Chapter 1 finished day %d", skipped.FinishedDay),
		"pages 30–45 never logged: no session spans p. 39, so the first one past it")

	// The current part, a session's parts and the ribbon marks.
	add("Current part (next page 76)", "Chapter 3 of 3 · 19 pages to its end", m.CurrentText(76), "")
	add("Current part outside numbered chapters (next page 5)", "Prologue · 10 pages to its end", m.CurrentText(5),
		"before any session the next page is the first text page")
	add("A session's parts: p. 21–45", "Chapter 1, Chapter 2 · finished Chapter 1", m.SessionText(21, 45), "")
	add("A session's parts: p. 62–75", "Interlude 1, Chapter 3 · finished Interlude 1", m.SessionText(62, 75), "")
	var marks []string
	for _, d := range m.RibbonMarks() {
		marks = append(marks, rounding.Fixed(d, 1)+"%")
	}
	add("Ribbon marks", "8.6%, 30.2%, 49.1%, 56.0%, 77.6%, 90.5%", strings.Join(marks, ", "),
		"where each part after the first starts: 10, 35, 57, 65, 90, 105 of 116 text pages")
	add("No ribbon marks until the map is complete", "none", map[bool]string{true: "none", false: "some"}[len(chapters.Build(cedarBook, missing).RibbonMarks()) == 0], "")
	return s
}
