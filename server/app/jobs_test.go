package app

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

const madeUpJobsKey = "a-made-up-jobs-key-for-the-tests-0123456789"

// jobsAt lets this process ask a made-up jobs service.
func jobsAt(t *testing.T, h http.HandlerFunc) context.Context {
	t.Helper()
	s := httptest.NewServer(h)
	t.Cleanup(s.Close)
	t.Setenv("VERCEL", "")
	t.Setenv("JOBS_URL", s.URL)
	t.Setenv("JOBS_API_KEY", madeUpJobsKey)
	t.Setenv("GOOGLE_KEY_FILE", "made-up")
	return context.WithValue(t.Context(), hostKey{}, "ignored.test")
}

// TestAskingTheJobsService: the key goes along, a slow start counts as one, and
// whatever is wrong is one short code.
func TestAskingTheJobsService(t *testing.T) {
	var got struct {
		path, key, body string
	}
	ctx := jobsAt(t, func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		got.path, got.key, got.body = r.URL.Path, r.Header.Get(JobsKeyHeader), string(b)
		_, _ = w.Write([]byte(`{"title":"Made-up"}`))
	})
	out, err := askJobs(ctx, "/look", map[string]string{"spreadsheet": "x"}, time.Second, false)
	if err != nil || string(out) != `{"title":"Made-up"}` || got.path != "/api/v1/jobs/look" || got.key != madeUpJobsKey || got.body != `{"spreadsheet":"x"}` {
		t.Errorf("asked %+v, got %s, %v", got, out, err)
	}

	ctx = jobsAt(t, func(_ http.ResponseWriter, r *http.Request) {
		_, _ = io.ReadAll(r.Body)
		select {
		case <-r.Context().Done():
		case <-time.After(5 * time.Second):
		}
	})
	began := time.Now()
	if _, err := askJobs(ctx, "/push", jobsPush{Why: api.Save, Change: 3}, 50*time.Millisecond, true); err != nil {
		t.Errorf("a slow start: %v", err)
	}
	if took := time.Since(began); took > 2*time.Second {
		t.Errorf("a save waited %v for the push to start", took)
	}
	if _, err := askJobs(ctx, "/look", nil, 50*time.Millisecond, false); err != errJobsUnreachable { //nolint:errorlint // the very value
		t.Errorf("no answer in time: %v", err)
	}

	ctx = jobsAt(t, func(w http.ResponseWriter, _ *http.Request) {
		http.Redirect(w, &http.Request{}, "https://example.com/", http.StatusFound)
	})
	if _, err := askJobs(ctx, "/push", nil, time.Second, true); err != errJobsUnreachable { //nolint:errorlint // the very value
		t.Errorf("a redirect is followed: %v", err)
	}
	t.Setenv("JOBS_URL", "http://127.0.0.1:1")
	if _, err := askJobs(ctx, "/push", nil, time.Second, true); err != errJobsUnreachable { //nolint:errorlint // the very value
		t.Errorf("nobody there: %v", err)
	}
	t.Setenv("JOBS_API_KEY", "")
	if _, err := askJobs(ctx, "/push", nil, time.Second, true); err != errJobsNotSetUp { //nolint:errorlint // the very value
		t.Errorf("without a key: %v", err)
	}
}

// TestWhereTheJobsServiceIs: the key never goes to another host.
func TestWhereTheJobsServiceIs(t *testing.T) {
	t.Setenv("VERCEL", "")
	t.Setenv("JOBS_URL", "")
	if a, ok := jobsAddress("evil.test"); !ok || a != "http://127.0.0.1:8082" {
		t.Errorf("on the laptop: %s %v", a, ok)
	}
	t.Setenv("JOBS_URL", "http://evil.test")
	if _, ok := jobsAddress(""); ok {
		t.Error("the laptop's address may be anywhere")
	}
	t.Setenv("VERCEL", "1")
	if a, ok := jobsAddress("made-up.vercel.app"); !ok || a != "https://made-up.vercel.app" {
		t.Errorf("on Vercel: %s %v", a, ok)
	}
	for _, host := range []string{"", "evil.test", "x.vercel.app.evil.test", "evil.test/.vercel.app", "a@x.vercel.app", "evil.test?.vercel.app", "evil.test#.vercel.app"} {
		if _, ok := jobsAddress(host); ok {
			t.Errorf("the key would go to %q", host)
		}
	}
}

// TestTheStandInIsNeverForProduction: the sheet that only counts makes a preview
// look linked; production needs the real key.
func TestTheStandInIsNeverForProduction(t *testing.T) {
	t.Setenv("JOBS_API_KEY", madeUpJobsKey)
	t.Setenv("GOOGLE_SERVICE_ACCOUNT", "")
	t.Setenv("GOOGLE_KEY_FILE", "")
	t.Setenv("JOBS_SHEET", "stand-in")
	if !sheetKeyed() {
		t.Error("a preview has no stand-in")
	}
	t.Setenv("VERCEL_ENV", "production")
	if sheetKeyed() {
		t.Error("production took the stand-in for a key")
	}
}

