package golden

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
	"github.com/shopspring/decimal"
)

// There is no golden file for reveal (phase 5, option A), and 10's reveal
// numbers ("19 stories show a book's cover") are gen 1's app data, checked
// in phase 22. These checks are your real reading position from the log,
// and 03's rules worked out by hand on a made-up world.
//
// Made-up names only. Every value that must stay hidden carries the canary
// marker; no check's text ever holds one, and the last check searches every
// answer for it.
const canary = "CANARY#"

func revealSections(sessions []journey.Session, vols []journey.Volume) []Section {
	return []Section{revealReal(sessions, vols), revealExamples()}
}

// madeUpArcs are Arcs 1–10 with made-up names; the names of the arcs past
// Volume 7 carry the canary marker.
func madeUpArcs(vols []journey.Volume) []reveal.Arc {
	first := map[int]int{}
	for _, v := range vols {
		if first[v.Arc] == 0 {
			first[v.Arc] = v.Number
		}
	}
	var out []reveal.Arc
	for n := 1; n <= 10; n++ {
		name := "Made-up name of Arc " + strconv.Itoa(n)
		if first[n] > 7 {
			name = "Arc name " + canary + strconv.Itoa(n)
		}
		out = append(out, reveal.Arc{Number: n, Name: name, FirstVolume: first[n]})
	}
	return out
}

// volumeWorld is the 46 volumes, each with a book holding a (made-up) cover
// file.
func volumeWorld(vols []journey.Volume, position int) reveal.World {
	w := reveal.World{Position: position, Arcs: madeUpArcs(vols)}
	for _, v := range vols {
		w.Volumes = append(w.Volumes, reveal.Volume{Number: v.Number, Work: v.Work})
		w.Books = append(w.Books, reveal.Book{ID: "Book of " + v.Work, Volume: v.Number, Cover: true})
	}
	return w
}

// which writes the volumes for which ok is true as ranges: "1–7".
func which(vols []journey.Volume, ok func(n int) bool) string {
	var ns []int
	for _, v := range vols {
		if ok(v.Number) {
			ns = append(ns, v.Number)
		}
	}
	if len(ns) == 0 {
		return "none"
	}
	return "Volumes " + journey.Ranges(ns, journey.ScreenDash)
}

