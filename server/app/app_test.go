package app

import (
	"bytes"
	"encoding/json"
	"html"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
)

// These tests run without a database (DATABASE_URL empty): log lines then
// reach only standard error, which the tests capture.

var errorIDPattern = regexp.MustCompile(`^E-[2-9A-HJKMNP-Z]{6}$`)

// serve sends one request through Handler, as Vercel does, signed in (the
// tests' stand-in session, see sessions_test.go).
func serve(t *testing.T, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	return serveAs(t, true, method, path, body)
}

// serveAs sends one request, with the session cookie or without it.
func serveAs(t *testing.T, signedIn bool, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	t.Setenv("DATABASE_URL", "")
	var r *http.Request
	if body == "" {
		r = httptest.NewRequest(method, path, nil)
	} else {
		r = httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
	}
	if signedIn {
		r.AddCookie(&http.Cookie{Name: auth.CookieName, Value: sessionToken})
	}
	rec := httptest.NewRecorder()
	Handler(rec, r)
	return rec
}

// captureLog collects the log's printed lines during a test.
func captureLog(t *testing.T) *bytes.Buffer {
	t.Helper()
	var buf bytes.Buffer
	t.Cleanup(oplog.SetOutput(&buf))
	return &buf
}

type problem struct {
	Type    string `json:"type"`
	Title   string `json:"title"`
	Status  int    `json:"status"`
	ErrorID string `json:"errorId"`
	Errors  []struct {
		Field, Code, Message string
	} `json:"errors"`
}

