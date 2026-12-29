package saves

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// A story's cover and files (phase 38). The media service writes the file;
// these only link it, so they are repeat-safe by themselves: the same request
// again changes nothing. Nothing removes a stored file (dev and production
// share the store, so no database can prove one unused).

// What a file is for, as media.file says.
const (
	purposeCover      = "cover"
	purposeAttachment = "attachment"
	purposeSpine      = "spine"
)

// lockForMedia locks the story and returns its book ("" when it has none).
func lockForMedia(ctx context.Context, s *Save, work string) (string, error) {
	row, err := s.q.LockStoryForMedia(ctx, work)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", oplog.Coded("media.lock", err)
	}
	if row.PublicationID == nil {
		return "", nil
	}
	return *row.PublicationID, nil
}

// checkFile refuses a file that isn't there or is for something else.
func checkFile(ctx context.Context, s *Save, file, purpose string) error {
	got, err := s.q.GetFilePurpose(ctx, file)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && got != purpose) {
		return ErrNotFound
	}
	if err != nil {
		return oplog.Coded("media.file", err)
	}
	return nil
}

// SetCover gives the story's book the cover, or the story itself when it has
// no book.
func SetCover(ctx context.Context, s *Save, work, file string) error {
	book, err := lockForMedia(ctx, s, work)
	if err != nil {
		return err
	}
	if err := checkFile(ctx, s, file, purposeCover); err != nil {
		return err
	}
	if book != "" {
		return setBookCover(ctx, s, book, &file)
	}
	return setOwnCover(ctx, s, work, &file)
}

// RemoveCover unlinks the cover: book's when it is given, else the story's
// own when own is true, else there is nothing to do.
func RemoveCover(ctx context.Context, s *Save, work, book string, own bool) error {
	if _, err := lockForMedia(ctx, s, work); err != nil {
		return err
	}
	switch {
	case book != "":
		return setBookCover(ctx, s, book, nil)
	case own:
		return setOwnCover(ctx, s, work, nil)
	}
	return nil
}

func setBookCover(ctx context.Context, s *Save, book string, file *string) error {
	n, err := s.q.SetPublicationCover(ctx, store.SetPublicationCoverParams{ID: book, FileID: file})
	if err != nil {
		return oplog.Coded("media.book_cover", err)
	}
	if n == 0 {
		return nil
	}
	return s.Log(ctx, "core.publication", book, []Field{{Name: "cover_file_id", New: file}})
}

func setOwnCover(ctx context.Context, s *Save, work string, file *string) error {
	n, err := s.q.SetStoryOwnCover(ctx, store.SetStoryOwnCoverParams{WorkID: work, FileID: file})
	if err != nil {
		return oplog.Coded("media.story_cover", err)
	}
	if n == 0 {
		return nil
	}
	return s.Log(ctx, "core.side_story", work, []Field{{Name: "cover_file_id", New: file}})
}

// AttachFile adds a file to a story; one attached already changes nothing.
func AttachFile(ctx context.Context, s *Save, work, file string) error {
	if _, err := lockForMedia(ctx, s, work); err != nil {
		return err
	}
	if err := checkFile(ctx, s, file, purposeAttachment); err != nil {
		return err
	}
	row, err := s.q.AttachFile(ctx, store.AttachFileParams{WorkID: work, FileID: file})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return oplog.Coded("media.attach", err)
	}
	return s.LogInsert(ctx, "core.work_attachment", row)
}

// DetachFile takes a file off a story (the stored bytes are kept).
func DetachFile(ctx context.Context, s *Save, work, file string) error {
	if _, err := lockForMedia(ctx, s, work); err != nil {
		return err
	}
	row, err := s.q.DetachFile(ctx, store.DetachFileParams{WorkID: work, FileID: file})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return oplog.Coded("media.detach", err)
	}
	return s.LogAction(ctx, "core.work_attachment", row, "delete")
}

// spineOf locks the volume and reads its spine row; found is false when it
// never had one. A volume that isn't there is ErrNotFound.
func spineOf(ctx context.Context, s *Save, volume int16) (row store.GetSpineRow, found bool, err error) {
	if _, err := s.q.LockVolume(ctx, volume); errors.Is(err, pgx.ErrNoRows) {
		return row, false, ErrNotFound
	} else if err != nil {
		return row, false, oplog.Coded("media.volume", err)
	}
	row, err = s.q.GetSpine(ctx, volume)
	if errors.Is(err, pgx.ErrNoRows) {
		return row, false, nil
	}
	if err != nil {
		return row, false, oplog.Coded("media.spine", err)
	}
	return row, true, nil
}

// SetSpine gives a volume its spine picture (phase 39.1), new or replaced.
func SetSpine(ctx context.Context, s *Save, volume int16, file string) error {
	row, found, err := spineOf(ctx, s, volume)
	if err != nil {
		return err
	}
	if err := checkFile(ctx, s, file, purposeSpine); err != nil {
		return err
	}
	if !found {
		id, err := s.q.AddSpine(ctx, store.AddSpineParams{VolumeNumber: volume, FileID: file})
		if err != nil {
			return oplog.Coded("media.spine_add", err)
		}
		return s.LogInsert(ctx, "core.volume_spine", id)
	}
	change := Field{Name: "file_id", New: &file}
	if !row.Removed {
		if strings.EqualFold(row.FileID, file) {
			return nil
		}
		change.Old = &row.FileID
	}
	if err := s.q.SetSpineFile(ctx, store.SetSpineFileParams{ID: row.ID, FileID: file}); err != nil {
		return oplog.Coded("media.spine_set", err)
	}
	return s.Log(ctx, "core.volume_spine", row.ID, []Field{change})
}

// RestoreSpine puts the picture back that was removed last (phase 68, Undo);
// none removed changes nothing.
func RestoreSpine(ctx context.Context, s *Save, volume int16) error {
	row, found, err := spineOf(ctx, s, volume)
	if err != nil || !found || !row.Removed {
		return err
	}
	if err := s.q.SetSpineFile(ctx, store.SetSpineFileParams{ID: row.ID, FileID: row.FileID}); err != nil {
		return oplog.Coded("media.spine_restore", err)
	}
	return s.LogAction(ctx, "core.volume_spine", row.ID, "restore")
}

// RemoveSpine takes a volume's spine off (the stored bytes are kept); none
// there changes nothing.
func RemoveSpine(ctx context.Context, s *Save, volume int16) error {
	row, found, err := spineOf(ctx, s, volume)
	if err != nil || !found || row.Removed {
		return err
	}
	if err := s.q.RemoveSpine(ctx, row.ID); err != nil {
		return oplog.Coded("media.spine_remove", err)
	}
	return s.LogAction(ctx, "core.volume_spine", row.ID, "delete")
}
