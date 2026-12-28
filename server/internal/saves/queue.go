package saves

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Reading Queue's saves (phase 43). As for the volumes, what to write is
// worked out by views on a World read inside the same transaction, after
// LockQueue; these write it down with its change-log rows.

// MoveItem moves a queue item, and with a story its own place.
func MoveItem(ctx context.Context, s *Save, m views.QueueMove) error {
	if !m.Changes() {
		return nil
	}
	if m.Story {
		return PlaceStory(ctx, s, m.Work, Place(m.Old), Place(m.New))
	}
	return MoveInQueue(ctx, s, m.Entry, m.Old.Key.Decimal, m.New.Key.Decimal)
}

// AddItem adds what the plan says and returns what its undo needs. A library
// story is made first; something typed is found by its name or made. The new
// item takes the operation's ID: the same request always makes the same item.
func AddItem(ctx context.Context, s *Save, opID string, p views.QueueAdd, listed func(string) bool) (views.QueueUndo, error) {
	undo := views.QueueUndo{Kind: "add", Work: p.Work, Old: p.Old}
	key, pages := p.New.Key.Decimal, 0
	switch {
	case p.Form != nil:
		work, err := AddStory(ctx, s, *p.Form, listed)
		if err != nil {
			return undo, err
		}
		row, err := s.q.LockSideStoryStatus(ctx, work)
		if err != nil {
			return undo, oplog.Coded("queue.story", err)
		}
		undo.Work, undo.MadeVersion = work, int(row.Version)
	case p.Story:
		// Only its own place here: the queue item is added below, for its ID.
		old, next := Place(p.Old), Place(p.New)
		next.Key = decimal.NullDecimal{}
		if err := PlaceStory(ctx, s, p.Work, old, next); err != nil {
			return undo, err
		}
	case p.Work == "":
		work, err := workFor(ctx, s, "", p.Name, p.Pages)
		if err != nil {
			return undo, err
		}
		undo.Work, pages = work, p.Pages
	}
	id, err := addEntry(ctx, s, opID, undo.Work, key, pages)
	undo.Entry = id
	return undo, err
}

// addEntry adds a queue item; with no ID the database makes one.
func addEntry(ctx context.Context, s *Save, id, work string, key decimal.Decimal, pages int) (string, error) {
	id, err := s.q.AddQueueEntry(ctx, store.AddQueueEntryParams{ID: filled(id), WorkID: work, SortKey: store.Numeric(key), Pages: pagesOrNil(pages)})
	if err != nil {
		return "", placeError("queue.add", err)
	}
	return id, s.LogInsert(ctx, "core.queue_entry", id)
}

