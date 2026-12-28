package reference

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

var testNow = time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC)

// inRefTx fills the made-up journey (as the owner), then signs in as
// rezero_ref (migration 00015) for the rest of a transaction that is rolled
// back. It needs TEST_DATABASE_URL; CI sets REQUIRE_DATABASE=1, which makes a
// missing one a failure. The laptop has no Postgres, so these run in CI only.
func inRefTx(t *testing.T, fn func(ctx context.Context, tx pgx.Tx, db database.DB)) {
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
	if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
		t.Fatal(err)
	}
	for _, stmt := range []string{`GRANT rezero_ref TO current_user`, `SET LOCAL ROLE rezero_ref`} {
		if _, err := tx.Exec(ctx, stmt); err != nil {
			t.Fatalf("%s: %v", stmt, err)
		}
	}
	fn(ctx, tx, database.InTx{Tx: tx})
}

func count(t *testing.T, ctx context.Context, tx pgx.Tx, query string, args ...any) int {
	t.Helper()
	var n int
	if err := tx.QueryRow(ctx, query, args...).Scan(&n); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return n
}

// source is a small made-up load: a name that is there (shouted), one new
// visible name, two new hidden ones, a map for a free volume and a parked one.
func source(t *testing.T, ctx context.Context, tx pgx.Tx) Source {
	t.Helper()
	st, err := ReadState(ctx, store.New(tx))
	if err != nil {
		t.Fatal(err)
	}
	var existing string
	for _, e := range st.Entities {
		if e.Kind == KindCharacter {
			existing = e.Name
			break
		}
	}
	if existing == "" {
		t.Fatal("the made-up journey has no character")
	}
	return Source{
		Master: []MasterRow{
			{Kind: KindCharacter, File: "characters", Line: 2, Name: strings.ToUpper(existing), FirstVolume: 1},
			{Kind: KindCharacter, File: "characters", Line: 3, Name: "Brisa Hollow", Aliases: []string{"Bri"}, FirstVolume: 3}, // finished at Volume 6: listed
			{Kind: KindCharacter, File: "characters", Line: 4, Name: cn("Later Add"), Aliases: []string{cn("Later Nick")}, FirstVolume: 20},
			{Kind: KindLocation, File: "locations", Line: 2, Name: cn("Later Place"), FirstVolume: 15},
		},
		Research: []MasterRow{{Kind: KindCharacter, File: "research", Line: 5, Name: cn("Research Only"), FirstVolume: 30}},
		Maps: []ResearchMap{
			{File: "research.maps", Line: 1, Key: "volume-46", Name: cn("Last Volume"), Parts: []ResearchPart{
				{Kind: "prologue", Title: cn("Opening")}, {Kind: "chapter", Number: ptr(1), Title: cn("First")},
			}},
			{File: "research.maps", Line: 2, Key: "entry-901", Name: cn("Parked"), Parts: []ResearchPart{{Kind: "other", Label: cn("Odd"), Title: cn("Odd title")}}},
		},
	}
}

