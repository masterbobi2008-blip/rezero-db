package views

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// The Volumes pages on the made-up journey (phase 45): Volumes 1 to 6 are read,
// Volume 7 is next, Volume 8 onwards isn't reached.

func volumeOf(t *testing.T, w *World, n int) api.VolumeView {
	t.Helper()
	v, err := w.Volume(n)
	if err != nil {
		t.Fatalf("Volume %d: %v", n, err)
	}
	return v
}

func titles(items []api.VolumeAfterItem) []string {
	out := []string{}
	for _, it := range items {
		out = append(out, it.Title)
	}
	return out
}

func TestTheVolumesPage(t *testing.T) {
	v := Build(MadeUp(), testNow).Volumes()
	if v.Title != "6 of 30 volumes read" || v.Line != "Volume 7 is next · 1,681 mainline pages read" || v.At != 7 {
		t.Errorf("%q, %q, at %d", v.Title, v.Line, v.At)
	}
	books, states := 0, map[api.VolumeState]int{}
	for _, arc := range v.Shelf {
		for _, b := range arc.Books {
			books++
			states[b.State]++
			if b.Number != books {
				t.Errorf("book %d stands at place %d", b.Number, books)
			}
			if n := b.Height.Value().IntPart(); n < 86 || n > 100 {
				t.Errorf("Volume %d stands %s%% tall", b.Number, b.Height)
			}
		}
	}
	if books != 30 || states[api.VolumeStateFinished] != 6 || states[api.VolumeStateNext] != 1 || states[api.VolumeStateReading] != 0 {
		t.Errorf("%d books: %v", books, states)
	}
	// Volume 1 is the thinnest (86%), Volume 6 the thickest (100%).
	if thin, thick := v.Shelf[0].Books[0].Height, v.Shelf[2].Books[2].Height; thin.String() != "86" || thick.String() != "100" {
		t.Errorf("heights %s and %s", thin, thick)
	}
	if len(v.Arcs) != 3 || v.Arcs[0].Open || v.Arcs[1].Open || !v.Arcs[2].Open {
		t.Fatalf("arcs %+v", v.Arcs)
	}
	if v.Arcs[0].Line != "1 of 1 read · 252 pages · 11 days" {
		t.Errorf("Arc 1 %q", v.Arcs[0].Line)
	}
	if v.Ahead == nil || v.Ahead.Label != "Arcs 4 to 7" || v.Ahead.Line != "Volumes 10 to 30 · not reached yet" || len(v.Ahead.Arcs) != 4 {
		t.Errorf("ahead %+v", v.Ahead)
	}
	rows := v.Arcs[2].Volumes
	if r := rows[2]; r.Status != "Finished" || r.Line != "312 pages" || r.Fill != nil {
		t.Errorf("Volume 6's row %+v", r)
	}
	if r := rows[3]; r.Status != "Next" || r.Line != "296 pages" {
		t.Errorf("Volume 7's row %+v", r)
	}
	if r := rows[4]; r.Status != "Not reached yet" || r.Line != "" {
		t.Errorf("Volume 8's row %+v", r)
	}
}

// reading adds a session of Volume 7: it is being read, and Volume 8 is next.
func reading(d *Data, from, to int) *Data {
	d.Sessions = append(d.Sessions, Session{ID: "session-now", Date: calendar.InSofia(testNow), Work: "volume-7", From: from, To: to})
	return d
}

