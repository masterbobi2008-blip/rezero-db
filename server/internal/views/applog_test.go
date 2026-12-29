package views

import (
	"encoding/json"
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// logNow is 29 Dec 2026, 14:00 in Sofia.
var logNow = time.Date(2026, 12, 29, 12, 0, 0, 0, time.UTC)

func someLog() []LogLine {
	return []LogLine{
		{ID: "5", At: logNow.Add(-time.Hour), Event: "request.failed", Problem: true, Method: "GET", Route: "GET /api/v1/views/stats", Cause: "views.load db 57014 timeout", ErrorID: "E-7K2M4P"},
		{ID: "4", At: logNow.Add(-2 * time.Hour), Event: "auth.signed_in", Method: "POST", Route: "POST /api/v1/session"},
		// 28 Dec 22:30 UTC is already the 29th in Sofia.
		{ID: "3", At: time.Date(2026, 12, 28, 22, 30, 0, 0, time.UTC), Event: "save.changed_elsewhere", Problem: true, Method: "PATCH", Route: "PATCH /api/v1/settings", ErrorID: "E-4M8RTD"},
		{ID: "2", At: time.Date(2026, 12, 28, 10, 0, 0, 0, time.UTC), Event: "web.crash", Problem: true, Cause: "web.render TypeError page=/stories/$id stale", ErrorID: "E-9XX2PQ"},
		{ID: "1", At: time.Date(2026, 12, 12, 10, 0, 0, 0, time.UTC), Event: "made_up.event", Cause: "some cause"},
	}
}

func ids(v api.AppLog) string {
	var out []string
	for _, d := range v.Days {
		for _, l := range d.Lines {
			out = append(out, l.Id)
		}
	}
	return strings.Join(out, " ")
}

func TestAppLogInWords(t *testing.T) {
	v := AppLog(someLog(), logNow, "", false)
	var names []string
	for _, d := range v.Days {
		names = append(names, d.Name+" "+d.Date.String()+" "+strconv.Itoa(len(d.Lines)))
	}
	if got := strings.Join(names, "|"); got != "Today 2026-12-29 3|Yesterday 2026-12-28 1|Saturday, 12 Dec 2026 2026-12-12 1" {
		t.Error(got)
	}
	failed := v.Days[0].Lines[0]
	if failed.Time != "13:00" || failed.What != "Stats" || failed.Result != "The app couldn’t answer" || !failed.Problem || *failed.ErrorId != "E-7K2M4P" {
		t.Errorf("%+v", failed)
	}
	if d := failed.Details; len(d) != 4 || d[0].Value != "Stats. The app couldn’t answer." || d[1].Value != "The database took too long to answer." || d[3].Value != "E-7K2M4P" {
		t.Errorf("%+v", d)
	}
	if in := v.Days[0].Lines[1]; in.What != "Signed in" || in.Result != "Done" || in.Problem || in.ErrorId != nil || len(in.Details) != 0 {
		t.Errorf("%+v", in)
	}
	if v.Days[1].Lines[0].Details[1].Value != "The tab was older than the app. Loading the page again helps." {
		t.Errorf("%+v", v.Days[1].Lines[0])
	}
	if u := v.Days[2].Lines[0]; u.What != "Something happened" || u.Result != "made_up.event" {
		t.Errorf("an unknown event: %+v", u)
	}
	// Nothing stored comes out as it is: no cause, no route, no method.
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	for _, raw := range []string{"some cause", "views.load", "57014", "/api/", "TypeError", "PATCH", "$id"} {
		if strings.Contains(string(b), raw) {
			t.Errorf("%q came out", raw)
		}
	}
}

func TestAppLogSearch(t *testing.T) {
	for _, c := range []struct {
		q        string
		problems bool
		want     string
	}{
		{"", false, "5 4 3 2 1"},
		{"", true, "5 3 2"},
		{"e-4m8rtd", false, "3"},
		{"4M8", false, "3"},
		{"  stats   ANSWER ", false, "5"},
		{"couldn't", false, "5"},
		{"stats settings", false, ""},
		{"signed", true, ""},
	} {
		if got := ids(AppLog(someLog(), logNow, c.q, c.problems)); got != c.want {
			t.Errorf("%q, problems %v: %q, want %q", c.q, c.problems, got, c.want)
		}
	}
	many := make([]LogLine, appLogLines+1)
	for i := range many {
		many[i] = LogLine{ID: strconv.Itoa(i), At: logNow, Event: "auth.signed_in"}
	}
	if v := AppLog(many, logNow, "", false); len(v.Days[0].Lines) != appLogLines || v.More == nil {
		t.Errorf("%d lines, more %v", len(v.Days[0].Lines), v.More)
	}
	if v := AppLog(many[1:], logNow, "", false); v.More != nil {
		t.Error("exactly as many as fit, and it says there are more")
	}
}

// TestEveryLogEventHasWords: a new event's code needs its words here, and a new
// route its place.
func TestEveryLogEventHasWords(t *testing.T) {
	files, err := os.ReadDir("../../app")
	if err != nil {
		t.Fatal(err)
	}
	// A cause's code (oplog.Coded) looks the same, and no page shows one.
	event := regexp.MustCompile(`(Coded\()?"((?:auth|save|request|web|health|trash|sheet)\.[a-z_]+)"`)
	found := 0
	for _, f := range files {
		if !strings.HasSuffix(f.Name(), ".go") || strings.HasSuffix(f.Name(), "_test.go") {
			continue
		}
		b, err := os.ReadFile("../../app/" + f.Name())
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range event.FindAllStringSubmatch(string(b), -1) {
			if m[1] != "" {
				continue
			}
			found++
			if e, ok := logEvents[m[2]]; !ok || e.result == "" {
				t.Errorf("%s (%s) has no words", m[2], f.Name())
			}
		}
	}
	if found < 20 {
		t.Fatalf("only %d events found: the search is broken", found)
	}
	contract, err := os.ReadFile("../../../contract/openapi.yaml")
	if err != nil {
		t.Fatal(err)
	}
	for _, m := range regexp.MustCompile(`(?m)^  (/[^:]+):\r?$`).FindAllStringSubmatch(string(contract), -1) {
		if place := logPlace("GET /api/v1" + m[1]); place == "The app" && m[1] != "/health" && !strings.HasPrefix(m[1], "/dev/") {
			t.Errorf("%s has no place in words", m[1])
		}
	}
}
