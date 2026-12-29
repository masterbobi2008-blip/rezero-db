package app

import (
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
)

// TestTheJobsRoutesAreTheContractsOwn: the routes the jobs service's key opens
// are exactly those the contract locks with it (phase 69).
func TestTheJobsRoutesAreTheContractsOwn(t *testing.T) {
	path, method := "", ""
	want := map[string]bool{}
	pathLine := regexp.MustCompile(`^  (/\S*):$`)
	methodLine := regexp.MustCompile(`^    (get|post|put|patch|delete):$`)
	for _, line := range strings.Split(readFile(t, "../../contract/openapi.yaml"), "\n") {
		switch {
		case pathLine.MatchString(line):
			path = pathLine.FindStringSubmatch(line)[1]
		case methodLine.MatchString(line):
			method = strings.ToUpper(methodLine.FindStringSubmatch(line)[1])
		case line == "      security: [{ jobsKey: [] }]":
			want[method+" "+BaseURL+path] = true
		}
	}
	if len(want) == 0 || len(want) != len(jobsRoutes) {
		t.Errorf("the contract locks %d routes with the jobs key, the code %d", len(want), len(jobsRoutes))
	}
	for r := range want {
		if !jobsRoutes[r] {
			t.Errorf("the contract locks %s with the jobs key; the code doesn't", r)
		}
	}
}

// TestOnlyTheJobsKeyOpensTheJobsRoutes: a session alone, a wrong key or nothing
// gets the plain 401; the key opens no other route.
func TestOnlyTheJobsKeyOpensTheJobsRoutes(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	log := captureLog(t)
	ask := func(route, key string, session bool) *httptest.ResponseRecorder {
		method, path, _ := strings.Cut(route, " ")
		r := httptest.NewRequest(method, path, strings.NewReader("{}"))
		r.Header.Set("Content-Type", "application/json")
		if key != "" {
			r.Header.Set(JobsKeyHeader, key)
		}
		if session {
			r.AddCookie(&http.Cookie{Name: auth.CookieName, Value: sessionToken})
		}
		rec := httptest.NewRecorder()
		Handler(rec, r)
		return rec
	}
	plain := send(plainSignedOut)
	for route := range jobsRoutes {
		for name, rec := range map[string]*httptest.ResponseRecorder{
			"nothing": ask(route, "", false), "a session alone": ask(route, "", true),
			"a wrong key": ask(route, "a-wrong-key", false), "a session and a wrong key": ask(route, "a-wrong-key", true),
		} {
			if rec.Code != http.StatusUnauthorized || rec.Body.String() != plain.body {
				t.Errorf("%s with %s: %d %s", route, name, rec.Code, rec.Body)
			}
		}
	}
	for _, route := range []string{"GET " + BaseURL + "/settings", "GET " + BaseURL + "/views/home", "GET " + BaseURL + "/app-log"} {
		if rec := ask(route, stubJobsKey, false); rec.Code != http.StatusUnauthorized || rec.Body.String() != plain.body {
			t.Errorf("the jobs key opened %s: %d", route, rec.Code)
		}
	}
	if log.Len() != 0 {
		t.Errorf("a refusal wrote a log line: %s", log)
	}
}
