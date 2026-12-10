package database

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// These tests need a migrated database: TEST_DATABASE_URL (CI's Postgres
// container, or the laptop's Neon test branch). Without one they are
// skipped, unless REQUIRE_DATABASE=1 (CI's database job), which makes a
// missing database a failure. Every test works inside a transaction that is
// rolled back, so the database is left as it was. Names are made up.

func testPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		if os.Getenv("REQUIRE_DATABASE") == "1" {
			t.Fatal("TEST_DATABASE_URL is not set")
		}
		t.Skip("no test database (set TEST_DATABASE_URL)")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	pool, err := Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

// withoutSeeds removes the seeded rows (migrations 00009 and 00010) inside
// the test's transaction, for tests that build a small world of their own.
// The rollback brings them back.
func withoutSeeds(t *testing.T, tx pgx.Tx) {
	t.Helper()
	for _, stmt := range []string{
		`DELETE FROM core.settings`,
		`DELETE FROM core.rubric_version`,
		`DELETE FROM core.entity WHERE kind = 'camp'`,
		`DELETE FROM core.work WHERE kind = 'main_volume'`,
		`DELETE FROM core.publication`,
		`DELETE FROM core.source_type`,
		`DELETE FROM core.story_period`,
		`DELETE FROM core.arc`,
	} {
		exec(t, tx, stmt)
	}
}

// inTx runs fn in a transaction that is always rolled back.
func inTx(t *testing.T, pool *pgxpool.Pool, fn func(tx pgx.Tx)) {
	t.Helper()
	ctx := context.Background()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	fn(tx)
}

func exec(t *testing.T, tx pgx.Tx, sql string, args ...any) {
	t.Helper()
	if _, err := tx.Exec(context.Background(), sql, args...); err != nil {
		t.Fatalf("%s: %v", sql, err)
	}
}

func id(t *testing.T, tx pgx.Tx, sql string, args ...any) string {
	t.Helper()
	var v string
	if err := tx.QueryRow(context.Background(), sql, args...).Scan(&v); err != nil {
		t.Fatalf("%s: %v", sql, err)
	}
	return v
}

// Postgres error codes.
const (
	notNull    = "23502"
	foreignKey = "23503"
	unique     = "23505"
	check      = "23514"
)

// refused runs the statements inside a savepoint and expects Postgres to
// refuse one of them with the given error code.
func refused(t *testing.T, tx pgx.Tx, code string, stmts ...string) {
	t.Helper()
	ctx := context.Background()
	sp, err := tx.Begin(ctx) // a savepoint
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = sp.Rollback(ctx) }()
	for _, s := range stmts {
		_, err = sp.Exec(ctx, s)
		if err != nil {
			break
		}
	}
	var pgErr *pgconn.PgError
	switch {
	case err == nil:
		t.Errorf("accepted, want refused (%s): %v", code, stmts)
	case !errors.As(err, &pgErr):
		t.Errorf("unexpected error %v", err)
	case pgErr.Code != code:
		t.Errorf("refused with %s (%s), want %s: %v", pgErr.Code, pgErr.ConstraintName, code, stmts)
	}
}

// accepted runs the statements inside a savepoint and expects them to work.
func accepted(t *testing.T, tx pgx.Tx, stmts ...string) {
	t.Helper()
	ctx := context.Background()
	sp, err := tx.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = sp.Rollback(ctx) }()
	for _, s := range stmts {
		if _, err := sp.Exec(ctx, s); err != nil {
			t.Errorf("refused, want accepted: %s: %v", s, err)
			return
		}
	}
}

func TestEveryAreaAndTableExists(t *testing.T) {
	pool := testPool(t)
	report, err := Inspect(context.Background(), pool)
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range append(report.Areas, report.Tables...) {
		if !p.OK {
			t.Errorf("%s is missing", p.Name)
		}
	}
	// The last migration in db/migrations/ is applied.
	files, _ := filepath.Glob(filepath.Join(migrationsDir, "*.sql"))
	if want := int64(len(files)); report.Migration != want {
		t.Errorf("migration %d, want %d", report.Migration, want)
	}
}

