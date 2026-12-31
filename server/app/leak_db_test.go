package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The leak tests on a real database (CI's Database job; skipped without
// TEST_DATABASE_URL, unless REQUIRE_DATABASE=1). The made-up journey is
// filled into one transaction, signed in as the API's own login, and every
// call runs the real handlers inside it (database.Override), each in its
// own savepoint that is rolled back, so a save in one call never changes
// the next. Nothing is ever committed.

// leakNow is the clock for these tests: 11 Dec 2026, 14:00 in Sofia.
var leakNow = time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC)

// inMadeUpJourney runs fn with the made-up journey filled in a test
// transaction, and the IDs the calls need. The calls run signed in: the
// journey has an account and one real session, whose cookie `send` uses
// (phase 12).
func inMadeUpJourney(t *testing.T, fn func(ctx context.Context, tx pgx.Tx, x ids)) {
	t.Helper()
	inJourney(t, true, fn)
}

// onConnect, when set, listens on the test's connection (trips_db_test.go).
var onConnect func(*pgxpool.Config)

// inJourney is inMadeUpJourney, with or without the made-up account and its
// session (the sign-in tests make their own).
func inJourney(t *testing.T, withSession bool, fn func(ctx context.Context, tx pgx.Tx, x ids)) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		if os.Getenv("REQUIRE_DATABASE") == "1" {
			t.Fatal("TEST_DATABASE_URL is not set")
		}
		t.Skip("no test database (set TEST_DATABASE_URL)")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	pool, err := database.OpenWith(ctx, url, onConnect)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	// The jobs service's key, as its command stores it (phase 69).
	key := sha256.Sum256([]byte(stubJobsKey))
	if err := store.New(tx).PutServiceKey(ctx, store.PutServiceKeyParams{Part: jobsPart, KeySha256: hex.EncodeToString(key[:])}); err != nil {
		t.Fatal(err)
	}
	key = sha256.Sum256([]byte(stubBackupKey))
	if err := store.New(tx).PutServiceKey(ctx, store.PutServiceKeyParams{Part: backupPart, KeySha256: hex.EncodeToString(key[:])}); err != nil {
		t.Fatal(err)
	}
	savedKeyOK, savedBackupOK := jobsKeyOK, backupKeyOK
	jobsKeyOK = func(ctx context.Context, key string) (bool, error) { return serviceKeyOK(ctx, jobsPart, key) }
	backupKeyOK = func(ctx context.Context, key string) (bool, error) { return serviceKeyOK(ctx, backupPart, key) }
	t.Cleanup(func() { jobsKeyOK, backupKeyOK = savedKeyOK, savedBackupOK })
	for _, stmt := range []string{`GRANT ` + database.APILogin + ` TO current_user`, `SET LOCAL ROLE ` + database.APILogin} {
		if _, err := tx.Exec(ctx, stmt); err != nil {
			t.Fatalf("%s: %v", stmt, err)
		}
	}
	if os.Getenv("MADE_UP_DATA") != "there" { // it is in a restored database (phase 74)
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
	}
	savedNow := now
	now = func() time.Time { return leakNow }
	t.Cleanup(func() { now = savedNow })
	t.Setenv("DATABASE_URL", "")

	d, err := views.LoadFrom(ctx, store.New(tx))
	if err != nil {
		t.Fatal(err)
	}
	x := ids{settingsVersion: d.Settings.Version}
	for _, row := range views.Build(d, leakNow).SideContent().Stories {
		x.stories = append(x.stories, row.Id)
	}
	for _, v := range d.Volumes {
		if v.Number <= 9 {
			x.works = append(x.works, v.Work)
		}
	}
	x.works = append(x.works, x.stories...)
	for _, e := range d.Entities {
		if strings.Contains(e.Name, fakedata.Canary) {
			x.hidden = append(x.hidden, e.ID)
		}
	}
	q := views.Build(d, leakNow).Queue(nil)
	x.queue = []string{q.Current.Item.Id}
	for _, it := range q.Items {
		x.queue = append(x.queue, it.Id)
	}
	for _, n := range views.Build(d, leakNow).Characters().Names {
		x.names = append(x.names, named{n.Id, n.Stamp, n.Name})
	}
	for _, n := range views.Build(d, leakNow).Locations().Names {
		x.places = append(x.places, named{n.Id, n.Stamp, n.Name})
	}
	rubric := views.Build(d, leakNow).Rubric()
	for _, v := range rubric.Versions {
		x.rubrics = append(x.rubrics, named{v.Code, v.Stamp, v.Name})
	}
	for _, p := range rubric.Parts {
		x.parts = append(x.parts, named{p.Code, p.Edit.Stamp, p.Name})
	}
	x.story = x.stories[0]
	for _, s := range d.Stories {
		if s.Work == x.story {
			x.storyVersion = s.Version
		}
	}
	for _, ses := range d.Sessions {
		x.target, x.targetVersion = x.session, x.sessionVersion // the one before the last: the Daily Log's delete and restore
		x.session, x.sessionVersion, x.sessionWork = ses.ID, ses.Version, ses.Work
	}
	if len(x.stories) != 16 || len(x.hidden) != 10 {
		t.Fatalf("%d stories and %d hidden names in the made-up journey; want 16 and 10", len(x.stories), len(x.hidden))
	}
	if withSession {
		// The hash is a placeholder that never verifies: these calls sign in
		// by cookie, and a sign-in try with it is always wrong.
		accountID, err := store.New(tx).CreateAccount(ctx, store.CreateAccountParams{
			Name: "owner", PasswordHash: "$argon2id$placeholder", Now: pgtype.Timestamptz{Time: leakNow, Valid: true},
		})
		if err != nil {
			t.Fatal(err)
		}
		token, _, err := auth.Create(ctx, tx, accountID, "Windows · Chrome", leakNow)
		if err != nil {
			t.Fatal(err)
		}
		useRealSessions(t, token)
	}
	fn(ctx, tx, x)
}

