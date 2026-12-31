package views

import (
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/queue"
)

// What the Volumes page's saves write (phase 45). The World is built inside
// the save's own transaction, after its locks, so a plan is always worked out
// on what the save is about to change; internal/saves only writes it down.

// Refused is a save that can't be made, with the reason for each field.
type Refused struct{ Problems []api.FieldError }

func (e *Refused) Error() string { return "views: the save is refused" }

func refuse(field, code, message string) error {
	return &Refused{Problems: []api.FieldError{{Field: field, Code: code, Message: message}}}
}

// Meanwhile is a save whose page is out of date: Words says what happened.
type Meanwhile struct{ Words string }

func (e *Meanwhile) Error() string { return "views: changed meanwhile" }

// CoverPlan is a change of a volume's cover (phase 76): the book it is on, the
// picture there is, the one that comes (empty is none), and what to say.
type CoverPlan struct{ Book, Old, New, Message string }

// Before is what Undo sends; nil when nothing changes.
func (p CoverPlan) Before() *api.VolumeCoverFile {
	if p.Old == p.New {
		return nil
	}
	return &api.VolumeCoverFile{File: some(p.Old)}
}

// PlanVolumeCover works out a change of a volume's cover. Only a cover that
// may be shown can be changed: any other answer would say whether there is one.
func (w *World) PlanVolumeCover(n int, file string) (CoverPlan, error) {
	list := w.listed()
	at := slices.IndexFunc(list, func(c volumeCard) bool { return c.Number == n })
	if at < 0 {
		return CoverPlan{}, ErrNotFound
	}
	if !w.gate.SpineShows(n) {
		return CoverPlan{}, refuse("file", "out_of_range", "You can set its cover once you get there.")
	}
	p := CoverPlan{Book: list[at].Book, Old: w.d.Books[list[at].Book].CoverFile, New: file, Message: "Cover set"}
	switch {
	case file == "":
		p.Message = "Cover removed"
	case p.Old != "" && p.Old != file:
		p.Message = "Cover changed"
	}
	return p, nil
}

// Place is exactly where a story is kept: a volume chosen by hand, "no volume"
// chosen by hand or neither, and its item in the queue.
type Place struct {
	Volume int
	None   bool
	Entry  string              // the queue item's ID; empty when it isn't there
	Key    decimal.NullDecimal // its place in the queue
}

func (p Place) sent() api.StoryPlace {
	out := api.StoryPlace{Volume: some(p.Volume), None: p.None}
	if p.Key.Valid {
		out.QueueKey = some(p.Key.Decimal.String())
	}
	return out
}

// same compares two places, whatever the queue item's ID.
func (p Place) same(o Place) bool {
	return p.Volume == o.Volume && p.None == o.None && p.Key.Valid == o.Key.Valid && p.Key.Decimal.Equal(o.Key.Decimal)
}

// PlacePlan is a story's move: from where to where, and what to say.
type PlacePlan struct {
	Work    string
	Old     Place
	New     Place
	Message string
}

// Changes says whether the plan writes anything.
func (p PlacePlan) Changes() bool { return !p.Old.same(p.New) }

// Undo is what sends the story back; nil when nothing changed.
func (p PlacePlan) Undo() *api.StoryUndo {
	if !p.Changes() {
		return nil
	}
	return &api.StoryUndo{Story: p.Work, Now: p.New.sent(), Back: p.Old.sent()}
}

func (w *World) placeNow(s Story) (Place, int) {
	p := Place{Volume: s.ReadAfter, None: s.ReadNone}
	at := w.queuedAt(s.Work)
	if at >= 0 {
		p.Entry, p.Key = w.entries[at].ID, decimal.NewNullDecimal(w.entries[at].Key)
	}
	return p, at
}

// logVolume is the volume the log alone gives a story; 0 for none.
func (w *World) logVolume(work string) int {
	for volume, works := range journey.ReadAround(w.volumes, []journey.Story{{Work: work}}, w.sessions) {
		if slices.Contains(works, work) {
			return volume
		}
	}
	return 0
}