// TestTrackChange: the database keeps version numbers and the change
// counter itself (D6, D15, fix 8).
func TestTrackChange(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		ctx := context.Background()
		withoutSeeds(t, tx)
		read := func() (version int, seq int64) {
			t.Helper()
			if err := tx.QueryRow(ctx, `SELECT version, change_seq FROM core.arc WHERE number = 9`).Scan(&version, &seq); err != nil {
				t.Fatal(err)
			}
			return
		}

		// The caller can't choose the bookkeeping values.
		exec(t, tx, `INSERT INTO core.arc (number, version, change_seq) VALUES (9, 99, 0)`)
		v, s0 := read()
		if v != 1 || s0 <= 0 {
			t.Fatalf("after insert: version %d, change %d; want 1 and a new counter", v, s0)
		}

		// A real change: version up, new counter.
		exec(t, tx, `UPDATE core.arc SET name = 'Made-up arc' WHERE number = 9`)
		v, s1 := read()
		if v != 2 || s1 <= s0 {
			t.Fatalf("after a change: version %d, change %d (was %d)", v, s1, s0)
		}

		// A reveal bump changes nothing else: same version, new counter.
		exec(t, tx, `UPDATE core.arc SET name = name WHERE number = 9`)
		v, s2 := read()
		if v != 2 || s2 <= s1 {
			t.Fatalf("after a bump: version %d, change %d (was %d)", v, s2, s1)
		}

		// Setting the version by hand is ignored.
		exec(t, tx, `UPDATE core.arc SET version = 50 WHERE number = 9`)
		if v, _ := read(); v != 2 {
			t.Fatalf("version set by hand to %d", v)
		}

		// A soft delete is a real change.
		exec(t, tx, `UPDATE core.arc SET deleted_at = now() WHERE number = 9`)
		if v, _ := read(); v != 3 {
			t.Fatalf("after a soft delete: version %d, want 3", v)
		}
	})
}

// TestEverySyncedTableHasItsBookkeeping: every synced table has the five
// bookkeeping columns and the track_change trigger.
func TestEverySyncedTableHasItsBookkeeping(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	for _, tb := range Tables {
		if !tb.Synced {
			continue
		}
		var cols int
		err := pool.QueryRow(ctx, `
			SELECT count(*) FROM information_schema.columns
			 WHERE table_schema = $1 AND table_name = $2
			   AND column_name IN ('created_at', 'updated_at', 'version', 'deleted_at', 'change_seq')`,
			tb.Area, tb.Name).Scan(&cols)
		if err != nil {
			t.Fatal(err)
		}
		if cols != 5 {
			t.Errorf("%s has %d of the 5 bookkeeping columns", tb.FullName(), cols)
		}
		var triggers int
		err = pool.QueryRow(ctx, `
			SELECT count(*) FROM pg_trigger
			 WHERE tgrelid = to_regclass($1) AND tgname = 'track_change' AND NOT tgisinternal`,
			tb.FullName()).Scan(&triggers)
		if err != nil {
			t.Fatal(err)
		}
		if triggers != 1 {
			t.Errorf("%s has no track_change trigger", tb.FullName())
		}
	}
}

