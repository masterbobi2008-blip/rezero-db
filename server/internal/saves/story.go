package saves

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
)

// The Story page's saves (phase 34): "Confirm entry", Delete and its Undo (03,
// "Story form rules"). A delete only marks rows (soft delete, D6): the story,
// its ratings, links and chapter map, all with the same time, so Undo brings
// back exactly those. Characters and places stay. Nothing is ever removed for
// good here: the Trash page and its clean-up are phase 96 (Bobi's pick 2A).

// StoryConfirmed is what confirming did.
type StoryConfirmed struct {
	Work    string
	Version int
}

// ConfirmStory marks an imported story as checked. A story that is confirmed
// already changes nothing, whatever the version, so a retry is harmless.
// ErrNotFound when the story isn't there; ChangedElsewhere when base isn't its
// version.
func ConfirmStory(ctx context.Context, s *Save, work string, base int) (StoryConfirmed, error) {
	row, err := s.q.LockSideStoryConfirm(ctx, work)
	if errors.Is(err, pgx.ErrNoRows) {
		return StoryConfirmed{}, ErrNotFound
	}
	if err != nil {
		return StoryConfirmed{}, oplog.Coded("story.lock", err)
	}
	now := StoryConfirmed{Work: row.WorkID, Version: int(row.Version)}
	if row.Confirmed {
		return now, nil
	}
	if err := Check(now.Version, base); err != nil {
		return now, err
	}
	done, err := s.q.ConfirmSideStory(ctx, row.WorkID)
	if err != nil {
		return now, oplog.Coded("story.confirm", err)
	}
	if err := s.Log(ctx, "core.side_story", row.WorkID, []Field{{Name: "confirmed_at", New: &done.ConfirmedAt}}); err != nil {
		return now, err
	}
	now.Version = int(done.Version)
	return now, nil
}

// StoryBlocked stops a delete: what stands in the way, counted.
type StoryBlocked struct {
	Sessions, Queued, Files int
}

func (e *StoryBlocked) Error() string {
	return fmt.Sprintf("saves: the story can't be deleted (%d sessions, %d in the queue, %d files)", e.Sessions, e.Queued, e.Files)
}

// DeleteStory puts a story in the Trash. ErrNotFound when it isn't there (or
// is deleted already); ChangedElsewhere when base isn't its version;
// StoryBlocked while it has logged sessions, a place in the queue or files.
// The answer's version is what Undo sends.
func DeleteStory(ctx context.Context, s *Save, work string, base int) (int, error) {
	row, err := s.q.LockSideStoryConfirm(ctx, work)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, oplog.Coded("story.lock", err)
	}
	if err := Check(int(row.Version), base); err != nil {
		return 0, err
	}
	n, err := s.q.CountStoryBlockers(ctx, row.WorkID)
	if err != nil {
		return 0, oplog.Coded("story.blockers", err)
	}
	if n.Sessions > 0 || n.Queued > 0 || n.Files > 0 {
		return 0, &StoryBlocked{Sessions: int(n.Sessions), Queued: int(n.Queued), Files: int(n.Files)}
	}
	if err := s.q.SoftDeleteStoryChildren(ctx, row.WorkID); err != nil {
		return 0, oplog.Coded("story.delete_children", err)
	}
	v, err := s.q.SoftDeleteSideStory(ctx, row.WorkID)
	if err != nil {
		return 0, oplog.Coded("story.delete", err)
	}
	if err := s.q.SoftDeleteWork(ctx, row.WorkID); err != nil {
		return 0, oplog.Coded("story.delete_work", err)
	}
	if err := s.LogAction(ctx, "core.side_story", row.WorkID, "delete"); err != nil {
		return 0, err
	}
	return int(v), nil
}

// ErrNameTaken stops an Undo when another story has taken the name meanwhile.
var ErrNameTaken = errors.New("saves: the name is taken")

// RestoreStory brings a deleted story back as it was. ErrNotFound when it
// isn't deleted; ChangedElsewhere when base isn't its version.
func RestoreStory(ctx context.Context, s *Save, work string, base int) (int, error) {
	row, err := s.q.LockDeletedSideStory(ctx, work)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, oplog.Coded("story.lock_deleted", err)
	}
	if err := Check(int(row.Version), base); err != nil {
		return 0, err
	}
	// The children first: they find their rows by the work's deletion time.
	if err := s.q.RestoreStoryChildren(ctx, row.WorkID); err != nil {
		return 0, restoreError("story.restore_children", err)
	}
	v, err := s.q.RestoreSideStory(ctx, row.WorkID)
	if err != nil {
		return 0, restoreError("story.restore", err)
	}
	if err := s.q.RestoreWork(ctx, row.WorkID); err != nil {
		return 0, restoreError("story.restore_work", err)
	}
	if err := s.LogAction(ctx, "core.side_story", row.WorkID, "restore"); err != nil {
		return 0, err
	}
	return int(v), nil
}

func restoreError(code string, err error) error {
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23505" { // unique violation
		return ErrNameTaken
	}
	return oplog.Coded(code, err)
}
