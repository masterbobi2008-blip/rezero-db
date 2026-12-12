package app

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
)

// The planted leaks (phase 10): routes that leak on purpose, one for each
// way a hidden value can get out. They live in this test file only, so they
// are never in a build Vercel runs. Each must be caught by its check; with
// PLANT_LEAK=1 they join the real leak tests and CI fails, which is how
// Bobi sees the leak tests fail on demand:
//
//	gh workflow run CI --ref phase-10 -f plant_leak=true

// plantedName is a hidden value as the made-up data stores it.
var plantedName = fakedata.Generate().Canaries()[0]

func init() {
	// A hidden name in an answer's body.
	mux.HandleFunc("GET /planted/body", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{"name": plantedName})
	})
	// In a header.
	mux.HandleFunc("GET /planted/header", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("X-Planted-Name", plantedName)
		w.WriteHeader(http.StatusNoContent)
	})
	// In an error's message.
	mux.HandleFunc("GET /planted/error", func(w http.ResponseWriter, r *http.Request) {
		writeProblem(w, fieldProblems(r.Context(), []api.FieldError{{Field: "name", Code: "unknown", Message: "No one is called " + plantedName + "."}}))
	})
	// In a log line.
	mux.HandleFunc("GET /planted/log", func(w http.ResponseWriter, r *http.Request) {
		oplog.Record(r.Context(), oplog.Line{Level: oplog.Warning, Event: "planted.leak", Cause: plantedName})
		w.WriteHeader(http.StatusNoContent)
	})
	// A count that includes the hidden rows: no name at all, but it changes
	// when rows past the position exist (the differential test).
	mux.HandleFunc("GET /planted/count", func(w http.ResponseWriter, r *http.Request) {
		db, err := database.Pool()
		var n int
		if err == nil {
			err = db.QueryRow(r.Context(), `SELECT count(*) FROM core.entity WHERE deleted_at IS NULL`).Scan(&n)
		}
		if err != nil {
			writeProblem(w, serverError(r.Context(), "planted"))
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]int{"namesKnown": n})
	})
	// A route that forgot its lock: it answers without a session (phase 12).
	mux.HandleFunc("GET /api/v1/planted/unlocked", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"nothing":"secret"}`))
	})
	// A "not found" that tells a hidden item from a missing one.
	mux.HandleFunc("GET /planted/items/{id}", func(w http.ResponseWriter, r *http.Request) {
		db, err := database.Pool()
		exists := false
		if err == nil {
			_ = db.QueryRow(r.Context(), `SELECT EXISTS (SELECT FROM core.entity WHERE id::text = $1)`, r.PathValue("id")).Scan(&exists)
		}
		if exists {
			writeProblem(w, api.Problem{Type: typeNotFound, Title: "You haven't met this one yet.", Status: http.StatusNotFound})
			return
		}
		writeNotFound(w)
	})
}

// plantedUnlocked is the route that forgot its lock, for the signed-out
// pass (phase 12).
func plantedUnlocked() []call {
	return []call{{method: http.MethodGet, path: BaseURL + "/planted/unlocked", locked: true}}
}

// TestTheSignedOutCheckCatchesAnUnlockedRoute is the test of the signed-out
// pass: a route that answers without a session is found, a refused one isn't.
func TestTheSignedOutCheckCatchesAnUnlockedRoute(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	plain := send(plainSignedOut)
	calls := signedOut(plantedUnlocked())
	answers := map[string]answer{calls[0].key(): send(calls[0])}
	found := signedOutLeaks(calls, answers, plain)
	if len(found) != 1 || !strings.Contains(found[0], "200") {
		t.Errorf("the signed-out check found %q, want the unlocked route answering 200", found)
	}
	clean := signedOut(everyCall(someIDs))[:1]
	if found := signedOutLeaks(clean, map[string]answer{clean[0].key(): send(clean[0])}, plain); len(found) != 0 {
		t.Errorf("a locked route reported as unlocked: %q", found)
	}
}

// plantedCheck is a planted leak and the check that must catch it.
type plantedCheck struct {
	call     call
	caughtBy string // "canaries", "differential" or "not found"
	where    string // for canaries: where the hidden value shows
}

// plantedWithoutDatabase are the leaks the canary check catches anywhere.
func plantedChecks() []plantedCheck {
	return []plantedCheck{
		{call{method: http.MethodGet, path: "/planted/body"}, "canaries", "body"},
		{call{method: http.MethodGet, path: "/planted/header"}, "canaries", "header"},
		{call{method: http.MethodGet, path: "/planted/error"}, "canaries", "body"},
		{call{method: http.MethodGet, path: "/planted/log"}, "canaries", "log"},
	}
}

func plantedWithoutDatabase() []call {
	var out []call
	for _, p := range plantedChecks() {
		out = append(out, p.call)
	}
	return out
}

// plantedDatabaseChecks are the leaks only a database shows: a count, and
// a "not found" that differs for a hidden item.
func plantedDatabaseChecks(x ids) []plantedCheck {
	return []plantedCheck{
		{call{method: http.MethodGet, path: "/planted/count"}, "differential", ""},
		{call{method: http.MethodGet, path: "/planted/items/" + x.hidden[0], notFound: true}, "not found", ""},
	}
}

func plantedWithDatabase(x ids) []call {
	var out []call
	for _, p := range plantedDatabaseChecks(x) {
		out = append(out, p.call)
	}
	return out
}

// TestTheCanaryCheckCatchesEveryPlantedLeak is the test of the tests: a
// hidden value in a body, a header, an error or a log line is found, and
// found where it is. (The database's planted leaks: leak_db_test.go.)
func TestTheCanaryCheckCatchesEveryPlantedLeak(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	for _, p := range plantedChecks() {
		answers := map[string]answer{p.call.key(): send(p.call)}
		found := canaryLeaks([]call{p.call}, answers)
		if len(found) != 1 || !strings.Contains(found[0], p.where) {
			t.Errorf("%s: the canary check found %q, want the hidden value in its %s", p.call.key(), found, p.where)
		} else {
			t.Logf("caught as it should be: %s", found[0])
		}
	}
	// And a clean answer stays clean: the check doesn't cry wolf.
	clean := send(plainNotFound)
	if found := canaryLeaks([]call{plainNotFound}, map[string]answer{plainNotFound.key(): clean}); len(found) != 0 {
		t.Errorf("the plain not found reported as a leak: %q", found)
	}
}
