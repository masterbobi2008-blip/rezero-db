package app

import (
	"bytes"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
)

// The leak tests (D8's stronger leak testing, phase 10). Every route in the
// contract, every page Go serves, and the error answers (not found, wrong
// method, unreadable, too large, field problems, changed elsewhere) are
// sent through Handler, as Vercel sends them. Three checks run on what
// comes back:
//
//   - canaries: no hidden value (CANARY#) in any body, header or log line
//     (printed, and in ops.log);
//   - the differential test: every answer byte for byte the same with and
//     without the rows past the reading position, and with every hidden
//     value rewritten (leak_db_test.go);
//   - not found: a hidden, missing, deleted or malformed item gets exactly
//     the answer an address that doesn't exist gets, and no log line.
//
// The database parts run where TEST_DATABASE_URL is set (CI's Database job);
// the rest run everywhere. planted_test.go holds routes that leak on
// purpose: the checks must catch each of them, and PLANT_LEAK=1 (GitHub's
// "Run workflow" button, plant_leak) adds them to the real run so CI fails.

// call is one request the leak tests send.
type call struct {
	op           string // the contract operation it reaches (a StrictServerInterface method); "" for anything else
	method, path string
	body         string
	form         bool // the body is a form (the dev page), not JSON
	notFound     bool // the answer must be the plain "not found"
	signedOut    bool // sent without the session cookie (phase 12)
	jobs         bool // asked by the jobs service, with its key (phase 69)
	laptop       bool // asked by the laptop's backup command, with its key (phase 73)
	locked       bool // a route that must be locked, though it isn't in the contract (a planted one)
}

func (c call) key() string { return c.method + " " + c.path + " " + c.body }

// answer is what came back.
type answer struct {
	status int
	header http.Header
	body   string
	log    string // the lines the request printed to the log
	dbLog  string // the ops.log rows it wrote (database tests only)
}

// errorIDs are random by design: two answers that differ only in their
// error ID are the same answer.
var errorIDs = regexp.MustCompile(`E-[2-9A-HJKMNP-Z]{6}`)

// canonical is the answer as the differential and not-found checks compare
// it: status, every header, body; error IDs blanked.
func (a answer) canonical() string {
	var b strings.Builder
	fmt.Fprintf(&b, "%d\n", a.status)
	names := make([]string, 0, len(a.header))
	for n := range a.header {
		names = append(names, n)
	}
	slices.Sort(names)
	for _, n := range names {
		fmt.Fprintf(&b, "%s: %s\n", n, strings.Join(a.header[n], ", "))
	}
	b.WriteString("\n")
	b.WriteString(errorIDs.ReplaceAllString(a.body, "E-XXXXXX"))
	return b.String()
}

// send sends one call through Handler and keeps what it printed to the log.
func send(c call) answer {
	var logged bytes.Buffer
	restore := oplog.SetOutput(&logged)
	defer restore()
	var r *http.Request
	if c.body == "" {
		r = httptest.NewRequest(c.method, c.path, nil)
	} else {
		r = httptest.NewRequest(c.method, c.path, strings.NewReader(c.body))
		r.Header.Set("Content-Type", "application/json")
		if c.form {
			r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		}
	}
	if !c.signedOut {
		r.AddCookie(&http.Cookie{Name: auth.CookieName, Value: sessionToken})
	}
	if c.jobs && !c.signedOut {
		r.Header.Set(JobsKeyHeader, stubJobsKey)
	}
	if c.laptop && !c.signedOut {
		r.Header.Set(BackupKeyHeader, stubBackupKey)
	}
	rec := httptest.NewRecorder()
	Handler(rec, r)
	return answer{status: rec.Code, header: rec.Header().Clone(), body: rec.Body.String(), log: logged.String()}
}

// --- The checks: each returns what it found, so the planted leaks can show
// that each check catches its kind (planted_test.go). ---------------------

// canaryLeaks lists the answers in which a hidden value shows.
func canaryLeaks(calls []call, answers map[string]answer) []string {
	var found []string
	for _, c := range calls {
		a := answers[c.key()]
		var where []string
		if strings.Contains(a.body, fakedata.Canary) {
			where = append(where, "body")
		}
		for n, vs := range a.header {
			if strings.Contains(n, fakedata.Canary) || strings.Contains(strings.Join(vs, " "), fakedata.Canary) {
				where = append(where, "header "+n)
			}
		}
		if strings.Contains(a.log, fakedata.Canary) {
			where = append(where, "printed log")
		}
		if strings.Contains(a.dbLog, fakedata.Canary) {
			where = append(where, "ops.log")
		}
		if len(where) > 0 {
			found = append(found, fmt.Sprintf("%s: a hidden value in its %s", c.key(), strings.Join(where, ", ")))
		}
	}
	return found
}

// newIDs matches the ID of a row a save has just made: it is random in every
// world, so two otherwise identical answers differ by it alone.
var newIDs = regexp.MustCompile(`"id":"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"`)

// comparable is an answer as the differential check compares it: the
// canonical form, and for the saves that make a row (a session, a story, a name)
// without the new row's ID. Nothing else is left out.
func comparable(c call, a answer) string {
	s := a.canonical()
	if c.op == "LogSession" || c.op == "AddSideStory" || c.op == "AddName" {
		s = newIDs.ReplaceAllString(s, `"id":"<new>"`)
	}
	if c.op == "ClaimBackup" { // the new row's ID, by its other name
		s = strings.Replace(newIDs.ReplaceAllString(strings.Replace(s, `"claim":`, `"id":`, 1), `"id":"<new>"`), `"id":`, `"claim":`, 1)
	}
	return s
}

// differences lists the answers that aren't byte for byte the same.
func differences(world string, calls []call, want, got map[string]answer) []string {
	var found []string
	for _, c := range calls {
		if comparable(c, want[c.key()]) != comparable(c, got[c.key()]) {
			found = append(found, fmt.Sprintf("%s: differs %s", c.key(), world))
		}
	}
	return found
}

// notFoundLeaks lists the calls that must be "not found" and aren't
// exactly the plain answer, or wrote a log line.
func notFoundLeaks(calls []call, answers map[string]answer, plain answer) []string {
	var found []string
	for _, c := range calls {
		if !c.notFound {
			continue
		}
		a := answers[c.key()]
		switch {
		case a.canonical() != plain.canonical():
			found = append(found, fmt.Sprintf("%s: not the plain \"not found\" (status %d)", c.key(), a.status))
		case a.log != "" || a.dbLog != "":
			found = append(found, fmt.Sprintf("%s: a \"not found\" wrote a log line", c.key()))
		}
	}
	return found
}

// plainNotFound is the call every "not found" is compared with: an address
// that has never existed.
var plainNotFound = call{method: http.MethodGet, path: BaseURL + "/nothing-here"}

// --- Every call ---------------------------------------------------------------

// ids are the made-up journey's IDs the calls need.
type ids struct {
	stories         []string // the stories shown, in the list's order
	works           []string // works with a pages preview: volumes and stories
	hidden          []string // hidden people, places and camps: never an item
	story           string   // the story whose notes are saved
	storyVersion    int
	settingsVersion int
	session         string // a logged session (the edit page's)
	sessionVersion  int
	sessionWork     string // the work that session belongs to
	target          string // another logged session: the one the delete and restore calls use
	targetVersion   int
	queue           []string // the queue's items still to read, in order
	names           []named  // the characters listed, most stories first (phase 54)
	places          []named  // the places listed (phase 56)
	rubrics, parts  []named  // the rubric's versions and the Current one's parts, by code (phase 61)
}

// named is a listed name with the stamp a save sends.
type named struct{ id, stamp, name string }

// notThere are IDs no row has: a well-formed one and malformed ones.
var notThere = []string{"0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c", "not-an-id", "1", "%27%3B--"}

