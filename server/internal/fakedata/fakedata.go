// Package fakedata makes a small, made-up reading journey for tests and,
// later, design mockups (phase 7). Every name in it is invented; none comes
// from the books. Every value that must stay hidden at the made-up reading
// position (Volume 6, like Bobi's on 10 Dec 2026) carries a canary: the
// marker CANARY# and a number. A test that finds a canary in any answer has
// found a leak (D8, phase 5). Every kind of thing the reveal rules hide is
// there (phase 10): people and places met later, their aliases, a camp met
// later, a name Bobi hid by hand, chapter titles not reached, and arc and
// story-period names past the position. Covers come with the media service
// (phase 38).
//
// Generate builds the data in memory, always the same. Fill writes it into
// a database on top of the seeds; Reset takes it out again. Both refuse to
// run when the database holds any row the generator didn't make, so they can
// never touch Bobi's real data.
package fakedata

import (
	"fmt"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// Marker is written into every made-up row that has a free text field
// (notes, a session's note, a book's edition, a chapter map's research
// name), so the generator can tell its rows from real ones.
const Marker = "Made-up data (fakedata)"

// ArcSuffix ends every made-up arc, story-period and camp name: arcs and
// periods exist before the made-up data (seeds), and camps are never
// counted as real data, so Reset finds what it named by this suffix.
const ArcSuffix = " (made up)"

// Canary is the marker of a value that must stay hidden.
const Canary = "CANARY#"

// Position is the made-up reading position: Volumes 1–6 are read to their
// last page, so Volume 7 is reached and Volume 8 onwards is not.
const Position = 6

// JourneyStart is day 1 of the made-up journey (the seeded setting).
var JourneyStart = calendar.New(2026, 7, 1)

// Data is the made-up journey. People, stories and books refer to each other
// by their index in these lists; Fill turns indexes into IDs.
type Data struct {
	VolumePages map[int]int       // pages of Volumes 1–9
	ArcNames    map[int]string    // made-up names of Arcs 1–10
	PeriodNames map[string]string // made-up names of seeded story periods with none, by sort key
	Books       []Book
	People      []Person
	Stories     []Story
	Sessions    []Session
	Queue       []Item
	Maps        []ChapterMap
}

// Book is a made-up book (a publication).
type Book struct {
	Name     string
	Source   string // a seeded source type's name
	Number   int
	CameWith int // "came with Volume N", 0 for none
}

// Person is a made-up character, location or camp.
type Person struct {
	Kind        string // "character", "location" or "camp"
	Name        string
	Aliases     []string
	FirstVolume int    // 0 for none
	Visibility  string // "auto", "met" or "hidden" (hidden by Bobi)
	Hidden      bool   // must stay hidden at Position (its values carry canaries)
}

// Story is a made-up side story.
type Story struct {
	Title     string
	Status    string // the database's value: "completed", "upcoming"…
	BannerArc int
	SortKey   int
	Placement int    // "after Volume N", 0 for none
	Period    string // a seeded story period's sort key ("2.5")
	Pages     int
	Source    string // a seeded source type's name
	Book      int    // index into Books, -1 for none
	Camp      int    // index into the seeded camps (sorted by name), -1 for none
	OwnCamp   int    // index into People for a made-up camp, -1 for none
	Cast      []Link
	Rating    []string // v3: Character, World, Reach, Craft; nil when unrated
}

// Link puts a person in a story: characters are main or supporting.
type Link struct {
	Person int
	Main   bool
}

// Session is one logged reading: a volume (Volume > 0) or a story (Story >=
// 0), on journey day Day (0 is JourneyStart).
type Session struct {
	Day      int
	Volume   int
	Story    int
	From, To int
}

// Item is one queue entry: a volume (Volume > 0) or a story.
type Item struct {
	Volume  int
	Story   int
	Heading string
}

// ChapterMap is a book's parts: a volume's (Volume > 0) or a story's.
type ChapterMap struct {
	Volume int
	Story  int
	Key    string
	Track  bool
	Parts  []Part
}

// Part is one chapter part. Start is its first page.
type Part struct {
	Kind   string // "prologue", "chapter"…
	Number int    // chapters only
	Title  string
	Start  int
}

// FirstTextPage is the seeded first text page of a volume (01).
func FirstTextPage(volume int) int {
	switch volume {
	case 2:
		return 13
	case 3:
		return 14
	}
	return 1
}

// ArcFirstVolume is the first volume of each arc, as seeded (01).
var ArcFirstVolume = map[int]int{1: 1, 2: 2, 3: 4, 4: 10, 5: 16, 6: 21, 7: 26, 8: 34, 9: 39, 10: 44}

// canaries numbers the hidden values as they are made.
type canaries struct{ n int }

func (c *canaries) next(text string) string {
	c.n++
	return fmt.Sprintf("%s%d %s", Canary, c.n, text)
}

// Generate builds the made-up journey. It is the same on every call.
func Generate() Data {
	var c canaries
	d := Data{
		VolumePages: map[int]int{1: 252, 2: 288, 3: 300, 4: 270, 5: 284, 6: 312, 7: 296, 8: 290, 9: 318},
		ArcNames: map[int]string{
			1: "The Lantern Road" + ArcSuffix,
			2: "Ashgrove Nights" + ArcSuffix,
			3: "The Glass Tournament" + ArcSuffix,
		},
	}
	for n := 4; n <= 10; n++ {
		d.ArcNames[n] = c.next("arc name") + ArcSuffix
	}
	// The seeds name no story period past Arc 3 (phase 7); the one between
	// Arcs 4 and 5 gets a made-up name, which must stay hidden.
	d.PeriodNames = map[string]string{"4.5": c.next("period name") + ArcSuffix}

	d.Books = []Book{
		{Name: "Sample Short Story Collection 1", Source: "Tanpenshuu", Number: 1},
		{Name: "Sample Short Story Collection 2", Source: "Tanpenshuu", Number: 2},
		{Name: "Sample EX Volume 1", Source: "EX volume", Number: 1},
	}

	// People. Indexes: 0–11 visible characters, 12–13 met by hand, 14–19
	// hidden characters, 20–23 visible locations, 24–25 hidden locations,
	// 26 a character hidden by hand (met in Volume 3, but Bobi chose to hide
	// the name), 27 a camp met only in Volume 15.
	visible := []string{
		"Arlen Vantor", "Bexa Merrow", "Corwin Tallis", "Dalia Quenby", "Evrin Ashgrove", "Fenna Halloway",
		"Garrow Dunmore", "Hesta Brisk", "Ilan Corvale", "Jessamy Pike", "Korrin Wade", "Lusa Fenwick",
	}
	for i, name := range visible {
		p := Person{Kind: "character", Name: name, FirstVolume: 1 + i%Position, Visibility: "auto"}
		if i%3 == 0 {
			p.Aliases = []string{strings.Fields(name)[0] + " the Younger"}
		}
		d.People = append(d.People, p)
	}
	for _, name := range []string{"Mattias Rook", "Nerys Holt"} {
		d.People = append(d.People, Person{Kind: "character", Name: name, Visibility: "met"})
	}
	for i, name := range []string{"Orrin Vale", "Petra Lindqvist", "Quill Marrow", "Rhosyn Abbot", "Sable Wren", "Tobin Hale"} {
		p := Person{Kind: "character", Name: c.next(name), FirstVolume: 8 + 2*i, Visibility: "auto", Hidden: true}
		if i < 2 {
			p.Aliases = []string{c.next("alias")}
		}
		d.People = append(d.People, p)
	}
	for i, name := range []string{"Saltmere", "Brindle Hollow", "Oakhurst Ferry", "Glasswater"} {
		d.People = append(d.People, Person{Kind: "location", Name: name, FirstVolume: 1 + i, Visibility: "auto"})
	}
	for i, name := range []string{"Thornbury Keep", "Lake Ember"} {
		d.People = append(d.People, Person{Kind: "location", Name: c.next(name), FirstVolume: 12 + 3*i, Visibility: "auto", Hidden: true})
	}
	d.People = append(d.People,
		Person{Kind: "character", Name: c.next("Wynn Harrowgate"), FirstVolume: 3, Visibility: "hidden", Hidden: true},
		Person{Kind: "camp", Name: c.next("The Quiet Bell") + ArcSuffix, FirstVolume: 15, Visibility: "auto", Hidden: true},
	)

	// Stories. The first twelve are placed after Volumes 1–6 and read (one
	// bypassed, one dropped); story 10 is being read; 12–15 are upcoming.
	// Hidden people are in the upcoming ones, plus the name hidden by hand
	// in story 2 (read); story 13's camp is met later.
	titles := []string{
		"A Quiet Morning at Saltmere", "The Lantern Keeper's Errand", "Rain over Brindle Hollow", "The Borrowed Umbrella",
		"Letters from Oakhurst Ferry", "A Recipe for Glasswater Pie", "The Clockmaker's Holiday", "Snow on the Weir",
		"The Ferryman's Wager", "A Map with No Roads", "The Last Tea of Summer", "Paper Boats",
		"The Silver Thimble", "An Evening of Riddles", "The Kite Tournament", "Footsteps in the Archive",
	}
	banner := []int{1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3}
	placement := []int{1, 1, 2, 3, 3, 2, 3, 4, 5, 5, 6, 6, 7, 8, 9, 0}
	period := []string{"1", "1", "2", "2", "2", "2.5", "2.5", "3", "3", "3", "3", "3", "3", "3", "4.5", "99"}
	sources := []string{"Tanpenshuu", "Web novel", "EX volume", "Shop special"}
	hiddenCast := map[int][]Link{
		12: {{Person: 14, Main: true}, {Person: 24}},
		13: {{Person: 15, Main: true}, {Person: 16}},
		14: {{Person: 17, Main: true}, {Person: 18}, {Person: 25}},
		15: {{Person: 19, Main: true}},
	}
	crafts := []string{"-1.00", "-0.50", "0.00", "0.30", "0.50", "1.00"}
	for i, title := range titles {
		s := Story{
			Title: title, BannerArc: banner[i], SortKey: 10 * (i + 1), Placement: placement[i],
			Period: period[i], Pages: 20 + (i*13)%60, Source: sources[i%4], Book: -1, Camp: -1, OwnCamp: -1,
		}
		switch {
		case i == 5:
			s.Status = "bypassed"
		case i == 9:
			s.Status = "dropped"
		case i == 10:
			s.Status = "reading"
		case i >= 12:
			s.Status = "upcoming"
		default:
			s.Status = "completed"
		}
		switch s.Source {
		case "Tanpenshuu":
			s.Book = i % 2
		case "EX volume":
			s.Book = 2
		}
		if i%3 == 0 {
			s.Camp = i % 5
		}
		if i == 13 {
			s.OwnCamp = 27
		}
		s.Cast = []Link{{Person: i % 12, Main: true}, {Person: (i + 5) % 12}}
		if i%2 == 0 {
			s.Cast = append(s.Cast, Link{Person: 20 + (i/2)%4})
		}
		if i == 3 || i == 8 {
			s.Cast = append(s.Cast, Link{Person: 12 + i%2})
		}
		s.Cast = append(s.Cast, hiddenCast[i]...)
		if i == 2 {
			// The name hidden by hand sits between two shown ones, so a
			// leak through a list's positions would show.
			s.Cast = append(s.Cast[:1:1], append([]Link{{Person: 26}}, s.Cast[1:]...)...)
		}
		if s.Status == "completed" || s.Status == "dropped" {
			s.Rating = []string{
				fmt.Sprintf("%d.%d", (i*7)%50/10, (i*7)%10),
				fmt.Sprintf("%d.%d", (i*11)%50/10, (i*11)%10),
				fmt.Sprintf("%d.%d", (i*3)%50/10, (i*3)%10),
				crafts[i%6],
			}
		}
		d.Stories = append(d.Stories, s)
	}

	// The queue, in reading order: the history first, then what's next.
	vol := func(n int) Item { return Item{Volume: n, Story: -1} }
	story := func(i int) Item { return Item{Story: i} }
	d.Queue = []Item{
		vol(1), {Story: 0, Heading: "Read after Volume 1"}, story(1),
		vol(2), story(2), vol(3), story(3), story(4), story(5), story(6),
		vol(4), story(7), vol(5), story(8), story(9),
		vol(6), story(11), {Story: 10, Heading: "Now"},
		{Volume: 7, Story: -1, Heading: "Next"}, story(12), vol(8), story(13), vol(9), story(14), story(15),
	}
	d.Sessions = readThrough(d)

	// Chapter maps: Volume 7 is reached, so its titles show; Volume 8's and
	// story 14's (upcoming, after a volume not finished, not the current
	// item) stay hidden.
	visibleTitles := []string{"The Long Road", "Ashes and Ink", "A Door in the Hill", "The Second Bell", "Morning Again"}
	d.Maps = append(d.Maps, ChapterMap{Volume: 7, Story: -1, Key: "volume-7", Parts: parts(visibleTitles, d.VolumePages[7])})
	var hidden []string
	for i := 0; i < 5; i++ {
		hidden = append(hidden, c.next("chapter title"))
	}
	d.Maps = append(d.Maps, ChapterMap{Volume: 8, Story: -1, Key: "volume-8", Parts: parts(hidden, d.VolumePages[8])})
	hidden = nil
	for i := 0; i < 3; i++ {
		hidden = append(hidden, c.next("chapter title"))
	}
	d.Maps = append(d.Maps,
		ChapterMap{Story: 14, Key: "entry-made-up-14", Track: true, Parts: parts(hidden, d.Stories[14].Pages)},
		ChapterMap{Story: 1, Key: "entry-made-up-1", Track: true, Parts: parts([]string{"Before Dawn", "The Errand", "Home"}, d.Stories[1].Pages)},
	)
	return d
}

// parts makes a prologue and numbered chapters with the given titles, their
// starts spread over the book.
func parts(titles []string, pages int) []Part {
	out := make([]Part, len(titles))
	for i, t := range titles {
		out[i] = Part{Kind: "chapter", Number: i, Title: t, Start: 1 + i*pages/len(titles)}
		if i == 0 {
			out[i].Kind, out[i].Number = "prologue", 0
		}
	}
	return out
}

// readThrough logs the queue's items in order, a few pages a day with a rest
// day now and then: Volumes 1–6 and the read stories to their last page,
// the dropped story and the story being read half-way. Nothing after the
// current item is read.
func readThrough(d Data) []Session {
	var out []Session
	day, left := 0, dailyPages(0)
	for _, it := range d.Queue {
		first, last := 1, 0
		if it.Volume > 0 {
			if it.Volume > Position {
				break
			}
			first, last = FirstTextPage(it.Volume), d.VolumePages[it.Volume]
		} else {
			s := d.Stories[it.Story]
			switch s.Status {
			case "bypassed":
				continue
			case "upcoming":
				return out
			case "dropped", "reading":
				last = s.Pages / 2
			default:
				last = s.Pages
			}
		}
		for page := first; page <= last; {
			take := min(left, last-page+1)
			s := Session{Day: day, Volume: it.Volume, Story: it.Story, From: page, To: page + take - 1}
			if it.Volume > 0 {
				s.Story = -1
			}
			out = append(out, s)
			page += take
			left -= take
			if left == 0 {
				day++
				if day%6 == 5 { // a rest day
					day++
				}
				left = dailyPages(day)
			}
		}
	}
	return out
}

func dailyPages(day int) int { return 12 + (day*7)%25 }

// Canaries lists every hidden value's text, in the order it was made.
func (d Data) Canaries() []string {
	var out []string
	add := func(s string) {
		if strings.Contains(s, Canary) {
			out = append(out, s)
		}
	}
	for n := 1; n <= 10; n++ {
		add(d.ArcNames[n])
	}
	for _, name := range d.PeriodNames {
		add(name)
	}
	for _, p := range d.People {
		add(p.Name)
		for _, a := range p.Aliases {
			add(a)
		}
	}
	for _, m := range d.Maps {
		for _, p := range m.Parts {
			add(p.Title)
		}
	}
	return out
}
