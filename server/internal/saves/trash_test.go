package saves

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Deleting a session, the Trash and Restore (phase 28, D10). Database tests:
// skipped without TEST_DATABASE_URL, run in CI.

func deleteIt(ctx context.Context, tx pgx.Tx, id string, base int) (SessionDeleted, error) {
	var out SessionDeleted
	err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
		var err error
		out, err = DeleteSession(ctx, s, id, base)
		return err
	})
	return out, err
}

func restoreIt(ctx context.Context, tx pgx.Tx, id string, base int) (SessionRestored, error) {
	var out SessionRestored
	err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
		var err error
		out, err = RestoreSession(ctx, s, id, base)
		return err
	})
	return out, err
}

// deletedDaysAgo marks a session as deleted that many days ago (the Trash's clock).
func deletedDaysAgo(t *testing.T, ctx context.Context, tx pgx.Tx, id string, days int) {
	t.Helper()
	if _, err := tx.Exec(ctx, `UPDATE core.reading_session SET deleted_at = now() - make_interval(days => $2) WHERE id = $1`, id, days); err != nil {
		t.Fatal(err)
	}
}

func sessionRows(t *testing.T, ctx context.Context, tx pgx.Tx, id string) (rows int, deleted bool) {
	t.Helper()
	if err := tx.QueryRow(ctx, `SELECT count(*), coalesce(bool_or(deleted_at IS NOT NULL), false) FROM core.reading_session WHERE id = $1`, id).Scan(&rows, &deleted); err != nil {
		t.Fatal(err)
	}
	return rows, deleted
}

func TestDeleteASessionAndRestoreIt(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		day := calendar.MustParse("2026-12-10")
		// The first session of an Upcoming story moves it to Reading; deleting that session
		// never moves it back.
		work := storyWith(t, ctx, tx, "upcoming")
		made, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 1, To: 5})
		if err != nil || statusOf(t, ctx, tx, work) != "reading" {
			t.Fatalf("logging: %v", err)
		}
		before := len(changeLog(t, ctx, tx))
		gone, err := deleteIt(ctx, tx, made.ID, made.Version)
		if err != nil || gone.ID != made.ID || gone.Version != made.Version+1 {
			t.Fatalf("a delete: %+v, %v", gone, err)
		}
		if _, deleted := sessionRows(t, ctx, tx, made.ID); !deleted {
			t.Error("the session isn't marked deleted")
		}
		if got := statusOf(t, ctx, tx, work); got != "reading" {
			t.Errorf("deleting moved the status to %s", got)
		}
		log := changeLog(t, ctx, tx)[before:]
		if len(log) != 1 || log[0].action != "delete" || log[0].table != "core.reading_session" || log[0].row != made.ID || log[0].actor != "bobi" {
			t.Errorf("the change log %+v; want one delete row", log)
		}
		trash, err := store.New(tx).ListTrash(ctx, TrashDays)
		if err != nil || len(trash) != 1 || trash[0].ID != made.ID || int(trash[0].Version) != gone.Version {
			t.Errorf("the Trash: %+v, %v", trash, err)
		}
		live, err := store.New(tx).ListSessions(ctx)
		if err != nil {
			t.Fatal(err)
		}
		for _, s := range live {
			if s.ID == made.ID {
				t.Error("a deleted session is still in the sums' list")
			}
		}

		// Deleted already, or never there: not found. A stale version says where it is now.
		if _, err := deleteIt(ctx, tx, made.ID, gone.Version); !errors.Is(err, ErrNotFound) {
			t.Errorf("a second delete: %v", err)
		}
		if _, err := deleteIt(ctx, tx, missingID, 1); !errors.Is(err, ErrNotFound) {
			t.Errorf("a missing session: %v", err)
		}
		var elsewhere *ChangedElsewhere
		if _, err := restoreIt(ctx, tx, made.ID, made.Version); !errors.As(err, &elsewhere) || elsewhere.Version != gone.Version {
			t.Errorf("a stale restore: %v", err)
		}

		before = len(changeLog(t, ctx, tx))
		back, err := restoreIt(ctx, tx, made.ID, gone.Version)
		if err != nil || back.Version != gone.Version+1 || back.Overlap != nil || back.Work != work {
			t.Fatalf("a restore: %+v, %v", back, err)
		}
		if _, deleted := sessionRows(t, ctx, tx, made.ID); deleted {
			t.Error("the session is still marked deleted")
		}
		if log := changeLog(t, ctx, tx)[before:]; len(log) != 1 || log[0].action != "restore" || log[0].row != made.ID {
			t.Errorf("the change log %+v; want one restore row", log)
		}
		if _, err := restoreIt(ctx, tx, made.ID, back.Version); !errors.Is(err, ErrNotFound) {
			t.Errorf("restoring a session that isn't in the Trash: %v", err)
		}
		// A stale delete of the restored session says where it is now.
		if _, err := deleteIt(ctx, tx, made.ID, made.Version); !errors.As(err, &elsewhere) || elsewhere.Version != back.Version {
			t.Errorf("a stale delete: %v", err)
		}
	})
}