// everyCall is every request the leak tests send: every contract route
// (TestEveryRouteIsInTheLeakTests keeps it so), with good and bad input,
// every page Go serves, and the error answers.
func everyCall(x ids) []call {
	api := func(op, method, path, body string) call {
		return call{op: op, method: method, path: BaseURL + path, body: body}
	}
	missing := func(c call) call { c.notFound = true; return c }
	var out []call
	add := func(cs ...call) { out = append(out, cs...) }

	// Covers and files (phase 38). Nothing here changes a row (a successful
	// link would change the answers the differential test compares), so the
	// calls are the refusals and the no-ops.
	nothing := notThere[0]
	story := "/side-stories/" + x.story
	add(
		missing(api("SetStoryCover", http.MethodPut, story+"/cover", `{"file":"`+nothing+`"}`)),
		missing(api("SetStoryCover", http.MethodPut, "/side-stories/"+nothing+"/cover", `{"file":"`+nothing+`"}`)),
		api("SetStoryCover", http.MethodPut, story+"/cover", `{"file":""}`),
		api("SetStoryCover", http.MethodPut, story+"/cover", `{"file":7}`),
		api("AttachStoryFile", http.MethodPost, story+"/files", `{}`),
		missing(api("AttachStoryFile", http.MethodPost, story+"/files", `{"file":"`+nothing+`"}`)),
		api("RemoveStoryFile", http.MethodDelete, story+"/files/"+nothing, ""),
		missing(api("RemoveStoryFile", http.MethodDelete, "/side-stories/"+nothing+"/files/"+nothing, "")),
	)
	for _, id := range notThere {
		add(
			missing(api("RemoveStoryCover", http.MethodDelete, "/side-stories/"+id+"/cover", "")),
			missing(api("CheckMediaAccess", http.MethodGet, "/media-access/"+id, "")),
		)
	}

	// Spines and the volumes' covers (phases 39.1 and 76): the refusals and the
	// no-ops, for the same reason.
	coverOp := func(n string) string { return "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d760" + n }
	add(
		api("GetSpinesView", http.MethodGet, "/views/spines", ""),
		missing(api("SetVolumeSpine", http.MethodPut, "/volumes/1/spine", `{"file":"`+nothing+`"}`)),
		missing(api("SetVolumeSpine", http.MethodPut, "/volumes/999/spine", `{"file":"`+nothing+`"}`)),
		api("SetVolumeSpine", http.MethodPut, "/volumes/1/spine", `{"file":""}`),
		api("RemoveVolumeSpine", http.MethodDelete, "/volumes/1/spine", ""),
		api("RestoreVolumeSpine", http.MethodPost, "/volumes/1/spine/restore", ""),
		missing(api("RestoreVolumeSpine", http.MethodPost, "/volumes/999/spine/restore", "")),
		missing(api("RestoreVolumeSpine", http.MethodPost, "/volumes/not-a-number/spine/restore", "")),
		missing(api("RemoveVolumeSpine", http.MethodDelete, "/volumes/999/spine", "")),
		missing(api("RemoveVolumeSpine", http.MethodDelete, "/volumes/not-a-number/spine", "")),
		missing(api("SetVolumeCover", http.MethodPut, "/volumes/1/cover", `{"opId":"`+coverOp("0")+`","file":"`+nothing+`"}`)),
		missing(api("SetVolumeCover", http.MethodPut, "/volumes/999/cover", `{"opId":"`+coverOp("0")+`","file":null}`)),
		missing(api("SetVolumeCover", http.MethodPut, "/volumes/not-a-number/cover", `{"opId":"`+coverOp("0")+`","file":null}`)),
		api("SetVolumeCover", http.MethodPut, "/volumes/1/cover", `{"opId":"`+coverOp("1")+`","file":null}`),
		api("SetVolumeCover", http.MethodPut, "/volumes/1/cover", `{"opId":"`+coverOp("1")+`","file":"`+nothing+`"}`),
		api("SetVolumeCover", http.MethodPut, "/volumes/1/cover", `{"opId":"x","file":null}`),
		api("SetVolumeCover", http.MethodPut, "/volumes/1/cover", `{"opId":"`+coverOp("2")+`","file":""}`),
		api("SetVolumeCover", http.MethodPut, "/volumes/20/cover", `{"opId":"`+coverOp("3")+`","file":null}`),
	)

	// The Google Sheet's push (phase 69): what it writes, asked with the jobs
	// service's key; no sheet is linked in this journey, so no claim is given.
	jobs := func(c call) call { c.jobs = true; return c }
	add(
		jobs(api("GetSheetData", http.MethodGet, "/sheet/data", "")),
		jobs(api("ClaimSheetPush", http.MethodPost, "/sheet/push/claim", `{"why":"now"}`)),
		jobs(api("ClaimSheetPush", http.MethodPost, "/sheet/push/claim", `{"why":"save","change":3}`)),
		jobs(api("ClaimSheetPush", http.MethodPost, "/sheet/push/claim", `{"why":"save"}`)),
		jobs(api("ClaimSheetPush", http.MethodPost, "/sheet/push/claim", `{"why":"A story"}`)),
		api("GetSheet", http.MethodGet, "/sheet", ""),
		api("ChangeSheet", http.MethodPatch, "/sheet", `{"pushAfterSave":false}`),
		api("ChangeSheet", http.MethodPatch, "/sheet", `{"pushAfterSave":"no"}`),
		api("PushSheet", http.MethodPost, "/sheet/push", ""),
		api("LinkSheet", http.MethodPut, "/sheet/link", `{"link":"https://docs.google.com/spreadsheets/d/made-up-sheet-0123456789-abcdefghijklmnop/edit#gid=0"}`),
		api("LinkSheet", http.MethodPut, "/sheet/link", `{"link":"A story"}`),
		api("PreviewSheetPull", http.MethodPost, "/previews/sheet-pull", ""),
		api("PullSheet", http.MethodPost, "/sheet/pull", `{"opId":"0197a0b0-1111-7222-8333-444455556672","take":["0123456789abcdef"],"leave":[]}`),
		api("PullSheet", http.MethodPost, "/sheet/pull", `{"opId":"not-an-id","take":[],"leave":["A story"]}`),
		jobs(api("FinishSheetPush", http.MethodPost, "/sheet/push/finish", `{"claim":"`+nothing+`","tabs":[{"tab":"app_Meta","rows":19,"cells":38}]}`)),
		jobs(api("FinishSheetPush", http.MethodPost, "/sheet/push/finish", `{"claim":"not-a-claim","code":"google.refused","tabs":[]}`)),
		jobs(api("FinishSheetPush", http.MethodPost, "/sheet/push/finish", `{"claim":"`+nothing+`","job":"link","tabs":[],"missing":[{"tab":"Sidecontent","count":1,"rows":["`+nothing+`"]}]}`)),
		jobs(api("FinishSheetPush", http.MethodPost, "/sheet/push/finish", `{"claim":"`+nothing+`","job":"pull","tabs":[],"missing":[{"tab":"Sidecontent","count":1,"rows":["A story"]}]}`)),
		jobs(api("FinishSheetPush", http.MethodPost, "/sheet/push/finish", `{"claim":"","code":"Not a code","tabs":[{"tab":"A story","rows":1,"cells":1}]}`)),
		jobs(api("FinishSheetPush", http.MethodPost, "/sheet/push/finish", `{"claim":5}`)),
	)

	// Backups (phase 73): none is there and this server has no keys for one; the
	// export is every name the app shows, in one answer.
	laptop := func(c call) call { c.laptop = true; return c }
	made := `","name":"backups/dev/20261128T230500Z-daily.zip","size":10,"sha256":"` + strings.Repeat("a", 64) + `","stored":["A story"]}`
	add(
		api("GetBackups", http.MethodGet, "/backups", ""),
		api("MakeBackup", http.MethodPost, "/backups", ""),
		jobs(api("ClaimBackup", http.MethodPost, "/backups/claim", "")),
		jobs(api("FinishBackup", http.MethodPost, "/backups/finish", `{"claim":"`+nothing+made)),
		jobs(api("FinishBackup", http.MethodPost, "/backups/finish", `{"claim":"not-a-claim`+made)),
		jobs(api("FinishBackup", http.MethodPost, "/backups/finish", `{"claim":"`+nothing+`","code":"A story"}`)),
		jobs(api("FinishBackup", http.MethodPost, "/backups/finish", `{"claim":7}`)),
		jobs(api("BackupChecked", http.MethodPost, "/backups/checked", `{"id":"`+nothing+`"}`)),
		jobs(api("BackupChecked", http.MethodPost, "/backups/checked", `{"id":"not-an-id","code":"check.gone","count":1}`)),
		jobs(api("BackupChecked", http.MethodPost, "/backups/checked", `{"id":"`+nothing+`","code":"A story"}`)),
		laptop(api("GetStoredBackups", http.MethodGet, "/backups/stored", "")),
		api("GetExport", http.MethodGet, "/export", ""),
	)
	for _, id := range notThere {
		add(
			missing(api("CheckBackup", http.MethodPost, "/backups/"+id+"/check", "")),
			missing(laptop(api("GetStoredBackup", http.MethodGet, "/backups/stored/"+id, ""))),
			missing(laptop(api("BackupArrived", http.MethodPost, "/backups/stored/"+id+"/arrived", ""))),
		)
	}

	add(api("GetHealth", http.MethodGet, "/health", ""))
	add(
		api("CheckForm", http.MethodPost, "/dev/form-check", `{"date":"2026-11-28","pages":24,"score":"5.075"}`),
		api("CheckForm", http.MethodPost, "/dev/form-check", `{"date":"2099-01-01","pages":0,"score":"11.5"}`),
		api("CheckForm", http.MethodPost, "/dev/form-check", `{"date":`),
		api("CheckForm", http.MethodPost, "/dev/form-check", `{"pages":"many"}`),
		api("CheckForm", http.MethodPost, "/dev/form-check", `{"note":"`+strings.Repeat("a", maxBody)+`"}`),
	)
	add(
		api("ReportCrash", http.MethodPost, "/crash-reports", `{"errorId":"E-7K2QXM","kind":"test","errorType":"Error","page":"/dev/crash","webCommit":"local"}`),
		api("ReportCrash", http.MethodPost, "/crash-reports", `{"errorId":"E-0O1IL0","kind":"boom","errorType":"Oops","page":"/Stories/x y","webCommit":"main"}`),
		api("ReportCrash", http.MethodPost, "/crash-reports", `{"errorId":5}`),
	)
	// Sign-in (phase 12). The right name and passphrase are the made-up
	// account's (leakName, leakPassphrase); without a database they only
	// reach a 500.
	add(
		api("SignIn", http.MethodPost, "/session", `{"name":"`+leakName+`","passphrase":"`+leakPassphrase+`"}`),
		api("SignIn", http.MethodPost, "/session", `{"name":"`+leakName+`","passphrase":"a wrong passphrase"}`),
		api("SignIn", http.MethodPost, "/session", `{"name":"nobody","passphrase":"a wrong passphrase"}`),
		api("SignIn", http.MethodPost, "/session", `{"name":"","passphrase":""}`),
		api("SignIn", http.MethodPost, "/session", `{"name":5}`),
	)
	add(
		api("GetSession", http.MethodGet, "/session", ""),
		api("SignOut", http.MethodDelete, "/session", ""),
		api("SignOutEverywhere", http.MethodDelete, "/sessions", ""),
	)
	add(api("GetWhatsNew", http.MethodGet, "/whats-new", ""))
	add(api("GetHomeView", http.MethodGet, "/views/home", ""))
	add(api("GetSideContentView", http.MethodGet, "/views/side-content", ""))
	add(api("GetRankingsView", http.MethodGet, "/views/rankings", ""))
	for _, id := range x.stories {
		add(api("GetStoryView", http.MethodGet, "/views/stories/"+id, ""))
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(missing(api("GetStoryView", http.MethodGet, "/views/stories/"+id, "")))
	}
	add(
		api("PreviewScore", http.MethodPost, "/previews/score", `{"values":{"character":"2.5","world":"1.1","reach":"2.6","craft":"0.3"}}`),
		api("PreviewScore", http.MethodPost, "/previews/score", `{"values":{"character":"2.","world":""}}`),
		api("PreviewScore", http.MethodPost, "/previews/score", `{"rubric":"v2","values":{"psychology":"4.5","lore":"9","delivery":"x"}}`),
		api("PreviewScore", http.MethodPost, "/previews/score", `{"rubric":"v9","values":{}}`),
		api("PreviewScore", http.MethodPost, "/previews/score", `{"values":{"character":2.5}}`),
	)
	for _, id := range x.works {
		add(api("PreviewPages", http.MethodPost, "/previews/pages", `{"work":"`+id+`","pagesFrom":1,"pagesTo":40}`))
	}
	if len(x.works) > 0 {
		add(api("PreviewPages", http.MethodPost, "/previews/pages", `{"work":"`+x.works[0]+`","pagesFrom":30,"pagesTo":9999}`))
		add(api("PreviewPages", http.MethodPost, "/previews/pages", `{"work":"`+x.works[0]+`","pagesFrom":"x"}`))
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(missing(api("PreviewPages", http.MethodPost, "/previews/pages", `{"work":"`+id+`","pagesFrom":1,"pagesTo":2}`)))
	}
	add(api("GetSettings", http.MethodGet, "/settings", ""))
	v := strconv.Itoa(x.settingsVersion)
	add(
		api("ChangeSettings", http.MethodPatch, "/settings", `{"baseVersion":`+v+`,"planningPace":"20"}`),
		api("ChangeSettings", http.MethodPatch, "/settings", `{"baseVersion":`+v+`,"planningPace":null,"listDensity":"compact"}`),
		api("ChangeSettings", http.MethodPatch, "/settings", `{"baseVersion":-1,"planningPace":"20"}`),
		api("ChangeSettings", http.MethodPatch, "/settings", `{"baseVersion":-1,"showAllCovers":true}`),
		api("ChangeSettings", http.MethodPatch, "/settings", `{"baseVersion":`+v+`,"englishVolumes":31}`),
		api("ChangeSettings", http.MethodPatch, "/settings", `{"baseVersion":`+v+`,"englishVolumes":1}`),
		api("ChangeSettings", http.MethodPatch, "/settings", `{"baseVersion":`+v+`,"englishVolumes":47}`),
		api("ChangeSettings", http.MethodPatch, "/settings", `{"planningPace":"20.25","listDensity":"roomy"}`),
	)
	sv := strconv.Itoa(x.storyVersion)
	if x.story != "" {
		add(
			api("ChangeSideStory", http.MethodPatch, "/side-stories/"+x.story, `{"baseVersion":`+sv+`,"focusNote":"A new made-up note"}`),
			api("ChangeSideStory", http.MethodPatch, "/side-stories/"+x.story, `{"baseVersion":-1,"ratingNote":""}`),
			api("ChangeSideStory", http.MethodPatch, "/side-stories/"+x.story, `{"focusNote":5}`),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(missing(api("ChangeSideStory", http.MethodPatch, "/side-stories/"+id, `{"baseVersion":1,"focusNote":"x"}`)))
	}

	// Log reading (phase 25): the opening view, the preview, the save, the
	// edit page's session and the status change.
	add(
		api("GetLogView", http.MethodGet, "/views/log", ""),
		api("GetLogView", http.MethodGet, "/views/log?volume=1", ""),
		api("GetLogView", http.MethodGet, "/views/log?volume=999", ""),
		api("GetLogView", http.MethodGet, "/views/log?volume=x", ""),
	)
	for _, id := range x.stories {
		add(api("GetLogView", http.MethodGet, "/views/log?story="+id, ""))
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(missing(api("GetLogView", http.MethodGet, "/views/log?story="+url.QueryEscape(id), "")))
	}
	for _, id := range x.works {
		add(api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"`+id+`","from":"1","to":"20","dateMode":"today"}`))
	}
	if len(x.works) > 0 {
		w := x.works[0]
		add(
			api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"`+w+`","from":"3","to":"","dateMode":"yesterday","tried":true}`),
			api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"`+w+`","from":"x","to":"99999","dateMode":"other","otherDate":"2099-01-01"}`),
			api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"`+w+`","from":"1","to":"2","reread":true,"estimated":true,"offline":true}`),
			api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"`+w+`","from":5}`),
		)
		add(missing(api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"`+w+`","from":"1","to":"2","editing":"`+notThere[0]+`"}`)))
	}
	add(
		api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"other","from":"1","to":"9","otherTitle":"A made-up book","otherPages":"120"}`),
		api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"other","from":"","to":"","otherTitle":"","otherPages":"x"}`),
	)
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(missing(api("PreviewLog", http.MethodPost, "/previews/log", `{"work":"`+id+`","from":"1","to":"2"}`)))
	}
	if len(x.works) > 0 {
		w := x.works[0]
		add(
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57","work":"`+w+`","from":"1","to":"2","dateMode":"today","notes":"A made-up note","rating":{"values":{"character":"2","world":"1","reach":"2","craft":"0"},"ratedOn":null,"datePicked":false},"noteRated":"A made-up note about it","noteUnscored":"A made-up note without it"}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c58","work":"`+w+`","from":"9","to":"3","dateMode":"yesterday"}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c59","work":"`+w+`","from":"1","to":"2","dateMode":"other","otherDate":"2099-01-01"}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"not-an-op","work":"`+w+`","from":"1","to":"2"}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"work":"`+w+`","from":"1","to":"2"}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c5a","work":"other","from":"1","to":"5","dateMode":"today","otherTitle":"A made-up book","otherPages":"50"}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c5b","work":"`+w+`","notes":5}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c5d","work":"`+w+`","from":"1","to":"2","dateMode":"other","otherDate":"2026-12-10","loggedAt":"2026-12-10T21:50:03.512Z"}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c5e","work":"`+w+`","from":"1","to":"2","loggedAt":"2099-01-01T00:00:00Z"}`),
			api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c5f","work":"`+w+`","from":"1","to":"2","loggedAt":"last night"}`),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(missing(api("LogSession", http.MethodPost, "/reading-sessions", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c5c","work":"`+id+`","from":"1","to":"2"}`)))
	}
	if x.session != "" {
		ssv := strconv.Itoa(x.sessionVersion)
		add(
			api("GetReadingSession", http.MethodGet, "/reading-sessions/"+x.session, ""),
			api("ChangeReadingSession", http.MethodPatch, "/reading-sessions/"+x.session, `{"baseVersion":`+ssv+`,"work":"`+x.sessionWork+`","from":"1","to":"3","dateMode":"yesterday","notes":"Changed"}`),
			api("ChangeReadingSession", http.MethodPatch, "/reading-sessions/"+x.session, `{"baseVersion":-1,"work":"`+x.sessionWork+`","from":"1","to":"3"}`),
			api("ChangeReadingSession", http.MethodPatch, "/reading-sessions/"+x.session, `{"baseVersion":1,"work":"`+x.sessionWork+`","from":"9","to":"2"}`),
			api("ChangeReadingSession", http.MethodPatch, "/reading-sessions/"+x.session, `{"work":"`+x.sessionWork+`"}`),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(
			missing(api("GetReadingSession", http.MethodGet, "/reading-sessions/"+id, "")),
			missing(api("ChangeReadingSession", http.MethodPatch, "/reading-sessions/"+id, `{"baseVersion":1,"work":"other","from":"1","to":"2"}`)),
		)
	}

	// The Daily Log (phase 28): the view, the diary's pages, and delete and
	// restore (the target session goes to the Trash and comes back).
	add(api("GetDailyLogView", http.MethodGet, "/views/daily-log", ""))
	add(
		api("GetDailyLogDiary", http.MethodGet, "/views/daily-log/diary?month=2026-12", ""),
		api("GetDailyLogDiary", http.MethodGet, "/views/daily-log/diary?month=2026-12&before=2026-12-10", ""),
		api("GetDailyLogDiary", http.MethodGet, "/views/daily-log/diary?month=2026-12&through=2026-12-03", ""),
		api("GetDailyLogDiary", http.MethodGet, "/views/daily-log/diary?month=2026-11&through=2026-11-30&before=2026-11-20", ""),
		api("GetDailyLogDiary", http.MethodGet, "/views/daily-log/diary", ""),
	)
	for _, bad := range append(slices.Clone(x.hidden), notThere...) {
		add(missing(api("GetDailyLogDiary", http.MethodGet, "/views/daily-log/diary?month="+url.QueryEscape(bad), "")))
	}
	for _, query := range []string{"month=2026-13", "month=2026-12&before=nope", "month=2026-12&through=%27%3B--", "month=0000-00", "month=2026-12&before=2026-02-30"} {
		add(missing(api("GetDailyLogDiary", http.MethodGet, "/views/daily-log/diary?"+query, "")))
	}
	if x.target != "" {
		tv, tv1 := strconv.Itoa(x.targetVersion), strconv.Itoa(x.targetVersion+1)
		path := "/reading-sessions/" + x.target
		op := func(n string) string { return "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c" + n }
		add(
			api("DeleteReadingSession", http.MethodDelete, path+"?baseVersion=999&opId="+op("60"), ""),
			api("DeleteReadingSession", http.MethodDelete, path+"?baseVersion=0&opId="+op("61"), ""),
			api("DeleteReadingSession", http.MethodDelete, path+"?baseVersion="+tv+"&opId=not-an-op", ""),
			api("DeleteReadingSession", http.MethodDelete, path+"?baseVersion="+tv+"&opId="+op("62"), ""),
			api("DeleteReadingSession", http.MethodDelete, path+"?baseVersion="+tv+"&opId="+op("62"), ""),  // the same again: the first answer
			api("DeleteReadingSession", http.MethodDelete, path+"?baseVersion=999&opId="+op("62"), ""),     // the same ID, another request: refused
			api("DeleteReadingSession", http.MethodDelete, path+"?baseVersion="+tv1+"&opId="+op("63"), ""), // already in the Trash
			api("DeleteReadingSession", http.MethodDelete, path, ""),
			api("RestoreReadingSession", http.MethodPost, path+"/restore", `{"baseVersion":999,"opId":"`+op("64")+`"}`),
			api("RestoreReadingSession", http.MethodPost, path+"/restore", `{"baseVersion":0,"opId":"x"}`),
			api("RestoreReadingSession", http.MethodPost, path+"/restore", `{"opId":"`+op("65")+`"}`),
			api("RestoreReadingSession", http.MethodPost, path+"/restore", `{"baseVersion":`+tv1+`,"opId":"`+op("66")+`"}`),
			api("RestoreReadingSession", http.MethodPost, path+"/restore", `{"baseVersion":`+tv1+`,"opId":"`+op("66")+`"}`), // the same again
			api("RestoreReadingSession", http.MethodPost, path+"/restore", `{"baseVersion":`+tv1+`,"opId":"`+op("67")+`"}`), // no longer in the Trash
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(
			missing(api("DeleteReadingSession", http.MethodDelete, "/reading-sessions/"+id+"?baseVersion=1&opId="+"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c68", "")),
			missing(api("RestoreReadingSession", http.MethodPost, "/reading-sessions/"+id+"/restore", `{"baseVersion":1,"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c69"}`)),
		)
	}
	if x.story != "" {
		add(
			api("ChangeSideStoryStatus", http.MethodPatch, "/side-stories/"+x.story+"/status", `{"baseVersion":`+sv+`,"status":"completed"}`),
			api("ChangeSideStoryStatus", http.MethodPatch, "/side-stories/"+x.story+"/status", `{"baseVersion":-1,"status":"reading"}`),
			api("ChangeSideStoryStatus", http.MethodPatch, "/side-stories/"+x.story+"/status", `{"baseVersion":1,"status":"finished"}`),
			api("ChangeSideStoryStatus", http.MethodPatch, "/side-stories/"+x.story+"/status", `{"status":"reading"}`),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(missing(api("ChangeSideStoryStatus", http.MethodPatch, "/side-stories/"+id+"/status", `{"baseVersion":1,"status":"reading"}`)))
	}

	// The Story page (phase 34): confirm, delete and its Undo. Every made-up
	// story has a place in the queue, so the delete is always refused and
	// nothing is restored.
	op := func(n string) string { return "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c" + n }
	if x.story != "" {
		path := "/side-stories/" + x.story
		add(
			api("ConfirmSideStory", http.MethodPost, path+"/confirm", `{"baseVersion":`+sv+`}`),
			api("ConfirmSideStory", http.MethodPost, path+"/confirm", `{"baseVersion":-1}`),
			api("ConfirmSideStory", http.MethodPost, path+"/confirm", `{}`),
			api("DeleteSideStory", http.MethodDelete, path+"?baseVersion="+sv+"&opId="+op("70"), ""),
			api("DeleteSideStory", http.MethodDelete, path+"?baseVersion=999&opId="+op("71"), ""),
			api("DeleteSideStory", http.MethodDelete, path+"?baseVersion=0&opId="+op("72"), ""),
			api("DeleteSideStory", http.MethodDelete, path+"?baseVersion="+sv+"&opId=not-an-op", ""),
			api("DeleteSideStory", http.MethodDelete, path, ""),
			missing(api("RestoreSideStory", http.MethodPost, path+"/restore", `{"baseVersion":1,"opId":"`+op("73")+`"}`)),
			api("RestoreSideStory", http.MethodPost, path+"/restore", `{"baseVersion":0,"opId":"x"}`),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(
			missing(api("ConfirmSideStory", http.MethodPost, "/side-stories/"+id+"/confirm", `{"baseVersion":1}`)),
			missing(api("DeleteSideStory", http.MethodDelete, "/side-stories/"+id+"?baseVersion=1&opId="+op("74"), "")),
			missing(api("RestoreSideStory", http.MethodPost, "/side-stories/"+id+"/restore", `{"baseVersion":1,"opId":"`+op("75")+`"}`)),
		)
	}

	// Add entry and Edit story (phase 36): the form's views, its check, adding
	// and saving. A save from a made-up "as opened" answers "changed
	// elsewhere" with the story as it is, which must show nothing hidden.
	formValues := func(name, pages string) string {
		return `{"name":"` + name + `","arc":"1","status":"upcoming","placement":"1","pages":"` + pages + `","source":null,"period":null,"book":null,"camp":{"name":"A made-up camp"},"focusNote":"A made-up person | A made-up place","people":[{"name":"A made-up person","role":"main"}],"places":[{"name":"A made-up place"}],"notes":"A made-up note","rating":{"values":{"character":"2","world":"1","reach":"2","craft":"0"},"ratedOn":null,"datePicked":false},"noteRated":"A made-up note about it","noteUnscored":"A made-up note without it"}`
	}
	emptyForm := `{"name":"","arc":null,"status":"upcoming","placement":null,"pages":"","source":null,"period":null,"book":null,"camp":null,"focusNote":"","people":[],"places":[],"notes":""}`
	add(
		api("GetNewStoryForm", http.MethodGet, "/views/story-form", ""),
		api("PreviewStory", http.MethodPost, "/previews/story", `{"values":`+formValues("A made-up new story", "12")+`}`),
		api("PreviewStory", http.MethodPost, "/previews/story", `{"values":`+emptyForm+`}`),
		api("PreviewStory", http.MethodPost, "/previews/story", `{"values":`+formValues("A made-up story", "ten")+`}`),
		api("PreviewStory", http.MethodPost, "/previews/story", `{"values":`+formValues("a\u0000b", "1")+`}`),
		api("PreviewStory", http.MethodPost, "/previews/story", `{"values":{"name":5}}`),
		api("AddSideStory", http.MethodPost, "/side-stories", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c80","values":`+formValues("A made-up new story", "12")+`}`),
		api("AddSideStory", http.MethodPost, "/side-stories", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c81","values":`+emptyForm+`}`),
		api("AddSideStory", http.MethodPost, "/side-stories", `{"opId":"not-an-op","values":`+emptyForm+`}`),
	)
	// The library (phase 39.2): words of a shown title, of a hidden one ("flood"
	// is only in a hidden title, "lamps" in both), of a story he has, nothing.
	for _, typed := range []string{"lamp", "Lamps", "flood", "lamps after the flood", "winter ledger", "snow upon", "no arc", "zzz", "l", "", "'’ -"} {
		add(api("SuggestFromLibrary", http.MethodPost, "/previews/library", `{"name":"`+typed+`"}`))
	}
	add(
		api("SuggestFromLibrary", http.MethodPost, "/previews/library", `{"name":"a\u0000b"}`),
		api("SuggestFromLibrary", http.MethodPost, "/previews/library", `{"name":5}`),
		api("SuggestFromLibrary", http.MethodPost, "/previews/library", `{"name":"`+strings.Repeat("a", 300)+`"}`),
		api("AddSideStory", http.MethodPost, "/side-stories", `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c85","values":`+
			strings.TrimSuffix(formValues("A made-up story from the library", "24"), "}")+`,"library":"`+nothing+`"}}`),
	)
	for _, id := range x.stories {
		add(
			api("GetStoryForm", http.MethodGet, "/views/story-form/"+id, ""),
			api("PreviewStory", http.MethodPost, "/previews/story", `{"id":"`+id+`","values":`+formValues("A made-up story", "1")+`}`),
		)
	}
	saveForm := func(op, confirm string) string {
		return `{"opId":"0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c` + op + `","start":` + emptyForm + `,"values":` + formValues("A made-up story", "40") + `,"confirm":` + confirm + `}`
	}
	if x.story != "" {
		path := "/side-stories/" + x.story + "/form"
		add(
			api("SaveSideStory", http.MethodPut, path, saveForm("82", "false")),
			api("SaveSideStory", http.MethodPut, path, saveForm("83", "true")),
			api("SaveSideStory", http.MethodPut, path, `{"opId":"x","start":`+emptyForm+`,"values":`+emptyForm+`}`),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(
			missing(api("GetStoryForm", http.MethodGet, "/views/story-form/"+id, "")),
			missing(api("PreviewStory", http.MethodPost, "/previews/story", `{"id":"`+id+`","values":`+emptyForm+`}`)),
			missing(api("SaveSideStory", http.MethodPut, "/side-stories/"+id+"/form", saveForm("84", "false"))),
		)
	}

	// The volumes (phase 45): the shelf, every page (a volume past the position
	// says only its number, pages and queue place), and the saves. A move is
	// undone and an added volume taken out again, so the journey stays the same.
	add(api("GetJourneyView", http.MethodGet, "/views/journey", ""))
	add(api("GetStatsView", http.MethodGet, "/views/stats", ""))
	add(api("GetVolumesView", http.MethodGet, "/views/volumes", ""))
	for n := 1; n <= 30; n++ {
		add(api("GetVolumeView", http.MethodGet, "/views/volumes/"+strconv.Itoa(n), ""))
	}
	for _, n := range []string{"0", "31", "46", "999", "-1", "x", "%27%3B--"} {
		add(
			missing(api("GetVolumeView", http.MethodGet, "/views/volumes/"+n, "")),
			missing(api("ChangeVolume", http.MethodPatch, "/volumes/"+n, `{"opId":"`+op("90")+`","start":{},"values":{}}`)),
			missing(api("SetVolumeQueued", http.MethodPut, "/volumes/"+n+"/queue", `{"opId":"`+op("90")+`","queued":true}`)),
		)
	}
	// The chapter editor (phase 47): a volume with a first session has one, a
	// later one doesn't, not even a sign that it could.
	oneChapter := `[{"kind":"chapter","number":"1","start":"1"}]`
	saveChapters := func(id, version, parts, more string) string {
		return `{"opId":"` + op(id) + `","version":"` + version + `","parts":` + parts + more + `}`
	}
	for n := 1; n <= 30; n++ {
		c := api("GetVolumeChapters", http.MethodGet, "/views/volumes/"+strconv.Itoa(n)+"/chapters", "")
		if n > fakedata.Position {
			c = missing(c)
		}
		add(c)
	}
	for _, n := range []string{"0", "7", "8", "46", "999", "x", "%27%3B--"} {
		add(
			missing(api("GetVolumeChapters", http.MethodGet, "/views/volumes/"+n+"/chapters", "")),
			missing(api("PreviewVolumeChapters", http.MethodPost, "/previews/volumes/"+n+"/chapters", `{"parts":`+oneChapter+`}`)),
			missing(api("SaveVolumeChapters", http.MethodPut, "/volumes/"+n+"/chapters", saveChapters("b0", "x", oneChapter, ""))),
		)
	}
	add(
		api("PreviewVolumeChapters", http.MethodPost, "/previews/volumes/6/chapters", `{"parts":`+oneChapter+`}`),
		api("PreviewVolumeChapters", http.MethodPost, "/previews/volumes/6/chapters", `{"parts":`+oneChapter+`,"line":"1 2"}`),
		api("PreviewVolumeChapters", http.MethodPost, "/previews/volumes/6/chapters", `{"parts":[{"kind":"verse","start":"1"}]}`),
		api("PreviewVolumeChapters", http.MethodPost, "/previews/volumes/6/chapters", `{"parts":[{"kind":"chapter","start":"12x"}]}`),
		api("SaveVolumeChapters", http.MethodPut, "/volumes/5/chapters", saveChapters("b1", "x", oneChapter, "")),
		api("SaveVolumeChapters", http.MethodPut, "/volumes/6/chapters", saveChapters("b2", "x", `[{"kind":"chapter","number":"1","start":"9"}]`, "")),
		api("SaveVolumeChapters", http.MethodPut, "/volumes/6/chapters", `{"opId":"`+op("b3")+`","version":"x"}`),
	)
	for _, id := range x.stories {
		add(api("GetStoryChapters", http.MethodGet, "/views/stories/"+id+"/chapters", ""))
		add(api("PreviewStoryChapters", http.MethodPost, "/previews/stories/"+id+"/chapters", `{"parts":`+oneChapter+`,"line":"x"}`))
		add(api("SaveStoryChapters", http.MethodPut, "/side-stories/"+id+"/chapters", saveChapters("b4", "x", `[{"kind":"other","start":"7","label":"A made-up part"}]`, `,"track":true`)))
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(
			missing(api("GetStoryChapters", http.MethodGet, "/views/stories/"+id+"/chapters", "")),
			missing(api("PreviewStoryChapters", http.MethodPost, "/previews/stories/"+id+"/chapters", `{"parts":[]}`)),
			missing(api("SaveStoryChapters", http.MethodPut, "/side-stories/"+id+"/chapters", saveChapters("b5", "x", `[]`, `,"track":true`))),
		)
	}
	add(
		api("ChangeVolume", http.MethodPatch, "/volumes/9", `{"opId":"`+op("91")+`","start":{"pages":"318"},"values":{"pages":"320"}}`),
		api("ChangeVolume", http.MethodPatch, "/volumes/9", `{"opId":"`+op("92")+`","start":{"pages":"320","notes":""},"values":{"pages":"318","notes":"x"}}`),
		api("ChangeVolume", http.MethodPatch, "/volumes/9", `{"opId":"`+op("93")+`","start":{"pages":"320"},"values":{"pages":"318"}}`),
		api("ChangeVolume", http.MethodPatch, "/volumes/6", `{"opId":"`+op("94")+`","start":{"pages":"312"},"values":{"pages":"400"}}`),
		api("ChangeVolume", http.MethodPatch, "/volumes/6", `{"opId":"`+op("95")+`","start":{"pages":"1"},"values":{"pages":"2"}}`),
		api("ChangeVolume", http.MethodPatch, "/volumes/6", `{"opId":"x","start":{},"values":{}}`),
		api("ChangeVolume", http.MethodPatch, "/volumes/6", `{"opId":"`+op("96")+`","start":{}}`),
		api("ChangeVolume", http.MethodPatch, "/volumes/20", `{"opId":"`+op("97")+`","start":{"pages":""},"values":{"pages":"many"}}`),
		api("SetVolumeQueued", http.MethodPut, "/volumes/30/queue", `{"opId":"`+op("98")+`","queued":true}`),
		api("SetVolumeQueued", http.MethodPut, "/volumes/30/queue", `{"opId":"`+op("98")+`","queued":true}`),
		api("SetVolumeQueued", http.MethodPut, "/volumes/30/queue", `{"opId":"`+op("98")+`","queued":false}`),
		api("SetVolumeQueued", http.MethodPut, "/volumes/30/queue", `{"opId":"`+op("99")+`","queued":false}`),
		api("SetVolumeQueued", http.MethodPut, "/volumes/1/queue", `{"opId":"`+op("9a")+`","queued":true}`),
		api("SetVolumeQueued", http.MethodPut, "/volumes/1/queue", `{"opId":"`+op("9b")+`"}`),
	)
	for i, id := range append(slices.Clone(x.stories), x.hidden...) {
		place := `,"story":"` + id + `","from":`
		known := i < len(x.stories)
		c := api("PlaceStory", http.MethodPost, "/volumes/6/stories", `{"opId":"`+op("9c")+`"`+place+`999,"to":6}`)
		c.notFound = !known
		add(c)
	}
	if x.story != "" {
		put := func(tail string) string { return `{"opId":"` + op("9d") + `","story":"` + x.story + `"` + tail + `}` }
		undo := func(now, back string) string {
			return `{"opId":"` + op("9e") + `","undo":{"story":"` + x.story + `","now":` + now + `,"back":` + back + `}}`
		}
		from := `{"volume":1,"none":false,"queueKey":null}`
		add(
			api("PlaceStory", http.MethodPost, "/volumes/6/stories", put(`,"from":0,"to":6`)),
			api("PlaceStory", http.MethodPost, "/volumes/6/stories", put(`,"from":null,"to":30`)),
			api("PlaceStory", http.MethodPost, "/volumes/6/stories", put(`,"from":null`)),
			missing(api("PlaceStory", http.MethodPost, "/volumes/99/stories", put(`,"from":null,"to":1`))),
			api("PutStoryBack", http.MethodPost, "/volumes/6/stories/undo", undo(from, from)),
			api("PutStoryBack", http.MethodPost, "/volumes/6/stories/undo", undo(from, `{"volume":999,"none":true,"queueKey":"x"}`)),
			api("PutStoryBack", http.MethodPost, "/volumes/6/stories/undo", undo(from, `{}`)),
			missing(api("PutStoryBack", http.MethodPost, "/volumes/99/stories/undo", undo(from, from))),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(
			missing(api("PlaceStory", http.MethodPost, "/volumes/6/stories", `{"opId":"`+op("9f")+`","story":"`+id+`","from":null,"to":6}`)),
			missing(api("PutStoryBack", http.MethodPost, "/volumes/6/stories/undo",
				`{"opId":"`+op("9f")+`","undo":{"story":"`+id+`","now":{"volume":null,"none":false,"queueKey":null},"back":{"volume":null,"none":false,"queueKey":null}}}`)),
		)
	}

	// The Reading Queue (phase 43): the page, every item's places, each save,
	// and each one's refusals. Each call is rolled back after its answer.
	add(
		api("GetQueueView", http.MethodGet, "/views/queue", ""),
		api("GetQueueView", http.MethodGet, "/views/queue?seen=00000000:12,11111111:0", ""),
		api("GetQueueView", http.MethodGet, "/views/queue?seen=not%20an%20order", ""),
		api("PreviewQueuePace", http.MethodPost, "/previews/queue-pace", `{"pace":"20"}`),
		api("PreviewQueuePace", http.MethodPost, "/previews/queue-pace", `{"pace":""}`),
		api("PreviewQueuePace", http.MethodPost, "/previews/queue-pace", `{"pace":"fast"}`),
		api("PreviewQueuePace", http.MethodPost, "/previews/queue-pace", `{}`),
		api("SearchForQueue", http.MethodPost, "/previews/queue-search", `{"text":""}`),
		api("SearchForQueue", http.MethodPost, "/previews/queue-search", `{"text":"a"}`),
		api("SearchForQueue", http.MethodPost, "/previews/queue-search", `{"text":"Volume 12"}`),
		api("SearchForQueue", http.MethodPost, "/previews/queue-search", `{"text":"46"}`),
		api("SearchForQueue", http.MethodPost, "/previews/queue-search", `{"text":7}`),
		api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("a0")+`","after":null,"volume":12}`),
		api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("a1")+`","after":null,"volume":46}`),
		api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("a2")+`","after":null,"volume":1}`),
		api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("a3")+`","after":null,"typed":{"name":"A made-up book","pages":"120"}}`),
		api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("a4")+`","after":null,"typed":{"name":"","pages":"many"}}`),
		api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("a5")+`"}`),
		api("SetQueuePace", http.MethodPut, "/queue/pace", `{"opId":"`+op("a6")+`","pace":"20"}`),
		api("SetQueuePace", http.MethodPut, "/queue/pace", `{"opId":"`+op("a7")+`","pace":"fast"}`),
		missing(api("UndoInQueue", http.MethodPost, "/queue/undo", `{"opId":"`+op("a8")+`","first":"`+op("a9")+`"}`)),
		api("UndoInQueue", http.MethodPost, "/queue/undo", `{"opId":"x","first":"y"}`),
	)
	for _, id := range x.stories {
		add(api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("aa")+`","after":null,"story":"`+id+`"}`))
	}
	for _, id := range x.queue {
		add(
			api("GetQueuePlaces", http.MethodGet, "/views/queue/"+id+"/places", ""),
			api("MoveInQueue", http.MethodPut, "/queue/items/"+id+"/place", `{"opId":"`+op("ab")+`","after":"`+x.queue[0]+`"}`),
			api("MoveInQueue", http.MethodPut, "/queue/items/"+id+"/place", `{"opId":"`+op("ac")+`","after":"`+x.queue[0]+`","version":"an older one"}`),
			api("RemoveFromQueue", http.MethodDelete, "/queue/items/"+id+"?opId="+op("ad"), ""),
			api("RemoveFromQueue", http.MethodDelete, "/queue/items/"+id, ""),
			api("SetQueuePages", http.MethodPut, "/queue/items/"+id+"/pages", `{"opId":"`+op("ae")+`","start":"1","pages":"2"}`),
			api("SetQueuePages", http.MethodPut, "/queue/items/"+id+"/pages", `{"opId":"`+op("af")+`","start":"","pages":"many"}`),
			api("SetQueueLabel", http.MethodPut, "/queue/items/"+id+"/label", `{"opId":"`+op("b0")+`","start":"","label":"A made-up label"}`),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		add(
			missing(api("GetQueuePlaces", http.MethodGet, "/views/queue/"+id+"/places", "")),
			missing(api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("b1")+`","after":null,"story":"`+id+`"}`)),
			missing(api("AddToQueue", http.MethodPost, "/queue/items", `{"opId":"`+op("b2")+`","after":null,"library":"`+id+`"}`)),
			missing(api("MoveInQueue", http.MethodPut, "/queue/items/"+id+"/place", `{"opId":"`+op("b3")+`","after":"`+nothing+`"}`)),
			missing(api("RemoveFromQueue", http.MethodDelete, "/queue/items/"+id+"?opId="+op("b4"), "")),
			missing(api("SetQueuePages", http.MethodPut, "/queue/items/"+id+"/pages", `{"opId":"`+op("b5")+`","start":"","pages":"2"}`)),
			missing(api("SetQueueLabel", http.MethodPut, "/queue/items/"+id+"/label", `{"opId":"`+op("b6")+`","start":"","label":"x"}`)),
		)
	}

	// The Characters page (phase 54): the view, the picture of a merge and the
	// saves, with what each refuses.
	add(
		api("GetCharactersView", http.MethodGet, "/views/characters", ""),
		api("GetLocationsView", http.MethodGet, "/views/locations", ""),
		api("GetCampsView", http.MethodGet, "/views/camps", ""),
		api("GetGuideView", http.MethodGet, "/views/guide", ""),
		api("GetSettingsView", http.MethodGet, "/views/settings", ""),
		api("GetAppLog", http.MethodGet, "/app-log", ""),
		api("GetAppLog", http.MethodGet, "/app-log?q=no%20such%20words&problems=true", ""),
		api("GetAppLog", http.MethodGet, "/app-log?q=%00", ""),
		api("GetAppLog", http.MethodGet, "/app-log?problems=perhaps", ""),
		api("GetRubricView", http.MethodGet, "/views/rubric", ""),
		missing(api("GetRubricVersionView", http.MethodGet, "/views/rubric/v9", "")),
		api("AddName", http.MethodPost, "/names", `{"opId":"`+op("cf")+`","kind":"location","name":"A Made-up Corner","also":"The Corner","first":""}`),
		api("AddName", http.MethodPost, "/names", `{"opId":"`+op("d5")+`","kind":"location","name":"`+fakedata.PlaceHiddenByHand+`","also":"","first":""}`),
		api("AddName", http.MethodPost, "/names", `{"opId":"`+op("c0")+`","kind":"character","name":"A Made-up Newcomer","also":"The Newcomer, Newt","first":"6"}`),
		api("AddName", http.MethodPost, "/names", `{"opId":"`+op("c1")+`","kind":"character","name":"`+x.names[0].name+`","also":"","first":""}`),
		api("AddName", http.MethodPost, "/names", `{"opId":"`+op("c2")+`","kind":"character","name":"`+fakedata.HiddenByHand+`","also":"","first":""}`),
		api("AddName", http.MethodPost, "/names", `{"opId":"`+op("c3")+`","kind":"character","name":" ","also":"","first":"44"}`),
		api("AddName", http.MethodPost, "/names", `{"opId":"`+op("c4")+`","kind":"camp","name":5}`),
		missing(api("PreviewNameMerge", http.MethodPost, "/previews/name-merge", `{"from":"`+nothing+`","into":"`+x.names[0].id+`"}`)),
		api("PreviewNameMerge", http.MethodPost, "/previews/name-merge", `{"from":"`+x.names[0].id+`","into":"`+x.names[0].id+`"}`),
		api("PreviewNameMerge", http.MethodPost, "/previews/name-merge", `{"from":5}`),
	)
	// Places (phase 56) take the same saves; a character and a place never merge.
	for i, n := range x.places {
		other := x.places[(i+1)%len(x.places)]
		path := "/names/" + n.id
		add(
			api("PreviewNameMerge", http.MethodPost, "/previews/name-merge", `{"from":"`+n.id+`","into":"`+other.id+`"}`),
			missing(api("PreviewNameMerge", http.MethodPost, "/previews/name-merge", `{"from":"`+n.id+`","into":"`+x.names[0].id+`"}`)),
			api("RenameName", http.MethodPut, path+"/name", `{"opId":"`+op("d6")+`","stamp":"`+n.stamp+`","name":"`+other.name+`"}`),
			api("SetOtherNames", http.MethodPut, path+"/other-names", `{"opId":"`+op("d7")+`","stamp":"`+n.stamp+`","also":"Another Corner"}`),
			api("HideName", http.MethodPut, path+"/hidden", `{"opId":"`+op("d8")+`","stamp":"`+n.stamp+`","hidden":true}`),
			api("MergeName", http.MethodPost, path+"/merge", `{"opId":"`+op("d9")+`","stamp":"`+n.stamp+`","into":"`+other.id+`","intoStamp":"`+other.stamp+`"}`),
		)
	}
	for i, n := range x.names {
		other := x.names[(i+1)%len(x.names)]
		path := "/names/" + n.id
		add(
			api("PreviewNameMerge", http.MethodPost, "/previews/name-merge", `{"from":"`+n.id+`","into":"`+other.id+`"}`),
			api("RenameName", http.MethodPut, path+"/name", `{"opId":"`+op("c5")+`","stamp":"`+n.stamp+`","name":"A Made-up Name"}`),
			api("RenameName", http.MethodPut, path+"/name", `{"opId":"`+op("c6")+`","stamp":"`+n.stamp+`","name":"`+other.name+`"}`),
			api("RenameName", http.MethodPut, path+"/name", `{"opId":"`+op("c7")+`","stamp":"an older one","name":"A Made-up Name"}`),
			api("RenameName", http.MethodPut, path+"/name", `{"opId":"`+op("c8")+`","stamp":"`+n.stamp+`","name":""}`),
			api("SetOtherNames", http.MethodPut, path+"/other-names", `{"opId":"`+op("c9")+`","stamp":"`+n.stamp+`","also":"Another Made-up One, One More"}`),
			api("SetOtherNames", http.MethodPut, path+"/other-names", `{"opId":"`+op("ca")+`","stamp":"`+n.stamp+`","also":"`+other.name+`"}`),
			api("HideName", http.MethodPut, path+"/hidden", `{"opId":"`+op("cb")+`","stamp":"`+n.stamp+`","hidden":true}`),
			api("HideName", http.MethodPut, path+"/hidden", `{"opId":"x","stamp":"`+n.stamp+`","hidden":false}`),
			api("MergeName", http.MethodPost, path+"/merge", `{"opId":"`+op("cc")+`","stamp":"`+n.stamp+`","into":"`+other.id+`","intoStamp":"`+other.stamp+`"}`),
			api("MergeName", http.MethodPost, path+"/merge", `{"opId":"`+op("cd")+`","stamp":"`+n.stamp+`","into":"`+n.id+`","intoStamp":"`+n.stamp+`"}`),
			missing(api("MergeName", http.MethodPost, path+"/merge", `{"opId":"`+op("ce")+`","stamp":"`+n.stamp+`","into":"`+nothing+`","intoStamp":""}`)),
		)
	}
	for _, id := range append(slices.Clone(x.hidden), notThere...) {
		n := x.names[0]
		add(
			missing(api("PreviewNameMerge", http.MethodPost, "/previews/name-merge", `{"from":"`+id+`","into":"`+n.id+`"}`)),
			missing(api("PreviewNameMerge", http.MethodPost, "/previews/name-merge", `{"from":"`+n.id+`","into":"`+id+`"}`)),
			missing(api("RenameName", http.MethodPut, "/names/"+id+"/name", `{"opId":"`+op("d0")+`","stamp":"","name":"A Made-up Name"}`)),
			missing(api("SetOtherNames", http.MethodPut, "/names/"+id+"/other-names", `{"opId":"`+op("d1")+`","stamp":"","also":""}`)),
			missing(api("HideName", http.MethodPut, "/names/"+id+"/hidden", `{"opId":"`+op("d2")+`","stamp":"","hidden":false}`)),
			missing(api("MergeName", http.MethodPost, "/names/"+id+"/merge", `{"opId":"`+op("d3")+`","stamp":"","into":"`+n.id+`","intoStamp":"`+n.stamp+`"}`)),
			missing(api("MergeName", http.MethodPost, "/names/"+n.id+"/merge", `{"opId":"`+op("d4")+`","stamp":"`+n.stamp+`","into":"`+id+`","intoStamp":""}`)),
		)
	}

	// The Rubric page's saves (phase 61). The made-up journey has a Current and
	// an Archived version; a Draft lives only inside its own call.
	draft := func(n, code, name, formula, parts string) string {
		return `{"opId":"` + op(n) + `","code":"` + code + `","name":"` + name + `","formula":"` + formula + `","parts":[` + parts + `]}`
	}
	partBody := func(n, stamp, name, from, to string) string {
		return `{"opId":"` + op(n) + `","stamp":"` + stamp + `","name":"` + name + `","from":"` + from + `","to":"` + to +
			`","items":[{"name":"A Made-up Item","worth":"0.5"}],"note":"A made-up note","text":""}`
	}
	add(
		api("PreviewRubricDraft", http.MethodPost, "/previews/rubric-draft", `{"parts":[{"name":"Mood","from":"0","to":"5"},{"name":"","from":"x","to":""},null]}`),
		api("PreviewRubricDraft", http.MethodPost, "/previews/rubric-draft", `{"parts":[{"name":"`+strings.Repeat("a", 81)+`","from":"0","to":"5"}]}`),
		api("AddRubricVersion", http.MethodPost, "/rubric/versions", draft("e0", "v8", "A Made-up Draft", "sum", `{"name":"Mood","from":"0","to":"10"}`)),
		api("AddRubricVersion", http.MethodPost, "/rubric/versions", draft("e1", "new", "", "sum", `{"name":"Mood","from":"5","to":"1"}`)),
		api("AddRubricVersion", http.MethodPost, "/rubric/versions", draft("e2", "v8", "A Made-up Draft", "other", "")),
		missing(api("RenameRubricVersion", http.MethodPut, "/rubric/versions/v9/name", `{"opId":"`+op("e3")+`","stamp":"","name":"A Made-up Name"}`)),
		missing(api("ChangeRubricSince", http.MethodPut, "/rubric/versions/v9/since", `{"opId":"`+op("f1")+`","stamp":"","since":"2026-11-28"}`)),
		missing(api("MakeRubricCurrent", http.MethodPut, "/rubric/versions/v9/current", `{"opId":"`+op("e4")+`","stamp":"","now":"v3","undo":false,"undated":false,"draft":false}`)),
		missing(api("DeleteRubricVersion", http.MethodDelete, "/rubric/versions/v9?stamp=&opId="+op("e5"), "")),
		missing(api("ChangeRubricPart", http.MethodPut, "/rubric/versions/v9/parts/mood", partBody("e6", "", "Mood", "0", "5"))),
	)
	for _, v := range x.rubrics {
		path := "/rubric/versions/" + v.id
		add(
			api("GetRubricVersionView", http.MethodGet, "/views/rubric/"+v.id, ""),
			api("RenameRubricVersion", http.MethodPut, path+"/name", `{"opId":"`+op("e7")+`","stamp":"`+v.stamp+`","name":"A Made-up Name"}`),
			api("ChangeRubricSince", http.MethodPut, path+"/since", `{"opId":"`+op("f2")+`","stamp":"`+v.stamp+`","since":"2026-11-27"}`),
			api("ChangeRubricSince", http.MethodPut, path+"/since", `{"opId":"`+op("f3")+`","stamp":"`+v.stamp+`","since":"2999-01-01"}`),
			api("ChangeRubricSince", http.MethodPut, path+"/since", `{"opId":"`+op("f4")+`","stamp":"","since":"soon"}`),
			api("RenameRubricVersion", http.MethodPut, path+"/name", `{"opId":"`+op("e8")+`","stamp":"an older one","name":"A Made-up Name"}`),
			api("MakeRubricCurrent", http.MethodPut, path+"/current", `{"opId":"`+op("e9")+`","stamp":"`+v.stamp+`","now":"v3","undo":false,"undated":false,"draft":false}`),
			api("DeleteRubricVersion", http.MethodDelete, path+"?stamp="+v.stamp+"&opId="+op("ea"), ""),
			missing(api("ChangeRubricPart", http.MethodPut, path+"/parts/nothing", partBody("eb", "", "Mood", "0", "5"))),
		)
	}
	for _, p := range x.parts {
		path := "/rubric/versions/v3/parts/" + p.id
		add(
			api("ChangeRubricPart", http.MethodPut, path, partBody("ec", p.stamp, p.name, "-3", "9")),
			api("ChangeRubricPart", http.MethodPut, path, partBody("ed", "an older one", p.name, "-3", "9")),
			api("ChangeRubricPart", http.MethodPut, path, partBody("ee", p.stamp, "Another Made-up Name", "5", "x")),
		)
	}

	// Go's pages outside the contract: the golden page (public for good) and
	// the dev page, with each story picked and each form sent.
	page := func(method, path, body string) call {
		return call{method: method, path: path, body: body, form: body != ""}
	}
	add(page(http.MethodGet, "/golden", ""), page(http.MethodGet, "/dev/views", ""))
	for _, id := range x.stories {
		add(page(http.MethodGet, "/dev/views?story="+url.QueryEscape(id), ""))
	}
	if len(x.works) > 0 {
		add(
			page(http.MethodPost, "/dev/views", "form=score&value.character=2.5&value.world=1.1&value.reach=2.6&value.craft=0.3"),
			page(http.MethodPost, "/dev/views", "form=pages&work="+url.QueryEscape(x.works[0])+"&pagesFrom=1&pagesTo=30"),
			page(http.MethodPost, "/dev/views", "form=settings&baseVersion=-1&listDensity=compact&planningPace=12"),
		)
	}
	// The error answers.
	add(
		call{method: plainNotFound.method, path: plainNotFound.path, notFound: true},
		call{method: http.MethodGet, path: BaseURL + "/views/stories/", notFound: true},
		call{method: http.MethodGet, path: "/no/such/page", notFound: true},
		call{method: http.MethodDelete, path: BaseURL + "/settings"},
		call{method: http.MethodPut, path: BaseURL + "/views/home", body: "{}"},
	)
	return out
}