// PlanMove works out a story's move to a volume (0: none), or its adding, from
// the page of volume open. from is where that page showed it.
func (w *World) PlanMove(open int, story string, from, to int) (PlacePlan, error) {
	s, ok := w.storyByWork[story]
	list := w.listed()
	at := slices.IndexFunc(list, func(c volumeCard) bool { return c.Number == open })
	if !ok || at < 0 {
		return PlacePlan{}, ErrNotFound
	}
	old, queued := w.placeNow(s)
	plan := PlacePlan{Work: s.Work, Old: old, New: old, Message: movedWords(from, to)}
	now := w.storyVolume(s)
	if now == to {
		return plan, nil // there already
	}
	if now != from {
		where := " was moved to " + volumeName(now) + " on another device."
		if now == 0 {
			where = " was moved to no volume on another device."
		}
		return plan, &Meanwhile{Words: w.d.Works[s.Work].Title + where}
	}
	unread := s.Status == "upcoming"
	switch {
	case to == 0 && unread && queued >= 0:
		return plan, refuse("to", "not_possible", "A story in the queue always stands after a volume.")
	case to == 0:
		plan.New.Volume, plan.New.None = 0, w.logVolume(s.Work) != 0
		return plan, nil
	case !slices.Contains(w.moveTargets(s, queued, list), to) && (to != open || !list[at].begun()):
		return plan, refuse("to", "not_possible", "Choose a volume that is read or being read.")
	}
	plan.New.None, plan.New.Volume = false, to
	if !unread {
		if w.logVolume(s.Work) == to {
			plan.New.Volume = 0 // the log says so by itself
		}
		return plan, nil
	}
	if queue.Has(w.items, to) {
		plan.New.Volume = 0 // its place in the queue says so
	}
	plan.New.Key = decimal.NewNullDecimal(w.keyAtEndOf(to, old.Entry))
	return plan, nil
}

func movedWords(from, to int) string {
	switch {
	case to == 0:
		return "Moved to no volume"
	case from == 0:
		return "Added after " + volumeName(to)
	}
	return "Moved after " + volumeName(to)
}

// keyAtEndOf is the queue place after a volume's last item, leaving out the
// item that moves.
func (w *World) keyAtEndOf(volume int, moving string) decimal.Decimal {
	var items []queue.Item
	var entries []QueueEntry
	for i, e := range w.entries {
		if e.ID != moving {
			items, entries = append(items, w.items[i]), append(entries, e)
		}
	}
	return w.keyBefore(entries, queue.EndOf(items, volume), moving)
}

// keyBefore is a place just before entries[at] (or at the end). Items whose
// work is in the Trash aren't in entries but still hold their keys, so the
// next key is looked for in the whole queue.
func (w *World) keyBefore(entries []QueueEntry, at int, moving string) decimal.Decimal {
	var before, after decimal.NullDecimal
	if at > 0 {
		before = decimal.NewNullDecimal(entries[at-1].Key)
	}
	for _, e := range w.d.Queue {
		if e.ID == moving || (before.Valid && !e.Key.GreaterThan(before.Decimal)) {
			continue
		}
		if !after.Valid || e.Key.LessThan(after.Decimal) {
			after = decimal.NewNullDecimal(e.Key)
		}
	}
	return queue.Between(before, after)
}

var queueKey = regexp.MustCompile(`^-?[0-9]{1,20}(\.[0-9]{1,30})?$`)

// placeOf reads a place the page sent back.
func (w *World) placeOf(p api.StoryPlace) (Place, error) {
	out := Place{None: p.None}
	if p.Volume != nil {
		out.Volume = *p.Volume
		if !slices.ContainsFunc(w.listed(), func(c volumeCard) bool { return c.Number == out.Volume }) || p.None {
			return out, refuse("undo", "unknown", "That isn't a place a story can go back to.")
		}
	}
	if p.QueueKey != nil {
		if !queueKey.MatchString(*p.QueueKey) {
			return out, refuse("undo", "bad_format", "That isn't a place in the queue.")
		}
		out.Key = decimal.NewNullDecimal(decimal.RequireFromString(*p.QueueKey))
	}
	return out, nil
}

