package library

import (
	"context"
	"encoding/json"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/reference"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

var testNow = time.Date(2026, 12, 27, 12, 0, 0, 0, time.UTC)

// inLibraryTx fills the made-up journey without its library (as the owner),
// then signs in as rezero_library for the rest of a transaction that is rolled
// back. CI only, like the reference loader's.
func inLibraryTx(t *testing.T, fn func(ctx context.Context, tx pgx.Tx, db database.DB)) {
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
	d := fakedata.Generate()
	d.Library = nil
	if _, err := fakedata.Fill(ctx, tx, d); err != nil {
		t.Fatal(err)
	}
	for _, stmt := range []string{`GRANT rezero_library TO current_user`, `SET LOCAL ROLE rezero_library`} {
		if _, err := tx.Exec(ctx, stmt); err != nil {
			t.Fatalf("%s: %v", stmt, err)
		}
	}
	fn(ctx, tx, database.InTx{Tx: tx})
}

func world(t *testing.T, ctx context.Context, tx pgx.Tx) *views.World {
	t.Helper()
	d, err := views.LoadFrom(ctx, store.New(tx))
	if err != nil {
		t.Fatal(err)
	}
	return views.Build(d, testNow)
}

func rows(t *testing.T, ctx context.Context, tx pgx.Tx) int {
	t.Helper()
	h, err := ReadHave(ctx, store.New(tx))
	if err != nil {
		t.Fatal(err)
	}
	return h.Rows
}

func TestAnImportAddsTheLibraryAndChangesNothingOfHis(t *testing.T) {
	inLibraryTx(t, func(ctx context.Context, tx pgx.Tx, db database.DB) {
		f := madeUp()
		src := f.read(t)
		w := world(t, ctx, tx)
		before, _ := json.Marshal([]any{w.SideContent(), w.AppFacts()})

		// A check does everything and leaves nothing.
		res, err := Run(ctx, db, src, true, testNow)
		if err != nil {
			t.Fatal(err)
		}
		if res.Plan.Added() != 16 || rows(t, ctx, tx) != 0 {
			t.Fatalf("a check planned %d rows and left %d", res.Plan.Added(), rows(t, ctx, tx))
		}

		res, err = Run(ctx, db, src, false, testNow)
		if err != nil {
			t.Fatal(err)
		}
		if rows(t, ctx, tx) != 16 || res.ByName != 1 || res.Picked != 0 || res.Showing != 2 || res.Position != 6 {
			t.Errorf("%d rows, result %+v", rows(t, ctx, tx), res)
		}
		w = world(t, ctx, tx)
		if now, _ := json.Marshal([]any{w.SideContent(), w.AppFacts()}); string(now) != string(before) {
			t.Error("the list or the golden checks' numbers changed")
		}
		if got := w.LibrarySuggestions("long walk").Suggestions; len(got) != 1 || got[0].Pages != "29" {
			t.Errorf("the reached step isn't suggested: %d", len(got))
		}
		if got := w.LibrarySuggestions("far off").Suggestions; len(got) != 0 {
			t.Error("a story of a later arc is suggested")
		}
		for _, l := range res.Lines() {
			if strings.Contains(l, reference.Canary) {
				t.Error("the report quotes a title")
			}
		}

		// Again: nothing. A newer list and a page more: only that.
		if res, err = Run(ctx, db, src, false, testNow); err != nil || res.Plan.Added() != 0 {
			t.Fatalf("a second import added %d (%v)", res.Plan.Added(), err)
		}
		f.entry(1)["steps"].([]obj)[0]["pages"] = 52
		if res, err = Run(ctx, db, f.read(t), false, testNow); err != nil || res.Plan.Added() != 1 {
			t.Fatalf("a page more added %d (%v)", res.Plan.Added(), err)
		}
		if n := rows(t, ctx, tx); n != 16 {
			t.Errorf("%d rows count after a new version of one PDF, want 16", n)
		}

		var runs int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM ops.job_run WHERE job = 'library' AND status = 'succeeded'`).Scan(&runs); err != nil || runs != 3 {
			t.Errorf("%d job records (%v), want 3", runs, err)
		}
	})
}

func TestAFailedImportWritesNothingAndRecordsACode(t *testing.T) {
	inLibraryTx(t, func(ctx context.Context, tx pgx.Tx, db database.DB) {
		src := madeUp().read(t)
		src.Stories[3].Translation = cn("not a kind") // the database refuses it, half-way in
		_, err := Run(ctx, db, src, false, testNow)
		if err == nil || strings.Contains(err.Error(), reference.Canary) || !strings.Contains(err.Error(), "db.23514") {
			t.Fatalf("err = %v", err)
		}
		if n := rows(t, ctx, tx); n != 0 {
			t.Errorf("%d rows stayed", n)
		}
		if err := RecordFailure(ctx, db, err); err != nil {
			t.Fatal(err)
		}
		var report string
		if err := tx.QueryRow(ctx, `SELECT report FROM ops.job_run WHERE job = 'library'`).Scan(&report); err != nil ||
			strings.Contains(report, reference.Canary) || !strings.HasPrefix(report, "failed: db.23514") {
			t.Errorf("the record: %q (%v)", report, err)
		}
	})
}
