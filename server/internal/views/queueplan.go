package views

import (
	"slices"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
)

// What the Reading Queue's saves write (phase 43). Like the volumes' plans,
// each is worked out on a World read inside the save's own transaction, after
// LockQueue; internal/saves only writes it down.

const queueChanged = "The queue changed on another device. Try again."

// QueueUndo is everything one save needs to be undone. It stays on the server,
// beside the save's answer (core.processed_ops): the page names the save.
type QueueUndo struct {
	Kind  string `json:"kind"` // move, remove, add, pages or label
	Entry string `json:"entry"`
	Work  string `json:"work,omitempty"`
	// A move, and a story's own place that an add changed.
	Old Place `json:"old"`
	New Place `json:"new"`
	// An add that made the story: its version then, so a story changed since
	// stays.
	MadeVersion int `json:"madeVersion,omitempty"`
	// Pages, and whether they were the library's; or a label.
	OldPages    int    `json:"oldPages,omitempty"`
	NewPages    int    `json:"newPages,omitempty"`
	LibraryWas  bool   `json:"libraryWas,omitempty"`
	OldLabel    string `json:"oldLabel,omitempty"`
	NewLabel    string `json:"newLabel,omitempty"`
	OfTheVolume int    `json:"ofTheVolume,omitempty"` // its number; 0 for anything else
}

// QueueMove is an item's move. Story is set when its own place (a volume
// chosen by hand) goes with it.
type QueueMove struct {
	Entry, Work string
	Story       bool
	Old, New    Place
	Message     string
}

// Changes says whether the move writes anything.
func (m QueueMove) Changes() bool { return !m.Old.same(m.New) }

// stillPlanned finds an item that is still to read.
func (w *World) stillPlanned(item string) (int, error) {
	i := w.entryAt(item)
	if i < 0 {
		return i, ErrNotFound
	}
	if !w.plan.Rows[i].Counted {
		return i, &Meanwhile{Words: w.queueName(i) + " is finished, so it stays where it is."}
	}
	return i, nil
}

// placeOfEntry is where an item is kept now, a story's own choice with it.
func (w *World) placeOfEntry(i int) Place {
	e := w.entries[i]
	p := Place{Entry: e.ID, Key: decimal.NewNullDecimal(e.Key)}
	if s, ok := w.storyByWork[e.Work]; ok {
		p.Volume, p.None = s.ReadAfter, s.ReadNone
	}
	return p
}

// followsTheQueue says whether a work is a story not read yet: its place in
// the queue says which volume it comes after, so a choice by hand is cleared.
func (w *World) followsTheQueue(work string) bool {
	s, ok := w.storyByWork[work]
	return ok && s.Status == "upcoming"
}

// keyAfter is the queue place right after entries[i], leaving out the item
// that moves.
func (w *World) keyAfter(i int, moving string) decimal.Decimal {
	var entries []QueueEntry
	at := 0
	for j, e := range w.entries {
		if e.ID == moving {
			continue
		}
		entries = append(entries, e)
		if j == i {
			at = len(entries)
		}
	}
	return w.keyBefore(entries, at, moving)
}

// PlanQueueMove puts an item right after another planned one. version is the
// queue the page showed; empty for a move that waited on the device, which is
// made when it still fits.
func (w *World) PlanQueueMove(item, after, version string) (QueueMove, error) {
	i, err := w.stillPlanned(item)
	if err != nil {
		return QueueMove{}, err
	}
	if version != "" && version != w.queueVersion() {
		return QueueMove{}, &Meanwhile{Words: queueChanged}
	}
	to := w.entryAt(after)
	if to < 0 || to == i || !w.plan.Rows[to].Counted {
		return QueueMove{}, &Meanwhile{Words: queueChanged}
	}
	e := w.entries[i]
	_, story := w.storyByWork[e.Work]
	m := QueueMove{Entry: e.ID, Work: e.Work, Story: story, Old: w.placeOfEntry(i), Message: "Moved after " + w.queueName(to)}
	m.New = m.Old
	last := -1 // the planned item before it now
	for j := range i {
		if w.plan.Rows[j].Counted {
			last = j
		}
	}
	if last == to {
		return m, nil // there already
	}
	m.New.Key = decimal.NewNullDecimal(w.keyAfter(to, e.ID))
	if w.followsTheQueue(e.Work) {
		m.New.Volume, m.New.None = 0, false
	}
	return m, nil
}

