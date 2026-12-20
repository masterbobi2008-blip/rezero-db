package saves

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Deleting a session, the Trash and Restore (phase 28, D10). A delete only
// marks the row (soft delete, D6): every sum already leaves deleted sessions
// out. A delete or a restore never moves a story's status. The Trash is
// emptied on write (D13 O2's way for the log): each of these saves also
// removes, for good, the sessions deleted store.TrashDays ago or more, in the
// same transaction. No job runs and nothing costs money.

// TrashDays is how long a deleted session waits in the Trash.
const TrashDays = store.TrashDays

// SessionDeleted is what deleting a session did.
type SessionDeleted struct {
	ID      string
	Version int // the session's version in the Trash: what Undo sends
	Purged  int // sessions removed for good by the clean-up
}

// DeleteSession puts a session in the Trash. ErrNotFound when it isn't
// there (or is in the Trash already); ChangedElsewhere, with the version as
// it is now, when base isn't its version.
func DeleteSession(ctx context.Context, s *Save, id string, base int) (SessionDeleted, error) {
	row, err := s.q.LockSession(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return SessionDeleted{}, ErrNotFound
	}
	if err != nil {
		return SessionDeleted{}, oplog.Coded("session.lock", err)
	}
	if err := Check(int(row.Version), base); err != nil {
		return SessionDeleted{}, err
	}
	v, err := s.q.SoftDeleteSession(ctx, row.ID)
	if err != nil {
		return SessionDeleted{}, oplog.Coded("session.delete", err)
	}
	if err := s.LogAction(ctx, "core.reading_session", row.ID, "delete"); err != nil {
		return SessionDeleted{}, err
	}
	purged, err := purgeTrash(ctx, s)
	if err != nil {
		return SessionDeleted{}, err
	}
	return SessionDeleted{ID: row.ID, Version: int(v), Purged: purged}, nil
}

// Overlap is the pages a restored session shares with another session of the
// same item on the same day (phase 25's overlap rule).
type Overlap struct{ From, To int }

// SessionRestored is what restoring a session did.
type SessionRestored struct {
	ID      string
	Version int
	Work    string
	Overlap *Overlap // set when it shares pages with a live session; it is restored all the same
	Purged  int
}

// RestoreSession brings a session back from the Trash as it was. It never
// refuses an overlap: it reports it, and the answer's words say so.
// ErrNotFound when the session isn't in the Trash, was deleted too long ago
// or its item is gone; ChangedElsewhere when base isn't its version.
func RestoreSession(ctx context.Context, s *Save, id string, base int) (SessionRestored, error) {
	row, err := s.q.LockTrashedSession(ctx, store.LockTrashedSessionParams{ID: id, TrashDays: TrashDays})
	if errors.Is(err, pgx.ErrNoRows) {
		return SessionRestored{}, ErrNotFound
	}
	if err != nil {
		return SessionRestored{}, oplog.Coded("session.lock_trashed", err)
	}
	if err := Check(int(row.Version), base); err != nil {
		return SessionRestored{}, err
	}
	v, err := s.q.RestoreSession(ctx, row.ID)
	if err != nil {
		return SessionRestored{}, oplog.Coded("session.restore", err)
	}
	if err := s.LogAction(ctx, "core.reading_session", row.ID, "restore"); err != nil {
		return SessionRestored{}, err
	}
	out := SessionRestored{ID: row.ID, Version: int(v), Work: row.WorkID}
	// "Something else" never warns (as when logging); every other item does.
	if row.WorkKind != "other" {
		o, err := s.q.FirstOverlappingSession(ctx, store.FirstOverlappingSessionParams{
			WorkID: row.WorkID, SessionDate: row.SessionDate, ID: row.ID, PageFrom: row.PageFrom, PageTo: row.PageTo,
		})
		switch {
		case errors.Is(err, pgx.ErrNoRows):
		case err != nil:
			return SessionRestored{}, oplog.Coded("session.overlap", err)
		default:
			out.Overlap = &Overlap{From: max(int(row.PageFrom), int(o.PageFrom)), To: min(int(row.PageTo), int(o.PageTo))}
		}
	}
	if out.Purged, err = purgeTrash(ctx, s); err != nil {
		return SessionRestored{}, err
	}
	return out, nil
}

// purgeTrash removes the sessions deleted TrashDays ago or more and says how
// many. The caller logs the count after the save commits.
func purgeTrash(ctx context.Context, s *Save) (int, error) {
	n, err := s.q.PurgeTrash(ctx, TrashDays)
	if err != nil {
		return 0, oplog.Coded("trash.purge", err)
	}
	return int(n), nil
}
