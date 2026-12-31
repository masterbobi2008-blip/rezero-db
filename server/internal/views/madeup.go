package views

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// MadeUp builds the generator's made-up journey (internal/fakedata) in
// memory, the way Fill writes it on top of the seeds, so the views and the
// dev page can be tested without a database. The database test
// (db_test.go) runs the same checks on the same journey read back through
// the real queries.
//
// The seeds here are stand-ins with made-up names (camps "Camp A"…); the
// rubric versions have the seeded codes, ranges and roles.
func MadeUp() *Data {
	g := fakedata.Generate()
	d := &Data{
		Settings: Settings{ID: "settings", Version: 1, JourneyStart: fakedata.JourneyStart, StatsFromDay: 1, ListDensity: "comfortable", EnglishVolumes: 30},
		Periods:  map[string]Period{}, SourceTypes: map[string]string{}, Books: map[string]Book{},
		Works: map[string]Work{}, Links: map[string][]Link{}, Files: map[string][]File{},
		Maps: map[string]Map{}, Ratings: map[string][]Rating{},
	}
	arcOf := func(volume int) int {
		arc := 1
		for a := 1; a <= 10; a++ {
			if fakedata.ArcFirstVolume[a] <= volume {
				arc = a
			}
		}
		return arc
	}
	for a := 1; a <= 10; a++ {
		d.Arcs = append(d.Arcs, Arc{Number: a, Name: g.ArcNames[a]})
	}
	for n := 1; n <= 46; n++ {
		book := fmt.Sprintf("volume-book-%d", n)
		// A volume past the next one shows neither its notes nor its edition.
		note := "Made-up words about the volume"
		if n > fakedata.Position+1 {
			note = fakedata.Canary + "volume " + strconv.Itoa(n)
		}
		d.Books[book] = Book{ID: book, Name: fmt.Sprintf("Sample Volume %d", n), SourceType: "type-volume", Edition: note}
		d.Volumes = append(d.Volumes, Volume{
			Number: n, Arc: arcOf(n), Work: fmt.Sprintf("volume-%d", n),
			Pages: g.VolumePages[n], FirstTextPage: fakedata.FirstTextPage(n), Book: book, Notes: note,
		})
	}
	for _, t := range []string{"Tanpenshuu", "Web novel", "EX volume", "Shop special"} {
		d.SourceTypes["type-"+t] = t
		d.SourceOrder = append(d.SourceOrder, "type-"+t)
	}
	d.SourceTypes["type-volume"] = "Included with LN volume"
	d.SourceOrder = append(d.SourceOrder, "type-volume")
	for _, key := range []string{"1", "2", "2.5", "3", "4.5", "99"} {
		kind := "arc"
		switch key {
		case "2.5", "4.5":
			kind = "interlude"
		case "99":
			kind = "if_route"
		}
		name := g.PeriodNames[key]
		if k := rounding.MustParse(key); k.LessThan(decimal.NewFromInt(4)) {
			name = "Made-up period " + key
		}
		d.Periods["period-"+key] = Period{Name: name, Kind: kind, SortKey: rounding.MustParse(key)}
	}
	for i, b := range g.Books {
		id := fmt.Sprintf("book-%d", i)
		d.Books[id] = Book{ID: id, Name: b.Name, SourceType: "type-" + b.Source, Number: b.Number, CameWith: b.CameWith}
	}
	camps := []string{"camp-a", "camp-b", "camp-c", "camp-d", "camp-e"}
	for i, c := range camps {
		d.Entities = append(d.Entities, Entity{ID: c, Kind: "camp", Name: "Camp " + string(rune('A'+i)), Visibility: "met", Seeded: true})
	}
	for i, p := range g.People {
		d.Entities = append(d.Entities, Entity{
			ID: fmt.Sprintf("person-%d", i), Kind: p.Kind, Name: p.Name, Aliases: p.Aliases,
			FirstVolume: p.FirstVolume, Visibility: p.Visibility, FromMasterList: p.FromMasterList,
		})
	}
	v3 := Rubric{ID: "v3", Code: "v3", Name: "Sidecontent Rating Index v3", Status: "current", Formula: "v3", Decimals: 2, Version: 1, Introduced: calendar.MustParse("2026-11-28"),
		Components: []Component{
			{ID: "v3-character", Code: "character", Name: "Character", Role: "yield", Min: decimal.Zero, Max: decimal.NewFromInt(5), Version: 1,
				Items: rubricItems("Focus 0.50", "Interiority 0.75", "New (canon) 1.00", "Pressure 1.25", "Origin 1.50"),
				Note:  "Substance adds −0.25 to +0.25, by page share."},
			{ID: "v3-world", Code: "world", Name: "World", Role: "yield", Min: decimal.Zero, Max: decimal.NewFromInt(5), Version: 1,
				Items: rubricItems("Detail 0.50", "Explained 0.75", "New (canon) 1.00", "History 1.25", "Rules 1.50"),
				Note:  "Substance adds −0.25 to +0.25, by page share."},
			{ID: "v3-reach", Code: "reach", Name: "Reach", Role: "yield", Min: decimal.Zero, Max: decimal.NewFromInt(5), Version: 1,
				Items: rubricItems("Anchored 0.50", "Linked 0.75", "Bridges 1.00", "Reframes 1.25", "Required 1.50"),
				Note:  "All but Anchored need canon. Substance adds −0.25 to +0.25, by page share."},
			{ID: "v3-craft", Code: "craft", Name: "Craft", Role: "modifier", Min: decimal.NewFromInt(-3), Max: decimal.NewFromInt(1), Version: 1,
				Items: rubricItems("Fanservice premise -1.00", "Out of character -1.00", "Tropes, up to -1.00", "Amplified 0.50", "Elevated 0.50"),
				Note:  "Elevated needs Amplified. Translation quality never counts."},
		}}
	v2 := Rubric{ID: "v2", Code: "v2", Name: "The Observer's Refined Index v2", Status: "archived", Formula: "v2", Decimals: 1, Version: 1,
		Components: []Component{
			{ID: "v2-psychology", Code: "psychology", Name: "Psychology", Role: "additive", Min: decimal.Zero, Max: rounding.MustParse("4.5")},
			{ID: "v2-lore", Code: "lore", Name: "Lore", Role: "additive", Min: decimal.Zero, Max: rounding.MustParse("4.5")},
			{ID: "v2-delivery", Code: "delivery", Name: "Delivery", Role: "additive", Min: decimal.NewFromInt(-3), Max: decimal.NewFromInt(1)},
		}}
	d.Rubrics = []Rubric{v2, v3}

	workOf := func(volume, story int) string {
		if volume > 0 {
			return fmt.Sprintf("volume-%d", volume)
		}
		return fmt.Sprintf("story-%d", story)
	}
	for i, s := range g.Stories {
		id := workOf(0, i)
		book := ""
		if s.Book >= 0 {
			book = fmt.Sprintf("book-%d", s.Book)
		}
		d.Works[id] = Work{ID: id, Kind: "side_story", Title: s.Title, Pages: s.Pages, FirstTextPage: 1, Book: book, Notes: fakedata.Marker}
		camp := ""
		if s.Camp >= 0 {
			camp = camps[s.Camp]
		}
		if s.OwnCamp >= 0 {
			camp = fmt.Sprintf("person-%d", s.OwnCamp)
		}
		d.Stories = append(d.Stories, Story{
			Work: id, Version: 1, Status: s.Status, BannerArc: s.BannerArc, Period: "period-" + s.Period,
			Placement: s.Placement, SourceType: "type-" + s.Source, Camp: camp,
			FocusNote: "Made-up focus note", RatingNote: s.Reason, Confirmed: true,
		})
		for _, l := range s.Cast {
			p := g.People[l.Person]
			role := ""
			if p.Kind == "character" {
				role = "supporting"
				if l.Main {
					role = "main"
				}
			}
			d.Links[id] = append(d.Links[id], Link{Entity: fmt.Sprintf("person-%d", l.Person), Kind: p.Kind, Role: role})
		}
	}
	lastDay := map[int]int{}
	for i, s := range g.Sessions {
		d.Sessions = append(d.Sessions, Session{
			ID: fmt.Sprintf("session-%d", i), Date: fakedata.JourneyStart.AddDays(s.Day),
			Work: workOf(s.Volume, s.Story), From: s.From, To: s.To,
		})
		if s.Story >= 0 && s.Volume == 0 {
			lastDay[s.Story] = s.Day
		}
	}
	for i, s := range g.Stories {
		id := workOf(0, i)
		for _, r := range []struct {
			rubric Rubric
			typed  []string
		}{{v2, s.RatingV2}, {v3, s.Rating}} {
			if r.typed == nil {
				continue
			}
			values := map[string]decimal.Decimal{}
			for j, v := range r.typed {
				values[r.rubric.Components[j].ID] = rounding.MustParse(v)
			}
			d.Ratings[id] = append(d.Ratings[id], Rating{ID: "rating-" + r.rubric.ID + "-" + strconv.Itoa(i), Rubric: r.rubric.ID, RatedOn: fakedata.JourneyStart.AddDays(lastDay[i]), Values: values})
		}
	}
	for i, it := range g.Queue {
		d.Queue = append(d.Queue, QueueEntry{ID: fmt.Sprintf("entry-%d", i), Key: decimal.NewFromInt(int64(10 * (i + 1))), Work: workOf(it.Volume, it.Story), Heading: it.Heading, Note: fakedata.Marker})
	}
	for _, m := range g.Maps {
		mp := Map{ID: "map-" + m.Key, Track: m.Track}
		for i, p := range m.Parts {
			mp.Parts = append(mp.Parts, Part{
				ID: fmt.Sprintf("part-%s-%d", m.Key, i), Version: 1, Position: i, Kind: p.Kind, Number: p.Number, Title: p.Title, Start: p.Start,
			})
		}
		if m.Name != "" {
			d.Parked = append(d.Parked, ParkedMap{ID: mp.ID, Name: m.Name, Parts: mp.Parts})
			continue
		}
		d.Maps[workOf(m.Volume, m.Story)] = mp
	}
	for _, l := range g.Library {
		s := LibraryStory{
			Number: l.Number, ID: fmt.Sprintf("library-%d", l.Number), Title: l.Title, Arc: l.Arc,
			Translation: l.Translation, AppTitle: l.AppTitle,
		}
		for _, c := range l.Chapters {
			s.Chapters = append(s.Chapters, LibraryChapter{Title: c.Title, Arc: c.Arc})
		}
		for _, p := range l.PDFs {
			s.PDFs = append(s.PDFs, LibraryPDF{
				Arc: p.Arc, Chapters: p.Chapters, Pages: p.Pages, Estimate: p.Estimate, Starts: p.Starts, DriveID: p.Drive,
			})
		}
		for _, t := range l.Texts {
			s.Texts = append(s.Texts, LibraryText{Credit: t.Kind == "credit", Chapter: t.Chapter, Text: t.Text})
		}
		d.Library = append(d.Library, s)
	}
	return d
}

// rubricItems reads "New (canon) 1.00": a name and what it is worth.
func rubricItems(typed ...string) []RubricItem {
	items := make([]RubricItem, len(typed))
	for i, s := range typed {
		at := strings.LastIndex(s, " ")
		items[i] = RubricItem{Name: s[:at], Worth: rounding.MustParse(s[at+1:])}
	}
	return items
}
