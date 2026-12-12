package app

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// The web app's crash reports (phase 11, D13 O2): recorded under the ID the
// panel shows, with codes only (D8).

const goodCrash = `{"errorId":"E-7K2QXM","kind":"render","errorType":"TypeError","page":"/stories/$id","webCommit":"local"}`

func readCrashID(t *testing.T, body []byte) string {
	t.Helper()
	var got struct {
		ErrorID string `json:"errorId"`
	}
	if err := json.Unmarshal(body, &got); err != nil {
		t.Fatal(err)
	}
	return got.ErrorID
}

func TestACrashIsRecordedUnderItsOwnID(t *testing.T) {
	log := captureLog(t)
	rec := serve(t, http.MethodPost, "/api/v1/crash-reports", goodCrash)
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	if id := readCrashID(t, rec.Body.Bytes()); id != "E-7K2QXM" {
		t.Errorf("answered with %q; without a clash the panel's own ID is kept", id)
	}
	line := log.String()
	for _, want := range []string{`"level":"error"`, `"event":"web.crash"`, `"errorId":"E-7K2QXM"`,
		`"route":"POST /api/v1/crash-reports"`, `"cause":"web.render TypeError page=/stories/$id"`} {
		if !strings.Contains(line, want) {
			t.Errorf("the log line lacks %s: %s", want, line)
		}
	}
}

func TestACrashFromAnOlderBuildIsMarkedStale(t *testing.T) {
	t.Setenv("VERCEL_GIT_COMMIT_SHA", "92d4ca7aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
	for _, c := range []struct {
		web, want string
	}{
		{"92d4ca7", "page=/dev/crash"},
		{"af38033", "page=/dev/crash stale"},
		{"local", "page=/dev/crash"},
	} {
		log := captureLog(t)
		body := `{"errorId":"E-7K2QXM","kind":"test","errorType":"Error","page":"/dev/crash","webCommit":"` + c.web + `"}`
		if rec := serve(t, http.MethodPost, "/api/v1/crash-reports", body); rec.Code != http.StatusOK {
			t.Fatalf("%s: status %d", c.web, rec.Code)
		}
		if !strings.Contains(log.String(), `"cause":"web.test Error `+c.want+`"`) {
			t.Errorf("web commit %s: log %s", c.web, log)
		}
	}
}

func TestABadCrashReportNamesEveryField(t *testing.T) {
	captureLog(t)
	for _, c := range []struct {
		body string
		want map[string]string
	}{
		{`{}`, map[string]string{"errorId": "missing", "kind": "missing", "errorType": "missing", "page": "missing", "webCommit": "missing"}},
		{`{"errorId":"E-0O1IL0","kind":"boom","errorType":"Oops","page":"/Stories/a b","webCommit":"main"}`,
			map[string]string{"errorId": "bad_format", "kind": "unknown", "errorType": "unknown", "page": "bad_format", "webCommit": "bad_format"}},
		{`{"errorId":"E-7K2QXM","kind":"test","errorType":"Error","page":"/` + strings.Repeat("a", 100) + `","webCommit":"local"}`,
			map[string]string{"page": "too_long"}},
		// An address with a query or an ID-looking upper case is not a route pattern.
		{`{"errorId":"E-7K2QXM","kind":"test","errorType":"Error","page":"/side?status=Read","webCommit":"local"}`,
			map[string]string{"page": "bad_format"}},
	} {
		p := readProblem(t, serve(t, http.MethodPost, "/api/v1/crash-reports", c.body), http.StatusUnprocessableEntity)
		got := map[string]string{}
		for _, e := range p.Errors {
			got[e.Field] = e.Code
		}
		if len(got) != len(c.want) {
			t.Errorf("%s: fields %v, want %v", c.body, got, c.want)
		}
		for f, code := range c.want {
			if got[f] != code {
				t.Errorf("%s: %s is %q, want %q", c.body, f, got[f], code)
			}
		}
	}
}

// TestCrashReportsAreClosedOnProduction: until sign-in (phase 12) the route
// answers production with the plain "not found" (pick 4c).
func TestCrashReportsAreClosedOnProduction(t *testing.T) {
	saved := onProduction
	onProduction = func() bool { return true }
	t.Cleanup(func() { onProduction = saved })
	log := captureLog(t)
	missing := serve(t, http.MethodGet, "/api/v1/nothing-here", "").Body.String()
	rec := serve(t, http.MethodPost, "/api/v1/crash-reports", goodCrash)
	if rec.Code != http.StatusNotFound || rec.Body.String() != missing {
		t.Errorf("on production: %d %s", rec.Code, rec.Body)
	}
	if log.Len() != 0 {
		t.Errorf("a closed route wrote a log line: %s", log)
	}
}

// TestACrashIsInTheLog (database): the line is in ops.log under the panel's
// ID; a second report with the same ID gets a new one, also in the log.
func TestACrashIsInTheLog(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		captureLog(t)
		var got []string
		for range 2 {
			rec := serve(t, http.MethodPost, "/api/v1/crash-reports", goodCrash)
			if rec.Code != http.StatusOK {
				t.Fatalf("status %d: %s", rec.Code, rec.Body)
			}
			got = append(got, readCrashID(t, rec.Body.Bytes()))
		}
		if got[0] != "E-7K2QXM" || got[1] == got[0] || !errorIDPattern.MatchString(got[1]) {
			t.Fatalf("IDs %v: want the panel's, then a new one", got)
		}
		for _, id := range got {
			row, err := store.New(tx).FindLog(ctx, &id)
			if err != nil {
				t.Fatalf("%s isn't in ops.log: %v", id, err)
			}
			if row.Event != "web.crash" || row.Level != string(oplog.Error) || row.Cause == nil ||
				*row.Cause != "web.render TypeError page=/stories/$id" {
				t.Errorf("%s: %+v", id, row)
			}
		}
	})
}