func TestTheVolumeBeingRead(t *testing.T) {
	w := Build(reading(MadeUp(), 1, 74), testNow)
	v := w.Volumes()
	if v.Title != "6 of 30 volumes read" || v.Line != "Reading Volume 7 · 1,755 mainline pages read" || v.At != 7 || !v.Arcs[2].Open {
		t.Errorf("%q, %q", v.Title, v.Line)
	}
	if r := v.Arcs[2].Volumes[3]; r.Status != "Reading now" || r.Line != "74 of 296 pages" || r.Fill == nil || r.Fill.String() != "0.25" {
		t.Errorf("its row %+v", r)
	}
	if v.Shelf[2].Books[4].State != api.VolumeStateNext {
		t.Error("Volume 8 isn't the next book")
	}
	p := volumeOf(t, w, 7)
	if p.Status != "Reading now · 74 of 296 pages" || !p.CanLog || p.Chapters == nil || p.Chapters.State != api.VolumeChaptersStateComplete {
		t.Fatalf("its page %+v", p)
	}
	started, later := 0, 0
	for i, part := range p.Chapters.Parts {
		if part.State == api.VolumePartStateCurrent && (i != p.Chapters.Open || !strings.HasSuffix(*part.Line, "to its end")) {
			t.Errorf("the current part %+v", part)
		}
		if part.Title != nil {
			started++
		}
		if part.Title == nil && part.Line != nil && *part.Line == "Not read yet" {
			later++
		}
	}
	if started == 0 || later == 0 || started+later != len(p.Chapters.Parts) {
		t.Errorf("%d parts with a title, %d not started, of %d", started, later, len(p.Chapters.Parts))
	}
	// The one after it: an invitation, but it can't be logged or read about.
	if next := volumeOf(t, w, 8); next.Title != "Volume 8 is next" || next.CanLog || next.MoreEdit || len(next.Details) != 0 || next.Cover.Shown {
		t.Errorf("Volume 8 %+v", next)
	}
}

func TestAFinishedVolumesChapters(t *testing.T) {
	d := reading(reading(MadeUp(), 1, 60), 61, 296)
	d.Sessions[len(d.Sessions)-2].Date = d.Sessions[len(d.Sessions)-1].Date.AddDays(-1)
	c := volumeOf(t, Build(d, testNow), 7).Chapters
	if c.Total == nil || *c.Total != "296 pages in 2 days · 148.0 a day" || c.Open != 0 {
		t.Fatalf("total %v, open %d", c.Total, c.Open)
	}
	finishing := 0
	for _, p := range c.Parts {
		if p.State != api.VolumePartStateFinished || p.Title == nil || len(p.Days) == 0 {
			t.Errorf("a part %+v", p)
		}
		for _, day := range p.Days {
			if day.Finished {
				finishing++
				if !strings.HasSuffix(day.Said, ", finished") {
					t.Errorf("a day %+v", day)
				}
			}
		}
		if p.Days[len(p.Days)-1].Month == nil {
			t.Error("the last day has no month after it")
		}
	}
	if finishing != len(c.Parts) {
		t.Errorf("%d finishing days for %d parts", finishing, len(c.Parts))
	}
}

func TestOneVolume(t *testing.T) {
	w := Build(MadeUp(), testNow)
	six := volumeOf(t, w, 6)
	facts := map[string]string{}
	for _, f := range six.Facts {
		facts[f.Label] = f.Value
	}
	if facts["State"] != "Finished" || facts["Read"] != "27 Sep – 14 Oct 2026" || facts["Pages"] != "312" || facts["Days read"] != "15" || facts["Pages a day"] != "20.8" {
		t.Errorf("facts %v", facts)
	}
	if got := titles(six.Stories.Items); !slices.Equal(got, []string{"Paper Boats", "The Last Tea of Summer"}) || six.Stories.Note != "2 stories" {
		t.Errorf("after Volume 6: %v, %q", got, six.Stories.Note)
	}
	if it := six.Stories.Items[1]; it.Kind != api.VolumeAfterItemKindReading || !strings.HasPrefix(it.Line, "15 of 30 pages · done by ") {
		t.Errorf("the story being read %+v", it)
	}
	if volumeOf(t, w, 1).Before != nil || volumeOf(t, w, 30).After != nil {
		t.Error("there is a volume before the first or after the last")
	}
	seven := volumeOf(t, w, 7)
	if seven.Title != "Volume 7 is next" || seven.Stories.CanAdd || seven.Chapters != nil || seven.Queue == nil || seven.Queue.Planned == nil || seven.Stories.Note != "1 in your queue" {
		t.Errorf("Volume 7 %+v", seven)
	}
	// Past the next one: its number, its pages, its place in the queue.
	eight := volumeOf(t, w, 8)
	if eight.Status != "Not reached yet" || eight.CanLog || len(eight.Facts)+len(eight.Details)+len(eight.Addable) != 0 || eight.Chapters != nil ||
		eight.Edit.Notes != "" || eight.Edit.Edition != "" || eight.MoreEdit || *eight.Pages != "290 pages" {
		t.Errorf("Volume 8 %+v", eight)
	}
	for _, n := range []int{0, -1, 31, 46} {
		if _, err := w.Volume(n); !errors.Is(err, ErrNotFound) {
			t.Errorf("Volume %d: %v", n, err)
		}
	}
}