func TestLoadAddsOnlyWhatIsMissingAndSecondRunAddsNothing(t *testing.T) {
	inRefTx(t, func(ctx context.Context, tx pgx.Tx, db database.DB) {
		src := source(t, ctx, tx)
		// The made-up data has master-list names of its own, so what the load
		// added is what wasn't there before it.
		var there []string
		if err := tx.QueryRow(ctx, `SELECT array_agg(id::text) FROM core.entity`).Scan(&there); err != nil {
			t.Fatal(err)
		}
		oldRows := `SELECT coalesce(string_agg(id || ':' || version || ':' || name || ':' || visibility || ':' || from_master_list, ',' ORDER BY id), '')
			FROM core.entity WHERE id::text = ANY($1)`
		var snapshot string
		if err := tx.QueryRow(ctx, oldRows, there).Scan(&snapshot); err != nil {
			t.Fatal(err)
		}
		oldAliases := count(t, ctx, tx, `SELECT count(*) FROM core.entity_alias WHERE entity_id::text = ANY($1)`, there)

		res, err := Run(ctx, db, src, false, testNow)
		if err != nil {
			t.Fatalf("Run: %v", err)
		}
		c := res.Plan.Counts
		if c.Characters.Added != 2 || c.Locations.Added != 1 || c.Characters.Present != 1 || c.MapsAttached != 1 || c.MapsParked != 1 || c.PartsAdded != 3 {
			t.Errorf("counts = %+v", c)
		}
		if c.Characters.ResearchOnly != 1 {
			t.Errorf("research-only = %d", c.Characters.ResearchOnly)
		}
		if res.After.Characters != res.Before.Characters+1 || res.After.Places != res.Before.Places {
			t.Errorf("listed %+v -> %+v: only the new name whose volume is finished may become listed", res.Before, res.After)
		}

		// What was added, and that nothing else changed.
		if n := count(t, ctx, tx, `SELECT count(*) FROM core.entity WHERE from_master_list AND visibility = 'auto' AND id::text <> ALL($1)`, there); n != 3 {
			t.Errorf("%d master-list rows, want 3", n)
		}
		if n := count(t, ctx, tx, `SELECT count(*) FROM core.entity WHERE id::text <> ALL($1)`, there); n != 3 {
			t.Errorf("%d names added, want 3", n)
		}
		if n := count(t, ctx, tx, `SELECT count(*) FROM core.entity_alias a JOIN core.entity e ON e.id = a.entity_id
			WHERE e.from_master_list AND e.id::text <> ALL($1)`, there); n != 2 {
			t.Errorf("%d aliases added, want 2", n)
		}
		if n := count(t, ctx, tx, `SELECT count(*) FROM core.entity_alias WHERE entity_id::text = ANY($1)`, there); n != oldAliases {
			t.Errorf("the names that were there have %d aliases, had %d", n, oldAliases)
		}
		if n := count(t, ctx, tx, `SELECT count(*) FROM core.chapter_map m JOIN core.main_volume v ON v.work_id = m.work_id
			WHERE v.number = 46 AND m.track_chapters`); n != 1 {
			t.Errorf("the volume-46 map is not attached: %d", n)
		}
		if n := count(t, ctx, tx, `SELECT count(*) FROM core.chapter_map WHERE research_key = 'entry-901' AND work_id IS NULL AND NOT track_chapters`); n != 1 {
			t.Errorf("the parked map: %d", n)
		}
		var after string
		if err := tx.QueryRow(ctx, oldRows, there).Scan(&after); err != nil {
			t.Fatal(err)
		}
		if after != snapshot {
			t.Error("an existing row changed (its version, name or visibility)")
		}

		// Its one record holds counts only.
		if n := count(t, ctx, tx, `SELECT count(*) FROM ops.job_run WHERE job = 'reference' AND status = 'succeeded' AND report NOT LIKE '%CANARY#%'`); n != 1 {
			t.Errorf("job runs: %d", n)
		}

		// A second run finds nothing to add.
		again, err := Run(ctx, db, src, false, testNow)
		if err != nil || again.Plan.Added() != 0 {
			t.Fatalf("second run: %v, added %d", err, again.Plan.Added())
		}

		// Nothing hidden shows: the leak check on this very database.
		leak, err := LeakCheck(ctx, db, testNow, []string{cn("Left Out Afterword")})
		if err != nil {
			t.Fatal(err)
		}
		if len(leak.Hits) != 0 || leak.Phrases == 0 || leak.Answers == 0 {
			t.Errorf("leak check: %+v", leak)
		}

		// The names file: the hidden names are there, no shown name is a canary.
		names, err := ReadNames(ctx, db, testNow, []string{cn("Left Out Afterword")})
		if err != nil {
			t.Fatal(err)
		}
		f := names.File()
		hasHidden := false
		for _, h := range f.Hidden {
			hasHidden = hasHidden || h == cn("Later Add")
		}
		if !hasHidden {
			t.Error("a hidden name is missing from the names file")
		}
		researchHidden := false
		for _, h := range f.Hidden {
			researchHidden = researchHidden || h == cn("Left Out Afterword")
		}
		if !researchHidden {
			t.Error("a research-only text is missing from the names file")
		}
		for _, s := range f.Shown {
			if strings.Contains(s, Canary) {
				t.Error("the names file shows a hidden name as shown")
			}
		}
	})
}

