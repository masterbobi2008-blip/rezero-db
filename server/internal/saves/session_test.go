package saves

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// The log's saves (phase 25, 03 "Status automation", D15 N1). Database tests:
// skipped without TEST_DATABASE_URL, run in CI.

const missingID = "0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c"

func storyWith(t *testing.T, ctx context.Context, tx pgx.Tx, status string) string {
	t.Helper()
	var work string
	if err := tx.QueryRow(ctx, `SELECT work_id::text FROM core.side_story WHERE status = $1 AND deleted_at IS NULL ORDER BY banner_arc, banner_sort_key LIMIT 1`, status).Scan(&work); err != nil {
		t.Fatalf("a %s story: %v", status, err)
	}
	return work
}

func statusOf(t *testing.T, ctx context.Context, tx pgx.Tx, work string) string {
	t.Helper()
	var s string
	if err := tx.QueryRow(ctx, `SELECT status FROM core.side_story WHERE work_id = $1`, work).Scan(&s); err != nil {
		t.Fatal(err)
	}
	return s
}

func logIt(ctx context.Context, tx pgx.Tx, p SessionParams) (SessionSaved, error) {
	var out SessionSaved
	err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
		var err error
		out, err = LogSession(ctx, s, p)
		return err
	})
	return out, err
}

func TestFirstSessionMovesAStoryToReading(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		day := calendar.MustParse("2026-12-10")
		for _, from := range []string{"upcoming", "bypassed", "dropped"} {
			work := storyWith(t, ctx, tx, from)
			before := len(changeLog(t, ctx, tx))
			got, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 1, To: 5})
			if err != nil {
				t.Fatalf("%s: %v", from, err)
			}
			if !got.Moved || got.Story == nil || got.Story.Status != "reading" || statusOf(t, ctx, tx, work) != "reading" {
				t.Errorf("%s: %+v; want moved to reading", from, got)
			}
			log := changeLog(t, ctx, tx)[before:]
			if len(log) != 2 || log[0].field != "status" || text(log[0].old) != from || text(log[0].new) != "reading" || log[1].action != "insert" || log[0].save != log[1].save {
				t.Errorf("%s: the change log %+v; want a status change and the insert under one save", from, log)
			}
		}
		// A story already being read stays as it is; a re-read never moves a status.
		reading := storyWith(t, ctx, tx, "reading")
		if got, err := logIt(ctx, tx, SessionParams{Work: reading, Date: day, From: 1, To: 5}); err != nil || got.Moved {
			t.Errorf("a story being read: %+v, %v", got, err)
		}
		up := storyWith(t, ctx, tx, "upcoming")
		if got, err := logIt(ctx, tx, SessionParams{Work: up, Date: day, From: 1, To: 5, Reread: true}); err != nil || got.Moved || statusOf(t, ctx, tx, up) != "upcoming" {
			t.Errorf("a re-read: %+v, %v", got, err)
		}
	})
}