// Without the volume's own pages, the dates after it would all be too early.
func TestNoDatesAfterAVolumeWithoutPages(t *testing.T) {
	d := MadeUp()
	d.Volumes[6].Pages = 0
	v := volumeOf(t, Build(d, testNow), 7)
	if v.Queue == nil || v.Queue.Planned != nil || v.Pages != nil {
		t.Errorf("its queue %+v", v.Queue)
	}
	if line := v.Stories.Items[0].Line; line != "56 pages" {
		t.Errorf("a story after it says %q", line)
	}
}

// Every story stands after one volume at most, whatever the queue and the log say.
func TestEachStoryStandsOnce(t *testing.T) {
	w := Build(MadeUp(), testNow)
	seen := map[string]int{}
	for n := 1; n <= 30; n++ {
		v := volumeOf(t, w, n)
		if v.State == api.VolumeStateAhead {
			// A volume not reached says nothing of what is queued after it.
			if v.Stories != nil || len(v.Addable) > 0 || v.Chapters != nil || len(v.Details) > 0 {
				t.Errorf("Volume %d says more than its number: %+v", n, v)
			}
			continue
		}
		for _, it := range v.Stories.Items {
			if was, ok := seen[it.Id]; ok {
				t.Errorf("%s stands after Volume %d and Volume %d", it.Title, was, n)
			}
			seen[it.Id] = n
		}
		for _, a := range v.Addable {
			if slices.ContainsFunc(v.Stories.Items, func(it api.VolumeAfterItem) bool { return it.Id == a.Id }) {
				t.Errorf("%s can be added where it is", a.Title)
			}
		}
	}
}

// itemsAfter is what stands after a volume, also one whose page doesn't say it.
func itemsAfter(w *World, n int) []api.VolumeAfterItem {
	list := w.listed()
	return w.volumeAfter(list[slices.IndexFunc(list, func(c volumeCard) bool { return c.Number == n })], list).Items
}

// --- The saves' plans ---------------------------------------------------------

func storyID(t *testing.T, d *Data, title string) string {
	t.Helper()
	for id, w := range d.Works {
		if w.Title == title {
			return id
		}
	}
	t.Fatalf("no story %q", title)
	return ""
}

// apply does to the data what the save does to the database.
func apply(d *Data, p PlacePlan) {
	for i := range d.Stories {
		if d.Stories[i].Work == p.Work {
			d.Stories[i].ReadAfter, d.Stories[i].ReadNone = p.New.Volume, p.New.None
		}
	}
	d.Queue = slices.DeleteFunc(d.Queue, func(e QueueEntry) bool { return e.ID == p.Old.Entry })
	if p.New.Key.Valid {
		id := p.Old.Entry
		if id == "" {
			id = "entry-new"
		}
		d.Queue = append(d.Queue, QueueEntry{ID: id, Key: p.New.Key.Decimal, Work: p.Work})
	}
	slices.SortFunc(d.Queue, func(a, b QueueEntry) int { return a.Key.Cmp(b.Key) })
}

