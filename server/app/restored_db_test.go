package app

import (
	"context"
	"os"
	"reflect"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/golden"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// TestARestoredDatabaseAnswersTheSame (phase 74): the app opened on a database that a
// backup was put back into gives every answer byte for byte as on the one the backup was
// made of, and the App data checks of /golden count the same on both. CI's Python job
// makes the two databases (jobs/tests/test_restore.py) and then runs this with
// TEST_DATABASE_URL on the restored one, TEST_RESTORED_FROM_URL on the first and
// MADE_UP_DATA=there. The leak tests run on the restored one the same way.
func TestARestoredDatabaseAnswersTheSame(t *testing.T) {
	from := os.Getenv("TEST_RESTORED_FROM_URL")
	if from == "" {
		t.Skip("no restored database (CI's Python job has one)")
	}
	type world struct {
		calls   []call
		answers map[string]answer
		facts   golden.AppDataResult
	}
	look := func() (w world) {
		inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
			d, err := views.LoadFrom(ctx, store.New(tx))
			if err != nil {
				t.Fatal(err)
			}
			w.calls = everyCall(x)
			w.answers = sendAll(ctx, t, tx, w.calls)
			w.facts = golden.AppData(views.Build(d, leakNow))
			noServerErrors(t, w.calls, w.answers)
		})
		return w
	}
	restored := look()
	t.Setenv("TEST_DATABASE_URL", from)
	first := look()
	for _, f := range differences("once restored", first.calls, first.answers, restored.answers) {
		t.Error(f)
	}
	if first.facts.Total == 0 || !reflect.DeepEqual(first.facts, restored.facts) {
		t.Errorf("the App data checks: %d of %d on the first database, %d of %d on the restored one",
			first.facts.Passed, first.facts.Total, restored.facts.Passed, restored.facts.Total)
	}
	t.Logf("%d answers and %d App data checks are the same on both", len(first.calls), first.facts.Total)
}