func TestSomethingElseFindsOrMakesOneWork(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		day := calendar.MustParse("2026-12-10")
		a, err := logIt(ctx, tx, SessionParams{OtherTitle: "A Made-Up Book", OtherPages: 120, Date: day, From: 1, To: 10})
		if err != nil {
			t.Fatal(err)
		}
		b, err := logIt(ctx, tx, SessionParams{OtherTitle: "a made-up book", OtherPages: 999, Date: day, From: 11, To: 20})
		if err != nil {
			t.Fatal(err)
		}
		var works, sessions int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM core.work WHERE kind = 'other'`).Scan(&works); err != nil {
			t.Fatal(err)
		}
		if err := tx.QueryRow(ctx, `SELECT count(DISTINCT work_id), 0 FROM core.reading_session WHERE id IN ($1, $2)`, a.ID, b.ID).Scan(&sessions, new(int)); err != nil {
			t.Fatal(err)
		}
		if works != 1 || sessions != 1 {
			t.Errorf("%d typed works and %d among the two sessions; want one work found again, ignoring case", works, sessions)
		}
		if a.Story != nil || a.Moved {
			t.Errorf("something typed has no story: %+v", a)
		}
	})
}

// A session logged offline carries the time the device logged it (D6 point 7,
// D15 N1): sent in the wrong order, the log order within the day is still the order
// the sessions were logged in. Without a time, the database's own clock is used.
func TestASessionKeepsTheTimeTheDeviceLoggedIt(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		work := storyWith(t, ctx, tx, "reading")
		day := calendar.MustParse("2026-12-10")
		earlier, later := "2026-12-10T08:00:00.250Z", "2026-12-10T09:30:00Z"
		second, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 1, To: 5, LoggedAt: &later})
		if err != nil {
			t.Fatal(err)
		}
		first, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 6, To: 9, LoggedAt: &earlier})
		if err != nil {
			t.Fatal(err)
		}
		plain, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 10, To: 12})
		if err != nil {
			t.Fatal(err)
		}
		rows, err := tx.Query(ctx, `SELECT id::text, to_char(logged_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
			FROM core.reading_session WHERE id = ANY($1::uuid[]) ORDER BY session_date, logged_at, id`,
			[]string{first.ID, second.ID})
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		var order, stamps []string
		for rows.Next() {
			var id, at string
			if err := rows.Scan(&id, &at); err != nil {
				t.Fatal(err)
			}
			order, stamps = append(order, id), append(stamps, at)
		}
		if len(order) != 2 || order[0] != first.ID || order[1] != second.ID {
			t.Fatalf("the log order %v; want the one logged earlier first, though it was sent last", order)
		}
		if stamps[0] != "2026-12-10T08:00:00.250Z" || stamps[1] != "2026-12-10T09:30:00.000Z" {
			t.Errorf("stored times %v; want the device's", stamps)
		}
		rows.Close()
		// A session sent with no time is logged now (the transaction's own clock).
		var now bool
		if err := tx.QueryRow(ctx, `SELECT logged_at = now() FROM core.reading_session WHERE id = $1`, plain.ID).Scan(&now); err != nil || !now {
			t.Errorf("a session with no time: logged now %v, %v", now, err)
		}
	})
}

func TestARepeatedOperationWritesNothing(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		const op = "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57"
		run := func(fingerprint string, write bool) (Replay, bool, error) {
			var r Replay
			var found bool
			err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
				var err error
				if r, found, err = Replayed(ctx, s, op, fingerprint); err != nil || found {
					return err
				}
				if write {
					return RememberOp(ctx, s, op, fingerprint, 201, []byte(`{"id":"x"}`))
				}
				return nil
			})
			return r, found, err
		}
		if _, found, err := run("one", true); err != nil || found {
			t.Fatalf("the first time: found %v, %v", found, err)
		}
		r, found, err := run("one", true)
		var compact bytes.Buffer
		_ = json.Compact(&compact, r.Answer) // the database keeps JSON with its own spacing
		if err != nil || !found || r.Status != 201 || compact.String() != `{"id":"x"}` {
			t.Fatalf("a repeat: %+v %v %v; want the stored answer", r, found, err)
		}
		if _, _, err := run("two", false); !errors.Is(err, ErrOpReused) {
			t.Errorf("the same ID with another request: %v; want ErrOpReused", err)
		}
	})
}

func TestChangeASession(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		work := storyWith(t, ctx, tx, "reading")
		day := calendar.MustParse("2026-12-10")
		made, err := logIt(ctx, tx, SessionParams{Work: work, Date: day, From: 40, To: 41})
		if err != nil {
			t.Fatal(err)
		}
		change := func(id string, c SessionChange) (SessionNow, error) {
			var now SessionNow
			err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
				var err error
				now, err = ChangeSession(ctx, s, id, c)
				return err
			})
			return now, err
		}
		note := "A made-up note"
		before := len(changeLog(t, ctx, tx))
		now, err := change(made.ID, SessionChange{Base: made.Version, SessionParams: SessionParams{Work: work, Date: day, From: 40, To: 43, Note: &note}, NoteSent: true})
		if err != nil || now.Version != made.Version+1 {
			t.Fatalf("a change: %+v, %v", now, err)
		}
		log := changeLog(t, ctx, tx)[before:]
		if len(log) != 2 || log[0].field != "page_to" || log[1].field != "note" {
			t.Errorf("the change log %+v; want page_to and note, nothing else", log)
		}
		// The same values again change nothing.
		again, err := change(made.ID, SessionChange{Base: now.Version, SessionParams: SessionParams{Work: work, Date: day, From: 40, To: 43, Note: &note}, NoteSent: true})
		if err != nil || again.Version != now.Version {
			t.Errorf("no change: %+v, %v", again, err)
		}
		if _, err := change(made.ID, SessionChange{Base: made.Version, SessionParams: SessionParams{Work: work, Date: day, From: 1, To: 2}}); !errors.As(err, new(*ChangedElsewhere)) {
			t.Errorf("a stale change: %v", err)
		}
		if _, err := change(missingID, SessionChange{Base: 1, SessionParams: SessionParams{Work: work, Date: day, From: 1, To: 2}}); !errors.Is(err, ErrNotFound) {
			t.Errorf("a missing session: %v", err)
		}
		if got := statusOf(t, ctx, tx, work); got != "reading" {
			t.Errorf("editing moved the status to %s", got)
		}
	})
}

func TestSetCompleted(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		work := storyWith(t, ctx, tx, "reading")
		set := func(base int, status string) (StoryStatusNow, error) {
			var now StoryStatusNow
			err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
				var err error
				now, err = ChangeStoryStatus(ctx, s, work, base, status)
				return err
			})
			return now, err
		}
		var version int
		if err := tx.QueryRow(ctx, `SELECT version FROM core.side_story WHERE work_id = $1`, work).Scan(&version); err != nil {
			t.Fatal(err)
		}
		if _, err := set(version-1, "completed"); !errors.As(err, new(*ChangedElsewhere)) {
			t.Errorf("a stale version: %v", err)
		}
		now, err := set(version, "completed")
		if err != nil || now.Status != "completed" || now.Version != version+1 {
			t.Fatalf("set completed: %+v, %v", now, err)
		}
		// Asking again for the status it has is harmless, whatever the version.
		if again, err := set(1, "completed"); err != nil || again.Version != now.Version {
			t.Errorf("a repeat: %+v, %v", again, err)
		}

		errMissing := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
			_, err := ChangeStoryStatus(ctx, s, missingID, 1, "completed")
			return err
		})
		if !errors.Is(errMissing, ErrNotFound) {
			t.Errorf("a missing story: %v", errMissing)
		}
	})
}