func TestMovingAStoryAndPuttingItBack(t *testing.T) {
	cases := []struct {
		name, title   string
		open, from    int
		to            int
		message       string
		inQueueBefore bool
	}{
		{"a finished story to another volume", "Paper Boats", 6, 6, 5, "Moved after Volume 5", false},
		{"a finished story to none", "Paper Boats", 6, 6, 0, "Moved to no volume", false},
		{"the story being read", "The Last Tea of Summer", 6, 6, 4, "Moved after Volume 4", true},
		{"a story that has no volume", "A Recipe for Glasswater Pie", 6, 0, 6, "Added after Volume 6", false},
		{"an unread story within the queue", "The Silver Thimble", 7, 7, 9, "Moved after Volume 9", true},
		{"an unread story to the volume he is at", "Footsteps in the Archive", 9, 9, 6, "Moved after Volume 6", true},
		{"an unread story added to a finished volume", "An Evening of Riddles", 3, 8, 3, "Moved after Volume 3", true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			d := MadeUp()
			id := storyID(t, d, c.title)
			before := titles(itemsAfter(Build(d, testNow), c.open))
			queueBefore := slices.Clone(d.Queue)
			p, err := Build(d, testNow).PlanMove(c.open, id, c.from, c.to)
			if err != nil {
				t.Fatal(err)
			}
			if p.Message != c.message || !p.Changes() || (p.Old.Entry != "") != c.inQueueBefore {
				t.Errorf("plan %+v", p)
			}
			undo := p.Undo()
			apply(d, p)
			w := Build(d, testNow)
			if got := w.storyVolume(w.storyByWork[id]); got != c.to {
				t.Errorf("it stands after Volume %d, want %d", got, c.to)
			}
			if c.to > 0 {
				items := itemsAfter(w, c.to)
				if it := items[len(items)-1]; w.storyByWork[id].Status == "upcoming" && it.Id != id {
					t.Errorf("it isn't the last one after Volume %d: %v", c.to, titles(items))
				}
			}
			// Undo: everything as it was, the queue's order too.
			back, err := w.PlanPutBack(c.open, *undo)
			if err != nil {
				t.Fatal(err)
			}
			apply(d, back)
			if !slices.EqualFunc(d.Queue, queueBefore, func(a, b QueueEntry) bool { return a.Work == b.Work && a.Key.Equal(b.Key) }) {
				t.Error("the queue isn't as it was")
			}
			if after := titles(itemsAfter(Build(d, testNow), c.open)); !slices.Equal(after, before) {
				t.Errorf("after the undo: %v, before: %v", after, before)
			}
		})
	}
}

// An unread story that isn't in the queue is put there when it is added.
func TestAddingAnUnreadStoryQueuesIt(t *testing.T) {
	d := MadeUp()
	id := storyID(t, d, "The Silver Thimble")
	d.Queue = slices.DeleteFunc(d.Queue, func(e QueueEntry) bool { return e.Work == id })
	w := Build(d, testNow)
	p, err := w.PlanMove(6, id, 0, 6)
	if err != nil || p.Message != "Added after Volume 6" || p.Old.Key.Valid || !p.New.Key.Valid {
		t.Fatalf("%+v, %v", p, err)
	}
	apply(d, p)
	items := volumeOf(t, Build(d, testNow), 6).Stories.Items
	if it := items[len(items)-1]; it.Id != id || it.Kind != api.VolumeAfterItemKindQueued || !it.InQueue {
		t.Errorf("%+v", it)
	}
}

func TestMovesThatAreRefused(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	boats, thimble := storyID(t, d, "Paper Boats"), storyID(t, d, "The Silver Thimble")
	for name, c := range map[string]struct {
		story    string
		from, to int
	}{
		"a finished story to a volume not begun": {boats, 6, 7},
		"a finished story to no such volume":     {boats, 6, 99},
		"a queued story to no volume":            {thimble, 7, 0},
		"a queued story before where he is":      {thimble, 7, 5},
		"a queued story to a volume not in it":   {thimble, 7, 12},
	} {
		var refused *Refused
		if _, err := w.PlanMove(6, c.story, c.from, c.to); !errors.As(err, &refused) {
			t.Errorf("%s: %v", name, err)
		}
	}
	var meanwhile *Meanwhile
	if _, err := w.PlanMove(6, boats, 5, 4); !errors.As(err, &meanwhile) || meanwhile.Words != "Paper Boats was moved to Volume 6 on another device." {
		t.Errorf("a move from an old page: %v", err)
	}
	if p, err := w.PlanMove(6, boats, 5, 6); err != nil || p.Changes() {
		t.Errorf("a move to where it is: %+v, %v", p, err)
	}
	if _, err := w.PlanMove(6, "no-such-story", 0, 6); !errors.Is(err, ErrNotFound) {
		t.Errorf("a story that isn't there: %v", err)
	}
	if _, err := w.PlanMove(31, boats, 6, 5); !errors.Is(err, ErrNotFound) {
		t.Errorf("a page that isn't there: %v", err)
	}
	// An undo after something else changed.
	undo := api.StoryUndo{Story: boats, Now: api.StoryPlace{Volume: some(5)}, Back: api.StoryPlace{}}
	if _, err := w.PlanPutBack(6, undo); !errors.As(err, &meanwhile) {
		t.Errorf("a late undo: %v", err)
	}
	undo.Now = api.StoryPlace{}
	undo.Back = api.StoryPlace{QueueKey: some("10")} // the place Volume 1 has
	if _, err := w.PlanPutBack(6, undo); !errors.As(err, &meanwhile) {
		t.Errorf("an undo to a taken place: %v", err)
	}
	undo.Back = api.StoryPlace{QueueKey: some("1e9")}
	var refused *Refused
	if _, err := w.PlanPutBack(6, undo); !errors.As(err, &refused) {
		t.Errorf("an undo to no place: %v", err)
	}
}