func TestCheckWritesNothing(t *testing.T) {
	// Run's transaction is a savepoint here (database.InTx); a check ends in
	// its rollback, so every count must be what it was.
	inRefTx(t, func(ctx context.Context, tx pgx.Tx, db database.DB) {
		tables := []string{"core.entity", "core.entity_alias", "core.chapter_map", "core.chapter_part"}
		was := map[string]int{}
		for _, tb := range tables {
			was[tb] = count(t, ctx, tx, "SELECT count(*) FROM "+tb)
		}
		runs := count(t, ctx, tx, "SELECT count(*) FROM ops.job_run WHERE job = 'reference'")

		res, err := Run(ctx, db, source(t, ctx, tx), true, testNow)
		if err != nil {
			t.Fatal(err)
		}
		if res.Plan.Added() == 0 || !res.Check {
			t.Errorf("the check planned nothing: %+v", res.Plan.Counts)
		}
		for _, tb := range tables {
			if n := count(t, ctx, tx, "SELECT count(*) FROM "+tb); n != was[tb] {
				t.Errorf("a check left %d rows in %s (was %d)", n, tb, was[tb])
			}
		}
		if n := count(t, ctx, tx, "SELECT count(*) FROM ops.job_run WHERE job = 'reference'"); n != runs {
			t.Errorf("a check left a job run (%d, was %d)", n, runs)
		}
	})
}

func TestABadRowWritesNothingAndTheFailureIsRecordedWithoutValues(t *testing.T) {
	inRefTx(t, func(ctx context.Context, tx pgx.Tx, db database.DB) {
		entities := count(t, ctx, tx, `SELECT count(*) FROM core.entity`)
		src := source(t, ctx, tx)
		src.Master = append(src.Master, MasterRow{Kind: KindCharacter, File: "characters", Line: 9, Name: cn("Bad Volume"), FirstVolume: 99})

		_, err := Run(ctx, db, src, false, testNow)
		var e *Error
		if !errors.As(err, &e) || e.Code != "master.bad_volume" || e.Row != 9 {
			t.Fatalf("err = %v", err)
		}
		if n := count(t, ctx, tx, `SELECT count(*) FROM core.entity`); n != entities {
			t.Errorf("a bad row left %d entities (was %d)", n, entities)
		}

		// A raw error that quotes a value is reduced to a code before it is recorded.
		if err := RecordFailure(ctx, db, errors.New("failed on "+cn("A Name"))); err != nil {
			t.Fatal(err)
		}
		if err := RecordFailure(ctx, db, e); err != nil {
			t.Fatal(err)
		}
		if n := count(t, ctx, tx, `SELECT count(*) FROM ops.job_run WHERE job = 'reference' AND status = 'failed' AND report NOT LIKE '%CANARY#%'`); n != 2 {
			t.Errorf("failed runs without a name: %d, want 2", n)
		}
		if n := count(t, ctx, tx, `SELECT count(*) FROM ops.job_run WHERE job = 'reference' AND report = 'failed: db.failed'`); n != 1 {
			t.Errorf("an unknown error should be recorded as db.failed")
		}
	})
}

func TestTheLoaderCannotChangeWhatItDidNotAdd(t *testing.T) {
	// The database's own wall (migration 00015), seen through the loader's login.
	inRefTx(t, func(ctx context.Context, tx pgx.Tx, _ database.DB) {
		sp, err := tx.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = sp.Rollback(ctx) }()
		if _, err := sp.Exec(ctx, `UPDATE core.entity SET name = 'Renamed'`); err == nil {
			t.Error("the loader's login could rename an entity")
		}
	})
}