// QueueWhat is what is being added: exactly one of these.
type QueueWhat struct {
	Volume     int
	Story      string
	Library    string
	Name       string // typed by hand
	Pages      string
	TypedThing bool
}

// QueueAdd is an item to add. Work is empty for a library story (Form makes
// it) and for something typed (Name and Pages).
type QueueAdd struct {
	Work     string
	Form     *FormPlan
	Name     string
	Pages    int
	Story    bool // his own story, with its place
	Old, New Place
	Message  string
}

// PlanQueueAdd puts something right after an item, or at the end.
func (w *World) PlanQueueAdd(after string, what QueueWhat) (QueueAdd, error) {
	p := QueueAdd{Message: "Added to your queue"}
	key := w.keyBefore(w.entries, len(w.entries), "")
	if after != "" {
		at := w.entryAt(after)
		if at < 0 {
			return p, &Meanwhile{Words: queueChanged}
		}
		key = w.keyAfter(at, "")
		for i := at; i >= 0; i-- {
			if it := w.items[i]; it.Kind == queue.Volume {
				p.Message = "Added after " + volumeName(it.Volume)
				break
			}
		}
	}
	p.New = Place{Key: decimal.NewNullDecimal(key)}
	there := func(name string) error { return &Meanwhile{Words: name + " is in your queue already."} }
	switch {
	case what.Volume > 0:
		list := w.listed()
		i := slices.IndexFunc(list, func(c volumeCard) bool { return c.Number == what.Volume })
		switch {
		case i < 0:
			return p, refuse("volume", "unknown", "That isn’t a volume you can add.")
		case w.planned(list[i].Work):
			return p, there(list[i].name())
		case list[i].begun() && list[i].progress.LastPageLogged:
			return p, refuse("volume", "not_possible", list[i].name()+" is read already.")
		}
		p.Work, p.Message = list[i].Work, "Added "+list[i].name()
	case what.Story != "":
		s, ok := w.storyByWork[what.Story]
		title := w.d.Works[what.Story].Title
		switch {
		case !ok:
			return p, ErrNotFound
		case w.planned(s.Work):
			return p, there(title)
		case s.Status != "upcoming" && s.Status != "reading":
			return p, refuse("story", "not_possible", title+" isn’t Upcoming, so there is nothing to plan.")
		}
		p.Work, p.Story = s.Work, true
		p.Old = Place{Volume: s.ReadAfter, None: s.ReadNone}
		if !w.followsTheQueue(s.Work) {
			p.New.Volume, p.New.None = s.ReadAfter, s.ReadNone
		}
	case what.Library != "":
		for _, l := range w.suggestable() {
			if l.ID != what.Library {
				continue
			}
			form := FormPlan{Name: l.Title, Arc: l.Arc, Status: "upcoming", Library: l.Number}
			if pdf, ok := l.step(w.arcsDone); ok {
				form.Pages, form.LibraryPages = pdf.Pages, true
			}
			p.Form = &form
			p.Message += ", and to your list as Upcoming"
			return p, nil
		}
		return p, ErrNotFound
	default:
		p.Name = strings.TrimSpace(what.Name)
		pages, ok := pagesNumber(what.Pages)
		switch {
		case p.Name == "":
			return p, refuse("name", "missing", "Type what it is called.")
		case !ok:
			return p, refuse("pages", "bad_format", "Type the pages as a whole number, or leave it empty.")
		}
		p.Pages = pages
		for i, it := range w.items {
			if it.Kind == queue.Typed && w.plan.Rows[i].Counted && lower(w.queueName(i)) == lower(p.Name) {
				return p, there(w.queueName(i))
			}
		}
	}
	return p, nil
}