// TestTheDatabaseRefusesBadRows: the checks D6 puts in the database.
func TestTheDatabaseRefusesBadRows(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		withoutSeeds(t, tx)
		// A small made-up world.
		exec(t, tx, `INSERT INTO core.arc (number) VALUES (1)`)
		vol := id(t, tx, `INSERT INTO core.work (kind) VALUES ('main_volume') RETURNING id::text`)
		exec(t, tx, `INSERT INTO core.main_volume (work_id, number, arc_number) VALUES ($1, 1, 1)`, vol)
		story := id(t, tx, `INSERT INTO core.work (kind, title, pages) VALUES ('side_story', 'Willow', 40) RETURNING id::text`)
		exec(t, tx, `INSERT INTO core.side_story (work_id, banner_arc, banner_sort_key) VALUES ($1, 1, 1)`, story)
		exec(t, tx, `INSERT INTO core.entity (kind, name) VALUES ('camp', 'Juniper Camp')`)
		exec(t, tx, `INSERT INTO core.entity (kind, name) VALUES ('character', 'Sorrel')`)
		exec(t, tx, `INSERT INTO core.entity (kind, name) VALUES ('location', 'Hawthorn Hill')`)
		character := `(SELECT id FROM core.entity WHERE name = 'Sorrel')`
		location := `(SELECT id FROM core.entity WHERE name = 'Hawthorn Hill')`
		camp := `(SELECT id FROM core.entity WHERE name = 'Juniper Camp')`
		storyID := `'` + story + `'`
		volID := `'` + vol + `'`

		t.Run("pages", func(t *testing.T) {
			refused(t, tx, check, `INSERT INTO core.reading_session (session_date, work_id, page_from, page_to)
				VALUES ('2026-12-01', `+storyID+`, 10, 9)`)
			accepted(t, tx, `INSERT INTO core.reading_session (session_date, work_id, page_from, page_to)
				VALUES ('2026-12-01', `+storyID+`, 10, 10)`)
			refused(t, tx, check, `INSERT INTO core.work (kind, title, pages, first_text_page) VALUES ('other', 'Rowan', 5, 6)`)
		})

		t.Run("names", func(t *testing.T) {
			refused(t, tx, unique, `INSERT INTO core.entity (kind, name) VALUES ('character', 'SORREL')`)
			accepted(t, tx, `INSERT INTO core.entity (kind, name) VALUES ('location', 'Sorrel')`)
			refused(t, tx, unique, `INSERT INTO core.work (kind, title) VALUES ('side_story', 'willow')`)
			refused(t, tx, check, `INSERT INTO core.entity (kind, name) VALUES ('character', '  ')`)
			refused(t, tx, check, `INSERT INTO core.entity (kind, name) VALUES ('faction', 'Elm')`)
			// A deleted name can be used again (fix 6).
			accepted(t, tx,
				`UPDATE core.entity SET deleted_at = now() WHERE name = 'Sorrel'`,
				`INSERT INTO core.entity (kind, name) VALUES ('character', 'Sorrel')`)
			refused(t, tx, unique,
				`INSERT INTO core.entity_alias (entity_id, alias) VALUES (`+character+`, 'Sor')`,
				`INSERT INTO core.entity_alias (entity_id, alias) VALUES (`+character+`, 'SOR')`)
		})

		t.Run("works", func(t *testing.T) {
			refused(t, tx, check, `INSERT INTO core.work (kind) VALUES ('side_story')`) // a title is needed
			refused(t, tx, check, `INSERT INTO core.work (kind, title) VALUES ('book', 'Alder')`)
			refused(t, tx, foreignKey, `INSERT INTO core.main_volume (work_id, number, arc_number)
				VALUES (`+storyID+`, 2, 1)`) // a side story's work can't be a main volume
			refused(t, tx, foreignKey, `INSERT INTO core.side_story (work_id, banner_arc, banner_sort_key)
				VALUES (`+volID+`, 1, 2)`)
			refused(t, tx, check, `UPDATE core.main_volume SET number = 47`)              // volumes are 1–46
			refused(t, tx, foreignKey, `UPDATE core.side_story SET placement_volume = 2`) // Volume 2 isn't in this world
			refused(t, tx, check, `UPDATE core.side_story SET status = 'paused'`)
		})

		t.Run("camps and links", func(t *testing.T) {
			accepted(t, tx, `UPDATE core.side_story SET camp_id = `+camp)
			refused(t, tx, foreignKey, `UPDATE core.side_story SET camp_id = `+character)
			accepted(t, tx, `INSERT INTO core.work_entity (work_id, entity_id, entity_kind, role)
				VALUES (`+storyID+`, `+character+`, 'character', 'main')`)
			refused(t, tx, check, `INSERT INTO core.work_entity (work_id, entity_id, entity_kind)
				VALUES (`+storyID+`, `+character+`, 'character')`) // a character needs a role
			refused(t, tx, check, `INSERT INTO core.work_entity (work_id, entity_id, entity_kind, role)
				VALUES (`+storyID+`, `+location+`, 'location', 'main')`) // a place has none
			refused(t, tx, foreignKey, `INSERT INTO core.work_entity (work_id, entity_id, entity_kind, role)
				VALUES (`+storyID+`, `+location+`, 'character', 'main')`) // the kind must match
			refused(t, tx, check, `INSERT INTO core.work_entity (work_id, entity_id, entity_kind)
				VALUES (`+storyID+`, `+camp+`, 'camp')`)
		})

		t.Run("queue and chapters", func(t *testing.T) {
			refused(t, tx, unique,
				`INSERT INTO core.queue_entry (work_id, sort_key) VALUES (`+storyID+`, 10)`,
				`INSERT INTO core.queue_entry (work_id, sort_key) VALUES (`+volID+`, 10)`)
			exec(t, tx, `INSERT INTO core.chapter_map (work_id, research_key) VALUES ($1, 'entry-made-up')`, story)
			mapID := `(SELECT id FROM core.chapter_map WHERE research_key = 'entry-made-up')`
			refused(t, tx, check, `INSERT INTO core.chapter_part (chapter_map_id, position, kind, number)
				VALUES (`+mapID+`, 0, 'prologue', 1)`)
			refused(t, tx, check, `INSERT INTO core.chapter_part (chapter_map_id, position, kind, label)
				VALUES (`+mapID+`, 0, 'chapter', 'Extra')`)
			accepted(t, tx, `INSERT INTO core.chapter_part (chapter_map_id, position, kind, number, start_page)
				VALUES (`+mapID+`, 0, 'chapter', 1, 3)`)
			refused(t, tx, unique, `INSERT INTO core.chapter_map (work_id, research_key) VALUES (`+storyID+`, 'entry-other')`)
			accepted(t, tx, `INSERT INTO core.chapter_map (research_key) VALUES ('parked-made-up')`) // parked
		})

		t.Run("settings and jobs", func(t *testing.T) {
			row := `INSERT INTO core.settings (journey_start, stats_from_day, list_density, date_format, english_volumes_released)
				VALUES ('2026-07-01', 1, 'comfortable', 'd MMM yyyy', 30)`
			refused(t, tx, unique, row, row) // one row only
			refused(t, tx, check, `INSERT INTO core.settings (journey_start, stats_from_day, list_density, date_format, english_volumes_released, planning_pace)
				VALUES ('2026-07-01', 1, 'comfortable', 'd MMM yyyy', 30, 0)`)
			refused(t, tx, check, `INSERT INTO ops.job_run (job, status) VALUES ('backup', 'succeeded')`) // needs a finish time
			accepted(t, tx, `INSERT INTO ops.job_run (job) VALUES ('backup')`)
			refused(t, tx, notNull, `INSERT INTO core.change_log (table_name, row_id, action, actor)
				VALUES ('work', `+storyID+`, 'insert', 'bobi')`) // which save?
		})
	})
}