// logRows are the ops.log rows as text.
func logRows(ctx context.Context, t *testing.T, db pgx.Tx) []string {
	t.Helper()
	rows, err := db.Query(ctx, `SELECT l::text FROM ops.log l`)
	if err != nil {
		t.Fatalf("read ops.log: %v", err)
	}
	out, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		t.Fatalf("read ops.log: %v", err)
	}
	return out
}

// sendAll sends every call through the real handlers on db, each inside
// its own savepoint, and keeps the ops.log rows each one wrote.
func sendAll(ctx context.Context, t *testing.T, db pgx.Tx, calls []call) map[string]answer {
	t.Helper()
	before := logRows(ctx, t, db)
	out := map[string]answer{}
	for _, c := range calls {
		sp, err := db.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		restore := database.Override(database.InTx{Tx: sp})
		a := send(c)
		restore()
		var wrote []string
		for _, row := range logRows(ctx, t, sp) {
			if !slices.Contains(before, row) {
				wrote = append(wrote, row)
			}
		}
		a.dbLog = strings.Join(wrote, "\n")
		if err := sp.Rollback(ctx); err != nil {
			t.Fatalf("%s: %v", c.key(), err)
		}
		out[c.key()] = a
	}
	return out
}

// asOwner runs fn as the tables' owner, with their triggers off, so a row
// it changes keeps its version and change counter: the world it makes is
// the same rows, as if what's hidden had never been stored.
func asOwner(ctx context.Context, t *testing.T, db pgx.Tx, fn func() error) {
	t.Helper()
	exec := func(sql string) {
		t.Helper()
		if _, err := db.Exec(ctx, sql); err != nil {
			t.Fatalf("%s: %v", sql, err)
		}
	}
	exec(`SET CONSTRAINTS ALL IMMEDIATE`)
	exec(`RESET ROLE`)
	for _, table := range fakedata.HiddenTables {
		exec(`ALTER TABLE ` + table + ` DISABLE TRIGGER USER`)
	}
	if err := fn(); err != nil {
		t.Fatal(err)
	}
	for _, table := range fakedata.HiddenTables {
		exec(`ALTER TABLE ` + table + ` ENABLE TRIGGER USER`)
	}
	exec(`SET LOCAL ROLE ` + database.APILogin)
	// As in a real save: "exactly one Current" is checked at its end (phase 61).
	exec(`SET CONSTRAINTS ALL DEFERRED`)
}

// canariesLeft counts the hidden values still stored in any text column
// of the core area (run as the owner, who sees every column).
func canariesLeft(ctx context.Context, db pgx.Tx) (int, error) {
	rows, err := db.Query(ctx, `
		SELECT format('SELECT count(*) FROM %I.%I WHERE %I LIKE $1', table_schema, table_name, column_name)
		  FROM information_schema.columns
		 WHERE table_schema = 'core' AND data_type IN ('text', 'character varying')`)
	if err != nil {
		return 0, err
	}
	queries, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return 0, err
	}
	total := 0
	for _, q := range queries {
		var n int
		if err := db.QueryRow(ctx, q, "%"+fakedata.Canary+"%").Scan(&n); err != nil {
			return 0, fmt.Errorf("%s: %w", q, err)
		}
		total += n
	}
	return total, nil
}

// inAnotherWorld changes the made-up journey (as the owner, triggers off),
// sends every call, and takes the change back.
func inAnotherWorld(ctx context.Context, t *testing.T, tx pgx.Tx, change func(context.Context, store.DBTX) error, calls []call) map[string]answer {
	t.Helper()
	sp, err := tx.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = sp.Rollback(ctx) }()
	asOwner(ctx, t, sp, func() error { return change(ctx, sp) })
	return sendAll(ctx, t, sp, calls)
}

