package saves

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

// The Story page's saves (phase 34). Database tests: skipped without
// TEST_DATABASE_URL, run in CI.

// newStory makes an unconfirmed story of its own, with a rating, a chapter map
// and a link, and nothing that would stop it being deleted.
func newStory(t *testing.T, ctx context.Context, tx pgx.Tx, title string) string {
	t.Helper()
	var work string
	if err := tx.QueryRow(ctx, `INSERT INTO core.work (kind, title, pages) VALUES ('side_story', $1, 40) RETURNING id::text`, title).Scan(&work); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{
		`INSERT INTO core.side_story (work_id, banner_arc, banner_sort_key) VALUES ($1, 1, 999)`,
		`INSERT INTO core.work_entity (work_id, entity_id, entity_kind, role)
		 SELECT $1::uuid, id, 'character', 'main' FROM core.entity WHERE kind = 'character' LIMIT 1`,
		`WITH r AS (INSERT INTO core.rating (work_id, rubric_version_id)
		     SELECT $1::uuid, id FROM core.rubric_version WHERE status = 'current' RETURNING id, rubric_version_id)
		 INSERT INTO core.rating_value (rating_id, rubric_version_id, component_id, value)
		 SELECT r.id, r.rubric_version_id, c.id, 1 FROM r JOIN core.rubric_component c ON c.rubric_version_id = r.rubric_version_id`,
		`WITH m AS (INSERT INTO core.chapter_map (work_id, research_key, track_chapters) VALUES ($1::uuid, 'made-up-' || $1::text, true) RETURNING id)
		 INSERT INTO core.chapter_part (chapter_map_id, position, kind, number, start_page) SELECT id, 0, 'chapter', 1, 1 FROM m`,
	} {
		if _, err := tx.Exec(ctx, q, work); err != nil {
			t.Fatal(err)
		}
	}
	return work
}

// liveRows counts a story's rows that aren't deleted, across its tables.
func liveRows(t *testing.T, ctx context.Context, tx pgx.Tx, work string) int {
	t.Helper()
	var n int
	if err := tx.QueryRow(ctx, `
		SELECT (SELECT count(*) FROM core.work WHERE id = $1 AND deleted_at IS NULL)
		     + (SELECT count(*) FROM core.side_story WHERE work_id = $1 AND deleted_at IS NULL)
		     + (SELECT count(*) FROM core.work_entity WHERE work_id = $1 AND deleted_at IS NULL)
		     + (SELECT count(*) FROM core.rating WHERE work_id = $1 AND deleted_at IS NULL)
		     + (SELECT count(*) FROM core.rating_value v JOIN core.rating r ON r.id = v.rating_id WHERE r.work_id = $1 AND v.deleted_at IS NULL)
		     + (SELECT count(*) FROM core.chapter_map WHERE work_id = $1 AND deleted_at IS NULL)
		     + (SELECT count(*) FROM core.chapter_part p JOIN core.chapter_map m ON m.id = p.chapter_map_id WHERE m.work_id = $1 AND p.deleted_at IS NULL)`,
		work).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestConfirmAStory(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		work := newStory(t, ctx, tx, "A Made-Up Draft")
		var version int
		if err := tx.QueryRow(ctx, `SELECT version FROM core.side_story WHERE work_id = $1`, work).Scan(&version); err != nil {
			t.Fatal(err)
		}
		confirm := func(base int) (StoryConfirmed, error) {
			var out StoryConfirmed
			err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
				var err error
				out, err = ConfirmStory(ctx, s, work, base)
				return err
			})
			return out, err
		}
		var changed *ChangedElsewhere
		if _, err := confirm(version + 5); !errors.As(err, &changed) {
			t.Errorf("another version: %v", err)
		}
		before := len(changeLog(t, ctx, tx))
		got, err := confirm(version)
		if err != nil || got.Version != version+1 {
			t.Fatalf("confirming: %+v, %v", got, err)
		}
		log := changeLog(t, ctx, tx)[before:]
		if len(log) != 1 || log[0].field != "confirmed_at" || log[0].row != work {
			t.Errorf("the change log %+v; want one confirmed_at row", log)
		}
		// Again, with the old version: nothing to do, and no new log row.
		if again, err := confirm(version); err != nil || again.Version != got.Version || len(changeLog(t, ctx, tx)) != before+1 {
			t.Errorf("confirming twice: %+v, %v", again, err)
		}
	})
}

func TestDeleteAStoryAndUndoIt(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		work := newStory(t, ctx, tx, "A Made-Up Story to Delete")
		var version int
		if err := tx.QueryRow(ctx, `SELECT version FROM core.side_story WHERE work_id = $1`, work).Scan(&version); err != nil {
			t.Fatal(err)
		}
		had := liveRows(t, ctx, tx, work)
		run := func(fn func(context.Context, *Save, string, int) (int, error), base int) (int, error) {
			var v int
			err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
				var err error
				v, err = fn(ctx, s, work, base)
				return err
			})
			return v, err
		}

		var changed *ChangedElsewhere
		if _, err := run(DeleteStory, version+5); !errors.As(err, &changed) {
			t.Errorf("another version: %v", err)
		}
		if _, err := run(RestoreStory, version); !errors.Is(err, ErrNotFound) {
			t.Errorf("restoring a live story: %v", err)
		}
		// A queued story, and one with sessions, can't be deleted.
		var queued string
		if err := tx.QueryRow(ctx, `SELECT s.work_id::text FROM core.side_story s JOIN core.queue_entry q ON q.work_id = s.work_id LIMIT 1`).Scan(&queued); err != nil {
			t.Fatal(err)
		}
		var blocked *StoryBlocked
		err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
			var v int
			if err := tx.QueryRow(ctx, `SELECT version FROM core.side_story WHERE work_id = $1`, queued).Scan(&v); err != nil {
				return err
			}
			_, err := DeleteStory(ctx, s, queued, v)
			return err
		})
		if !errors.As(err, &blocked) || blocked.Queued == 0 {
			t.Errorf("a queued story: %v", err)
		}

		gone, err := run(DeleteStory, version)
		if err != nil || gone != version+1 {
			t.Fatalf("a delete: %d, %v", gone, err)
		}
		if n := liveRows(t, ctx, tx, work); n != 0 {
			t.Errorf("%d rows of the deleted story are still live", n)
		}
		if _, err := run(DeleteStory, gone); !errors.Is(err, ErrNotFound) {
			t.Errorf("deleting twice: %v", err)
		}
		back, err := run(RestoreStory, gone)
		if err != nil || back != gone+1 {
			t.Fatalf("an undo: %d, %v", back, err)
		}
		if n := liveRows(t, ctx, tx, work); n != had {
			t.Errorf("%d live rows after the undo, %d before the delete", n, had)
		}
	})
}
