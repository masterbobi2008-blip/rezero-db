package app

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// Phase 9's routes without a database: the production gate, the field
// checks that run before any query, and "not found" answers. The views'
// numbers and the saves are tested in internal/views and internal/saves.

// phase9Routes are every route phase 9 adds, with a body each would take.
var phase9Routes = []struct{ method, path, body string }{
	{http.MethodGet, "/api/v1/views/home", ""},
	{http.MethodGet, "/api/v1/views/side-content", ""},
	{http.MethodGet, "/api/v1/views/rankings", ""},
	{http.MethodGet, "/api/v1/views/characters", ""},
	{http.MethodGet, "/api/v1/views/locations", ""},
	{http.MethodGet, "/api/v1/views/camps", ""},
	{http.MethodGet, "/api/v1/views/guide", ""},
	{http.MethodGet, "/api/v1/views/settings", ""},
	{http.MethodGet, "/api/v1/app-log", ""},
	{http.MethodPost, "/api/v1/previews/name-merge", `{"from":"x","into":"y"}`},
	{http.MethodPost, "/api/v1/names", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","kind":"character","name":"x","also":"","first":""}`},
	{http.MethodPut, "/api/v1/names/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c/name", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","stamp":"","name":"x"}`},
	{http.MethodPut, "/api/v1/names/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c/other-names", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","stamp":"","also":""}`},
	{http.MethodPut, "/api/v1/names/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c/hidden", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","stamp":"","hidden":true}`},
	{http.MethodPost, "/api/v1/names/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c/merge", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","stamp":"","into":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","intoStamp":""}`},
	{http.MethodGet, "/api/v1/views/journey", ""},
	{http.MethodGet, "/api/v1/views/stats", ""},
	{http.MethodGet, "/api/v1/views/volumes", ""},
	{http.MethodGet, "/api/v1/views/volumes/6", ""},
	{http.MethodPatch, "/api/v1/volumes/6", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","start":{},"values":{}}`},
	{http.MethodPut, "/api/v1/volumes/6/queue", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","queued":true}`},
	{http.MethodGet, "/api/v1/views/queue", ""},
	{http.MethodGet, "/api/v1/views/queue/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c/places", ""},
	{http.MethodPost, "/api/v1/previews/queue-pace", `{"pace":""}`},
	{http.MethodPost, "/api/v1/previews/queue-search", `{"text":""}`},
	{http.MethodPost, "/api/v1/queue/items", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","after":null,"volume":12}`},
	{http.MethodDelete, "/api/v1/queue/items/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c?opId=0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57", ""},
	{http.MethodPut, "/api/v1/queue/items/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c/place", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","after":"0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c"}`},
	{http.MethodPut, "/api/v1/queue/items/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c/pages", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","start":"","pages":"2"}`},
	{http.MethodPut, "/api/v1/queue/items/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c/label", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","start":"","label":"x"}`},
	{http.MethodPut, "/api/v1/queue/pace", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","pace":""}`},
	{http.MethodPost, "/api/v1/queue/undo", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","first":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57"}`},
	{http.MethodGet, "/api/v1/views/stories/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c", ""},
	{http.MethodPost, "/api/v1/previews/score", `{"values":{}}`},
	{http.MethodPost, "/api/v1/previews/pages", `{"work":"x"}`},
	{http.MethodGet, "/api/v1/settings", ""},
	{http.MethodPatch, "/api/v1/settings", `{"baseVersion":1}`},
	{http.MethodPatch, "/api/v1/side-stories/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c", `{"baseVersion":1}`},
	{http.MethodGet, "/dev/views", ""},
	{http.MethodPost, "/dev/views", ""},
}

// TestPhase9NeedsASession: signed out (anywhere, production included) every
// phase-9 route and the form demo answer the same plain 401 (phase 12);
// health stays open. The dev page is closed on production for everyone.
func TestPhase9NeedsASession(t *testing.T) {
	log := captureLog(t)
	first := serveAs(t, false, http.MethodGet, "/api/v1/views/home", "")
	readProblem(t, first, http.StatusUnauthorized)
	for _, r := range phase9Routes {
		if r.path == "/dev/views" {
			continue
		}
		rec := serveAs(t, false, r.method, r.path, r.body)
		if rec.Code != http.StatusUnauthorized || rec.Body.String() != first.Body.String() {
			t.Errorf("%s %s signed out: %d %s", r.method, r.path, rec.Code, rec.Body)
		}
	}
	rec := serveAs(t, false, http.MethodPost, "/api/v1/dev/form-check", `{"date":"2026-11-28","pages":24,"score":"5.075"}`)
	readProblem(t, rec, http.StatusUnauthorized)
	if rec := serveAs(t, false, http.MethodGet, "/api/v1/health", ""); rec.Code == http.StatusUnauthorized {
		t.Error("health needs a session")
	}
	if log.Len() != 0 {
		t.Errorf("a refused request wrote a log line: %s", log)
	}
}

// TestTheDevPageIsClosedOnProduction: even signed in, production has no dev
// page (it shows the made-up journey).
func TestTheDevPageIsClosedOnProduction(t *testing.T) {
	saved := onProduction
	onProduction = func() bool { return true }
	t.Cleanup(func() { onProduction = saved })
	missing := serve(t, http.MethodGet, "/api/v1/nothing-here", "").Body.String()
	for _, method := range []string{http.MethodGet, http.MethodPost} {
		rec := serve(t, method, "/dev/views", "")
		if rec.Code != http.StatusNotFound || rec.Body.String() != missing {
			t.Errorf("%s /dev/views on production: %d %s", method, rec.Code, rec.Body)
		}
	}
	// Signed out on a preview: the same plain 401 as any locked route.
	onProduction = saved
	readProblem(t, serveAs(t, false, http.MethodGet, "/dev/views", ""), http.StatusUnauthorized)
}

// TestPhase9IsOpenElsewhere: signed in, on previews and the laptop the routes exist
// (without a database they answer 500, or 422 for a bad save, never 404).
func TestPhase9IsOpenElsewhere(t *testing.T) {
	captureLog(t)
	for _, r := range phase9Routes {
		if r.path == "/dev/views" {
			continue // a page: tested below
		}
		if rec := serve(t, r.method, r.path, r.body); rec.Code == http.StatusNotFound {
			t.Errorf("%s %s: not found off production", r.method, r.path)
		}
	}
	rec := serve(t, http.MethodGet, "/dev/views", "")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "No database") {
		t.Errorf("the dev page without a database: %d", rec.Code)
	}
	if csp := rec.Header().Get("Content-Security-Policy"); !strings.Contains(csp, "form-action 'self'") || strings.Contains(csp, "script") {
		t.Errorf("the dev page's CSP: %q", csp)
	}
}

// TestAMalformedStoryIsNotFound: a story ID that isn't one is the same
// "not found" as any missing address, with no ID and no log line.
func TestAMalformedStoryIsNotFound(t *testing.T) {
	logged := captureLog(t)
	missing := serve(t, http.MethodGet, "/api/v1/nothing-here", "").Body.String()
	rec := serve(t, http.MethodPatch, "/api/v1/side-stories/not-an-id", `{"baseVersion":1,"focusNote":"x"}`)
	if rec.Code != http.StatusNotFound || rec.Body.String() != missing {
		t.Errorf("%d %s", rec.Code, rec.Body)
	}
	if logged.Len() != 0 {
		t.Errorf("a not-found answer wrote a log line: %s", logged)
	}
}

func TestABadSettingsSaveNamesEveryField(t *testing.T) {
	captureLog(t)
	p := readProblem(t, serve(t, http.MethodPatch, "/api/v1/settings",
		`{"planningPace":"20.25","listDensity":"roomy"}`), http.StatusUnprocessableEntity)
	want := map[string]string{"baseVersion": "missing", "planningPace": "too_precise", "listDensity": "out_of_range"}
	if len(p.Errors) != len(want) || !errorIDPattern.MatchString(p.ErrorID) {
		t.Fatalf("%+v", p)
	}
	for _, e := range p.Errors {
		if want[e.Field] != e.Code {
			t.Errorf("%s: %s, want %s", e.Field, e.Code, want[e.Field])
		}
	}
	p = readProblem(t, serve(t, http.MethodPatch, "/api/v1/settings",
		`{"baseVersion":3,"planningPace":20}`), http.StatusUnprocessableEntity)
	if len(p.Errors) != 1 || p.Errors[0].Field != "planningPace" || p.Errors[0].Code != "not_text" {
		t.Errorf("a pace as a JSON number: %+v", p)
	}
	p = readProblem(t, serve(t, http.MethodPatch, "/api/v1/settings",
		`{"baseVersion":3,"planningPace":"0"}`), http.StatusUnprocessableEntity)
	if len(p.Errors) != 1 || p.Errors[0].Code != "out_of_range" {
		t.Errorf("a pace of 0: %+v", p)
	}
}

func TestABadNotesSaveNamesEveryField(t *testing.T) {
	captureLog(t)
	long := `"` + strings.Repeat("a", 2001) + `"`
	p := readProblem(t, serve(t, http.MethodPatch, "/api/v1/side-stories/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c",
		`{"focusNote":`+long+`,"ratingNote":5}`), http.StatusUnprocessableEntity)
	want := map[string]string{"baseVersion": "missing", "focusNote": "too_long", "ratingNote": "not_text"}
	if len(p.Errors) != len(want) {
		t.Fatalf("%+v", p)
	}
	for _, e := range p.Errors {
		if want[e.Field] != e.Code {
			t.Errorf("%s: %s, want %s", e.Field, e.Code, want[e.Field])
		}
	}
}

// TestANoteWithAZeroByteIsRefused: Postgres can't store a zero byte in
// text, so the save names the field instead of failing with a 500 (found by
// Schemathesis, phase 10).
func TestANoteWithAZeroByteIsRefused(t *testing.T) {
	captureLog(t)
	p := readProblem(t, serve(t, http.MethodPatch, "/api/v1/side-stories/0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c",
		`{"baseVersion":1,"focusNote":"before\u0000after"}`), http.StatusUnprocessableEntity)
	if len(p.Errors) != 1 || p.Errors[0].Field != "focusNote" || p.Errors[0].Code != "not_text" {
		t.Errorf("%+v", p)
	}
}

// TestTheDevPageShowsTheMadeUpJourney fills the dev page from the made-up
// journey (no database) and renders it: the template runs, every view is
// there, and the canary banner is green.
func TestTheDevPageShowsTheMadeUpJourney(t *testing.T) {
	page := devPage{Info: buildinfo.Current(), Form: url.Values{}}
	var pace wire.Decimal
	if err := json.Unmarshal([]byte(`"20"`), &pace); err != nil {
		t.Fatal(err)
	}
	page.show(views.MadeUp(), "", &api.Settings{Version: 3, PlanningPace: &pace, ListDensity: api.Compact})
	if page.Problem != "" {
		t.Fatalf("problem: %s", page.Problem)
	}
	if len(page.Canaries.Found) > 0 {
		t.Fatalf("canaries found in %v", page.Canaries.Found)
	}
	var out strings.Builder
	if err := devViewsPage.Execute(&out, page); err != nil {
		t.Fatalf("the template failed: %v", err)
	}
	html := out.String()
	want := fmt.Sprintf("0 canaries in %d answers", page.Canaries.Answers)
	if page.Canaries.Answers < 3 || !strings.Contains(html, want) {
		t.Errorf("the page doesn't say %q", want)
	}
	if !strings.Contains(html, `name="planningPace" inputmode="decimal" value="20"`) || !strings.Contains(html, `value="compact" selected`) {
		t.Error("the settings form doesn't show the saved settings")
	}
	if strings.Contains(html, fakedata.Canary) {
		t.Error("the page shows a hidden value")
	}
	if page.Story == nil || len(page.Rubric) == 0 || len(page.Works) == 0 {
		t.Errorf("story %v, rubric %v, works %d: want all filled", page.Story != nil, page.Rubric, len(page.Works))
	}
}