func TestAddingAVolumeToTheQueue(t *testing.T) {
	w := Build(MadeUp(), testNow)
	last := w.d.Queue[len(w.d.Queue)-1].Key
	if p, err := w.PlanVolumeQueued(12, true); err != nil || !p.Add || !p.Key.GreaterThan(last) {
		t.Errorf("Volume 12: %+v, %v", p, err)
	}
	if p, err := w.PlanVolumeQueued(8, true); err != nil || p.Add {
		t.Errorf("Volume 8 is there already: %+v, %v", p, err)
	}
	if p, err := w.PlanVolumeQueued(8, false); err != nil || p.Remove == "" {
		t.Errorf("taking Volume 8 out: %+v, %v", p, err)
	}
	var refused *Refused
	if _, err := w.PlanVolumeQueued(6, false); !errors.As(err, &refused) {
		t.Errorf("taking a finished volume out: %v", err)
	}
	if _, err := w.PlanVolumeQueued(31, true); !errors.Is(err, ErrNotFound) {
		t.Errorf("Volume 31: %v", err)
	}
}

func TestChangingAVolume(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	pages := func(from, to string) (api.VolumeFields, api.VolumeFields) {
		return api.VolumeFields{Pages: &from}, api.VolumeFields{Pages: &to}
	}
	refusedIn := func(n int, start, values api.VolumeFields) string {
		t.Helper()
		_, err := w.PlanVolumeChange(n, start, values)
		var refused *Refused
		if !errors.As(err, &refused) {
			t.Errorf("Volume %d: %v, want a refusal", n, err)
			return ""
		}
		return refused.Problems[0].Field + ": " + refused.Problems[0].Message
	}
	from, to := pages("296", " 300 ")
	if p, err := w.PlanVolumeChange(7, from, to); err != nil || p.New.Pages != 300 || p.New.Notes != p.Old.Notes {
		t.Errorf("Volume 7's pages: %+v, %v", p, err)
	}
	from, to = pages("290", "")
	if p, err := w.PlanVolumeChange(8, from, to); err != nil || p.New.Pages != 0 {
		t.Errorf("clearing Volume 8's pages: %+v, %v", p, err)
	}
	from, to = pages("312", "400")
	if got := refusedIn(6, from, to); !strings.Contains(got, "would be unfinished again") {
		t.Error(got)
	}
	from, to = pages("312", "")
	refusedIn(6, from, to)
	from, to = pages("312", "200")
	if got := refusedIn(6, from, to); !strings.Contains(got, "up to page 312") {
		t.Error(got)
	}
	from, to = pages("296", "many")
	refusedIn(7, from, to)
	from, to = pages("296", "00000000300") // longer than the contract allows
	refusedIn(7, from, to)
	// Volume 7's chapters start late in the book: a shorter one doesn't fit them.
	from, to = pages("296", "40")
	if got := refusedIn(7, from, to); !strings.Contains(got, "It doesn’t fit the chapters") {
		t.Error(got)
	}
	// Volume 8 isn't reached: its chapters are never spoken of, nor its notes.
	from, to = pages("290", "40")
	if _, err := w.PlanVolumeChange(8, from, to); err != nil {
		t.Errorf("Volume 8's pages: %v", err)
	}
	refusedIn(8, api.VolumeFields{Notes: ptrTo("")}, api.VolumeFields{Notes: ptrTo("x")})
	// The page opened before someone else's save.
	var meanwhile *Meanwhile
	from, to = pages("280", "300")
	if _, err := w.PlanVolumeChange(7, from, to); !errors.As(err, &meanwhile) {
		t.Errorf("an old page: %v", err)
	}
	from, to = pages("280", "296") // it says what is there already
	if _, err := w.PlanVolumeChange(7, from, to); err != nil {
		t.Errorf("the same value: %v", err)
	}
	refusedIn(7, api.VolumeFields{}, api.VolumeFields{Pages: ptrTo("300")})
}

func ptrTo(s string) *string { return &s }
