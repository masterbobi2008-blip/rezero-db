package views

import (
	"cmp"
	"slices"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
)

// The Camps page (phase 58, docs/design/camps-picks.md): every camp a shelf,
// every side story one book on exactly one of them. Nothing is saved here;
// the camp is set on the story.
//
// A story whose camp isn't listed (not met yet, or hidden) stands under "No
// camp yet", exactly as Side content's filter has it, and nothing says that
// there is more. An unlisted camp isn't sent, not even as an empty shelf.

const (
	// noCampID opens and filters the stories without a camp.
	noCampID = "none"
	noCamp   = "No camp yet"
	// ownShelf is from how many stories on a camp of his own gets a shelf of
	// its own (settled before the run, 7).
	ownShelf = 12
)

// The books, in pixels (picks, "The books").
const (
	lowestBook    = 18
	bookGrowth    = 28  // what the longest book adds
	longestBook   = 200 // pages; a longer story isn't taller
	leftOutHeight = 26  // the tallest one left out
)

type camp struct {
	name    string
	stories []Story // in story order
	shelf   api.CampShelf
}

// Camps is the Camps page.
func (w *World) Camps() api.CampsView {
	stories, order := w.nameStories()
	v := api.CampsView{Shelves: []api.CampShelf{}, Stories: stories}
	if len(stories) == 0 {
		return v
	}
	byID, seeded := map[string]*camp{}, map[string]bool{}
	for _, e := range w.d.Entities {
		seeded[e.ID] = e.Seeded
	}
	var fixed, own []*camp
	for _, e := range w.gate.ListedEntities(reveal.Camp) {
		c := &camp{name: e.Name, shelf: api.CampShelf{Id: e.ID, Name: e.Name}}
		byID[e.ID] = c
		if seeded[e.ID] {
			fixed = append(fixed, c)
		} else {
			own = append(own, c)
		}
	}
	none, inCamp := &camp{name: noCamp, shelf: api.CampShelf{Id: noCampID, Name: noCamp}}, 0
	for _, s := range w.d.Stories {
		if c := byID[s.Camp]; c != nil {
			c.stories = append(c.stories, s)
			inCamp++
		} else {
			none.stories = append(none.stories, s)
		}
	}
	v.Line = campsLine(len(stories), inCamp)
	if inCamp == 0 {
		v.Note = some("You set a camp when you edit a story.")
		v.Shelves = append(v.Shelves, w.campShelf(none, stories, order))
		return v
	}

	longest := func(a, b *camp) int {
		return cmp.Or(cmp.Compare(len(b.stories), len(a.stories)), byTitle(a.name, a.shelf.Id, b.name, b.shelf.Id))
	}
	slices.SortFunc(fixed, longest)
	slices.SortFunc(own, longest)
	alone, small := fixed, []*camp{}
	for _, c := range own {
		switch n := len(c.stories); {
		case n >= ownShelf:
			alone = append(alone, c)
		case n > 0:
			small = append(small, c)
		}
	}
	mine := len(small)
	if len(none.stories) > 0 {
		if mine > 0 {
			small = append(small, none)
		} else {
			alone = append(alone, none)
		}
	}
	for _, c := range alone {
		v.Shelves = append(v.Shelves, w.campShelf(c, stories, order))
	}
	if mine > 0 {
		v.Together = &api.CampsTogether{Words: count(mine, "camp") + " of your own", Shelves: []api.CampShelf{}}
		for _, c := range small {
			v.Together.Shelves = append(v.Together.Shelves, w.campShelf(c, stories, order))
		}
	}
	return v
}

// campsLine is "106 stories, 99 of them in a camp".
func campsLine(n, in int) string {
	switch {
	case in == 0:
		return storiesText(n) + ", none in a camp yet"
	case in == n && n == 1:
		return "1 story, in a camp"
	case in == n:
		return storiesText(n) + ", all of them in a camp"
	}
	return storiesText(n) + ", " + whole(in) + " of them in a camp"
}

func (w *World) campShelf(c *camp, stories []api.NameStory, order map[string]int) api.CampShelf {
	out := c.shelf
	out.Words, out.Books = "no story", []api.CampBook{}
	if len(c.stories) == 0 {
		return out
	}
	in := []inStory{}
	for _, s := range c.stories {
		at := order[s.Work]
		in = append(in, inStory{work: s.Work})
		out.Books = append(out.Books, api.CampBook{Story: at, Height: w.heightOf(s.Work, stories[at].Part)})
	}
	slices.SortStableFunc(out.Books, func(a, b api.CampBook) int {
		return cmp.Compare(shelfPart(stories[a.Story].Part), shelfPart(stories[b.Story].Part))
	})
	bestFirst(in, stories, order)
	o := w.openedName(in, order)
	left := api.CampLeft{State: api.Nothing, Words: "Nothing left"}
	spoken := "nothing left"
	switch {
	case o.left > 0:
		left = api.CampLeft{State: api.Some, Words: whole(o.left) + " to read"}
		spoken = left.Words
	case o.done == len(in):
		left = api.CampLeft{State: api.AllRead, Words: "All read"}
		spoken = "all read"
	}
	out.Words = storiesText(len(in))
	out.Left, out.Label = &left, some(c.name+", "+out.Words+", "+spoken)
	out.Share, out.Average, out.Opened = &o.share, o.shown, &o.opened
	return out
}

// shelfPart is where a book stands: read, still to read, left out.
func shelfPart(p api.NameStoryPart) int {
	switch p {
	case api.NameStoryPartRead:
		return 0
	case api.NameStoryPartToRead:
		return 1
	}
	return 2
}

func (w *World) heightOf(work string, part api.NameStoryPart) int {
	pages := 0
	if book, ok := w.asWork(work); ok {
		pages = w.progress(book).TextPages
	}
	h := campBookHeight(pages)
	if part == api.NameStoryPartLeftOut {
		return min(h, leftOutHeight)
	}
	return h
}

// campBookHeight is 18 px plus 28 px times the square root of the share of 200
// pages, to the nearest pixel. It finds the pixel by comparing squares, so it
// is exact: n is the nearest one while (n − ½)² ≤ 28² × pages ÷ 200.
func campBookHeight(pages int) int {
	pages = max(0, min(pages, longestBook))
	n := 0
	for (2*n+1)*(2*n+1)*longestBook <= 4*bookGrowth*bookGrowth*pages {
		n++
	}
	return lowestBook + n
}
