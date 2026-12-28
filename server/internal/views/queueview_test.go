package views

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// The Reading Queue on the made-up journey (phase 43): the current item is
// queue item 18 (15 of its 30 pages are read), then come Volumes 7, 8 and 9
// with their stories, seven items in all.

// itemNamed is a planned item, the current one too.
func itemNamed(t *testing.T, v api.QueueView, name string) api.QueueItem {
	t.Helper()
	for _, it := range append([]api.QueueItem{v.Current.Item}, v.Items...) {
		if it.Name == name {
			return it
		}
	}
	t.Fatalf("%q isn't planned", name)
	return api.QueueItem{}
}

// put does a move the way a save does: the item's new place in the data.
func put(d *Data, entry string, key decimal.Decimal) {
	for i := range d.Queue {
		if d.Queue[i].ID == entry {
			d.Queue[i].Key = key
		}
	}
	slices.SortStableFunc(d.Queue, func(a, b QueueEntry) int { return a.Key.Cmp(b.Key) })
}

func TestTheReadingQueue(t *testing.T) {
	w := Build(MadeUp(), testNow)
	v := w.Queue(nil)
	if v.Title != "1,101 pages left · done by 4 Mar 2027" || *v.Finish != "Done by 4 Mar 2027" || *v.Day != "Day 247 of your journey" ||
		v.Pace.Words != "at 13.2 pages a day (measured)" || v.Uncounted != nil {
		t.Errorf("the forecast %q, %v, %v, %+v", v.Title, v.Finish, v.Day, v.Pace)
	}
	c := v.Current
	if c.State != "Reading now" || *c.Line != "15 of 30 pages · about 2 reading days" || c.Fill.String() != "0.5" || c.Item.Name != titleOf(10) {
		t.Errorf("the current item %+v", c)
	}
	if s := v.Start; s.Title != "After Volume 6" || s.Add != "Add after Volume 6" || *s.Volume != 6 || s.Label != nil {
		t.Errorf("its group %+v", s)
	}
	if len(v.Items) != 7 || len(v.Suggestions) != 0 {
		t.Fatalf("%d items, %d suggestions", len(v.Items), len(v.Suggestions))
	}
	// The year stands on the first date of a new one, and in a volume's dates.
	seven, after := v.Items[0], v.Items[1]
	if *seven.Dates != "12 Dec 2026 – 3 Jan 2027" || *seven.Pages != "296 pages" || *after.Date != "7 Jan" ||
		after.Line != "#20 in your queue · 4.3 reading days · day 191 of your journey" {
		t.Errorf("Volume 7 %+v, then %+v", seven, after)
	}
	// Lights that would touch are one, and so is the last with the end.
	if r := v.Road; r.Done != "4 Mar" || r.End.String() != "1" || len(r.Lights) != 7 || r.Lights[0].Phone || !r.Lights[1].Phone {
		t.Errorf("the road %+v", r)
	}
	// Volume 7 starts too near today for its words.
	if words := v.Road.Words; len(words) != 2 || words[0].Top != "Volume 8" || words[0].Under != "from 7 Jan" {
		t.Errorf("the road's words %+v", words)
	}
	if h := v.History; h == nil || h.Note != "17 items" || len(h.Books) != 6 || h.Books[2].Note != "5 items" || *h.Books[0].Volume != 1 {
		t.Errorf("the history %+v", h)
	}
}

func TestThePlacesForAnItem(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	v := w.Queue(nil)
	moving := v.Items[6] // the last story
	places, err := w.QueuePlaces(moving.Id)
	if err != nil || len(places.Places) != 7 {
		t.Fatalf("%d places (%v)", len(places.Places), err)
	}
	// Each promised date is the one the queue gives after that move.
	for _, p := range places.Places {
		m, err := w.PlanQueueMove(moving.Id, p.After, v.Version)
		if err != nil {
			t.Fatal(err)
		}
		moved := MadeUp()
		put(moved, moving.Id, m.New.Key.Decimal)
		if got := itemNamed(t, Build(moved, testNow).Queue(nil), moving.Name); !strings.HasPrefix(*got.Date, *p.Date) {
			t.Errorf("after %s it says %q, and it is %q", p.After, *p.Date, *got.Date)
		}
	}
	for _, id := range []string{"entry-0", "nothing"} { // read already; not there
		if _, err := w.QueuePlaces(id); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s: %v", id, err)
		}
	}
}

