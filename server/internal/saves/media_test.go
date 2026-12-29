package saves

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
)

// TestSpineSaves: a volume's spine is set, replaced, removed and set again on
// one row, each change is logged, and a repeat writes nothing (phase 39.1).
func TestSpineSaves(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		// Only the media service writes files, so the owner makes these.
		var files [3]string
		if _, err := tx.Exec(ctx, `RESET ROLE`); err != nil {
			t.Fatal(err)
		}
		for i, purpose := range []string{"spine", "spine", "cover"} {
			if err := tx.QueryRow(ctx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
				VALUES ('up/made-up-' || $1::text, $2, 'made-up.png', 'image/png', 10, repeat('e', 64)) RETURNING id::text`,
				string(rune('a'+i)), purpose).Scan(&files[i]); err != nil {
				t.Fatal(err)
			}
		}
		if _, err := tx.Exec(ctx, `SET LOCAL ROLE rezero_api`); err != nil {
			t.Fatal(err)
		}
		start := len(changeLog(t, ctx, tx))
		do := func(fn func(context.Context, *Save) error) error { return RunIn(ctx, tx, fn) }
		set := func(n int16, file string) error {
			return do(func(ctx context.Context, s *Save) error { return SetSpine(ctx, s, n, file) })
		}
		remove := func(n int16) error {
			return do(func(ctx context.Context, s *Save) error { return RemoveSpine(ctx, s, n) })
		}
		restore := func(n int16) error {
			return do(func(ctx context.Context, s *Save) error { return RestoreSpine(ctx, s, n) })
		}
		steps := []struct {
			what string
			run  func() error
			logs string // the action logged, empty for nothing
		}{
			{"remove when there is none", func() error { return remove(2) }, ""},
			{"put back when there never was one", func() error { return restore(2) }, ""},
			{"set", func() error { return set(2, files[0]) }, "insert"},
			{"put back when it is there", func() error { return restore(2) }, ""},
			{"the same again", func() error { return set(2, files[0]) }, ""},
			{"replace", func() error { return set(2, files[1]) }, "update"},
			{"remove", func() error { return remove(2) }, "delete"},
			{"remove again", func() error { return remove(2) }, ""},
			{"put back", func() error { return restore(2) }, "restore"},
			{"remove once more", func() error { return remove(2) }, "delete"},
			{"set again", func() error { return set(2, files[1]) }, "update"},
		}
		for _, s := range steps {
			before := len(changeLog(t, ctx, tx))
			if err := s.run(); err != nil {
				t.Fatalf("%s: %v", s.what, err)
			}
			log := changeLog(t, ctx, tx)[before:]
			if s.logs == "" && len(log) != 0 || s.logs != "" && (len(log) != 1 || log[0].action != s.logs || log[0].table != "core.volume_spine") {
				t.Errorf("%s: logged %+v, want %q", s.what, log, s.logs)
			}
		}
		var rows int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM core.volume_spine WHERE volume_number = 2 AND file_id = $1::uuid AND deleted_at IS NULL`, files[1]).Scan(&rows); err != nil || rows != 1 {
			t.Errorf("rows %d, %v", rows, err)
		}
		if err := set(2, files[2]); !errors.Is(err, ErrNotFound) {
			t.Errorf("a cover as a spine: %v", err)
		}
		if err := set(999, files[0]); !errors.Is(err, ErrNotFound) {
			t.Errorf("a volume that isn't there: %v", err)
		}
		if got := len(changeLog(t, ctx, tx)) - start; got != 6 {
			t.Errorf("%d changes logged, want 6", got)
		}
	})
}