func revealReal(sessions []journey.Session, vols []journey.Volume) Section {
	s := Section{
		Title:  "Reveal: your real log",
		Source: "03-rules-and-maths.md and 10-golden-checks.md, at the reading position worked out from daily-log.tsv; the arc and period names are made up",
	}
	add := func(name, expected, actual, note string) {
		s.Checks = append(s.Checks, Check{Name: name, Expected: expected, Actual: actual, Note: note, OK: expected == actual})
	}
	pos := journey.ReadingPosition(vols, sessions)
	add("Reading position (the log to 18 Nov 2026)", "Volume 6", "Volume "+strconv.Itoa(pos), "the highest volume whose last page is logged")

	w := volumeWorld(vols, pos)
	g := reveal.New(w)
	add("Volume covers shown", "Volumes 1–7", which(vols, func(n int) bool { return g.VolumeCover(n).Show }),
		"a volume's cover shows once it is reached: up to one past the reading position (10)")
	add("Volume 8 and Volume 46", "Vol. 8 · Vol. 46", g.VolumeCover(8).Placeholder+" · "+g.VolumeCover(46).Placeholder,
		"placeholders from Volume 8")
	add("Volume chapter titles shown", "Volumes 1–7", which(vols, func(n int) bool { return g.Titles("Volume " + strconv.Itoa(n)) }),
		"the same moment as the cover")
	add("Volume notes, edition and dates shown", "Volumes 1–7", which(vols, g.VolumeDetails),
		"a volume past that shows only its number, a placeholder and its pages")

	w.ShowAllCovers = true
	all := reveal.New(w)
	add("With \"Show all covers\" on", "covers: Volumes 1–46 · chapter titles: Volumes 1–7",
		"covers: "+which(vols, func(n int) bool { return all.VolumeCover(n).Show })+" · chapter titles: "+
			which(vols, func(n int) bool { return all.Titles("Volume " + strconv.Itoa(n)) }),
		"the setting turns off the cover rule only")

	var named, plain []int
	for n := 1; n <= 10; n++ {
		if g.ArcNameShown(n) {
			named = append(named, n)
		} else {
			plain = append(plain, n)
		}
	}
	add("Arc names", "names: Arcs 1–3 · plain labels: Arcs 4–10",
		"names: Arcs "+journey.Ranges(named, journey.ScreenDash)+" · plain labels: Arcs "+journey.Ranges(plain, journey.ScreenDash),
		"an arc's name shows once its first volume is reached (phase 5, 5a); Arc 4 starts with Volume 10")
	when := 0
	for p := pos; p <= 46 && when == 0; p++ {
		w.Position = p
		if reveal.New(w).ArcNameShown(4) {
			when = p
		}
	}
	add("Arc 4's name appears", "when Volume 9 is finished", fmt.Sprintf("when Volume %d is finished", when), "Volume 10 is then reached")

	periods := []reveal.Period{
		{Name: "Prequel", Kind: reveal.Prequel},
		{Name: "Made-up period of Arc 3", Kind: reveal.ArcPeriod, SortKey: decimal.NewFromInt(3)},
		{Name: "Period " + canary + "20", Kind: reveal.ArcPeriod, SortKey: decimal.NewFromInt(4)},
		{Name: "Period " + canary + "21", Kind: reveal.Interlude, SortKey: decimal.RequireFromString("4.5")},
		{Name: "IF route", Kind: reveal.IfRoute, SortKey: decimal.NewFromInt(99)},
	}
	var shown []string
	for _, p := range periods {
		shown = append(shown, g.PeriodName(p))
	}
	add("Story periods", "Prequel · Made-up period of Arc 3 · Arc 4 · Arc 4.5 · IF route", strings.Join(shown, " · "),
		"a period shows its name with its arc; past it, a plain label from its number")

	var out strings.Builder
	for _, a := range w.Arcs {
		out.WriteString(g.ArcName(a.Number))
	}
	out.WriteString(strings.Join(shown, ""))
	add("Hidden markers in these answers", "0", strconv.Itoa(strings.Count(out.String(), canary)),
		"the names of Arcs 4–10 and two periods are made-up canaries")
	return s
}

// The made-up world of the worked examples, at reading position 6. Its
// queue's current item is the Hazel story.
func madeUpWorld() reveal.World {
	w := reveal.World{Position: 6, NextInQueue: "Made-up Story Hazel"}
	for n := 1; n <= 46; n++ {
		w.Volumes = append(w.Volumes, reveal.Volume{Number: n, Work: volumeName(n)})
		w.Books = append(w.Books, reveal.Book{ID: "Book of " + volumeName(n), Volume: n, Cover: true})
	}
	w.Books = append(w.Books,
		reveal.Book{ID: "Made-up Book Oak", Cover: true},
		reveal.Book{ID: "Made-up Book Ash", Cover: true},
		reveal.Book{ID: "Made-up Book Yew", Cover: true},
		reveal.Book{ID: "Made-up Book Fir", Cover: true},
		reveal.Book{ID: "Made-up Book Pine", Cover: true},
		reveal.Book{ID: "Made-up Book Larch", CameWith: 5},
		reveal.Book{ID: "Made-up Book Spruce", CameWith: 12},
	)
	story := func(work string, st queue.Status, placement int, book string, entities ...string) reveal.Story {
		return reveal.Story{Work: work, Status: st, Placement: placement, Book: book, Entities: entities}
	}
	w.Stories = []reveal.Story{
		story("Made-up Story Willow", queue.Reading, 0, "Made-up Book Oak", "linden", "aspen"),
		story("Made-up Story Alder", queue.Completed, 0, "", "rowan"),
		story("Made-up Story Birch", queue.Dropped, 0, "", "maple"),
		story("Made-up Story Elm", queue.Upcoming, 5, "Made-up Book Ash", "hidden-person-1"),
		story("Made-up Story Cedar", queue.Upcoming, 0, "Made-up Book Yew"),
		story("Made-up Story Holly", queue.Upcoming, 9, "Made-up Book Fir", "hidden-person-2"),
		story("Made-up Story Hazel", queue.Upcoming, 9, ""),
		story("Made-up Story Ivy", queue.Bypassed, 8, "", "hidden-place"),
		story("Made-up Story Laurel", queue.Upcoming, 6, "Made-up Book Larch"),
		story("Made-up Story Myrtle", queue.Upcoming, 0, "Made-up Book Spruce"),
		story("Made-up Story Olive", queue.Upcoming, 0, ""),
	}
	w.Stories[9].Cover = true  // Myrtle has its own cover, but its book came with Volume 12
	w.Stories[10].Cover = true // Olive has only its own
	w.Stories[7].Cover = true  // so has Ivy
	entity := func(id, name string, first int, v reveal.Visibility, master bool, aliases ...string) reveal.Entity {
		return reveal.Entity{ID: id, Kind: reveal.Character, Name: name, FirstVolume: first, Visibility: v, FromMasterList: master, Aliases: aliases}
	}
	w.Entities = []reveal.Entity{
		entity("juniper", "Juniper", 0, reveal.Met, false),
		entity("sorrel", "Sorrel", 3, reveal.Auto, true, "The Miller"),
		entity("linden", "Linden", 20, reveal.Auto, true),
		entity("aspen", "Aspen", 0, reveal.Met, true),
		entity("rowan", "Rowan", 18, reveal.Auto, true),
		entity("maple", "Maple", 25, reveal.Auto, true),
		entity("hawthorn", "Hawthorn", 2, reveal.Hidden, true, "Thorn"),
		entity("hidden-volume-7", "Person "+canary+"01", 7, reveal.Auto, true, "Alias "+canary+"02"),
		entity("hidden-person-1", "Person "+canary+"03", 12, reveal.Auto, true, "Alias "+canary+"04"),
		entity("hidden-person-2", "Person "+canary+"05", 30, reveal.Auto, true),
		entity("hidden-place", "Place "+canary+"06", 14, reveal.Auto, true),
	}
	w.Entities[10].Kind = reveal.Location
	return w
}