func TestAMoveMovesTheDates(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	v := w.Queue(nil)
	last, volume8 := v.Items[6], v.Items[2]
	m, err := w.PlanQueueMove(last.Id, v.Current.Item.Id, v.Version)
	if err != nil || !m.Changes() || m.Message != "Moved after "+titleOf(10) {
		t.Fatalf("%+v (%v)", m, err)
	}
	put(d, last.Id, m.New.Key.Decimal)
	after := Build(d, testNow)
	now := after.Queue(w.QueueDays())
	if now.Items[0].Id != last.Id || !now.Items[0].Mark.Earlier || now.Title != v.Title {
		t.Errorf("first is %+v", now.Items[0])
	}
	if mark := itemNamed(t, now, volume8.Name).Mark; mark == nil || mark.Earlier || mark.Words != "3 days later" {
		t.Errorf("Volume 8's mark %+v", mark)
	}
	said := after.QueueSaid(m.Message, last.Id, now)
	if !strings.HasPrefix(said, "Moved after "+titleOf(10)+". Done by 1") || !strings.HasSuffix(said, " other dates changed.") {
		t.Errorf("said %q", said)
	}
	// Made on the page as it was: refused. One that waited is made if it fits.
	var late *Meanwhile
	if _, err := after.PlanQueueMove(volume8.Id, last.Id, v.Version); !errors.As(err, &late) || late.Words != queueChanged {
		t.Errorf("an old version: %v", err)
	}
	if _, err := after.PlanQueueMove(volume8.Id, last.Id, ""); err != nil {
		t.Errorf("a move that waited: %v", err)
	}
	// Where it stands already changes nothing; read items don't move.
	if m, err := after.PlanQueueMove(last.Id, v.Current.Item.Id, ""); err != nil || m.Changes() {
		t.Errorf("a move to its own place: %+v (%v)", m, err)
	}
	if _, err := after.PlanQueueMove("entry-0", last.Id, ""); !errors.As(err, &late) {
		t.Errorf("a finished item moves: %v", err)
	}
	if _, err := after.PlanQueueMove(last.Id, "entry-0", ""); !errors.As(err, &late) {
		t.Errorf("a move among what is read: %v", err)
	}
	// Undone: only while it still stands where the move put it.
	undo := QueueUndo{Kind: "move", Entry: m.Entry, Work: m.Work, Old: m.Old, New: m.New}
	if _, err := after.PlanQueueUndo(undo, undo); err != nil {
		t.Errorf("the undo: %v", err)
	}
	if _, err := w.PlanQueueUndo(undo, undo); !errors.As(err, &late) {
		t.Errorf("an undo of what isn't so: %v", err)
	}
}

func TestAMoveClearsAChosenVolume(t *testing.T) {
	d := MadeUp()
	i := slices.IndexFunc(d.Stories, func(s Story) bool { return s.Status == "upcoming" })
	d.Stories[i].ReadAfter = 3
	w := Build(d, testNow)
	v := w.Queue(nil)
	entry := w.entries[w.queuedAt(d.Stories[i].Work)].ID
	m, err := w.PlanQueueMove(entry, v.Items[len(v.Items)-1].Id, "")
	if err != nil || !m.Story || m.Old.Volume != 3 || m.New.Volume != 0 {
		t.Errorf("%+v (%v)", m, err)
	}
}