// The made-up account the database leak tests sign in as.
const (
	leakName       = "made-up"
	leakPassphrase = "a made-up passphrase for the tests"
)

// openOps are the contract's operations that need no session.
var openOps = map[string]bool{"GetHealth": true, "SignIn": true}

// lockedCall says whether a call must be refused without a session: every
// contract route but the open ones, and the dev page.
func lockedCall(c call) bool {
	return c.locked || (c.op != "" && !openOps[c.op]) || strings.HasPrefix(c.path, "/dev/views")
}

// signedOut copies the locked calls, sent without the session cookie.
func signedOut(calls []call) []call {
	var out []call
	for _, c := range calls {
		if lockedCall(c) {
			c.signedOut = true
			out = append(out, c)
		}
	}
	return out
}

// plainSignedOut is the call every signed-out answer is compared with: the
// smallest locked route, asked for with no cookie.
var plainSignedOut = call{op: "GetSettings", method: http.MethodGet, path: BaseURL + "/settings", signedOut: true}

// signedOutLeaks lists the locked calls that, sent without a session, didn't
// get exactly the plain 401, or wrote a log line (phase 12): a route that
// forgot its lock, or one whose refusal says more than the others'.
func signedOutLeaks(calls []call, answers map[string]answer, plain answer) []string {
	var found []string
	for _, c := range calls {
		a := answers[c.key()]
		switch {
		case a.status != http.StatusUnauthorized || a.canonical() != plain.canonical():
			found = append(found, fmt.Sprintf("%s: signed out it answered %d, not the plain 401", c.key(), a.status))
		case a.log != "" || a.dbLog != "":
			found = append(found, fmt.Sprintf("%s: a refusal for no session wrote a log line", c.key()))
		}
	}
	return found
}

