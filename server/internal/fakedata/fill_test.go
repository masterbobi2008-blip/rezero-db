package fakedata

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// These tests need a migrated database (TEST_DATABASE_URL), like the
// database package's: skipped without one, unless REQUIRE_DATABASE=1 (CI).
// Each runs in a transaction that is rolled back, signed in as the API's own
// login, so they also prove that login can write everything the generator
// writes.
func inAPITx(t *testing.T, fn func(ctx context.Context, tx pgx.Tx)) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		if os.Getenv("REQUIRE_DATABASE") == "1" {
			t.Fatal("TEST_DATABASE_URL is not set")
		}
		t.Skip("no test database (set TEST_DATABASE_URL)")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	for _, stmt := range []string{`GRANT ` + database.APILogin + ` TO current_user`, `SET LOCAL ROLE ` + database.APILogin} {
		if _, err := tx.Exec(ctx, stmt); err != nil {
			t.Fatalf("%s: %v", stmt, err)
		}
	}
	fn(ctx, tx)
}

func TestFillReadAndReset(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		d := Generate()
		q := store.New(tx)
		before, err := q.SeedCounts(ctx)
		if err != nil {
			t.Fatal(err)
		}

		sum, err := Fill(ctx, tx, d)
		if err != nil {
			t.Fatal(err)
		}
		t.Log("made up: " + sum.String())

		// Every read query works on the made-up data and sees all of it.
		stories, err := q.ListSideStories(ctx)
		if err != nil || len(stories) != len(d.Stories) {
			t.Errorf("side stories: %d (%v), want %d", len(stories), err, len(d.Stories))
		}
		entities, err := q.ListEntities(ctx)
		if err != nil || len(entities) != len(d.People)+5 {
			t.Errorf("entities: %d (%v), want %d people and places and 5 camps", len(entities), err, len(d.People))
		}
		sessions, err := q.ListSessions(ctx)
		if err != nil || len(sessions) != len(d.Sessions) {
			t.Errorf("sessions: %d (%v), want %d", len(sessions), err, len(d.Sessions))
		}
		for i := 1; i < len(sessions); i++ {
			a, b := store.Date(sessions[i-1].SessionDate), store.Date(sessions[i].SessionDate)
			if b.Before(a) {
				t.Fatalf("sessions out of log order at %d", i)
			}
		}
		queue, err := q.ListQueue(ctx)
		if err != nil || len(queue) != len(d.Queue) {
			t.Errorf("queue: %d (%v), want %d", len(queue), err, len(d.Queue))
		}
		parts, err := q.ListChapterParts(ctx)
		if err != nil || len(parts) == 0 {
			t.Errorf("chapter parts: %d (%v)", len(parts), err)
		}
		values, err := q.ListRatingValues(ctx)
		want := 0
		for _, s := range d.Stories {
			want += len(s.Rating) + len(s.RatingV2)
		}
		if err != nil || len(values) != want {
			t.Errorf("rating values: %d (%v), want %d", len(values), err, want)
		}
		for _, v := range values {
			if _, ok, err := store.Decimal(v.Value); !ok || err != nil {
				t.Errorf("a rating value doesn't read back: %v", err)
			}
		}
		for _, x := range []func() error{
			func() error { _, err := q.ListArcs(ctx); return err },
			func() error { _, err := q.ListStoryPeriods(ctx); return err },
			func() error { _, err := q.ListPublications(ctx); return err },
			func() error { _, err := q.ListWorks(ctx); return err },
			func() error { _, err := q.ListEntityAliases(ctx); return err },
			func() error { _, err := q.ListWorkEntities(ctx); return err },
			func() error { _, err := q.ListWorkAttachments(ctx); return err },
			func() error { _, err := q.ListFileDetails(ctx, []string{}); return err },
			func() error { _, err := q.ListRubricVersions(ctx); return err },
			func() error { _, err := q.ListRubricComponents(ctx); return err },
			func() error { _, err := q.ListRubricItems(ctx); return err },
			func() error { _, err := q.ListRatings(ctx); return err },
			func() error { _, err := q.ListChapterMaps(ctx); return err },
			func() error { _, err := q.GetSettings(ctx); return err },
		} {
			if err := x(); err != nil {
				t.Error(err)
			}
		}

		// The canaries are stored as made, so a leak test can look for them.
		var stored int
		err = tx.QueryRow(ctx, `SELECT
			(SELECT count(*) FROM core.entity WHERE name LIKE 'CANARY#%')
		  + (SELECT count(*) FROM core.entity_alias WHERE alias LIKE 'CANARY#%')
		  + (SELECT count(*) FROM core.chapter_part WHERE title LIKE 'CANARY#%')
		  + (SELECT count(*) FROM core.chapter_map WHERE research_name LIKE 'CANARY#%')
		  + (SELECT count(*) FROM core.arc WHERE name LIKE 'CANARY#%')
		  + (SELECT count(*) FROM core.story_period WHERE name LIKE 'CANARY#%')
		  + (SELECT count(*) FROM core.library_story WHERE title LIKE 'CANARY#%')
		  + (SELECT count(*) FROM core.library_chapter WHERE title LIKE '%CANARY#%')
		  + (SELECT count(*) FROM core.library_pdf WHERE drive_id LIKE '%CANARY#%')
		  + (SELECT count(*) FROM core.library_text WHERE text LIKE '%CANARY#%')`).Scan(&stored)
		if err != nil || stored != sum.Canaries {
			t.Errorf("%d canaries stored (%v), want %d", stored, err, sum.Canaries)
		}

		if _, err := Fill(ctx, tx, d); !errors.Is(err, ErrAlreadyFilled) {
			t.Errorf("a second fill: %v, want ErrAlreadyFilled", err)
		}

		if err := Reset(ctx, tx); err != nil {
			t.Fatal(err)
		}
		after, err := q.SeedCounts(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if after != before {
			t.Errorf("after the reset the seeds are %+v, want %+v", after, before)
		}
		if made, _ := q.CountMadeUpRows(ctx, Marker); made != 0 {
			t.Errorf("%d made-up rows left after the reset", made)
		}
		var left int
		err = tx.QueryRow(ctx, `SELECT
			(SELECT count(*) FROM core.entity WHERE kind <> 'camp')
		  + (SELECT count(*) FROM core.work WHERE pages IS NOT NULL)
		  + (SELECT count(*) FROM core.arc WHERE name IS NOT NULL)
		  + (SELECT count(*) FROM core.entity WHERE name LIKE '%(made up)')
		  + (SELECT count(*) FROM core.story_period WHERE name LIKE '%(made up)')`).Scan(&left)
		if err != nil || left != 0 {
			t.Errorf("%d made-up values left after the reset (%v)", left, err)
		}
	})
}

// TestNeverTouchesRealData: one row the generator didn't make, and both
// Fill and Reset refuse.
func TestNeverTouchesRealData(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := tx.Exec(ctx, `INSERT INTO core.work (kind, title) VALUES ('other', 'A real-looking notebook')`); err != nil {
			t.Fatal(err)
		}
		if _, err := Fill(ctx, tx, Generate()); !errors.Is(err, ErrRealData) {
			t.Errorf("fill: %v, want ErrRealData", err)
		}
		if err := Reset(ctx, tx); !errors.Is(err, ErrRealData) {
			t.Errorf("reset: %v, want ErrRealData", err)
		}
		var n int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM core.work WHERE title LIKE 'A real-looking%'`).Scan(&n); err != nil || n != 1 {
			t.Errorf("the real row: %d (%v)", n, err)
		}
	})
}