// madeUpParts are the stored chapter maps of the made-up world, with titles.
func madeUpParts() map[string][]reveal.TitledPart {
	part := func(kind chapters.Kind, number int, label string, start int, title string) reveal.TitledPart {
		return reveal.TitledPart{Part: chapters.Part{Kind: kind, Number: number, Label: label, Start: start}, Title: title}
	}
	return map[string][]reveal.TitledPart{
		"Made-up Story Willow": {part(chapters.Prologue, 0, "", 1, "Made-up title: Morning"), part(chapters.Chapter, 1, "", 9, "Made-up title: Rain")},
		"Made-up Story Holly": {
			part(chapters.Prologue, 0, "", 1, "Title "+canary+"07"),
			part(chapters.Other, 0, "Label "+canary+"08", 6, ""),
			part(chapters.Chapter, 1, "", 12, "Title "+canary+"09"),
		},
		"Volume 8": {part(chapters.Chapter, 1, "", 1, "Title "+canary+"10")},
		"":         {part(chapters.Chapter, 1, "", 1, "Title "+canary+"11")}, // a parked map
	}
}

func onOff(b bool) string {
	if b {
		return "shown"
	}
	return "hidden"
}

func coverText(c reveal.Cover) string {
	switch {
	case c.Show && c.From == reveal.FromVolume:
		return "Volume " + strconv.Itoa(c.Volume) + "'s cover"
	case c.Show && c.From == reveal.FromBook:
		return "its book's cover"
	case c.Show:
		return "its own cover"
	case c.Placeholder != "":
		return "\"" + c.Placeholder + "\""
	}
	return "no cover"
}

