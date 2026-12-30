package app

import (
	"maps"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
)

// serviceRoutes are the routes a service's own key opens, by the contract's name of it.
var serviceRoutes = map[string]struct {
	routes      map[string]bool
	header, key string
}{
	"jobsKey":   {jobsRoutes, JobsKeyHeader, stubJobsKey},
	"backupKey": {laptopRoutes, BackupKeyHeader, stubBackupKey},
}

// TestTheServiceRoutesAreTheContractsOwn: the routes the jobs service's key (phase 69)
// and the laptop's backup key (phase 73) open are exactly those the contract locks with
// them.
func TestTheServiceRoutesAreTheContractsOwn(t *testing.T) {
	path, method := "", ""
	want := map[string]map[string]bool{"jobsKey": {}, "backupKey": {}}
	pathLine := regexp.MustCompile(`^  (/\S*):$`)
	methodLine := regexp.MustCompile(`^    (get|post|put|patch|delete):$`)
	lock := regexp.MustCompile(`^      security: \[\{ (\w+): \[\] \}\]$`)
	for _, line := range strings.Split(readFile(t, "../../contract/openapi.yaml"), "\n") {
		switch {
		case pathLine.MatchString(line):
			path = pathLine.FindStringSubmatch(line)[1]
		case methodLine.MatchString(line):
			method = strings.ToUpper(methodLine.FindStringSubmatch(line)[1])
		case lock.MatchString(line):
			want[lock.FindStringSubmatch(line)[1]][method+" "+BaseURL+path] = true
		}
	}
	for name, s := range serviceRoutes {
		if len(want[name]) == 0 || !maps.Equal(want[name], s.routes) {
			t.Errorf("the contract locks %v with %s, the code %v", want[name], name, s.routes)
		}
	}
}

// TestOnlyItsKeyOpensAServicesRoutes: a session alone, a wrong key, the other service's
// key or nothing gets the plain 401; a key opens no other route.
func TestOnlyItsKeyOpensAServicesRoutes(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	log := captureLog(t)
	ask := func(route string, session bool, headers ...string) *httptest.ResponseRecorder {
		method, path, _ := strings.Cut(route, " ")
		r := httptest.NewRequest(method, path, strings.NewReader("{}"))
		r.Header.Set("Content-Type", "application/json")
		for i := 0; i < len(headers); i += 2 {
			r.Header.Set(headers[i], headers[i+1])
		}
		if session {
			r.AddCookie(&http.Cookie{Name: auth.CookieName, Value: sessionToken})
		}
		rec := httptest.NewRecorder()
		Handler(rec, r)
		return rec
	}
	plain := send(plainSignedOut)
	for name, s := range serviceRoutes {
		other := serviceRoutes["jobsKey"]
		if name == "jobsKey" {
			other = serviceRoutes["backupKey"]
		}
		for route := range s.routes {
			for how, rec := range map[string]*httptest.ResponseRecorder{
				"nothing": ask(route, false), "a session alone": ask(route, true),
				"a wrong key": ask(route, false, s.header, "a-wrong-key"), "a session and a wrong key": ask(route, true, s.header, "a-wrong-key"),
				"the other key": ask(route, true, other.header, other.key), "the other key in its place": ask(route, false, s.header, other.key),
			} {
				if rec.Code != http.StatusUnauthorized || rec.Body.String() != plain.body {
					t.Errorf("%s with %s: %d %s", route, how, rec.Code, rec.Body)
				}
			}
		}
		for _, route := range []string{"GET " + BaseURL + "/settings", "GET " + BaseURL + "/views/home", "GET " + BaseURL + "/app-log", "GET " + BaseURL + "/export", "GET " + BaseURL + "/backups"} {
			if rec := ask(route, false, s.header, s.key); rec.Code != http.StatusUnauthorized || rec.Body.String() != plain.body {
				t.Errorf("%s opened %s: %d", name, route, rec.Code)
			}
		}
	}
	if log.Len() != 0 {
		t.Errorf("a refusal wrote a log line: %s", log)
	}
}