// someIDs stand in for the made-up journey's IDs where there is no database.
var someIDs = ids{
	stories: []string{"6f1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f"}, works: []string{"7a1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f"},
	hidden: []string{"8b1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f"}, story: "6f1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f",
	storyVersion: 1, settingsVersion: 1,
	session: "9c1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f", sessionVersion: 1, sessionWork: "7a1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f",
	target: "9d1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f", targetVersion: 1,
	queue:   []string{"9e1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f", "9f1d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f"},
	names:   []named{{"a01d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f", "x", "Somebody"}, {"a11d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f", "x", "Somebody Else"}},
	places:  []named{{"b01d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f", "x", "Somewhere"}, {"b11d2c3b-4a59-4e8f-9d7c-1b2a3c4d5e6f", "x", "Somewhere Else"}},
	rubrics: []named{{"v3", "x", "A Rubric"}, {"v2", "x", "An Older Rubric"}}, parts: []named{{"mood", "x", "Mood"}},
}

// plantLeaks is true when the planted leaks join the real checks (the
// "Run workflow" button's plant_leak), so CI fails on purpose.
var plantLeaks = os.Getenv("PLANT_LEAK") == "1"

// TestEveryRouteIsInTheLeakTests: a route added to the contract without a
// call here fails, so the leak tests can never miss one.
func TestEveryRouteIsInTheLeakTests(t *testing.T) {
	covered := map[string]bool{}
	for _, c := range everyCall(someIDs) {
		if c.op != "" {
			covered[c.op] = true
		}
	}
	routes := reflect.TypeFor[api.StrictServerInterface]()
	for i := range routes.NumMethod() {
		op := routes.Method(i).Name
		if !covered[op] {
			t.Errorf("the contract's route %s has no call in everyCall: add one (and its bad input)", op)
		}
		delete(covered, op)
	}
	for op := range covered {
		t.Errorf("everyCall names %s, which isn't a route in the contract", op)
	}
}