// PlanQueueRemove takes a planned item out; what is read stays (it is the
// reading history).
func (w *World) PlanQueueRemove(item string) (QueueUndo, string, error) {
	i, err := w.stillPlanned(item)
	if err != nil {
		return QueueUndo{}, "", err
	}
	e := w.entries[i]
	return QueueUndo{Kind: "remove", Entry: e.ID, Work: e.Work, Old: w.placeOfEntry(i)}, "Removed " + w.queueName(i), nil
}

// QueuePagesPlan is a new page count: a volume's (Volume holds the change), a
// story's, or that of something typed.
type QueuePagesPlan struct {
	Undo   QueueUndo
	Volume *VolumePlan
	Story  bool
}

// PlanQueuePages changes an item's whole count.
func (w *World) PlanQueuePages(item, start, typed string) (QueuePagesPlan, error) {
	i, err := w.stillPlanned(item)
	if err != nil {
		return QueuePagesPlan{}, err
	}
	e, it := w.entries[i], w.items[i]
	pages, ok := pagesNumber(typed)
	if !ok {
		return QueuePagesPlan{}, refuse("pages", "bad_format", "Type the pages as a whole number, or leave it empty.")
	}
	old := w.pagesHeld(i)
	p := QueuePagesPlan{Undo: QueueUndo{Kind: "pages", Entry: e.ID, Work: e.Work, OldPages: old, NewPages: pages}}
	if strings.TrimSpace(start) != pageText(old) && pages != old {
		return p, &Meanwhile{Words: w.queueName(i) + " was changed on another device."}
	}
	if s, ok := w.storyByWork[e.Work]; ok {
		p.Undo.LibraryWas = s.LibraryPages
	}
	return p, w.pagesFit(i, it, &p)
}

// pagesFit checks a new count against what is logged and against the chapters.
func (w *World) pagesFit(i int, it queue.Item, p *QueuePagesPlan) error {
	pages := p.Undo.NewPages
	if it.Kind == queue.Volume {
		for _, c := range w.listed() {
			if c.Number != it.Volume {
				continue
			}
			old := VolumeFacts{
				Pages: c.Pages, FirstTextPage: max(c.FirstTextPage, 1), Edition: w.d.Books[c.Book].Edition, Notes: c.Notes,
			}
			change := VolumePlan{Number: c.Number, Old: old, New: old}
			change.New.Pages, p.Undo.OldPages, p.Undo.OfTheVolume = pages, old.Pages, c.Number
			p.Volume = &change
			if bad := w.pagesProblem(c, change); bad != nil {
				return refuse(bad.Field, bad.Code, bad.Message)
			}
			return nil
		}
		return ErrNotFound
	}
	tooFew := func(logged int) error {
		return refuse("pages", "out_of_range", "You have logged up to page "+whole(logged)+" of "+w.queueName(i)+".")
	}
	if it.Kind == queue.Typed {
		if done := queue.TypedDone(it.Work.ID, w.sessions); pages > 0 && pages < done {
			return tooFew(done)
		}
		return nil
	}
	p.Story = true
	book, _ := w.asWork(it.Work.ID)
	if logged := w.progress(book).FurthestPage; pages > 0 && pages < logged {
		return tooFew(logged)
	}
	before, _, ok := w.chapterMap(book)
	if !ok || before.State == chapters.Problems {
		return nil
	}
	book.LastPage = pages
	if after, _, _ := w.chapterMap(book); after.State == chapters.Problems {
		return refuse("pages", "out_of_range", "It doesn’t fit the chapters: "+after.Problems[0].Text)
	}
	return nil
}