func TestWhatAnotherDeviceDid(t *testing.T) {
	d := MadeUp()
	before := Build(d, testNow)
	v := before.Queue(nil)
	if again := before.QueueSince(v.Seen); again.Note != nil || again.Items[0].Mark != nil {
		t.Errorf("nothing happened, and it says %v", again.Note)
	}
	last := v.Items[6]
	m, _ := before.PlanQueueMove(last.Id, v.Current.Item.Id, "")
	put(d, last.Id, m.New.Key.Decimal)
	now := Build(d, testNow).QueueSince(v.Seen)
	if now.Note == nil || *now.Note != last.Name+" was moved on another device." || now.Items[0].Mark == nil {
		t.Errorf("the move: %v", now.Note)
	}
	d.Queue = slices.DeleteFunc(d.Queue, func(e QueueEntry) bool { return e.ID == last.Id })
	if now = Build(d, testNow).QueueSince(v.Seen); now.Note == nil || *now.Note != "Something was removed on another device." {
		t.Errorf("the removal: %v", now.Note)
	}
	// Pages read elsewhere move the dates but not the order: nothing to say.
	read := MadeUp()
	read.Sessions = append(read.Sessions, Session{ID: "session-now", Date: calendar.InSofia(testNow), Work: "story-10", From: 16, To: 30})
	if now = Build(read, testNow).QueueSince(v.Seen); now.Note != nil {
		t.Errorf("a finished item says %q", *now.Note)
	}
	for _, seen := range []string{"", "nonsense", "a:b", strings.Repeat("x", 500)} {
		if now := before.QueueSince(seen); now.Note != nil || len(now.Items) != 7 {
			t.Errorf("seen %q: %v", seen, now.Note)
		}
	}
}

func TestTryingAPace(t *testing.T) {
	w := Build(MadeUp(), testNow)
	p := w.TryPace("20")
	if p.Problem != nil || p.Save != "Save 20 a day" || *p.Words != "trying 20 pages a day" ||
		*p.Line != "Done 28 days earlier. Leave it empty to use your measured 13.2." {
		t.Errorf("%+v", p)
	}
	// The road keeps its length, so the days it saves can be seen.
	if end := p.Queue.Road.End.Value(); !end.LessThan(decimal.NewFromInt(1)) || p.Queue.Title != "1,101 pages left · done by 4 Feb 2027" {
		t.Errorf("tried: %s, %q", end, p.Queue.Title)
	}
	if v := w.Queue(nil); v.Title != "1,101 pages left · done by 4 Mar 2027" {
		t.Errorf("trying changed the plan: %q", v.Title)
	}
	if p := w.TryPace(" "); p.Save != "Use 13.2" || *p.Line != "Done on the same day." {
		t.Errorf("the measured one: %+v", p)
	}
	for typed, problem := range map[string]string{
		"0": "Type a number above 0.", "-3": "Type a number above 0.", "fast": "Type a number above 0.",
		"13.25": "At most 999.9, with one decimal.", "1000": "At most 999.9, with one decimal.", "1e2": "At most 999.9, with one decimal.",
	} {
		if p := w.TryPace(typed); p.Problem == nil || *p.Problem != problem || p.Queue != nil {
			t.Errorf("%q: %+v", typed, p)
		}
		if _, _, err := w.PlanQueuePace(typed); err == nil {
			t.Errorf("%q would be saved", typed)
		}
	}
	d := MadeUp()
	d.Settings.PlanningPace = decimal.NewNullDecimal(decimal.RequireFromString("20.0"))
	if own := Build(d, testNow).Queue(nil).Pace; own.Words != "at 20 pages a day (yours)" || own.Value != "20" || *own.Measured != "13.2" {
		t.Errorf("his own pace %+v", own)
	}
}

