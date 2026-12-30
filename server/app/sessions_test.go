package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth/password"
)

// Sign-in's tests that need no database (phase 12). The ones that do (a real
// sign-in, sessions, slow-downs) are in auth_db_test.go.
//
// Without a database the tests stand in for the session lookup: the cookie
// holding stubToken is a signed-in device, any other token is not. The
// database tests put the real lookup back (useRealSessions).

const stubToken = "stub-session-token"

// sessionToken is the cookie the tests send unless a call says it is signed
// out.
var sessionToken = stubToken

var stubSession = auth.Session{
	ID: "0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c", AccountID: "1c7d2f54-7e9f-4b8d-8b62-4a3b2e1f0c8d",
	Device: "Windows · Chrome", SignedIn: leakNow, LastUsed: leakNow,
}

func stubAuthenticate(_ context.Context, token string) (auth.Session, error) {
	if token == stubToken {
		return stubSession, nil
	}
	return auth.Session{}, auth.ErrSignedOut
}

// stubJobsKey is the jobs service's key in the tests: the only right one without a
// database, and the stored one in the database tests' journey.
const stubJobsKey = "a-made-up-jobs-key-for-the-tests-0123456789"

// stubBackupKey is the same for the laptop's backup command (phase 73).
const stubBackupKey = "a-made-up-backup-key-for-the-tests-0123456789"

func init() {
	authenticate = stubAuthenticate
	jobsKeyOK = func(_ context.Context, key string) (bool, error) { return key == stubJobsKey, nil }
	backupKeyOK = func(_ context.Context, key string) (bool, error) { return key == stubBackupKey, nil }
}

// useRealSessions puts the database's session lookup back for a test, with
// the cookie of a session made in it.
func useRealSessions(t *testing.T, token string) {
	t.Helper()
	savedAuth, savedToken := authenticate, sessionToken
	authenticate, sessionToken = authenticateInDatabase, token
	t.Cleanup(func() { authenticate, sessionToken = savedAuth, savedToken })
}

func readFile(t *testing.T, path string) string {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

// contractOpenRoutes reads which operations the contract leaves open
// (`security: []`), as the router names them ("GET /api/v1/health").
func contractOpenRoutes(t *testing.T) map[string]bool {
	t.Helper()
	text := readFile(t, "../../contract/openapi.yaml")
	path, method := "", ""
	open := map[string]bool{}
	pathLine := regexp.MustCompile(`^  (/\S*):$`)
	methodLine := regexp.MustCompile(`^    (get|post|put|patch|delete):$`)
	for _, line := range strings.Split(text, "\n") {
		switch {
		case pathLine.MatchString(line):
			path = pathLine.FindStringSubmatch(line)[1]
		case methodLine.MatchString(line):
			method = strings.ToUpper(methodLine.FindStringSubmatch(line)[1])
		case line == "      security: []":
			open[method+" "+BaseURL+path] = true
		case line == "components:":
			path, method = "", ""
		}
	}
	return open
}

// TestTheOpenRoutesAreTheContractsOwn: the routes the code opens and the ones
// the contract leaves open (`security: []`) are the same two (phase 12): a
// route is locked unless someone opens it in both places.
func TestTheOpenRoutesAreTheContractsOwn(t *testing.T) {
	want := contractOpenRoutes(t)
	if len(want) != 2 {
		t.Errorf("the contract leaves %d routes open, want health and signing in: %v", len(want), want)
	}
	for r := range want {
		if !openRoutes[r] {
			t.Errorf("the contract opens %s; the code locks it", r)
		}
	}
	for r := range openRoutes {
		if !want[r] {
			t.Errorf("the code opens %s; the contract locks it", r)
		}
	}
}

// TestASignedOutRequestGetsThePlain401: no cookie, a cookie that isn't a
// token, a token no session has: the same bytes, no log line, and the
// database is never asked about anything but a well-formed token.
func TestASignedOutRequestGetsThePlain401(t *testing.T) {
	log := captureLog(t)
	plain := serveAs(t, false, http.MethodGet, "/api/v1/views/home", "")
	p := readProblem(t, plain, http.StatusUnauthorized)
	if p.Title != "Sign in first." || p.ErrorID != "" || p.Type != "urn:rezero-db:problem:signed-out" {
		t.Errorf("the 401: %+v", p)
	}
	for _, token := range []string{"x", "not-the-stub", strings.Repeat("A", 43)} {
		t.Setenv("DATABASE_URL", "")
		r := httptest.NewRequest(http.MethodGet, "/api/v1/views/home", nil)
		r.AddCookie(&http.Cookie{Name: auth.CookieName, Value: token})
		rec := httptest.NewRecorder()
		Handler(rec, r)
		if rec.Code != http.StatusUnauthorized || rec.Body.String() != plain.Body.String() {
			t.Errorf("token %q: %d %s", token, rec.Code, rec.Body)
		}
	}
	// A cookie of another name is no session.
	r := httptest.NewRequest(http.MethodGet, "/api/v1/views/home", nil)
	r.AddCookie(&http.Cookie{Name: "rezero_session", Value: stubToken})
	rec := httptest.NewRecorder()
	Handler(rec, r)
	if rec.Code != http.StatusUnauthorized {
		t.Errorf("a cookie without the __Host- name was taken: %d", rec.Code)
	}
	if log.Len() != 0 {
		t.Errorf("a refused request wrote a log line: %s", log)
	}
}

// TestAWriteFromAnotherSiteIsRefused: Go's cross-origin check on every
// write, signing in included (a forged sign-in would put the attacker's
// session in the victim's browser); reads are never refused by it.
func TestAWriteFromAnotherSiteIsRefused(t *testing.T) {
	good := `{"date":"2026-11-28","pages":24,"score":"5.075"}`
	for _, tc := range []struct {
		name   string
		header map[string]string
		want   int
	}{
		{"cross-site by Sec-Fetch-Site", map[string]string{"Sec-Fetch-Site": "cross-site"}, http.StatusForbidden},
		{"a sibling site by Sec-Fetch-Site", map[string]string{"Sec-Fetch-Site": "same-site"}, http.StatusForbidden},
		{"another origin by Origin", map[string]string{"Origin": "https://evil.example"}, http.StatusForbidden},
		{"the same origin", map[string]string{"Sec-Fetch-Site": "same-origin"}, http.StatusOK},
		{"a tool with neither header", nil, http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("DATABASE_URL", "")
			r := httptest.NewRequest(http.MethodPost, "/api/v1/dev/form-check", strings.NewReader(good))
			r.Header.Set("Content-Type", "application/json")
			r.AddCookie(&http.Cookie{Name: auth.CookieName, Value: sessionToken})
			for k, v := range tc.header {
				r.Header.Set(k, v)
			}
			rec := httptest.NewRecorder()
			Handler(rec, r)
			if rec.Code != tc.want {
				t.Errorf("%d, want %d: %s", rec.Code, tc.want, rec.Body)
			}
			if tc.want == http.StatusForbidden {
				p := readProblem(t, rec, http.StatusForbidden)
				if p.ErrorID != "" {
					t.Errorf("a refused write carries an error ID: %+v", p)
				}
			}
		})
	}
	// Signing in from another site, and a read from another site.
	t.Setenv("DATABASE_URL", "")
	r := httptest.NewRequest(http.MethodPost, "/api/v1/session", strings.NewReader(`{"name":"a","passphrase":"b"}`))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Sec-Fetch-Site", "cross-site")
	rec := httptest.NewRecorder()
	Handler(rec, r)
	readProblem(t, rec, http.StatusForbidden)
	r = httptest.NewRequest(http.MethodGet, "/api/v1/health", nil)
	r.Header.Set("Sec-Fetch-Site", "cross-site")
	rec = httptest.NewRecorder()
	Handler(rec, r)
	if rec.Code == http.StatusForbidden {
		t.Error("a read from another site was refused")
	}
}