// removeHidden takes away everything past the position and checks that no
// hidden value is left anywhere in the core area.
func removeHidden(ctx context.Context, db store.DBTX) error {
	if err := fakedata.RemoveHidden(ctx, db); err != nil {
		return err
	}
	left, err := canariesLeft(ctx, db.(pgx.Tx))
	if err != nil {
		return err
	}
	if left > 0 {
		return fmt.Errorf("%d hidden values are still stored after taking away the rows past the position", left)
	}
	return nil
}

// noServerErrors stops a check that would only have seen error pages.
func noServerErrors(t *testing.T, calls []call, answers map[string]answer) {
	t.Helper()
	for _, c := range calls {
		if a := answers[c.key()]; a.status >= 500 {
			t.Fatalf("%s answered %d (log: %s %s): the leak checks need real answers", c.key(), a.status, a.log, a.dbLog)
		}
	}
}

// TestNothingHiddenLeaksFromTheDatabase is the full leak test: every call
// on the made-up journey, checked for canaries, against the plain "not
// found", and against two other worlds (the differential test).
func TestNothingHiddenLeaksFromTheDatabase(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
		calls := everyCall(x)
		if plantLeaks {
			calls = append(append(calls, plantedWithoutDatabase()...), plantedWithDatabase(x)...)
		}
		with := sendAll(ctx, t, tx, calls)
		noServerErrors(t, calls, with)
		plain := with[plainNotFound.key()]
		t.Logf("%d calls on the made-up journey", len(calls))

		t.Run("Canaries", func(t *testing.T) {
			for _, f := range canaryLeaks(calls, with) {
				t.Error(f)
			}
		})

		t.Run("NotFound", func(t *testing.T) {
			for _, f := range notFoundLeaks(calls, with, plain) {
				t.Error(f)
			}
			// A story in the Trash is "not found" too, everywhere it's asked for.
			sp, err := tx.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = sp.Rollback(ctx) }()
			for _, sql := range []string{
				`UPDATE core.side_story SET deleted_at = now() WHERE work_id = $1`,
				`UPDATE core.work SET deleted_at = now() WHERE id = $1`,
			} {
				if _, err := sp.Exec(ctx, sql, x.story); err != nil {
					t.Fatal(err)
				}
			}
			binned := []call{
				{op: "GetStoryView", method: http.MethodGet, path: BaseURL + "/views/stories/" + x.story, notFound: true},
				{op: "PreviewPages", method: http.MethodPost, path: BaseURL + "/previews/pages", body: `{"work":"` + x.story + `","pagesFrom":1,"pagesTo":2}`, notFound: true},
				{op: "ChangeSideStory", method: http.MethodPatch, path: BaseURL + "/side-stories/" + x.story, body: `{"baseVersion":1,"focusNote":"x"}`, notFound: true},
			}
			for _, f := range notFoundLeaks(binned, sendAll(ctx, t, sp, binned), plain) {
				t.Error("a story in the Trash: " + f)
			}
		})

		t.Run("Differential", func(t *testing.T) {
			without := inAnotherWorld(ctx, t, tx, removeHidden, calls)
			noServerErrors(t, calls, without)
			rewritten := inAnotherWorld(ctx, t, tx, fakedata.RewriteHidden, calls)
			noServerErrors(t, calls, rewritten)
			found := differences("without the rows past the position", calls, with, without)
			found = append(found, differences("with every hidden value rewritten", calls, with, rewritten)...)
			found = append(found, canaryLeaks(calls, rewritten)...)
			for _, f := range found {
				t.Error(f)
			}
			t.Logf("%d answers compared in three worlds", len(calls))
		})
	})
}

// TestTheChecksCatchThePlantedLeaksInTheDatabase is the test of the tests
// on a database: every planted leak is caught by the check made for it,
// the count by the differential test and the telling "not found" by the
// not-found check.
func TestTheChecksCatchThePlantedLeaksInTheDatabase(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
		checks := append(plantedChecks(), plantedDatabaseChecks(x)...)
		calls := []call{plainNotFound}
		for _, p := range checks {
			calls = append(calls, p.call)
		}
		with := sendAll(ctx, t, tx, calls)
		without := inAnotherWorld(ctx, t, tx, removeHidden, calls)
		plain := with[plainNotFound.key()]
		for _, p := range checks {
			one := []call{p.call}
			var found []string
			switch p.caughtBy {
			case "canaries":
				found = canaryLeaks(one, with)
			case "differential":
				found = differences("without the rows past the position", one, with, without)
			case "not found":
				found = notFoundLeaks(one, with, plain)
			}
			if len(found) == 0 {
				t.Errorf("%s: the %s check missed this planted leak", p.call.key(), p.caughtBy)
			} else {
				t.Logf("caught as it should be (%s): %s", p.caughtBy, found[0])
			}
		}
		// The log leak reaches ops.log too, not only the printed copy.
		if a := with["GET /planted/log "]; !strings.Contains(a.dbLog, fakedata.Canary) {
			t.Errorf("the planted log line isn't in ops.log: %q", a.dbLog)
		}
	})
}
