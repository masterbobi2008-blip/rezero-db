package views

import (
	"slices"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The opening answer of Log reading, the item list and the edit page
// (phase 25, D8). Every title in them passes the same gates as every other
// view: a volume is "Volume N", a story's title is the one the side-content
// list already shows, and no volume past the one after the reading position
// is listed (Home's shelf rule).

func (w *World) logDay() api.LogDay {
	return api.LogDay{
		Today: wire.NewDate(w.today), Yesterday: wire.NewDate(w.today.AddDays(-1)), FirstDay: wire.NewDate(w.start),
	}
}

// entry is the item's row in the list, and what the form becomes when it is
// picked: "Pages from" is the next page (the first page, with Re-read on, for
// a finished item).
func (it logItem) entry() api.LogEntry {
	e := api.LogEntry{Id: it.id, Kind: it.kind, Title: it.title, Reading: it.reading(), Reread: it.done()}
	e.From = strconv.Itoa(it.next())
	if e.Reread {
		e.From = strconv.Itoa(it.first)
	}
	switch {
	case it.other:
		e.Meta, e.From = "Type a title", "1"
	case it.done():
		e.Meta = "Completed"
	case it.reading() && it.last > 0:
		e.Meta = whole(it.pagesDone()) + " / " + whole(it.total())
	case it.reading():
		e.Meta = "Last page not known"
	default:
		e.Meta = it.statusWord()
	}
	return e
}

// logItems is every item the list may show: the listed volumes, then every
// story (in banner order).
func (w *World) logItems() []logItem {
	var out []logItem
	for _, v := range w.d.Volumes {
		if it, ok := w.logItem(v.Work); ok {
			out = append(out, it)
		}
	}
	for _, s := range w.d.Stories {
		if it, ok := w.logItem(s.Work); ok {
			out = append(out, it)
		}
	}
	return out
}

// recency is where each work's latest session sits in the log (higher is
// later), so the "Being read" group starts with what was logged last.
func (w *World) recency() map[string]int {
	out := map[string]int{}
	for i, s := range w.d.Sessions {
		out[s.Work] = i + 1
	}
	return out
}

// logGroups is the item list in its fixed order: Being read, Not finished,
// Finished, Something else.
func (w *World) logGroups() []api.LogGroup {
	recent := w.recency()
	var reading, unfinished, finished []logItem
	for _, it := range w.logItems() {
		switch {
		case it.done():
			finished = append(finished, it)
		case it.reading():
			reading = append(reading, it)
		default:
			unfinished = append(unfinished, it)
		}
	}
	slices.SortStableFunc(reading, func(a, b logItem) int { return recent[b.id] - recent[a.id] })
	group := func(name string, items []logItem) *api.LogGroup {
		if len(items) == 0 {
			return nil
		}
		g := api.LogGroup{Name: name, Entries: make([]api.LogEntry, len(items))}
		for i, it := range items {
			g.Entries[i] = it.entry()
		}
		return &g
	}
	var out []api.LogGroup
	for _, g := range []*api.LogGroup{
		group("Being read", reading), group("Not finished", unfinished), group("Finished", finished),
		{Name: "Something else", Entries: []api.LogEntry{typedItem(LogForm{}).entry()}},
	} {
		if g != nil {
			out = append(out, *g)
		}
	}
	return out
}

// openingWork is the item the page opens on: the story or volume the address
// names, else the item being read that was logged most recently (04, "Log
// reading"), else the next item up, else Volume 1's work.
func (w *World) openingWork(story, volume string) (string, error) {
	switch {
	case story != "":
		if _, ok := w.logItem(story); !ok || w.storyByWork[story].Work == "" {
			return "", ErrNotFound
		}
		return story, nil
	case volume != "":
		n, err := strconv.Atoi(strings.TrimSpace(volume))
		if err != nil {
			return "", ErrNotFound
		}
		v, ok := w.volume(n)
		if !ok {
			return "", ErrNotFound
		}
		if _, ok := w.logItem(v.Work); !ok {
			return "", ErrNotFound
		}
		return v.Work, nil
	}
	reading := w.beingRead()
	if id := w.latestLogged(reading); id != "" {
		return id, nil
	}
	if id := w.upNext(reading); id != "" {
		if _, ok := w.logItem(id); ok {
			return id, nil
		}
	}
	for _, it := range w.logItems() {
		return it.id, nil
	}
	return OtherWork, nil
}

// LogView is Log reading's opening answer: today, the item list, the item to
// open on with its next page filled in, and the answer for that form.
// ErrNotFound for a story or volume that isn't listed.
func (w *World) LogView(story, volume string) (api.LogView, error) {
	id, err := w.openingWork(story, volume)
	if err != nil {
		return api.LogView{}, err
	}
	var entry api.LogEntry
	if id == OtherWork {
		entry = typedItem(LogForm{}).entry()
	} else {
		it, _ := w.logItem(id)
		entry = it.entry()
	}
	form := LogForm{Work: id, From: entry.From, Reread: entry.Reread, DateMode: "today"}
	preview, _, err := w.LogCheck(form, false)
	if err != nil {
		return api.LogView{}, err
	}
	return api.LogView{
		Day: w.logDay(), Groups: w.logGroups(),
		Opening: api.LogOpening{Work: id, From: entry.From, Reread: entry.Reread},
		Preview: preview,
	}, nil
}

// --- Editing a session ---------------------------------------------------------------------

// WithoutSession is the data with one session left out (a copy), and that
// session: the edit page and an edit's checks must not count a session's own
// pages twice.
func WithoutSession(d *Data, id string) (*Data, Session, bool) {
	var found Session
	rest := make([]Session, 0, len(d.Sessions))
	for _, s := range d.Sessions {
		if s.ID == id {
			found = s
			continue
		}
		rest = append(rest, s)
	}
	if found.ID == "" {
		return d, Session{}, false
	}
	c := *d
	c.Sessions = rest
	return &c, found, true
}

// FormOf is a logged session as the form holds it. A session of something
// typed holds its work's title and pages in the typed fields.
func (w *World) FormOf(s Session) (LogForm, api.LogSavedForm) {
	f := LogForm{Work: s.Work, From: strconv.Itoa(s.From), To: strconv.Itoa(s.To), Reread: s.Reread, Estimated: s.Guessed, DateMode: "other", OtherDate: s.Date.String()}
	switch s.Date {
	case w.today:
		f.DateMode, f.OtherDate = "today", ""
	case w.today.AddDays(-1):
		f.DateMode, f.OtherDate = "yesterday", ""
	}
	if wk, ok := w.d.Works[s.Work]; ok && wk.Kind == "other" {
		f.Work, f.OtherTitle = OtherWork, wk.Title
		if wk.Pages > 0 {
			f.OtherPages = strconv.Itoa(wk.Pages)
		}
	}
	return f, api.LogSavedForm{
		Work: f.Work, From: f.From, To: f.To, DateMode: api.DateMode(f.DateMode), OtherDate: f.OtherDate,
		Reread: f.Reread, Estimated: f.Estimated, Notes: s.Note, OtherTitle: f.OtherTitle, OtherPages: f.OtherPages,
	}
}

// ReadingSessionView is `/log/{id}/edit`: the session as saved with the
// answer for it and the page's words. w must be built without the session.
func (w *World) ReadingSessionView(s Session) (api.ReadingSessionView, error) {
	form, saved := w.FormOf(s)
	preview, _, err := w.LogCheck(form, true)
	if err != nil {
		return api.ReadingSessionView{}, err
	}
	return api.ReadingSessionView{
		Id: s.ID, Version: s.Version, Day: w.logDay(), Form: saved, Preview: preview,
		Heading: "Edit session", SaveLabel: preview.SaveLabel,
	}, nil
}
