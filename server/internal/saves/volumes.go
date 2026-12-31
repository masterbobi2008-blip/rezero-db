package saves

import (
	"context"
	"errors"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// The Volumes page's saves (phase 45). What to write is worked out by views on
// a World read inside the same transaction, after LockQueue; these write it
// down with its change-log rows.

// ErrPlaceTaken means another save took the place in the queue meanwhile.
var ErrPlaceTaken = errors.New("saves: the queue place is taken")

// LockQueue makes saves that change the queue wait for each other. Take it
// before reading what the save works from.
func LockQueue(ctx context.Context, s *Save) error {
	if err := s.q.LockQueue(ctx); err != nil {
		return oplog.Coded("queue.lock", err)
	}
	return nil
}

// Place is where a story is kept: see views.Place.
type Place struct {
	Volume int
	None   bool
	Entry  string
	Key    decimal.NullDecimal
}

// PlaceStory moves a story from one place to another: the volume it stands
// after, and its item in the queue (moved, added or taken out).
func PlaceStory(ctx context.Context, s *Save, work string, old, next Place) error {
	if _, err := s.q.LockStoryPlace(ctx, work); errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	} else if err != nil {
		return oplog.Coded("story.lock", err)
	}
	fields := Changed(
		Field{Name: "read_after_override", Old: numberText(old.Volume), New: numberText(next.Volume)},
		Field{Name: "read_after_none", Old: ptr(strconv.FormatBool(old.None)), New: ptr(strconv.FormatBool(next.None))},
	)
	if len(fields) > 0 {
		p := store.SetStoryPlaceParams{None: next.None, WorkID: work}
		if next.Volume > 0 {
			p.Volume = ptr(int16(next.Volume))
		}
		if err := s.q.SetStoryPlace(ctx, p); err != nil {
			return oplog.Coded("story.place", err)
		}
		if err := s.Log(ctx, "core.side_story", work, fields); err != nil {
			return err
		}
	}
	switch {
	case !next.Key.Valid && old.Entry != "":
		return RemoveFromQueue(ctx, s, old.Entry)
	case next.Key.Valid && old.Entry == "":
		_, err := AddToQueue(ctx, s, work, next.Key.Decimal)
		return err
	case next.Key.Valid && !next.Key.Decimal.Equal(old.Key.Decimal):
		return MoveInQueue(ctx, s, old.Entry, old.Key.Decimal, next.Key.Decimal)
	}
	return nil
}

func numberText(n int) *string {
	if n == 0 {
		return nil
	}
	return ptr(strconv.Itoa(n))
}

// AddToQueue puts a work in the queue at a place.
func AddToQueue(ctx context.Context, s *Save, work string, key decimal.Decimal) (string, error) {
	return addEntry(ctx, s, "", work, key, 0)
}

// MoveInQueue moves a queue item to another place.
func MoveInQueue(ctx context.Context, s *Save, id string, from, to decimal.Decimal) error {
	n, err := s.q.MoveQueueEntry(ctx, store.MoveQueueEntryParams{SortKey: store.Numeric(to), ID: id})
	if err != nil {
		return placeError("queue.move", err)
	}
	if n == 0 {
		return ErrNotFound
	}
	return s.Log(ctx, "core.queue_entry", id, []Field{{Name: "sort_key", Old: ptr(from.String()), New: ptr(to.String())}})
}

// RemoveFromQueue takes an item out of the queue (its row is only marked).
func RemoveFromQueue(ctx context.Context, s *Save, id string) error {
	n, err := s.q.RemoveQueueEntry(ctx, id)
	if err != nil {
		return oplog.Coded("queue.remove", err)
	}
	if n == 0 {
		return ErrNotFound
	}
	return s.LogAction(ctx, "core.queue_entry", id, "delete")
}

func placeError(code string, err error) error {
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23505" { // unique violation
		return ErrPlaceTaken
	}
	return oplog.Coded(code, err)
}

// VolumeFacts are a volume's own values: see views.VolumeFacts.
type VolumeFacts struct {
	Pages, FirstTextPage int
	Edition, Notes       string
}

// LockVolume takes the volume's row before its values are read.
func LockVolume(ctx context.Context, s *Save, number int) error {
	_, err := s.q.LockVolumeFacts(ctx, int16(number))
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return oplog.Coded("volume.lock", err)
	}
	return nil
}

// ChangeVolume writes a volume's new values: pages, first text page and notes
// on its work, the edition on its book.
func ChangeVolume(ctx context.Context, s *Save, number int, old, next VolumeFacts) error {
	row, err := s.q.LockVolumeFacts(ctx, int16(number))
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return oplog.Coded("volume.lock", err)
	}
	work := Changed(
		Field{Name: "pages", Old: numberText(old.Pages), New: numberText(next.Pages)},
		Field{Name: "first_text_page", Old: numberText(old.FirstTextPage), New: numberText(next.FirstTextPage)},
		Field{Name: "notes", Old: filled(old.Notes), New: filled(next.Notes)},
	)
	if len(work) > 0 {
		p := store.UpdateVolumeWorkParams{FirstTextPage: int32(next.FirstTextPage), Notes: filled(next.Notes), ID: row.WorkID}
		if next.Pages > 0 {
			p.Pages = ptr(int32(next.Pages))
		}
		if err := s.q.UpdateVolumeWork(ctx, p); err != nil {
			return oplog.Coded("volume.update", err)
		}
		if err := s.Log(ctx, "core.work", row.WorkID, work); err != nil {
			return err
		}
	}
	book := Changed(Field{Name: "edition", Old: filled(old.Edition), New: filled(next.Edition)})
	if len(book) == 0 {
		return nil
	}
	if row.PublicationID == nil {
		return ErrNotFound // every volume has its book (the seeds)
	}
	if err := s.q.SetEdition(ctx, store.SetEditionParams{Edition: filled(next.Edition), ID: *row.PublicationID}); err != nil {
		return oplog.Coded("volume.edition", err)
	}
	return s.Log(ctx, "core.publication", *row.PublicationID, book)
}

// SetVolumeCover gives a volume's book its cover; an empty next is none (phase
// 76). A picture that isn't there, or is for something else, is ErrNotFound.
// The stored bytes of the old one are kept, so an Undo finds them.
func SetVolumeCover(ctx context.Context, s *Save, book, old, next string) error {
	if old == next {
		return nil
	}
	if book == "" {
		return ErrNotFound // every volume has its book (the seeds)
	}
	if next != "" {
		if err := checkFile(ctx, s, next, purposeCover); err != nil {
			return err
		}
	}
	if _, err := s.q.SetPublicationCover(ctx, store.SetPublicationCoverParams{ID: book, FileID: filled(next)}); err != nil {
		return oplog.Coded("volume.cover", err)
	}
	return s.Log(ctx, "core.publication", book, []Field{{Name: "cover_file_id", Old: filled(old), New: filled(next)}})
}

func filled(text string) *string {
	if text == "" {
		return nil
	}
	return &text
}