func TestAnItemWithoutPages(t *testing.T) {
	d := MadeUp()
	setPages := func(n int) {
		work := d.Works["story-12"]
		work.Pages = n
		d.Works["story-12"] = work
	}
	setPages(0)
	w := Build(d, testNow)
	v := w.Queue(nil)
	it := itemNamed(t, v, titleOf(12))
	if it.Pages != nil || it.Date != nil || it.PagesValue != "" || it.Line != "#20 in your queue" || *v.Uncounted != "1 item without pages isn’t counted" {
		t.Errorf("%+v, %v", it, v.Uncounted)
	}
	p, err := w.PlanQueuePages(it.Id, "", "44")
	if err != nil || !p.Story || p.Undo.OldPages != 0 || p.Undo.NewPages != 44 {
		t.Fatalf("%+v (%v)", p, err)
	}
	setPages(44)
	after := Build(d, testNow)
	if it := itemNamed(t, after.Queue(nil), titleOf(12)); *it.Pages != "44 pages" || it.Date == nil {
		t.Errorf("with its pages %+v", it)
	}
	if _, err := after.PlanQueueUndo(p.Undo, p.Undo); err != nil {
		t.Errorf("the undo: %v", err)
	}
	var late *Meanwhile
	if _, err := after.PlanQueuePages(it.Id, "", "50"); !errors.As(err, &late) {
		t.Errorf("a page that shows an older number: %v", err)
	}
	var refused *Refused
	for _, typed := range []string{"many", "-1", "1.5"} {
		if _, err := after.PlanQueuePages(it.Id, "44", typed); !errors.As(err, &refused) {
			t.Errorf("%q: %v", typed, err)
		}
	}
	// The current item: never fewer pages than are read.
	if _, err := after.PlanQueuePages("entry-17", "30", "10"); !errors.As(err, &refused) || !strings.Contains(refused.Problems[0].Message, "up to page 15") {
		t.Errorf("fewer pages than read: %v", err)
	}
}

func TestAddingToTheQueue(t *testing.T) {
	d := MadeUp()
	w := Build(d, testNow)
	v := w.Queue(nil)
	seven := v.Items[0]
	var refused *Refused
	var late *Meanwhile

	p, err := w.PlanQueueAdd("", QueueWhat{Volume: 12})
	if err != nil || p.Message != "Added Volume 12" || !p.New.Key.Decimal.GreaterThan(w.entries[len(w.entries)-1].Key) {
		t.Errorf("Volume 12: %+v (%v)", p, err)
	}
	if _, err := w.PlanQueueAdd("", QueueWhat{Volume: 8}); !errors.As(err, &late) {
		t.Errorf("Volume 8 twice: %v", err)
	}
	if _, err := w.PlanQueueAdd("", QueueWhat{Volume: 2}); !errors.As(err, &refused) {
		t.Errorf("a read volume: %v", err)
	}
	// Typed, right after Volume 7: between it and the story behind it.
	p, err = w.PlanQueueAdd(seven.Id, QueueWhat{TypedThing: true, Name: " A made-up book ", Pages: "120"})
	if err != nil || p.Name != "A made-up book" || p.Pages != 120 || p.Message != "Added after Volume 7" {
		t.Fatalf("%+v (%v)", p, err)
	}
	at := w.entryAt(seven.Id)
	if key := p.New.Key.Decimal; !key.GreaterThan(w.entries[at].Key) || !key.LessThan(w.entries[at+1].Key) {
		t.Errorf("its place is %s", key)
	}
	if _, err := w.PlanQueueAdd("", QueueWhat{TypedThing: true, Name: " "}); !errors.As(err, &refused) {
		t.Errorf("no name: %v", err)
	}
	if _, err := w.PlanQueueAdd("gone", QueueWhat{Volume: 12}); !errors.As(err, &late) {
		t.Errorf("after something gone: %v", err)
	}
	// A finished story has nothing to plan; one taken out can come back.
	if _, err := w.PlanQueueAdd("", QueueWhat{Story: "story-0"}); !errors.As(err, &refused) {
		t.Errorf("a finished story: %v", err)
	}
	if _, err := w.PlanQueueAdd("", QueueWhat{Story: "nothing"}); !errors.Is(err, ErrNotFound) {
		t.Errorf("no story: %v", err)
	}
	d.Queue = slices.DeleteFunc(d.Queue, func(e QueueEntry) bool { return e.Work == "story-15" })
	out := Build(d, testNow)
	if found := out.QueueSearch(""); len(found.Stories) != 1 || found.Stories[0].Name != titleOf(15) || found.Stories[0].Line != "35 pages" {
		t.Errorf("the search offers %+v", found.Stories)
	}
	if p, err := out.PlanQueueAdd("", QueueWhat{Story: "story-15"}); err != nil || !p.Story || p.Message != "Added to your queue" {
		t.Errorf("the story: %+v (%v)", p, err)
	}
}