// PlanQueueLabel names the group before the first volume.
func (w *World) PlanQueueLabel(item, start, typed string) (QueueUndo, error) {
	i := w.entryAt(item)
	if i < 0 {
		return QueueUndo{}, ErrNotFound
	}
	if i > 0 || w.items[0].Kind == queue.Volume {
		return QueueUndo{}, &Meanwhile{Words: queueChanged}
	}
	old, label := w.items[0].Heading, strings.TrimSpace(typed)
	if strings.TrimSpace(start) != old && label != old {
		return QueueUndo{}, &Meanwhile{Words: "The label was changed on another device."}
	}
	return QueueUndo{Kind: "label", Entry: item, OldLabel: old, NewLabel: label}, nil
}

// PlanQueuePace reads the pace to save.
func (w *World) PlanQueuePace(typed string) (pace decimal.NullDecimal, message string, err error) {
	pace, problem := paceOf(typed)
	if problem != "" {
		return pace, "", refuse("pace", "out_of_range", problem)
	}
	if pace.Valid {
		return pace, "Saved. Planning with " + aDay(shortPace(pace.Decimal)), nil
	}
	if measured, ok := w.measuredPace(); ok {
		return pace, "Planning with your measured " + measured, nil
	}
	return pace, "Planning with your measured pace", nil
}

// PlanQueueUndo checks that a save can still be undone: what it changed must be
// as it left it. last is the last of several moves in a row.
func (w *World) PlanQueueUndo(first, last QueueUndo) (QueueUndo, error) {
	again := func() error {
		name := "The queue"
		if i := w.entryAt(first.Entry); i >= 0 {
			name = w.queueName(i)
		} else if work, ok := w.d.Works[first.Work]; ok && work.Title != "" {
			name = work.Title
		}
		return &Meanwhile{Words: name + " changed again on another device."}
	}
	if first.Kind != last.Kind || first.Entry != last.Entry {
		return first, ErrNotFound
	}
	i := w.entryAt(first.Entry)
	taken := func(key decimal.NullDecimal) bool {
		return slices.ContainsFunc(w.d.Queue, func(e QueueEntry) bool { return e.ID != first.Entry && e.Key.Equal(key.Decimal) })
	}
	switch first.Kind {
	case "move":
		if i < 0 || !w.placeOfEntry(i).same(last.New) || taken(first.Old.Key) {
			return first, again()
		}
		first.New = last.New
	case "remove":
		if i >= 0 || w.planned(first.Work) || taken(first.Old.Key) {
			return first, again()
		}
		if _, there := w.d.Works[first.Work]; !there {
			return first, again() // the story is gone too
		}
	case "add":
		if i < 0 || !w.plan.Rows[i].Counted {
			return first, again()
		}
		if s, ok := w.storyByWork[first.Work]; first.MadeVersion > 0 && (!ok || s.Version != first.MadeVersion) {
			first.MadeVersion = 0 // he changed it since: it stays in his list
		}
	case "pages":
		if i < 0 {
			return first, again()
		}
		now := w.pagesHeld(i)
		if first.OfTheVolume > 0 {
			now = w.volByWork[first.Work].Pages
		}
		if now != first.NewPages {
			return first, again()
		}
	case "label":
		if i != 0 || w.items[0].Heading != first.NewLabel {
			return first, again()
		}
	default:
		return first, ErrNotFound
	}
	return first, nil
}

// VolumePagesBack is the volume change that undoes a page count.
func (w *World) VolumePagesBack(u QueueUndo) VolumePlan {
	v := w.volByWork[u.Work]
	old := VolumeFacts{Pages: v.Pages, FirstTextPage: max(v.FirstTextPage, 1), Edition: w.d.Books[v.Book].Edition, Notes: v.Notes}
	p := VolumePlan{Number: v.Number, Old: old, New: old}
	p.New.Pages = u.OldPages
	return p
}

// IsStory says whether a work is one of his side stories.
func (w *World) IsStory(work string) bool { return w.storyByWork[work].Work != "" }