// TestRatings: one Current rubric version, components and values that
// belong together.
func TestRatings(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		withoutSeeds(t, tx)
		v1 := id(t, tx, `INSERT INTO core.rubric_version (code, name, status, score_decimals, formula)
			VALUES ('t1', 'Test one', 'archived', 1, 'sum') RETURNING id::text`)
		v2 := id(t, tx, `INSERT INTO core.rubric_version (code, name, status, score_decimals, formula)
			VALUES ('t2', 'Test two', 'current', 2, 'v3') RETURNING id::text`)
		exec(t, tx, `SET CONSTRAINTS ALL IMMEDIATE`) // check "exactly one Current" now
		exec(t, tx, `SET CONSTRAINTS ALL DEFERRED`)

		refused(t, tx, unique, `INSERT INTO core.rubric_version (code, name, status, score_decimals, formula)
			VALUES ('t3', 'Test three', 'current', 2, 'v3')`)
		refused(t, tx, check, `UPDATE core.rubric_version SET status = 'archived' WHERE code = 't2'`,
			`SET CONSTRAINTS ALL IMMEDIATE`) // none left Current
		accepted(t, tx, `UPDATE core.rubric_version SET status = 'archived' WHERE code = 't2'`,
			`UPDATE core.rubric_version SET status = 'current' WHERE code = 't1'`,
			`SET CONSTRAINTS ALL IMMEDIATE`) // a switch inside one save
		refused(t, tx, check, `INSERT INTO core.rubric_version (code, name, status, score_decimals, formula)
			VALUES ('t4', 'Test four', 'draft', 2, 'v9')`)

		c1 := id(t, tx, `INSERT INTO core.rubric_component (rubric_version_id, code, name, min_value, max_value, role)
			VALUES ($1, 'a', 'Alpha', 0, 4.5, 'additive') RETURNING id::text`, v1)
		c2 := id(t, tx, `INSERT INTO core.rubric_component (rubric_version_id, code, name, min_value, max_value, role)
			VALUES ($1, 'a', 'Alpha', 0, 5, 'yield') RETURNING id::text`, v2)
		refused(t, tx, check, `INSERT INTO core.rubric_component (rubric_version_id, code, name, min_value, max_value, role)
			VALUES ('`+v2+`', 'b', 'Beta', 1, 1, 'yield')`)
		refused(t, tx, unique, `INSERT INTO core.rubric_component (rubric_version_id, code, name, min_value, max_value, role)
			VALUES ('`+v2+`', 'A', 'Again', 0, 1, 'yield')`)

		work := id(t, tx, `INSERT INTO core.work (kind, title) VALUES ('side_story', 'Holly') RETURNING id::text`)
		rating := id(t, tx, `INSERT INTO core.rating (work_id, rubric_version_id) VALUES ($1, $2) RETURNING id::text`, work, v2)
		refused(t, tx, unique, `INSERT INTO core.rating (work_id, rubric_version_id) VALUES ('`+work+`', '`+v2+`')`)
		accepted(t, tx, `INSERT INTO core.rating_value (rating_id, rubric_version_id, component_id, value)
			VALUES ('`+rating+`', '`+v2+`', '`+c2+`', 2.75)`)
		// A value for a component of the other version is refused.
		refused(t, tx, foreignKey, `INSERT INTO core.rating_value (rating_id, rubric_version_id, component_id, value)
			VALUES ('`+rating+`', '`+v2+`', '`+c1+`', 1)`)
		refused(t, tx, foreignKey, `INSERT INTO core.rating_value (rating_id, rubric_version_id, component_id, value)
			VALUES ('`+rating+`', '`+v1+`', '`+c1+`', 1)`)
	})
}