func revealExamples() Section {
	s := Section{
		Title: "Reveal: worked examples (a made-up world)",
		Source: "03-rules-and-maths.md and Bobi's phase-5 choices (1a–5a), worked out by hand on a made-up world at reading position 6; " +
			"every value that must stay hidden is a made-up canary, and none appears on this page",
	}
	add := func(name, expected, actual, note string) {
		s.Checks = append(s.Checks, Check{Name: name, Expected: expected, Actual: actual, Note: note, OK: expected == actual})
	}
	w := madeUpWorld()
	g := reveal.New(w)
	listed := func(id string) string {
		if g.Listed(id) {
			return "listed"
		}
		return "not listed"
	}
	// Met names.
	add("Marked Met by hand", "listed", listed("juniper"), "typed on a form")
	add("First seen in Volume 3 (finished)", "listed · Vol. 3", listed("sorrel")+" · "+g.FirstSeen("sorrel"), "")
	add("First seen in Volume 7 (not finished)", "not listed", listed("hidden-volume-7"), "Volume 7 is being read, not finished")
	add("First seen later, linked to a story that is Reading · Completed · Dropped", "listed · listed · listed",
		listed("linden")+" · "+listed("rowan")+" · "+listed("maple"), "")
	add("First seen later, linked to a story that is Upcoming · Bypassed", "not listed · not listed",
		listed("hidden-person-1")+" · "+listed("hidden-place"), "Bypassed isn't started")
	add("Hidden by you (first seen in Volume 2)", "met · not listed",
		map[bool]string{true: "met", false: "not met"}[g.Met("hawthorn")]+" · "+listed("hawthorn"), "")
	add("First seen: a master-list name first in Volume 20", "Side stories", g.FirstSeen("linden"),
		"never \"Vol. 20\": only finished volumes are named")
	add("First seen: a name you typed", "—", g.FirstSeen("juniper"), "")
	ladder := "none"
	if n := g.FirstSeenVolume("linden"); n > 0 {
		ladder = "Volume " + strconv.Itoa(n)
	}
	add("First-seen volume (the Locations ladder) for a name first in Volume 20", "none", ladder, "it marks only finished volumes")

	// Aliases.
	match := func(text string) string {
		if id, ok := g.Lookup(text); ok {
			return id
		}
		return "no match"
	}
	add("\"the miller\" (an alias, any case)", "sorrel", match("the miller"), "")
	add("An unmet name's alias", "no match", match("Alias "+canary+"04"), "aliases match only listed names")
	add("The alias of a name hidden by you", "no match", match("Thorn"), "")

	// A story's names: no count of the unmet ones (1a).
	add("Names on a story (Willow)", "linden, aspen", strings.Join(g.ListedOn("Made-up Story Willow"), ", "), "")
	holly := "none"
	if ids := g.ListedOn("Made-up Story Holly"); len(ids) > 0 {
		holly = strings.Join(ids, ", ")
	}
	add("Names on a story with only unmet ones (Holly)", "none", holly, "and no \"+ N names not met yet\" (phase 5, 1a)")

	// Covers.
	add("A book with a started story (Willow)", "its book's cover", coverText(g.StoryCover("Made-up Story Willow")), "")
	add("A book placed after finished Volume 5 (Elm)", "its book's cover", coverText(g.StoryCover("Made-up Story Elm")), "")
	add("A book with no placed stories (Cedar)", "its book's cover", coverText(g.StoryCover("Made-up Story Cedar")), "")
	add("A book placed after Volume 9, not started (Holly)", "\"Not reached yet\"", coverText(g.StoryCover("Made-up Story Holly")), "")
	add("A book with no stories", "\"Not reached yet\"", coverText(g.BookCover("Made-up Book Pine")), "phase 5, 3a")
	add("Came with Volume 5, placed after Volume 6 (Laurel)", "Volume 5's cover", coverText(g.StoryCover("Made-up Story Laurel")),
		"its book has no cover of its own")
	add("Came with Volume 12, no placement (Myrtle)", "\"Not reached yet\"", coverText(g.StoryCover("Made-up Story Myrtle")),
		"borrowing a volume's cover also needs that volume reached (phase 5, 2a)")
	add("Its own cover, no book, no placement (Olive)", "its own cover", coverText(g.StoryCover("Made-up Story Olive")), "")
	add("Its own cover, Bypassed, placed after Volume 8 (Ivy)", "\"Not reached yet\"", coverText(g.StoryCover("Made-up Story Ivy")), "")

	all := w
	all.ShowAllCovers = true
	ga := reveal.New(all)
	add("\"Show all covers\": Holly, Myrtle, Ivy", "its book's cover · Volume 12's cover · its own cover",
		coverText(ga.StoryCover("Made-up Story Holly"))+" · "+coverText(ga.StoryCover("Made-up Story Myrtle"))+" · "+
			coverText(ga.StoryCover("Made-up Story Ivy")), "")
	add("\"Show all covers\": names and titles", "unchanged",
		map[bool]string{true: "unchanged", false: "changed"}[ga.Listed("hidden-person-1") == g.Listed("hidden-person-1") &&
			ga.Titles("Made-up Story Holly") == g.Titles("Made-up Story Holly") && ga.Titles("Volume 8") == g.Titles("Volume 8")], "")

	// Chapter titles.
	titles := func(works ...string) string {
		var out []string
		for _, wk := range works {
			out = append(out, onOff(g.Titles(wk)))
		}
		return strings.Join(out, " · ")
	}
	add("Chapter titles: started (Willow) · the queue's current item (Hazel) · placed after finished Volume 5 (Elm)",
		"shown · shown · shown", titles("Made-up Story Willow", "Made-up Story Hazel", "Made-up Story Elm"),
		"the current item is the queue's first item still to read (phase 5, 4a)")
	add("Chapter titles: placed after Volume 9 (Holly) · Bypassed (Ivy) · no placement (Cedar) · a parked map",
		"hidden · hidden · hidden · hidden", titles("Made-up Story Holly", "Made-up Story Ivy", "Made-up Story Cedar", ""), "")
	partNames := func(work string) string {
		parts := g.Parts(work, madeUpParts()[work])
		plain := make([]chapters.Part, len(parts))
		for i, p := range parts {
			plain[i] = p.Part
		}
		var out []string
		for i, p := range chapters.Build(journey.Work{ID: work, LastPage: 40}, plain).Parts {
			text := p.Name
			if parts[i].Title != "" {
				text += ": " + parts[i].Title
			}
			out = append(out, text)
		}
		return strings.Join(out, " · ")
	}
	add("A hidden map (Holly): titles and Other labels dropped", "Prologue · Other · Chapter 1", partNames("Made-up Story Holly"),
		"only kind, number and pages remain")
	add("A shown map (Willow)", "Prologue: Made-up title: Morning · Chapter 1: Made-up title: Rain", partNames("Made-up Story Willow"), "")

	// Every answer, searched for the canaries.
	planted, found, shown := revealScan(w)
	add("Hidden markers in every answer", fmt.Sprintf("0 of %d", planted), fmt.Sprintf("%d of %d", found, planted),
		"every listed name with its aliases and first seen, every story's names and cover, every book's cover, every map's parts")
	add("Listed names in those answers", "6 of 6", fmt.Sprintf("%d of 6", shown),
		"and the reverse: Juniper, Sorrel, Linden, Aspen, Rowan, Maple all show")
	return s
}