func TestRestoreNeverRefusesAnOverlapButSaysSo(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		day := calendar.MustParse("2026-12-10")
		work := storyWith(t, ctx, tx, "reading")
		a, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 1, To: 5})
		if err != nil {
			t.Fatal(err)
		}
		gone, err := deleteIt(ctx, tx, a.ID, a.Version)
		if err != nil {
			t.Fatal(err)
		}
		// Logged since: pages 4–8 the same day (shares 4–5), and 6–9 another day (shares nothing).
		if _, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 4, To: 8}); err != nil {
			t.Fatal(err)
		}
		if _, err := logIt(ctx, tx, SessionParams{Work: work, Date: day.AddDays(-1), From: 1, To: 5}); err != nil {
			t.Fatal(err)
		}
		back, err := restoreIt(ctx, tx, a.ID, gone.Version)
		if err != nil || back.Overlap == nil || back.Overlap.From != 4 || back.Overlap.To != 5 {
			t.Fatalf("a restore over an overlap: %+v, %v", back, err)
		}
		if _, deleted := sessionRows(t, ctx, tx, a.ID); deleted {
			t.Error("the overlapping session was not restored")
		}

		// Something else never warns, as when logging.
		b, err := logIt(ctx, tx, SessionParams{OtherTitle: "A Made-Up Book", OtherPages: 50, Date: day, From: 1, To: 5})
		if err != nil {
			t.Fatal(err)
		}
		goneB, err := deleteIt(ctx, tx, b.ID, b.Version)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := logIt(ctx, tx, SessionParams{OtherTitle: "a made-up book", Date: day, From: 3, To: 6}); err != nil {
			t.Fatal(err)
		}
		if back, err := restoreIt(ctx, tx, b.ID, goneB.Version); err != nil || back.Overlap != nil {
			t.Errorf("restoring something else: %+v, %v", back, err)
		}
	})
}

func TestTheTrashIsEmptiedOnWrite(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		day := calendar.MustParse("2026-12-10")
		work := storyWith(t, ctx, tx, "reading")
		var ids []string
		var versions []int
		for i := 0; i < 4; i++ {
			s, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 1 + 10*i, To: 5 + 10*i})
			if err != nil {
				t.Fatal(err)
			}
			g, err := deleteIt(ctx, tx, s.ID, s.Version)
			if err != nil {
				t.Fatal(err)
			}
			ids, versions = append(ids, s.ID), append(versions, g.Version)
		}
		old, edge, recent, last := ids[0], ids[1], ids[2], ids[3]
		deletedDaysAgo(t, ctx, tx, old, TrashDays+1)
		deletedDaysAgo(t, ctx, tx, edge, TrashDays) // exactly 30 days: gone
		deletedDaysAgo(t, ctx, tx, recent, TrashDays-1)

		// Past the 30 days a session isn't in the Trash, even before a write empties it.
		trash, err := store.New(tx).ListTrash(ctx, TrashDays)
		if err != nil || len(trash) != 2 {
			t.Fatalf("the Trash lists %d, %v; want the two within 30 days", len(trash), err)
		}
		if _, err := restoreIt(ctx, tx, old, versions[0]+1); !errors.Is(err, ErrNotFound) {
			t.Errorf("restoring one deleted 31 days ago: %v", err)
		}
		if rows, _ := sessionRows(t, ctx, tx, old); rows != 1 {
			t.Fatal("a failed restore emptied the Trash")
		}

		// The next delete or restore removes for good what is past it, and only that.
		next, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 90, To: 95})
		if err != nil {
			t.Fatal(err)
		}
		gone, err := deleteIt(ctx, tx, next.ID, next.Version)
		if err != nil || gone.Purged != 2 {
			t.Fatalf("the delete purged %d, %v; want the two past 30 days", gone.Purged, err)
		}
		for _, id := range []string{old, edge} {
			if rows, _ := sessionRows(t, ctx, tx, id); rows != 0 {
				t.Errorf("session %s is still in the table", id)
			}
		}
		for _, id := range []string{recent, last, next.ID} {
			if rows, deleted := sessionRows(t, ctx, tx, id); rows != 1 || !deleted {
				t.Errorf("session %s: %d rows, deleted %v; want it kept in the Trash", id, rows, deleted)
			}
		}
		back, err := restoreIt(ctx, tx, recent, versions[2]+1) // the delete's version plus the test's own update
		if err != nil || back.Purged != 0 {
			t.Errorf("restoring one within 30 days: %+v, %v", back, err)
		}
	})
}

func TestASessionOfAnItemThatIsGoneCannotBeRestored(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		made, err := logIt(ctx, tx, SessionParams{OtherTitle: "A Made-Up Book", OtherPages: 50, Date: calendar.MustParse("2026-12-10"), From: 1, To: 5})
		if err != nil {
			t.Fatal(err)
		}
		gone, err := deleteIt(ctx, tx, made.ID, made.Version)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `UPDATE core.work SET deleted_at = now() WHERE kind = 'other' AND lower(title) = 'a made-up book'`); err != nil {
			t.Fatal(err)
		}
		if _, err := restoreIt(ctx, tx, made.ID, gone.Version); !errors.Is(err, ErrNotFound) {
			t.Errorf("restoring a session of a deleted item: %v", err)
		}
		if trash, err := store.New(tx).ListTrash(ctx, TrashDays); err != nil || len(trash) != 0 {
			t.Errorf("the Trash lists %d, %v; want none", len(trash), err)
		}
	})
}
