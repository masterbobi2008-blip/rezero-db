package views

import (
	"context"
	"os"
	"strconv"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// inAPITx runs fn in a transaction that is rolled back, signed in as the
// API's own login (rezero_api), on the test database (TEST_DATABASE_URL):
// skipped without one, unless REQUIRE_DATABASE=1 (CI).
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

// TestViewsFromTheDatabase reads the made-up journey back through the real
// queries, as the API's login, and runs the same checks as the in-memory
// journey: the queries and the views agree, and no canary leaks.
func TestViewsFromTheDatabase(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if os.Getenv("MADE_UP_DATA") != "there" { // it is in a restored database (phase 74)
			if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
				t.Fatal(err)
			}
		}
		d, err := LoadFrom(ctx, store.New(tx))
		if err != nil {
			t.Fatal(err)
		}
		checkMadeUpViews(t, d)

		// The score preview reads only the rubrics, on a database that
		// holds ratings.
		rubrics, err := RubricsFrom(ctx, store.New(tx))
		if err != nil {
			t.Fatal(err)
		}
		if len(rubrics) != len(d.Rubrics) {
			t.Fatalf("%d rubric versions, the full load has %d", len(rubrics), len(d.Rubrics))
		}
		p := ScorePreview(rubrics, api.ScorePreviewRequest{Values: awkwardDuo()})
		if !p.Complete || p.Line == nil || p.Line.Score.Shown != "5.08" {
			t.Errorf("score preview from the database: %+v", p)
		}
	})
}

// TestTheSeedsAlone: production holds only the seeds until the move (phase
// 21); every view still answers.
func TestTheSeedsAlone(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		d, err := LoadFrom(ctx, store.New(tx))
		if err != nil {
			t.Fatal(err)
		}
		w := Build(d, testNow)
		home := w.Home()
		if home.ReadingPosition != 0 || home.Current != nil || home.UpNext == nil || home.UpNext.Title != "Volume 1" {
			t.Errorf("home on the seeds: %+v", home)
		}
		side := w.SideContent()
		if len(side.Stories) != 0 || len(side.Arcs) != 10 || side.Rubric.Code != "v3" {
			t.Errorf("the list on the seeds: %+v", side)
		}
		for _, a := range side.Arcs {
			if a.Arc.Label != "Arc "+strconv.Itoa(a.Arc.Number) {
				t.Errorf("arc %d is labelled %q on the seeds", a.Arc.Number, a.Arc.Label)
			}
		}
	})
}