// PlanPutBack works out the undo of a move: back to the place it had, as long
// as the story still is where the move left it.
func (w *World) PlanPutBack(open int, u api.StoryUndo) (PlacePlan, error) {
	s, ok := w.storyByWork[u.Story]
	if !ok || !slices.ContainsFunc(w.listed(), func(c volumeCard) bool { return c.Number == open }) {
		return PlacePlan{}, ErrNotFound
	}
	left, err := w.placeOf(u.Now)
	if err != nil {
		return PlacePlan{}, err
	}
	back, err := w.placeOf(u.Back)
	if err != nil {
		return PlacePlan{}, err
	}
	old, _ := w.placeNow(s)
	back.Entry = old.Entry
	plan := PlacePlan{Work: s.Work, Old: old, New: back, Message: "Put back"}
	taken := back.Key.Valid && slices.ContainsFunc(w.d.Queue, func(e QueueEntry) bool {
		return e.ID != old.Entry && e.Key.Equal(back.Key.Decimal)
	})
	if !old.same(left) || taken {
		return plan, &Meanwhile{Words: w.d.Works[s.Work].Title + " changed again on another device."}
	}
	return plan, nil
}

// QueuePlan adds an item to the queue or takes one out.
type QueuePlan struct {
	Work    string
	Add     bool
	Remove  string // the item's ID; empty for none
	Key     decimal.Decimal
	Message string
}

// PlanVolumeQueued puts a volume at the end of the queue, or takes it out
// again (the Undo). A finished volume stays: it is part of the history.
func (w *World) PlanVolumeQueued(n int, queued bool) (QueuePlan, error) {
	list := w.listed()
	i := slices.IndexFunc(list, func(c volumeCard) bool { return c.Number == n })
	if i < 0 {
		return QueuePlan{}, ErrNotFound
	}
	c := list[i]
	at := w.queuedAt(c.Work)
	plan := QueuePlan{Work: c.Work, Message: "Added to your queue"}
	if !queued {
		plan.Message = "Taken out of your queue"
	}
	switch {
	case c.state == api.VolumeStateFinished:
		return plan, refuse("queued", "not_possible", "This volume is finished.")
	case queued && at < 0:
		plan.Add, plan.Key = true, w.keyBefore(w.entries, len(w.entries), "")
	case !queued && at >= 0:
		plan.Remove = w.entries[at].ID
	}
	return plan, nil
}

// VolumeFacts are a volume's own values as they are kept.
type VolumeFacts struct {
	Pages         int // 0 for none
	FirstTextPage int
	Edition       string
	Notes         string
}

// VolumePlan is a change to a volume's own values.
type VolumePlan struct {
	Number   int
	Old, New VolumeFacts
}

// volumeLimits is how long each value may be, as the contract says.
var volumeLimits = map[string]int{"pages": 10, "firstTextPage": 10, "edition": 200, "notes": 5000}