// TestSignInChecksItsFieldsBeforeAnything(t): a form that is plainly wrong
// is a 422 naming every field, before the database or the passphrase.
func TestSignInChecksItsFieldsBeforeAnything(t *testing.T) {
	captureLog(t)
	long := strings.Repeat("é", password.MaxLength+1)
	for _, tc := range []struct{ name, body, fields string }{
		{"nothing", `{}`, "name,passphrase"},
		{"blank", `{"name":"   ","passphrase":""}`, "name,passphrase"},
		{"a name too long", `{"name":"` + strings.Repeat("a", 65) + `","passphrase":"x"}`, "name"},
		{"a passphrase too long", `{"name":"a","passphrase":"` + long + `"}`, "passphrase"},
	} {
		rec := serveAs(t, false, http.MethodPost, "/api/v1/session", tc.body)
		p := readProblem(t, rec, http.StatusUnprocessableEntity)
		var got []string
		for _, e := range p.Errors {
			got = append(got, e.Field)
		}
		if strings.Join(got, ",") != tc.fields {
			t.Errorf("%s: fields %v, want %s", tc.name, got, tc.fields)
		}
	}
	// A wrong kind is a field problem too.
	readProblem(t, serveAs(t, false, http.MethodPost, "/api/v1/session", `{"name":5,"passphrase":"x"}`), http.StatusUnprocessableEntity)
}

// TestWaitsAreSaidByGo: a slowed try's answer carries the wait in words and
// in Retry-After (React never rounds).
func TestWaitsAreSaidByGo(t *testing.T) {
	out, ok := tooManyTries(95 * time.Second).(interface {
		VisitSignInResponse(http.ResponseWriter) error
	})
	if !ok {
		t.Fatal("not a sign-in response")
	}
	rec := httptest.NewRecorder()
	if err := out.VisitSignInResponse(rec); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "95" {
		t.Errorf("%d, Retry-After %q", rec.Code, rec.Header().Get("Retry-After"))
	}
	if !strings.Contains(rec.Body.String(), "Try again in 2 minutes.") {
		t.Errorf("the answer: %s", rec.Body)
	}
}
