package app

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
)

// madeUpSheet is a spreadsheet's ID that never existed.
const madeUpSheet = "made-up-sheet-0123456789-abcdefghijklmnop"

// jobsAsk sends one of the jobs service's requests.
func jobsAsk[T any](t *testing.T, method, path, body string, want int) (out T) {
	t.Helper()
	a := send(call{method: method, path: BaseURL + path, body: body, jobs: true})
	if a.status != want {
		t.Fatalf("%s %s answered %d, want %d: %s", method, path, a.status, want, a.body)
	}
	if want == http.StatusNoContent {
		return out
	}
	if err := json.Unmarshal([]byte(a.body), &out); err != nil {
		t.Fatal(err)
	}
	return out
}

// TestOnePushAtATime follows the claim (phase 69): none without a link, one at a
// time, free again after it ran out, and what each end writes down.
func TestOnePushAtATime(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		exec := func(sql string, args ...any) {
			t.Helper()
			if _, err := tx.Exec(ctx, sql, args...); err != nil {
				t.Fatalf("%s: %v", sql, err)
			}
		}
		claim := func(want int) string {
			t.Helper()
			return jobsAsk[api.SheetClaim](t, http.MethodPost, "/sheet/push/claim", `{"why":"now"}`, want).Claim
		}
		refusal := func(want string) {
			t.Helper()
			if p := jobsAsk[api.Problem](t, http.MethodPost, "/sheet/push/claim", `{"why":"now"}`, http.StatusConflict); p.Type != want {
				t.Errorf("refused with %s, want %s", p.Type, want)
			}
		}
		refusal(typeSheetNotLinked)
		if d := jobsAsk[api.SheetData](t, http.MethodGet, "/sheet/data", "", http.StatusOK); d.Spreadsheet != nil || len(d.Stories) != 16 {
			t.Errorf("no sheet is linked: %v, %d stories", d.Spreadsheet, len(d.Stories))
		}
		exec(`UPDATE sheet.link SET spreadsheet_id = $1, title = 'Made-up (gen 2 test)', linked_at = $2, change_no = 3, changed_at = $2, behind_since = $2`, madeUpSheet, leakNow)
		savedLive := onProduction
		onProduction = func() bool { return true }
		if d := jobsAsk[api.SheetData](t, http.MethodGet, "/sheet/data", "", http.StatusOK); !d.Live {
			t.Error("the live app doesn't say that it is")
		}
		onProduction = savedLive
		if d := jobsAsk[api.SheetData](t, http.MethodGet, "/sheet/data", "", http.StatusOK); d.Live || d.Spreadsheet == nil || *d.Spreadsheet != madeUpSheet {
			t.Error("the data don't name the linked sheet, or say they are the live app's")
		}

		first := claim(http.StatusOK)
		refusal(typeSheetBusy)
		// A save while it runs: the sheet stays behind, since that save.
		exec(`UPDATE sheet.link SET change_no = 4, changed_at = $1`, leakNow.Add(time.Minute))
		done := `","tabs":[{"tab":"app_Meta","rows":19,"cells":38},{"tab":"app_Queue","rows":5,"cells":90}]}`
		end := jobsAsk[api.SheetPushEnded](t, http.MethodPost, "/sheet/push/finish", `{"claim":"`+first+done, http.StatusOK)
		if !end.Behind || end.ErrorId != nil {
			t.Errorf("after a push with a save in between: %+v", end)
		}
		jobsAsk[api.Problem](t, http.MethodPost, "/sheet/push/finish", `{"claim":"`+first+done, http.StatusConflict)

		second := claim(http.StatusOK)
		if end := jobsAsk[api.SheetPushEnded](t, http.MethodPost, "/sheet/push/finish", `{"claim":"`+second+done, http.StatusOK); end.Behind {
			t.Error("nothing changed since, and the sheet is still behind")
		}

		// Linking by name holds the sheet too, and is no push: what was behind stays so.
		exec(`UPDATE sheet.link SET change_no = 5, behind_since = $1`, leakNow)
		linking := claim(http.StatusOK)
		if end := jobsAsk[api.SheetPushEnded](t, http.MethodPost, "/sheet/push/finish", `{"claim":"`+linking+`","job":"link","tabs":[],"missing":[]}`, http.StatusOK); !end.Behind {
			t.Error("linking by name counted as a push")
		}

		// A push that fails leaves it behind, with a code and an error ID in the log.
		third := claim(http.StatusOK)
		failed := jobsAsk[api.SheetPushEnded](t, http.MethodPost, "/sheet/push/finish", `{"claim":"`+third+`","code":"google.refused","tabs":[]}`, http.StatusOK)
		if !failed.Behind || failed.ErrorId == nil || !errorIDShape.MatchString(*failed.ErrorId) {
			t.Fatalf("a failed push: %+v", failed)
		}
		rows := strings.Join(logRows(ctx, t, tx), "\n")
		if !strings.Contains(rows, "sheet.push_failed") || !strings.Contains(rows, *failed.ErrorId) || !strings.Contains(rows, "google.refused") {
			t.Errorf("the log doesn't tell of the failed push: %s", rows)
		}

		// A push that died gives the sheet back by itself.
		claim(http.StatusOK)
		refusal(typeSheetBusy)
		saved := now
		now = func() time.Time { return leakNow.Add(claimLasts) }
		defer func() { now = saved }()
		claim(http.StatusOK)

		var runs, good int
		if err := tx.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE status = 'succeeded' AND rows_written = 24
			AND report = '2 tabs, 128 cells: app_Meta 19, app_Queue 5' AND code IS NULL) FROM ops.job_run WHERE job = $1`, pushJob).Scan(&runs, &good); err != nil {
			t.Fatal(err)
		}
		if runs != 3 || good != 2 {
			t.Errorf("%d runs written down, %d good ones; want 3 and 2", runs, good)
		}
	})
}

// TestABurstOfSavesIsOnePush follows ten saves and the requests they start (phase
// 71): only the last one's push gets the sheet, a save that the sheet doesn't show
// starts none, and a stream of saves is pushed after 30 seconds.
func TestABurstOfSavesIsOnePush(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		savedAsk, savedKeyed, savedNow := askJobs, sheetKeyed, now
		defer func() { askJobs, sheetKeyed, now = savedAsk, savedKeyed, savedNow }()
		var started []jobsPush
		sheetKeyed = func() bool { return true }
		var answer error
		title := "Made-up (gen 2 test)"
		askJobs = func(_ context.Context, path string, body any, _ time.Duration, startOnly bool) ([]byte, error) {
			if p, ok := body.(jobsPush); ok && path == "/push" && startOnly {
				started = append(started, p)
				return nil, answer
			}
			return []byte(`{"title":"` + title + `"}`), nil
		}
		// The database's own clock dates a change, so the claims go by it too.
		var began time.Time
		if err := tx.QueryRow(ctx, `SELECT now()`).Scan(&began); err != nil {
			t.Fatal(err)
		}
		now = func() time.Time { return began.Add(5 * time.Second) }

		session := func(method, path, body string, want int) string {
			t.Helper()
			a := send(call{method: method, path: BaseURL + path, body: body})
			if a.status != want {
				t.Fatalf("%s %s: %d %s", method, path, a.status, a.body)
			}
			return a.body
		}
		sheet := func(method, path, body string) (v api.SheetView) {
			t.Helper()
			if err := json.Unmarshal([]byte(session(method, path, body, http.StatusOK)), &v); err != nil {
				t.Fatal(err)
			}
			return v
		}
		setting := func(field, value string) {
			t.Helper()
			var s api.Settings
			if err := json.Unmarshal([]byte(session(http.MethodGet, "/settings", "", http.StatusOK)), &s); err != nil {
				t.Fatal(err)
			}
			session(http.MethodPatch, "/settings", fmt.Sprintf(`{"baseVersion":%d,%q:%s}`, s.Version, field, value), http.StatusOK)
		}

		// Nothing linked: a save starts nothing, and there is no line.
		setting("planningPace", `"11.5"`)
		if v := sheet(http.MethodGet, "/sheet", ""); len(started) != 0 || v.State != api.SheetViewStateNone || v.Line != nil || v.Name != nil {
			t.Fatalf("without a sheet: %+v, started %v", v, started)
		}
		if v := sheet(http.MethodPost, "/sheet/push", ""); v.State != api.SheetViewStateNone || len(started) != 0 {
			t.Errorf("Push now without a sheet: %+v", v)
		}
		link := `{"link":"https://docs.google.com/spreadsheets/d/` + madeUpSheet + `/edit"}`
		if v := sheet(http.MethodPut, "/sheet/link", link); v.State != api.SheetViewStateLinked || v.Behind || *v.Name != "Made-up (gen 2 test)" || len(started) != 0 {
			t.Fatalf("just linked: %+v, started %v", v, started)
		}

		// The real sheet is linked by the live app only (phase 78).
		title = "My real sheet"
		if words := session(http.MethodPut, "/sheet/link", link, http.StatusUnprocessableEntity); !strings.Contains(words, "Only the live app") || strings.Contains(words, title) {
			t.Errorf("another app links the real sheet: %s", words)
		}
		savedLive := onProduction
		onProduction = func() bool { return true }
		if v := sheet(http.MethodPut, "/sheet/link", link); v.State != api.SheetViewStateLinked || *v.Name != title {
			t.Errorf("the live app doesn't link the real sheet: %+v", v)
		}
		onProduction = savedLive
		title = "Made-up (gen 2 test)"
		sheet(http.MethodPut, "/sheet/link", link)

		// What the sheet doesn't show doesn't count.
		setting("showAllCovers", "true")
		setting("listDensity", `"compact"`)
		if len(started) != 0 || sheet(http.MethodGet, "/sheet", "").Behind {
			t.Fatalf("a setting that isn't in the sheet marked it: %v", started)
		}

		for i := range 10 {
			setting("planningPace", fmt.Sprintf(`"12.%d"`, i))
		}
		if len(started) != 10 {
			t.Fatalf("ten saves started %d pushes", len(started))
		}
		if v := sheet(http.MethodGet, "/sheet", ""); v.State != api.SheetViewStateWaiting || !v.Again {
			t.Errorf("ten saves wait: %+v", v)
		}
		ask := func(p jobsPush, want int) api.SheetClaim {
			t.Helper()
			return jobsAsk[api.SheetClaim](t, http.MethodPost, "/sheet/push/claim", fmt.Sprintf(`{"why":"save","change":%d}`, p.Change), want)
		}
		finish := func(claim, rest string) api.SheetPushEnded {
			t.Helper()
			return jobsAsk[api.SheetPushEnded](t, http.MethodPost, "/sheet/push/finish", `{"claim":"`+claim+`"`+rest+`,"tabs":[]}`, http.StatusOK)
		}
		for i, p := range started {
			if p.Why != api.Save || p.Claim != "" || (i > 0 && p.Change != started[i-1].Change+1) {
				t.Errorf("save %d started %+v", i, p)
			}
			if i < 9 {
				ask(p, http.StatusConflict)
			}
		}
		claim := ask(started[9], http.StatusOK).Claim
		if v := sheet(http.MethodPost, "/sheet/push", ""); v.State != api.SheetViewStatePushing || len(started) != 10 {
			t.Errorf("Push now while a push runs: %+v", v)
		}
		if end := finish(claim, ""); end.Behind || end.Change != started[9].Change {
			t.Errorf("the one push: %+v", end)
		}
		if v := sheet(http.MethodGet, "/sheet", ""); v.State != api.SheetViewStateGood || v.Behind {
			t.Errorf("after the push: %+v", v)
		}
		for _, p := range started {
			ask(p, http.StatusConflict) // everything is written: a late one has nothing to do
		}

		// A stream of saves: after 30 seconds behind, the next that wakes up pushes.
		setting("planningPace", `"13.1"`)
		setting("planningPace", `"13.2"`)
		ask(started[10], http.StatusConflict)
		now = func() time.Time { return began.Add(31 * time.Second) }
		claim = ask(started[10], http.StatusOK).Claim
		if end := finish(claim, ""); end.Behind {
			t.Errorf("the claim was taken after both saves: %+v", end)
		}

		// The same trouble again is the same error: one line in the log.
		now = func() time.Time { return began.Add(32 * time.Second) }
		started = nil
		answer = errJobsUnreachable
		first := sheet(http.MethodPost, "/sheet/push", "")
		if first.State != api.SheetViewStateBehind || first.ErrorId == nil || !first.Again || first.Line == nil || !first.Line.Problem || len(started) != 1 || started[0].Why != api.Now || started[0].Claim == "" {
			t.Fatalf("a push that couldn't start: %+v, %v", first, started)
		}
		if second := sheet(http.MethodPost, "/sheet/push", ""); second.ErrorId == nil || *second.ErrorId != *first.ErrorId {
			t.Errorf("the same trouble has another error ID: %+v", second)
		}
		if n := strings.Count(strings.Join(logRows(ctx, t, tx), "\n"), "sheet.push_failed"); n != 1 {
			t.Errorf("%d lines in the log for one trouble", n)
		}

		// Switched off: a save still waits, and starts nothing; the daily push neither.
		started, answer = nil, nil
		if v := sheet(http.MethodPatch, "/sheet", `{"pushAfterSave":false}`); v.PushAfterSave || v.Again {
			t.Errorf("switched off: %+v", v)
		}
		for _, nothing := range []string{`{}`, `{"pushAfterSave":null}`} {
			if v := sheet(http.MethodPatch, "/sheet", nothing); v.PushAfterSave {
				t.Errorf("%s switched it on", nothing)
			}
		}
		setting("planningPace", `"14"`)
		if !sheet(http.MethodGet, "/sheet", "").Behind || len(started) != 0 {
			t.Errorf("a save with the switch off started %v", started)
		}
		jobsAsk[api.Problem](t, http.MethodPost, "/sheet/push/claim", `{"why":"daily"}`, http.StatusConflict)
		if v := sheet(http.MethodPost, "/sheet/push", ""); v.State != api.SheetViewStatePushing || len(started) != 1 {
			t.Errorf("Push now with the switch off: %+v", v)
		}
		sheet(http.MethodPatch, "/sheet", `{"pushAfterSave":true}`)
		if v := sheet(http.MethodPatch, "/sheet", `{"pushAfterSave":null}`); !v.PushAfterSave {
			t.Error("null switched it off")
		}

		// Another sheet starts anew, and the push into the old one is over.
		now = func() time.Time { return began.Add(40 * time.Second) }
		other := strings.Replace(link, "made-up", "another", 1)
		if v := sheet(http.MethodPut, "/sheet/link", other); v.State != api.SheetViewStateLinked || v.Behind {
			t.Errorf("another sheet: %+v", v)
		}
		jobsAsk[api.Problem](t, http.MethodPost, "/sheet/push/finish", `{"claim":"`+started[0].Claim+`","tabs":[]}`, http.StatusConflict)
		daily := jobsAsk[api.SheetClaim](t, http.MethodPost, "/sheet/push/claim", `{"why":"daily"}`, http.StatusOK).Claim
		finish(daily, "")
		if v := sheet(http.MethodPut, "/sheet/link", other); v.State != api.SheetViewStateGood {
			t.Errorf("the same sheet linked again forgot its push: %+v", v)
		}
	})
}
