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

// TestPull goes through a whole Pull against a made-up tab (phase 72): the offers,
// what taking and leaving them writes, the memory, a sheet that changed in between,
// a press sent twice, and a sheet that can't be read.
func TestPull(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		savedAsk, savedKeyed := askJobs, sheetKeyed
		defer func() { askJobs, sheetKeyed = savedAsk, savedKeyed }()
		sheetKeyed = func() bool { return true }

		row := func(name, id string, numbers ...string) []any {
			r := make([]any, 24)
			r[0] = name
			for i, n := range numbers {
				r[1+i] = map[string]string{"n": n}
			}
			if id != "" {
				r[23] = id
			}
			return r
		}
		heading := row("Name", "App Id")
		for i, words := range map[int]string{1: "Character", 2: "World", 3: "Reach", 4: "Craft", 8: "Chronological Placement", 9: "Reading Placement",
			11: "Status", 12: "Pages", 13: "Safe After", 17: "Source", 18: "Character / Faction Focus"} {
			heading[i] = words
		}
		var tab [][]any
		var trouble string
		reads, pushes := 0, 0
		askJobs = func(_ context.Context, path string, _ any, _ time.Duration, _ bool) ([]byte, error) {
			switch path {
			case "/push":
				pushes++
				return nil, nil
			case "/read":
				reads++
				if trouble != "" {
					return json.Marshal(map[string]string{"code": trouble})
				}
				return json.Marshal(map[string]any{"rows": append([][]any{heading, row("Arc 1", "")}, tab...)})
			}
			return []byte(`{"title":"Made-up (gen 2 test)"}`), nil
		}
		ask := func(method, path, body string, want int, out any) string {
			t.Helper()
			a := send(call{method: method, path: BaseURL + path, body: body})
			if a.status != want {
				t.Fatalf("%s %s: %d %s", method, path, a.status, a.body)
			}
			if out != nil {
				if err := json.Unmarshal([]byte(a.body), out); err != nil {
					t.Fatal(err)
				}
			}
			return a.body
		}
		look := func() (v api.PullView) {
			t.Helper()
			ask(http.MethodPost, "/previews/sheet-pull", "", http.StatusOK, &v)
			return v
		}
		count := func(sql string, args ...any) (n int) {
			t.Helper()
			if err := tx.QueryRow(ctx, sql, args...).Scan(&n); err != nil {
				t.Fatalf("%s: %v", sql, err)
			}
			return n
		}
		ops := 0
		body := func(take, leave []string) string {
			ops++
			b, err := json.Marshal(map[string]any{"opId": fmt.Sprintf("0197a0b0-1111-7222-8333-%012d", ops), "take": take, "leave": append([]string{}, leave...)})
			if err != nil {
				t.Fatal(err)
			}
			return string(b)
		}

		if v := look(); v.State != api.PullViewStateUnlinked || reads != 0 {
			t.Fatalf("without a sheet: %+v", v)
		}
		ask(http.MethodPost, "/sheet/pull", body([]string{"x"}, nil), http.StatusConflict, nil)
		ask(http.MethodPut, "/sheet/link", `{"link":"`+madeUpSheet+`"}`, http.StatusOK, nil)

		first, second := x.stories[0], x.stories[1]
		tab = [][]any{
			row("One", first, "1.25", "1", "1", "0.25"), row("Two", second, "2", "2", "2", "0"),
			row("The Night Ferry", "", "2.8", "2.2", "1.4", "0.3"), row("The Visitor's Book", ""), row("Not good", "", "1"),
		}
		before := count(`SELECT count(*) FROM core.change_log`)
		v := look()
		if v.State != api.PullViewStateOffers || len(v.Offers) != 4 || len(v.NotPulled) != 1 || *v.Summary != "2 changed ratings, 2 new rows" {
			t.Fatalf("the offers: %+v", v)
		}
		if count(`SELECT count(*) FROM core.change_log`) != before || count(`SELECT count(*) FROM sheet.seen_rating`) != 0 ||
			count(`SELECT count(*) FROM ops.job_run WHERE job = 'sheet_pull'`) != 0 {
			t.Error("looking wrote something")
		}
		stamp := map[string]string{} // by the sheet's own name or the story's ID
		for i, o := range v.Offers {
			stamp[o.Name] = o.Stamp
			if o.Kind == api.PullOfferKindRating && strings.Contains(*o.Sheet.Parts[0].Changed, "1.25") {
				stamp["one"] = v.Offers[i].Stamp
			} else if o.Kind == api.PullOfferKindRating {
				stamp["two"] = v.Offers[i].Stamp
			}
		}

		// Between the look and the press one row changes: it isn't taken.
		tab[3] = row("The Visitor's Book", "", "1", "1", "1", "0")
		press := body([]string{stamp["one"], stamp["The Night Ferry"], stamp["The Visitor's Book"]}, []string{stamp["two"]})
		var taken api.PullTaken
		answer := ask(http.MethodPost, "/sheet/pull", press, http.StatusOK, &taken)
		if taken.Taken != 2 || taken.Again != 1 || taken.Words != "2 changes taken. 1 changed meanwhile, look again." || pushes != 1 {
			t.Fatalf("taken: %+v, %d pushes", taken, pushes)
		}
		value := func(work, part string) (s string) {
			t.Helper()
			if err := tx.QueryRow(ctx, `SELECT v.value::text FROM core.rating_value v JOIN core.rating r ON r.id = v.rating_id
				JOIN core.rubric_component c ON c.id = v.component_id JOIN core.rubric_version b ON b.id = r.rubric_version_id
				WHERE b.status = 'current' AND r.work_id = $1 AND lower(c.name) = $2 AND v.deleted_at IS NULL AND r.deleted_at IS NULL`, work, part).Scan(&s); err != nil {
				t.Fatalf("%s: %v", part, err)
			}
			return s
		}
		if got := value(first, "character"); !strings.HasPrefix(got, "1.25") {
			t.Errorf("the pulled rating holds %s", got)
		}
		if strings.HasPrefix(value(second, "world"), "2.00") && strings.HasPrefix(value(second, "reach"), "2.00") {
			t.Error("the rating left unticked was taken")
		}
		var ferry string
		if err := tx.QueryRow(ctx, `SELECT s.work_id::text FROM core.side_story s JOIN core.work w ON w.id = s.work_id
			WHERE w.title = 'The Night Ferry' AND s.confirmed_at IS NULL AND s.banner_arc = 1 AND s.status = 'upcoming'`).Scan(&ferry); err != nil {
			t.Fatalf("the new row is no story to confirm: %v", err)
		}
		if got := value(ferry, "world"); !strings.HasPrefix(got, "2.2") {
			t.Errorf("the new story's rating holds %s", got)
		}
		if n := count(`SELECT count(*) FROM core.change_log WHERE via = 'pull' AND actor = 'bobi'`); n == 0 || n != count(`SELECT count(*) FROM core.change_log`)-before {
			t.Error("a change of Pull isn't marked as one")
		}
		if count(`SELECT count(*) FROM ops.job_run WHERE job = 'sheet_pull' AND status = 'succeeded' AND rows_written = 2
			AND report = '1 rating, 1 new row taken; 1 left, 1 changed meanwhile, 1 not pulled'`) != 1 {
			t.Error("the Pull isn't written down")
		}

		// The same press again: the same answer, nothing done twice, nobody asked.
		was := reads
		if again := ask(http.MethodPost, "/sheet/pull", press, http.StatusOK, nil); again != answer || reads != was || pushes != 1 {
			t.Error("the same press was made twice")
		}

		// Its App Id is on the way, so the new row isn't offered as a link; what was
		// left stays away, and the row that changed is offered with its numbers.
		data := jobsAsk[api.SheetData](t, http.MethodGet, "/sheet/data", "", http.StatusOK)
		if len(data.ToLink) != 1 || data.ToLink[0] != ferry {
			t.Errorf("to link: %v", data.ToLink)
		}
		v = look()
		if len(v.Offers) != 1 || v.Offers[0].Name != "The Visitor's Book" || v.Offers[0].Sheet.Score == nil {
			t.Fatalf("after the first Pull: %+v", v.Offers)
		}
		// The push wrote it; the next Pull sees that and forgets it.
		tab[2][23] = ferry
		ask(http.MethodPost, "/sheet/pull", body([]string{v.Offers[0].Stamp}, nil), http.StatusOK, &taken)
		if d := jobsAsk[api.SheetData](t, http.MethodGet, "/sheet/data", "", http.StatusOK); taken.Taken != 1 || len(d.ToLink) != 1 || d.ToLink[0] == ferry {
			t.Errorf("taken %d, to link %v", taken.Taken, d.ToLink)
		}

		// A new number brings a left rating back; the app's own later change doesn't.
		if v = look(); v.State != api.PullViewStateUnchanged || !strings.HasPrefix(*v.Text, "Your last pull was ") {
			t.Errorf("nothing new: %+v", v)
		}
		tab[1] = row("Two", second, "2", "2", "2", "0.5")
		if v = look(); len(v.Offers) != 1 {
			t.Errorf("a rating changed after it was left: %+v", v.Offers)
		}

		var sheet api.SheetView
		ask(http.MethodGet, "/sheet", "", http.StatusOK, &sheet)
		if sheet.Pull.When == nil || sheet.Pull.Text != "1 change taken" || sheet.LastPull == nil {
			t.Errorf("the Pull plate: %+v", sheet.Pull)
		}

		// It can't be read: words, a code and an error ID in the log, no name.
		trouble = "google.no_answer"
		v = look()
		if v.State != api.PullViewStateFailed || v.ErrorId == nil || !strings.HasPrefix(*v.Text, "Google didn’t answer") {
			t.Fatalf("no answer: %+v", v)
		}
		var p api.Problem
		ask(http.MethodPost, "/sheet/pull", body([]string{"x"}, nil), http.StatusConflict, &p)
		if p.Type != typeSheetNotRead || p.ErrorId == nil {
			t.Errorf("no answer to a press: %+v", p)
		}
		lines := strings.Join(logRows(ctx, t, tx), "\n")
		if !strings.Contains(lines, *v.ErrorId) || !strings.Contains(lines, "sheet.pull_failed") || strings.Contains(lines, "Ferry") {
			t.Errorf("the log: %s", lines)
		}

		// Another sheet: nothing is remembered of the old one.
		trouble = ""
		ask(http.MethodPut, "/sheet/link", `{"link":"another-`+madeUpSheet+`"}`, http.StatusOK, nil)
		if n := count(`SELECT (SELECT count(*) FROM sheet.seen_rating) + (SELECT count(*) FROM sheet.left_row) + (SELECT count(*) FROM sheet.to_link)`); n != 0 {
			t.Errorf("%d things remembered of the old sheet", n)
		}
	})
}