// TestNothingLeaksWithoutADatabase sends every call with no database: the
// error answers (500s with their IDs, 404s, 405s, problems) carry no hidden
// value, and every "not found" is the plain one.
func TestNothingLeaksWithoutADatabase(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	calls := everyCall(someIDs)
	if plantLeaks {
		calls = append(calls, plantedWithoutDatabase()...)
	}
	answers := map[string]answer{}
	for _, c := range calls {
		answers[c.key()] = send(c)
	}
	for _, f := range canaryLeaks(calls, answers) {
		t.Error(f)
	}
	plain := send(plainNotFound)
	if plain.status != http.StatusNotFound || plain.log != "" {
		t.Fatalf("the plain not found: %d, log %q", plain.status, plain.log)
	}
	// Without a database the routes that look an item up answer 500, so only
	// the addresses that match no route are checked here.
	var routeless []call
	for _, c := range calls {
		if c.notFound && c.op == "" {
			routeless = append(routeless, c)
		}
	}
	for _, f := range notFoundLeaks(routeless, answers, plain) {
		t.Error(f)
	}
	t.Logf("%d calls, every answer checked", len(calls))
}

// TestEveryLockedRouteRefusesWithoutASession (phase 12): every route but
// health and signing in, and the dev page, sent without the cookie, answers
// exactly the plain 401, whatever the request holds: a hidden story's ID, a
// bad body, a missing one. Nothing is looked up first, so a hidden item
// can't be told from a missing one from outside either.
func TestEveryLockedRouteRefusesWithoutASession(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	calls := signedOut(everyCall(someIDs))
	if plantLeaks {
		calls = append(calls, signedOut(plantedUnlocked())...)
	}
	answers := map[string]answer{}
	for _, c := range calls {
		answers[c.key()] = send(c)
	}
	plain := send(plainSignedOut)
	if plain.status != http.StatusUnauthorized || plain.log != "" {
		t.Fatalf("the plain 401: %d, log %q", plain.status, plain.log)
	}
	for _, f := range signedOutLeaks(calls, answers, plain) {
		t.Error(f)
	}
	t.Logf("%d locked calls refused alike", len(calls))
}

// TestNoAnswerCanBeCached (D8): every answer from Go, the error answers
// included, is "private, no-store", and none carries an ETag or a
// Last-Modified to compare.
func TestNoAnswerCanBeCached(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	captureLog(t)
	for _, c := range everyCall(someIDs) {
		a := send(c)
		if got := a.header.Get("Cache-Control"); got != "private, no-store" {
			t.Errorf("%s: Cache-Control %q", c.key(), got)
		}
		for _, h := range []string{"ETag", "Last-Modified", "Expires"} {
			if a.header.Get(h) != "" {
				t.Errorf("%s: sends %s", c.key(), h)
			}
		}
	}
}