// one turns a write that touched no row into ErrNotFound.
func one(code string, n int64, err error) error {
	if err != nil {
		return placeError(code, err)
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

// ChangePages writes an item's new page count where it is kept: on the volume,
// on the story, or on the queue item of something typed.
func ChangePages(ctx context.Context, s *Save, p views.QueuePagesPlan) error {
	u := p.Undo
	if p.Volume != nil {
		return ChangeVolume(ctx, s, p.Volume.Number, VolumeFacts(p.Volume.Old), VolumeFacts(p.Volume.New))
	}
	fields := Changed(Field{Name: "pages", Old: numberText(u.OldPages), New: numberText(u.NewPages)})
	if len(fields) == 0 {
		return nil
	}
	if !p.Story {
		n, err := s.q.SetQueueEntryPages(ctx, store.SetQueueEntryPagesParams{Pages: pagesOrNil(u.NewPages), ID: u.Entry})
		if err := one("queue.pages", n, err); err != nil {
			return err
		}
		fields[0].Name = "pages_override"
		return s.Log(ctx, "core.queue_entry", u.Entry, fields)
	}
	n, err := s.q.SetWorkPages(ctx, store.SetWorkPagesParams{Pages: pagesOrNil(u.NewPages), ID: u.Work})
	if err := one("queue.story_pages", n, err); err != nil {
		return err
	}
	if err := s.Log(ctx, "core.work", u.Work, fields); err != nil {
		return err
	}
	// A number typed here is his own from now on (phase 39.2).
	return libraryPages(ctx, s, u.Work, u.LibraryWas, false)
}

func libraryPages(ctx context.Context, s *Save, work string, was, now bool) error {
	if was == now {
		return nil
	}
	n, err := s.q.SetLibraryPages(ctx, store.SetLibraryPagesParams{LibraryPages: now, WorkID: work})
	if err := one("queue.library_pages", n, err); err != nil {
		return err
	}
	return s.Log(ctx, "core.side_story", work, []Field{
		{Name: "library_pages", Old: ptr(strconv.FormatBool(was)), New: ptr(strconv.FormatBool(now))},
	})
}

// ChangeLabel names the group before the first volume.
func ChangeLabel(ctx context.Context, s *Save, item, old, label string) error {
	fields := Changed(Field{Name: "heading", Old: filled(old), New: filled(label)})
	if len(fields) == 0 {
		return nil
	}
	n, err := s.q.SetQueueEntryHeading(ctx, store.SetQueueEntryHeadingParams{Heading: filled(label), ID: item})
	if err := one("queue.label", n, err); err != nil {
		return err
	}
	return s.Log(ctx, "core.queue_entry", item, fields)
}

// ChangePace saves the planning pace; empty is the measured one.
func ChangePace(ctx context.Context, s *Save, pace decimal.NullDecimal) error {
	row, err := s.q.LockSettings(ctx)
	if err != nil {
		return oplog.Coded("settings.lock", err)
	}
	_, err = ChangeSettings(ctx, s, SettingsChange{Base: int(row.Version), PaceSent: true, Pace: pace})
	return err
}

// OperationAnswer reads an earlier save's stored answer into out. ErrNotFound
// when there is no such save.
func OperationAnswer(ctx context.Context, s *Save, opID string, out any) error {
	b, err := s.q.GetOperationAnswer(ctx, opID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return oplog.Coded("op.read", err)
	}
	var was stored
	if err := json.Unmarshal(b, &was); err != nil {
		return oplog.Coded("op.unreadable", err)
	}
	if json.Unmarshal(was.Answer, out) != nil {
		return ErrNotFound // another kind of save
	}
	return nil
}

// UndoQueue puts back what a save changed; back is the volume change of an
// undone page count.
func UndoQueue(ctx context.Context, s *Save, u views.QueueUndo, back views.VolumePlan, isStory bool) error {
	switch u.Kind {
	case "move":
		return MoveItem(ctx, s, views.QueueMove{Entry: u.Entry, Work: u.Work, Story: isStory, Old: u.New, New: u.Old})
	case "remove":
		n, err := s.q.RestoreQueueEntry(ctx, u.Entry)
		if err := one("queue.restore", n, err); err != nil {
			return err
		}
		return s.LogAction(ctx, "core.queue_entry", u.Entry, "restore")
	case "add":
		if err := RemoveFromQueue(ctx, s, u.Entry); err != nil {
			return err
		}
		switch {
		case u.MadeVersion > 0:
			_, err := DeleteStory(ctx, s, u.Work, u.MadeVersion)
			return err
		case isStory && (u.Old.Volume > 0 || u.Old.None):
			return PlaceStory(ctx, s, u.Work, Place{}, Place{Volume: u.Old.Volume, None: u.Old.None})
		}
		return nil
	case "pages":
		p := views.QueuePagesPlan{Undo: u, Story: isStory}
		p.Undo.OldPages, p.Undo.NewPages, p.Undo.LibraryWas = u.NewPages, u.OldPages, false
		if u.OfTheVolume > 0 {
			p.Volume = &back
		}
		if err := ChangePages(ctx, s, p); err != nil {
			return err
		}
		if isStory && u.LibraryWas {
			return libraryPages(ctx, s, u.Work, false, true)
		}
		return nil
	case "label":
		return ChangeLabel(ctx, s, u.Entry, u.NewLabel, u.OldLabel)
	}
	return ErrNotFound
}