func readProblem(t *testing.T, rec *httptest.ResponseRecorder, status int) problem {
	t.Helper()
	if rec.Code != status {
		t.Fatalf("status %d, want %d: %s", rec.Code, status, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/problem+json" {
		t.Errorf("content type %q", ct)
	}
	var p problem
	if err := json.Unmarshal(rec.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	if p.Status != status || p.Type == "" || p.Title == "" {
		t.Errorf("incomplete problem %+v", p)
	}
	return p
}

func TestHealthSaysWhenTheDatabaseIsMissing(t *testing.T) {
	rec := serve(t, http.MethodGet, "/api/v1/health", "")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status %d", rec.Code)
	}
	var got struct {
		Status, Version, Commit, Region string
		Database                        struct {
			Status    string
			Migration int64
		}
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Status != "unhealthy" || got.Version != buildinfo.Version || got.Region == "" ||
		got.Database.Status != "not_configured" {
		t.Fatalf("unexpected answer %s", rec.Body)
	}
}

// TestSecurityHeadersOnEveryAnswer (SEC-3): health, a problem, a not-found
// and the golden page.
func TestSecurityHeadersOnEveryAnswer(t *testing.T) {
	captureLog(t)
	for _, tc := range []struct{ method, path, body string }{
		{http.MethodGet, "/api/v1/health", ""},
		{http.MethodPost, "/api/v1/dev/form-check", "{"},
		{http.MethodGet, "/api/v1/nothing-here", ""},
		{http.MethodGet, "/golden", ""},
	} {
		h := serve(t, tc.method, tc.path, tc.body).Header()
		for name, want := range map[string]string{
			"X-Content-Type-Options":       "nosniff",
			"Referrer-Policy":              "no-referrer",
			"X-Frame-Options":              "DENY",
			"Cross-Origin-Opener-Policy":   "same-origin",
			"Cross-Origin-Resource-Policy": "same-origin",
			"Cache-Control":                "private, no-store",
			"Permissions-Policy":           permissionsPolicy,
		} {
			if got := h.Get(name); got != want {
				t.Errorf("%s %s: %s is %q, want %q", tc.method, tc.path, name, got, want)
			}
		}
		if csp := h.Get("Content-Security-Policy"); !strings.Contains(csp, "default-src 'none'") ||
			!strings.Contains(csp, "frame-ancestors 'none'") {
			t.Errorf("%s %s: CSP %q", tc.method, tc.path, csp)
		}
	}
}

// TestNotFoundIsAlwaysTheSame: no error ID, no log line, the same bytes for
// every address (pick 3a; phase 10's identical "not found").
func TestNotFoundIsAlwaysTheSame(t *testing.T) {
	log := captureLog(t)
	a := serve(t, http.MethodGet, "/api/v1/nothing-here", "")
	b := serve(t, http.MethodDelete, "/api/v1/works/00000000-0000-4000-8000-000000000000", "")
	p := readProblem(t, a, http.StatusNotFound)
	if p.ErrorID != "" {
		t.Error("a not-found answer has an error ID")
	}
	if !bytes.Equal(a.Body.Bytes(), b.Body.Bytes()) {
		t.Errorf("not-found answers differ:\n%s\n%s", a.Body, b.Body)
	}
	if log.Len() != 0 {
		t.Errorf("a not-found answer was logged: %s", log)
	}
}

func TestWrongMethodSaysWhichAreAllowed(t *testing.T) {
	log := captureLog(t)
	for path, allow := range map[string]string{
		"/api/v1/health":         "GET",
		"/api/v1/dev/form-check": "POST",
		"/golden":                "GET",
	} {
		method := http.MethodPut
		rec := serve(t, method, path, "")
		p := readProblem(t, rec, http.StatusMethodNotAllowed)
		if got := rec.Header().Get("Allow"); got != allow {
			t.Errorf("%s: Allow %q, want %q", path, got, allow)
		}
		if p.ErrorID != "" {
			t.Errorf("%s: a wrong-method answer has an error ID", path)
		}
	}
	if log.Len() != 0 {
		t.Errorf("a wrong-method answer was logged: %s", log)
	}
}

func TestAGoodFormComesBackWithDecimalsAsText(t *testing.T) {
	now = func() time.Time { return time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { now = time.Now })
	rec := serve(t, http.MethodPost, "/api/v1/dev/form-check", `{"date":"2026-11-28","pages":24,"score":"5.075"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	want := `{"date":"2026-11-28","pages":24,"score":"5.075","scoreShown":"5.08"}`
	if got := strings.TrimSpace(rec.Body.String()); got != want {
		t.Errorf("got  %s\nwant %s", got, want)
	}
}

// TestABadFormNamesEveryField: the check Bobi runs on the preview. Every
// field is named, the answer's error ID is the log line's, and the log line
// holds field names only, never the values sent (D8).
func TestABadFormNamesEveryField(t *testing.T) {
	now = func() time.Time { return time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { now = time.Now })
	for _, tc := range []struct {
		name, body string
		want       map[string]string // field → code
	}{
		{"the check's example", `{"date":"2099-01-01","pages":0,"score":"11.5"}`,
			map[string]string{"date": "after_today", "pages": "out_of_range", "score": "out_of_range"}},
		{"a score sent as a number", `{"date":"2026-11-28","pages":24,"score":5.075}`,
			map[string]string{"score": "not_text"}},
		{"a comma and a bad date", `{"date":"2026-02-30","pages":24,"score":"5,075"}`,
			map[string]string{"date": "not_date", "score": "not_decimal"}},
		{"too many decimals", `{"date":"2026-11-28","pages":24,"score":"5.0751"}`,
			map[string]string{"score": "too_precise"}},
		{"nothing sent", `{}`,
			map[string]string{"date": "missing", "pages": "out_of_range", "score": "missing"}},
		{"pages as text", `{"date":"2026-11-28","pages":"24","score":"5.075"}`,
			map[string]string{"pages": "wrong_type"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			log := captureLog(t)
			p := readProblem(t, serve(t, http.MethodPost, "/api/v1/dev/form-check", tc.body), http.StatusUnprocessableEntity)
			got := map[string]string{}
			for _, e := range p.Errors {
				got[e.Field] = e.Code
				if e.Message == "" {
					t.Errorf("%s has no message", e.Field)
				}
			}
			if len(got) != len(tc.want) {
				t.Errorf("fields %v, want %v", got, tc.want)
			}
			for f, code := range tc.want {
				if got[f] != code {
					t.Errorf("%s: %q, want %q", f, got[f], code)
				}
			}
			if !errorIDPattern.MatchString(p.ErrorID) {
				t.Fatalf("error ID %q", p.ErrorID)
			}
			line := log.String()
			if !strings.Contains(line, `"errorId":"`+p.ErrorID+`"`) || !strings.Contains(line, `"level":"warning"`) ||
				!strings.Contains(line, `"route":"POST /api/v1/dev/form-check"`) {
				t.Errorf("log line %s", line)
			}
			for _, value := range []string{"2099", "11.5", "5,075", "5.0751", "2026-02-30"} {
				if strings.Contains(tc.body, value) && strings.Contains(line, value) {
					t.Errorf("the log line holds the value %q: %s", value, line)
				}
			}
		})
	}
}

func TestUnreadableBodies(t *testing.T) {
	for _, tc := range []struct {
		name, body string
		status     int
	}{
		{"not JSON", `{"date":`, http.StatusBadRequest},
		{"empty", ``, http.StatusBadRequest},
		{"null", `null`, http.StatusBadRequest},
		{"a list", ` [{"date":"2026-11-28"}]`, http.StatusBadRequest},
		{"a number", `5`, http.StatusBadRequest},
		{"a text", `"x"`, http.StatusBadRequest},
		{"too large", `{"note":"` + strings.Repeat("x", maxBody) + `"}`, http.StatusRequestEntityTooLarge},
	} {
		t.Run(tc.name, func(t *testing.T) {
			log := captureLog(t)
			p := readProblem(t, serve(t, http.MethodPost, "/api/v1/dev/form-check", tc.body), tc.status)
			if !errorIDPattern.MatchString(p.ErrorID) || !strings.Contains(log.String(), p.ErrorID) {
				t.Errorf("error ID %q, log %s", p.ErrorID, log)
			}
		})
	}
}

// TestABodyThatIsNotAnObjectIsRefusedEverywhere: every route with a body
// refuses `null` (Go would read it as an empty form), and without a
// session the plain 401 still comes first.
func TestABodyThatIsNotAnObjectIsRefusedEverywhere(t *testing.T) {
	for _, route := range []struct{ method, path string }{
		{http.MethodPost, "/api/v1/dev/form-check"},
		{http.MethodPost, "/api/v1/previews/score"},
		{http.MethodPost, "/api/v1/previews/pages"},
		{http.MethodPatch, "/api/v1/settings"},
		{http.MethodPatch, "/api/v1/side-stories/00000000-0000-4000-8000-000000000000"},
	} {
		p := readProblem(t, serve(t, route.method, route.path, "null"), http.StatusBadRequest)
		if p.Title != "The request's body must be a JSON object." {
			t.Errorf("%s %s: %q", route.method, route.path, p.Title)
		}
	}
	rec := serveAs(t, false, http.MethodPost, "/api/v1/previews/score", "null")
	readProblem(t, rec, http.StatusUnauthorized)
}

// TestACrashBecomesAProblem: a panic in a route is a 500 with gen 1's
// wording and an error ID, logged as an error.
func TestACrashBecomesAProblem(t *testing.T) {
	log := captureLog(t)
	saved := mux
	t.Cleanup(func() { mux = saved })
	mux = http.NewServeMux()
	mux.HandleFunc("GET /api/v1/crash", func(http.ResponseWriter, *http.Request) { panic("made up") })
	p := readProblem(t, serve(t, http.MethodGet, "/api/v1/crash", ""), http.StatusInternalServerError)
	if p.Title != "Something went wrong. Your data is safe." || !errorIDPattern.MatchString(p.ErrorID) {
		t.Errorf("problem %+v", p)
	}
	if line := log.String(); !strings.Contains(line, `"level":"error"`) || !strings.Contains(line, p.ErrorID) ||
		strings.Contains(line, "made up") {
		t.Errorf("log line %s", line)
	}
}

func TestGoldenPageIsAllGreen(t *testing.T) {
	// No database here: the page must say so, not fail (phase 6). Database
	// checks live in internal/database.
	rec := serve(t, http.MethodGet, "/golden", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "text/html") {
		t.Fatalf("content type %q", ct)
	}
	body := html.UnescapeString(rec.Body.String()) // as the browser shows it
	if !strings.Contains(body, "487 of 487 green") {
		t.Fatal("the page doesn't say 487 of 487 green")
	}
	if strings.Contains(body, `class="bad"`) {
		t.Fatal("the page shows a red row")
	}
	// The reveal checks plant made-up hidden names marked CANARY#; none may
	// reach the page (phase 5).
	if strings.Contains(strings.ToUpper(body), "CANARY#") {
		t.Fatal("a canary marker reached the page")
	}
	for _, want := range []string{
		// scoring (phase 2)
		"5.075 → 5.08", "+0.28", "−0.28", "−1.5 → 0.0",
		// the journey (phase 3)
		"Today in Sofia: ", " · journey day ", "65 pages on 10 Aug 2026", "272 of 272 text pages",
		"64, 67, 74, 79–80, 82, 86, 91, 95–96, 109, 116, 119–121, 125, 130–131, 135–136, 142–150",
		// reveal (phase 5)
		"Vol. 8 · Vol. 46", "names: Arcs 1–3 · plain labels: Arcs 4–10", "0 of 11",
		// the database (phase 6)
		"No database connected on this deploy.",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("the page doesn't show %q", want)
		}
	}
}

// The longest chapter map the contract allows (200 parts, long titles in any
// alphabet) is read, not refused for its size (phase 47's routes).
func TestTheLongestChapterMapFitsItsRequest(t *testing.T) {
	part := `{"id":"` + strings.Repeat("i", 60) + `","kind":"chapter","number":"1234","title":"` + strings.Repeat("字", 300) + `","start":"1234"}`
	longest := `{"parts":[` + strings.Repeat(part+",", 199) + part + `]}`
	for _, path := range []string{"/previews/volumes/5/chapters", "/previews/stories/x/chapters", "/volumes/5/chapters", "/side-stories/x/chapters"} {
		if size := bodyCap(BaseURL + path); int64(len(longest)) > size {
			t.Errorf("%s takes %d bytes, the longest map has %d", path, size, len(longest))
		}
	}
}