// PlanVolumeChange checks a change to a volume's values. start is what the
// page opened with; every problem is reported at once.
func (w *World) PlanVolumeChange(n int, start, values api.VolumeFields) (VolumePlan, error) {
	list := w.listed()
	i := slices.IndexFunc(list, func(c volumeCard) bool { return c.Number == n })
	if i < 0 {
		return VolumePlan{}, ErrNotFound
	}
	c := list[i]
	old := VolumeFacts{
		Pages: c.Pages, FirstTextPage: max(c.FirstTextPage, 1),
		Edition: w.d.Books[c.Book].Edition, Notes: c.Notes,
	}
	plan := VolumePlan{Number: n, Old: old, New: old}
	var bad []api.FieldError
	add := func(field, code, message string) {
		bad = append(bad, api.FieldError{Field: field, Code: code, Message: message})
	}
	more := w.gate.Reached(n) || c.begun()
	changed := false
	// read gives a sent value, trimmed; ok is false when it wasn't sent.
	read := func(field string, from, to *string, kept string) (string, bool) {
		if to == nil {
			return "", false
		}
		if field != "pages" && !more {
			add(field, "not_reached", "This comes once the volume is reached.")
			return "", false
		}
		if from == nil {
			add(field, "missing", "Send the value the page opened with too.")
			return "", false
		}
		for _, text := range []string{*from, *to} {
			switch {
			case strings.ContainsRune(text, 0):
				add(field, "not_text", "This text holds a character that can't be stored (a zero byte): remove it.")
				return "", false
			case utf8.RuneCountInString(text) > volumeLimits[field]:
				add(field, "too_long", "Keep it to "+whole(volumeLimits[field])+" characters.")
				return "", false
			}
		}
		value := strings.TrimSpace(*to)
		kept = strings.TrimSpace(kept)
		if strings.TrimSpace(*from) != kept && value != kept {
			changed = true
		}
		return value, true
	}
	if v, ok := read("pages", start.Pages, values.Pages, pageText(old.Pages)); ok {
		if p, fine := pagesNumber(v); fine {
			plan.New.Pages = p
		} else {
			add("pages", "bad_format", "Type the pages as a whole number, or leave it empty.")
		}
	}
	if v, ok := read("firstTextPage", start.FirstTextPage, values.FirstTextPage, pageText(old.FirstTextPage)); ok {
		if p, fine := pagesNumber(v); fine {
			plan.New.FirstTextPage = max(p, 1) // empty: the text starts on page 1
		} else {
			add("firstTextPage", "bad_format", "Type the page as a whole number.")
		}
	}
	if v, ok := read("edition", start.Edition, values.Edition, old.Edition); ok {
		plan.New.Edition = v
	}
	if v, ok := read("notes", start.Notes, values.Notes, old.Notes); ok {
		plan.New.Notes = v
	}
	if len(bad) == 0 && !changed {
		if p := w.pagesProblem(c, plan); p != nil {
			bad = append(bad, *p)
		}
	}
	switch {
	case len(bad) > 0:
		return plan, &Refused{Problems: bad}
	case changed:
		return plan, &Meanwhile{Words: c.name() + " was changed on another device."}
	}
	return plan, nil
}

// pagesProblem is why a volume's new pages can't be: they would undo what the
// log or the chapters say (Bobi, 28 Dec 2026: a page count that would make a
// finished volume unfinished is refused).
func (w *World) pagesProblem(c volumeCard, plan VolumePlan) *api.FieldError {
	pages, first := plan.New.Pages, plan.New.FirstTextPage
	if pages == plan.Old.Pages && first == plan.Old.FirstTextPage {
		return nil
	}
	furthest := c.progress.FurthestPage
	problem := func(field, message string) *api.FieldError {
		return &api.FieldError{Field: field, Code: "out_of_range", Message: message}
	}
	switch {
	case c.state == api.VolumeStateFinished && pages == 0:
		return problem("pages", c.name()+" is finished, so it needs its page count.")
	case c.state == api.VolumeStateFinished && pages > furthest:
		return problem("pages", "You finished "+c.name()+" on page "+whole(furthest)+". With more pages it would be unfinished again.")
	case pages > 0 && pages < furthest:
		return problem("pages", "You have logged up to page "+whole(furthest)+" of "+c.name()+".")
	case pages > 0 && first > pages:
		return problem("firstTextPage", "The text can’t start after the last page, "+whole(pages)+".")
	}
	if !w.gate.Reached(c.Number) && !c.begun() {
		return nil // nothing may be said about its chapters
	}
	book, _ := w.asWork(c.Work)
	before, _, ok := w.chapterMap(book)
	if !ok || before.State == chapters.Problems {
		return nil
	}
	book.LastPage, book.FirstTextPage = pages, first
	if after, _, _ := w.chapterMap(book); after.State == chapters.Problems {
		field := "pages"
		if first != plan.Old.FirstTextPage {
			field = "firstTextPage"
		}
		return problem(field, "It doesn’t fit the chapters: "+after.Problems[0].Text)
	}
	return nil
}
