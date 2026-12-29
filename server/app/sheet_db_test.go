package app

import (
	"context"
	"encoding/json"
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
			return jobsAsk[api.SheetClaim](t, http.MethodPost, "/sheet/push/claim", "", want).Claim
		}
		refusal := func(want string) {
			t.Helper()
			if p := jobsAsk[api.Problem](t, http.MethodPost, "/sheet/push/claim", "", http.StatusConflict); p.Type != want {
				t.Errorf("refused with %s, want %s", p.Type, want)
			}
		}
		refusal(typeSheetNotLinked)
		if d := jobsAsk[api.SheetData](t, http.MethodGet, "/sheet/data", "", http.StatusOK); d.Spreadsheet != nil || len(d.Stories) != 16 {
			t.Errorf("no sheet is linked: %v, %d stories", d.Spreadsheet, len(d.Stories))
		}
		exec(`UPDATE sheet.link SET spreadsheet_id = $1, title = 'Made-up (gen 2 test)', linked_at = $2, change_no = 3, changed_at = $2, behind_since = $2`, madeUpSheet, leakNow)
		if d := jobsAsk[api.SheetData](t, http.MethodGet, "/sheet/data", "", http.StatusOK); d.Spreadsheet == nil || *d.Spreadsheet != madeUpSheet {
			t.Error("the data don't name the linked sheet")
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