// revealScan writes out every answer the made-up world gives, as an API
// answer built through reveal would, and counts the canaries in it: how
// many were planted, how many got through, and how many listed names show.
func revealScan(w reveal.World) (planted, found, shown int) {
	g := reveal.New(w)
	parts := madeUpParts()
	var all, out strings.Builder
	for _, e := range w.Entities {
		all.WriteString(e.Name + strings.Join(e.Aliases, ""))
	}
	for _, ps := range parts {
		for _, p := range ps {
			all.WriteString(p.Title + p.Label)
		}
	}
	for _, e := range g.ListedEntities(reveal.Character) {
		fmt.Fprintf(&out, "%s|%s|%s\n", e.Name, strings.Join(g.Aliases(e.ID), ","), g.FirstSeen(e.ID))
	}
	for _, e := range g.ListedEntities(reveal.Location) {
		fmt.Fprintf(&out, "%s|%s|%s\n", e.Name, strings.Join(g.Aliases(e.ID), ","), g.FirstSeen(e.ID))
	}
	for _, e := range w.Entities {
		for _, text := range append([]string{e.Name}, e.Aliases...) {
			if id, ok := g.Lookup(text); ok {
				out.WriteString(id)
			}
		}
	}
	for _, st := range w.Stories {
		out.WriteString(strings.Join(g.ListedOn(st.Work), ","))
		fmt.Fprintf(&out, "%+v\n", g.StoryCover(st.Work))
	}
	for _, b := range w.Books {
		fmt.Fprintf(&out, "%+v\n", g.BookCover(b.ID))
	}
	for work, ps := range parts {
		for _, p := range g.Parts(work, ps) {
			out.WriteString(p.Title + "|" + p.Label + "\n")
		}
	}
	text := out.String()
	for _, name := range []string{"Juniper", "Sorrel", "Linden", "Aspen", "Rowan", "Maple"} {
		if strings.Contains(text, name+"|") {
			shown++
		}
	}
	return strings.Count(all.String(), canary), strings.Count(text, canary), shown
}