func TestTheQueuesSearch(t *testing.T) {
	w := Build(MadeUp(), testNow)
	for _, typed := range []string{"12", "Volume 12", "vol. 12", "v12"} {
		if found := w.QueueSearch(typed); len(found.Volumes) != 1 || *found.Volumes[0].Volume != 12 || found.Volumes[0].Line != "Not reached yet" {
			t.Errorf("%q finds %+v", typed, found.Volumes)
		}
	}
	for _, typed := range []string{"", "2", "8", "46", "Volume"} { // read, planned, not out
		if found := w.QueueSearch(typed); len(found.Volumes) != 0 {
			t.Errorf("%q finds %+v", typed, found.Volumes)
		}
	}
	for _, l := range w.d.Library {
		found := w.QueueSearch(l.Title)
		if hasCanary(l.Title) && len(found.Library)+len(found.Stories) != 0 {
			t.Errorf("library story %d is hidden and is offered", l.Number)
		}
	}
	found := w.QueueSearch("Lamplighter")
	if len(found.Library) != 1 {
		t.Fatalf("the library offers %+v", found.Library)
	}
	p, err := w.PlanQueueAdd("", QueueWhat{Library: *found.Library[0].Library})
	if err != nil || p.Form == nil || p.Form.Pages != 24 || p.Message != "Added to your queue, and to your list as Upcoming" {
		t.Errorf("adding it: %+v (%v)", p, err)
	}
}

func TestLittleOrNothingPlanned(t *testing.T) {
	d := MadeUp()
	planned := Build(d, testNow).Queue(nil)
	keep := func(entries ...string) *World {
		some := *d
		some.Queue = slices.Clone(d.Queue)
		for _, it := range append([]api.QueueItem{planned.Current.Item}, planned.Items...) {
			if !slices.Contains(entries, it.Id) {
				some.Queue = slices.DeleteFunc(some.Queue, func(e QueueEntry) bool { return e.ID == it.Id })
			}
		}
		return Build(&some, testNow)
	}
	v := keep(planned.Current.Item.Id).Queue(nil)
	if v.Title != "15 pages left · done by 12 Dec 2026" || len(v.Items) != 0 || len(v.Suggestions) != 3 ||
		v.Suggestions[0].Name != "Volume 7" || v.Suggestions[0].Line != "the next volume" {
		t.Errorf("almost everything read: %q, %+v", v.Title, v.Suggestions)
	}
	v = keep().Queue(nil)
	if v.Title != "What do you want to read first?" || v.Current != nil || v.Road != nil || v.Start != nil || len(v.Suggestions) != 3 || v.History == nil {
		t.Errorf("nothing planned: %+v", v)
	}
	empty := *d
	empty.Queue = nil
	if v = Build(&empty, testNow).Queue(nil); v.History != nil || v.Current != nil {
		t.Errorf("no queue at all: %+v", v)
	}
}

func TestTheLabelBeforeAnyVolume(t *testing.T) {
	d := MadeUp()
	d.Queue = d.Queue[17:] // from the current item on
	d.Queue[0].Heading = ""
	w := Build(d, testNow)
	s := w.Queue(nil).Start
	if s.Title != "Up first" || s.Add != "Add here" || s.Volume != nil || s.Label == nil || s.Label.Item != d.Queue[0].ID {
		t.Fatalf("%+v", s)
	}
	undo, err := w.PlanQueueLabel(s.Label.Item, "", " A made-up label ")
	if err != nil || undo.NewLabel != "A made-up label" {
		t.Errorf("%+v (%v)", undo, err)
	}
	d.Queue[0].Heading = undo.NewLabel
	named := Build(d, testNow)
	if s := named.Queue(nil).Start; s.Title != "A made-up label" || s.Label.Value != "A made-up label" {
		t.Errorf("%+v", s)
	}
	if _, err := named.PlanQueueUndo(undo, undo); err != nil {
		t.Errorf("the undo: %v", err)
	}
	var late *Meanwhile
	if _, err := named.PlanQueueLabel(s.Label.Item, "", "Another"); !errors.As(err, &late) {
		t.Errorf("an older label: %v", err)
	}
	if _, err := named.PlanQueueLabel(d.Queue[1].ID, "", "x"); !errors.As(err, &late) {
		t.Errorf("a label on another item: %v", err)
	}
}
