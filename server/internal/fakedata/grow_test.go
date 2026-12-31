package fakedata

import (
	"context"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
)

// TestGrowAndShrink: the bigger journey has the sizes it says, and taking it
// away leaves exactly what was there.
func TestGrowAndShrink(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := Fill(ctx, tx, Generate()); err != nil {
			t.Fatal(err)
		}
		count := func() (n [6]int) {
			t.Helper()
			if err := tx.QueryRow(ctx, `SELECT (SELECT count(*) FROM core.side_story), (SELECT count(*) FROM core.reading_session),
				(SELECT count(*) FROM core.rating_value), (SELECT count(*) FROM core.volume_spine),
				(SELECT count(*) FROM core.publication WHERE cover_file_id IS NOT NULL),
				(SELECT count(*) FROM core.side_story WHERE cover_file_id IS NOT NULL)`).
				Scan(&n[0], &n[1], &n[2], &n[3], &n[4], &n[5]); err != nil {
				t.Fatal(err)
			}
			return n
		}
		before := count()
		same := strings.Repeat("a", 64)
		if err := Grow(ctx, tx, Pictures{CoverSHA256: same, SpineSHA256: same}); err != nil {
			t.Fatal(err)
		}
		grown := count()
		if grown[0] != GrownStories || grown[1] < GrownSessions || grown[3]+grown[4]+grown[5] != GrownPictures {
			t.Errorf("grown to %v", grown)
		}
		if err := Shrink(ctx, tx); err != nil {
			t.Fatal(err)
		}
		if after := count(); after != before {
			t.Errorf("before %v, after %v", before, after)
		}
	})
}