// TestTheAddressToShareWith: only the address leaves the key, from Vercel's
// setting or the laptop's file; anything that isn't one leaves it empty.
func TestTheAddressToShareWith(t *testing.T) {
	t.Setenv("VERCEL_ENV", "")
	t.Setenv("JOBS_SHEET", "")
	t.Setenv("GOOGLE_KEY_FILE", "")
	const key = `{"type":"service_account","client_email":"sheet@made-up.example.com"}`
	for given, want := range map[string]string{
		key:                                "sheet@made-up.example.com",
		"":                                 "",
		"not a key":                        "",
		`{"type":"service_account"}`:       "",
		`{"client_email":"two words@a.b"}`: "",
	} {
		t.Setenv("GOOGLE_SERVICE_ACCOUNT", given)
		if got := sheetAccount(); got != want {
			t.Errorf("%s: %q", given, got)
		}
	}
	t.Setenv("GOOGLE_SERVICE_ACCOUNT", "")
	file := filepath.Join(t.TempDir(), "key.json")
	if err := os.WriteFile(file, []byte(key), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("GOOGLE_KEY_FILE", file)
	if got := sheetAccount(); got != "sheet@made-up.example.com" {
		t.Errorf("from the laptop's file: %q", got)
	}
	t.Setenv("GOOGLE_KEY_FILE", file+"-not-there")
	if got := sheetAccount(); got != "" {
		t.Errorf("without the file: %q", got)
	}
	t.Setenv("JOBS_SHEET", "stand-in")
	if got := sheetAccount(); got != "made-up@example.com" {
		t.Errorf("a preview: %q", got)
	}
	t.Setenv("VERCEL_ENV", "production")
	if got := sheetAccount(); got != "" {
		t.Errorf("production took the stand-in's: %q", got)
	}
}

// TestALinkIsRefusedInWords: what isn't the address of a sheet, and what the jobs
// service couldn't open, answers in the window's own words; no database is asked.
func TestALinkIsRefusedInWords(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	captureLog(t)
	link := func(address string) string {
		body, _ := json.Marshal(map[string]string{"link": address})
		a := send(call{method: http.MethodPut, path: BaseURL + "/sheet/link", body: string(body)})
		var p api.Problem
		if err := json.Unmarshal([]byte(a.body), &p); err != nil || a.status != http.StatusUnprocessableEntity || p.Errors == nil || len(*p.Errors) != 1 || (*p.Errors)[0].Field != "link" {
			t.Fatalf("%s: %d %s", address, a.status, a.body)
		}
		return (*p.Errors)[0].Message
	}
	const good = "https://docs.google.com/spreadsheets/d/" + madeUpSheet + "/edit?gid=0#gid=0"
	for _, bad := range []string{"A story", "https://example.com/spreadsheets/d/" + madeUpSheet, "https://docs.google.com/document/d/" + madeUpSheet, "short"} {
		if words := link(bad); words != "This isn’t the address of a Google Sheet." {
			t.Errorf("%s: %s", bad, words)
		}
	}
	t.Setenv("JOBS_API_KEY", "")
	if words := link(good); !strings.Contains(words, "no Google key yet") {
		t.Errorf("without a key: %s", words)
	}
	answer := ""
	var asked string
	jobsAt(t, func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		asked = string(b)
		_, _ = w.Write([]byte(answer))
	})
	for _, c := range []struct{ answer, words string }{
		{`{"code":"google.refused"}`, "Share it with the app first, as Editor."},
		{`{"code":"google.not_found"}`, "Share it with the app first, as Editor."},
		{`{"code":"google.bad_key"}`, "no Google key yet"},
		{`{"code":"google.no_answer"}`, "Google didn’t answer."},
		{`{"code":"sheet.not_the_test_copy"}`, "doesn’t end with (gen 2 test)"},
		{`{"title":"My real sheet"}`, "doesn’t end with (gen 2 test)"},
		{`nonsense`, "Google didn’t answer."},
	} {
		answer = c.answer
		for _, address := range []string{good, "  " + madeUpSheet + " ", "https://docs.google.com/spreadsheets/u/1/d/" + madeUpSheet} {
			if words := link(address); !strings.Contains(words, c.words) || strings.Contains(words, "My real sheet") {
				t.Errorf("%s: %s", c.answer, words)
			}
			if asked != `{"spreadsheet":"`+madeUpSheet+`"}` {
				t.Errorf("asked for %s", asked)
			}
		}
	}
}
