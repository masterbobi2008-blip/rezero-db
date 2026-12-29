package app

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
)

// The Rubric page's saves on a real database (phase 61; CI's Database job).

func theRubric(t *testing.T) api.RubricView {
	t.Helper()
	v, _ := ask[api.RubricView](t, http.MethodGet, "/views/rubric", nil, 200)
	return v
}

func theVersion(t *testing.T, v api.RubricView, code string) api.RubricVersionCard {
	t.Helper()
	i := slices.IndexFunc(v.Versions, func(c api.RubricVersionCard) bool { return c.Code == code })
	if i < 0 {
		t.Fatalf("no version %s", code)
	}
	return v.Versions[i]
}

// scoredViews are the pages that show an official score, and one that
// remembers the versions.
var scoredViews = []string{"/views/rubric", "/views/stats", "/views/rankings", "/views/side-content", "/views/home", "/views/characters", "/views/locations", "/views/camps"}

func everyScoredView(t *testing.T) string {
	t.Helper()
	var out []string
	for _, path := range scoredViews {
		a := send(call{method: http.MethodGet, path: BaseURL + path})
		if a.status != 200 {
			t.Fatalf("%s answered %d", path, a.status)
		}
		out = append(out, strings.TrimSpace(a.body)) // one line each
	}
	return strings.Join(out, "\n")
}

// rateAllButOne gives a version the values v3 has, for every story but one of
// those that have a rating.
const rateAllButOne = `
WITH from_v3 AS (
    SELECT r.id, r.work_id, row_number() OVER (ORDER BY r.work_id) AS n
      FROM core.rating r JOIN core.rubric_version v ON v.id = r.rubric_version_id
     WHERE v.code = 'v3' AND v.deleted_at IS NULL AND r.deleted_at IS NULL
), made AS (
    INSERT INTO core.rating (work_id, rubric_version_id, rated_on)
    SELECT f.work_id, v.id, DATE '2026-12-01' FROM from_v3 f, core.rubric_version v
     WHERE v.code = $1 AND v.deleted_at IS NULL AND f.n > 1
    RETURNING id, work_id, rubric_version_id
)
INSERT INTO core.rating_value (rating_id, rubric_version_id, component_id, value)
SELECT m.id, m.rubric_version_id, mine.id, val.value
  FROM made m
  JOIN from_v3 f ON f.work_id = m.work_id
  JOIN core.rating_value val ON val.rating_id = f.id AND val.deleted_at IS NULL
  JOIN core.rubric_component old ON old.id = val.component_id
  JOIN core.rubric_component mine ON mine.rubric_version_id = m.rubric_version_id AND mine.code = old.code`

func TestTheRubricSaves(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		inSavepoint := func(name string, fn func(t *testing.T, tx pgx.Tx)) {
			t.Run(name, func(t *testing.T) {
				sp, err := tx.Begin(ctx)
				if err != nil {
					t.Fatal(err)
				}
				defer func() { _ = sp.Rollback(ctx) }()
				restore := database.Override(database.InTx{Tx: sp})
				defer restore()
				fn(t, sp)
			})
		}
		number := func(t *testing.T, tx pgx.Tx, sql string, args ...any) string {
			t.Helper()
			return column(ctx, t, tx, "SELECT ("+sql+")::text", args...)[0]
		}
		likeV3 := func(n int, code string) api.RubricAdd {
			a := api.RubricAdd{OpId: opID(n), Code: code, Name: "A Made-up Draft", Formula: api.V3}
			for _, p := range theRubric(t).Parts {
				a.Parts = append(a.Parts, api.RubricPartTyped{From: p.Edit.From, To: p.Edit.To})
			}
			return a
		}
		const itemsOf = `SELECT coalesce(string_agg(c.code || i.position || i.name || i.worth || c.note, '|' ORDER BY c.position, i.position), '')
			FROM core.rubric_item i JOIN core.rubric_component c ON c.id = i.component_id JOIN core.rubric_version v ON v.id = c.rubric_version_id
			WHERE v.code = $1 AND i.deleted_at IS NULL AND v.deleted_at IS NULL`

		inSavepoint("AddADraft", func(t *testing.T, tx pgx.Tx) {
			ask1 := likeV3(1, "v8")
			made, first := ask[api.RubricSaved](t, http.MethodPost, "/rubric/versions", ask1, 200)
			_, again := ask[api.RubricSaved](t, http.MethodPost, "/rubric/versions", ask1, 200)
			if made.Code != "v8" || made.Message != "v8 added" || first.body != again.body {
				t.Errorf("%+v", made)
			}
			if c := theVersion(t, theRubric(t), "v8"); c.Status != "draft" || c.DeleteTitle != "Delete v8?" {
				t.Errorf("%+v", c)
			}
			if a, b := number(t, tx, itemsOf, "v3"), number(t, tx, itemsOf, "v8"); a != b || a == "" {
				t.Error("the items and notes aren't v3's")
			}
			ask[api.Problem](t, http.MethodPost, "/rubric/versions", likeV3(2, "V8"), 422)
			ask[api.RubricRefused](t, http.MethodPost, "/rubric/versions", likeV3(1, "v7"), 409)
			// A change to the copy leaves v3 alone.
			before := number(t, tx, itemsOf, "v3")
			if _, err := tx.Exec(ctx, `UPDATE core.rubric_item i SET name = 'Changed' FROM core.rubric_component c, core.rubric_version v
				WHERE c.id = i.component_id AND v.id = c.rubric_version_id AND v.code = 'v8'`); err != nil {
				t.Fatal(err)
			}
			if number(t, tx, itemsOf, "v3") != before {
				t.Error("the copy and v3 share their items")
			}
		})

		inSavepoint("EditAPart", func(t *testing.T, tx pgx.Tx) {
			before := theRubric(t)
			p := before.Parts[0]
			path := "/rubric/versions/v3/parts/" + p.Code
			body := api.RubricPartChange{OpId: opID(3), Stamp: p.Edit.Stamp, Name: p.Edit.Name, From: p.Edit.From, To: p.Edit.To, Note: "A made-up note",
				Items: []api.RubricItemTyped{{Name: "Made up", Worth: "0.5"}, {Name: "And more", Worth: "−1.25"}}}
			ask[api.RubricSaved](t, http.MethodPut, path, body, 200)
			after := theRubric(t)
			now := after.Parts[0]
			if len(now.Items) != 2 || now.Items[0].Worth != "−1.25" || now.Edit.Note != "A made-up note" || now.Edit.Stamp == p.Edit.Stamp {
				t.Errorf("%+v", now)
			}
			for i, s := range after.Stories {
				if s.Line != before.Stories[i].Line {
					t.Error("a score changed")
				}
			}
			// The page that still has the old text.
			body.OpId = opID(4)
			refused, _ := ask[api.RubricRefused](t, http.MethodPut, path, body, 409)
			if refused.Stamp == nil || *refused.Stamp != now.Edit.Stamp || refused.Title != p.Name+" was changed on another device." {
				t.Errorf("%+v", refused)
			}
			body.OpId, body.Stamp = opID(5), *refused.Stamp
			body.Items = append(body.Items, api.RubricItemTyped{Name: "A third", Worth: "2"}, api.RubricItemTyped{Name: "A fourth", Worth: "0.25"})
			ask[api.RubricSaved](t, http.MethodPut, path, body, 200)
			if got := theRubric(t).Parts[0]; len(got.Items) != 4 || got.Items[3].Name != "A fourth" {
				t.Errorf("%+v", got.Items)
			}
			body.OpId, body.Stamp, body.To = opID(6), theRubric(t).Parts[0].Edit.Stamp, "0.01"
			ask[api.Problem](t, http.MethodPut, path, body, 422)
			if n := number(t, tx, `SELECT count(*) FROM core.change_log WHERE table_name = 'core.rubric_item'`); n == "0" {
				t.Error("the items' changes aren't logged")
			}
		})

		inSavepoint("AValueInTheTrash", func(t *testing.T, tx pgx.Tx) {
			p := theRubric(t).Parts[0]
			top := number(t, tx, `SELECT max(v.value) FROM core.rating_value v JOIN core.rubric_component c ON c.id = v.component_id
				JOIN core.rubric_version r ON r.id = c.rubric_version_id WHERE r.code = 'v3' AND c.code = $1`, p.Code)
			if _, err := tx.Exec(ctx, `UPDATE core.rating_value SET deleted_at = now()`); err != nil {
				t.Fatal(err)
			}
			if _, err := tx.Exec(ctx, `UPDATE core.rating SET deleted_at = now()`); err != nil {
				t.Fatal(err)
			}
			if _, err := tx.Exec(ctx, `UPDATE core.work SET deleted_at = now() WHERE kind = 'side_story'`); err != nil {
				t.Fatal(err)
			}
			p = theRubric(t).Parts[0]
			_, a := ask[api.Problem](t, http.MethodPut, "/rubric/versions/v3/parts/"+p.Code, api.RubricPartChange{OpId: opID(7), Stamp: p.Edit.Stamp,
				Name: p.Edit.Name, From: p.Edit.From, To: "0.01", Items: p.Edit.Items, Note: p.Edit.Note}, 422)
			if !strings.Contains(a.body, "already given "+top) {
				t.Error("a story in the Trash may come back with a value outside its range")
			}
		})

		inSavepoint("RenameAVersion", func(t *testing.T, _ pgx.Tx) {
			v2 := theVersion(t, theRubric(t), "v2")
			ask[api.RubricSaved](t, http.MethodPut, "/rubric/versions/v2/name", api.RubricRename{OpId: opID(8), Stamp: v2.Stamp, Name: "Made up"}, 200)
			if theVersion(t, theRubric(t), "v2").Name != "Made up" {
				t.Error("the name isn't saved")
			}
			ask[api.RubricRefused](t, http.MethodPut, "/rubric/versions/v2/name", api.RubricRename{OpId: opID(9), Stamp: v2.Stamp, Name: "Later"}, 409)
		})

		// Every official number follows the Current version, and Undo brings
		// every answer back byte for byte.
		makeCurrent := func(t *testing.T, code string) {
			t.Helper()
			before, view := everyScoredView(t), theRubric(t)
			body := api.RubricMakeCurrent{OpId: opID(20), Stamp: theVersion(t, view, code).Stamp, Now: "v3"}
			saved, _ := ask[api.RubricSaved](t, http.MethodPut, "/rubric/versions/"+code+"/current", body, 200)
			ask[api.RubricSaved](t, http.MethodPut, "/rubric/versions/"+code+"/current", body, 200) // again: nothing happens twice
			now := theRubric(t)
			if saved.Message != code+" is Current" || saved.Undo == nil || now.Code != code || theVersion(t, now, "v3").Status != "archived" {
				t.Fatalf("%+v", saved)
			}
			want := theVersion(t, view, code).Compare
			rankings, _ := ask[api.RankingsView](t, http.MethodGet, "/views/rankings", nil, 200)
			if got := itoa(len(rankings.Stories)); got != want[0].After || itoa(len(rankings.Unscored)) != want[1].After {
				t.Errorf("Rankings has %s stories with a score; the window said %s", got, want[0].After)
			}
			after := everyScoredView(t)
			for i, path := range scoredViews[:4] {
				if strings.Split(after, "\n")[i] == strings.Split(before, "\n")[i] {
					t.Errorf("%s didn't follow", path)
				}
			}
			u := *saved.Undo
			ask[api.RubricRefused](t, http.MethodPut, "/rubric/versions/v3/current", api.RubricMakeCurrent{OpId: opID(21), Stamp: u.Stamp, Now: "v3"}, 409)
			back, _ := ask[api.RubricSaved](t, http.MethodPut, "/rubric/versions/"+u.Code+"/current",
				api.RubricMakeCurrent{OpId: opID(22), Stamp: u.Stamp, Now: u.Now, Undo: true, Undated: u.Undated, Draft: u.Draft}, 200)
			if back.Message != "v3 is Current again" || everyScoredView(t) != before {
				t.Error("the undo didn't bring every answer back")
			}
		}
		inSavepoint("MakeAnArchivedOneCurrent", func(t *testing.T, _ pgx.Tx) { makeCurrent(t, "v2") })
		inSavepoint("MakeADraftCurrent", func(t *testing.T, tx pgx.Tx) {
			ask[api.RubricSaved](t, http.MethodPost, "/rubric/versions", likeV3(23, "v8"), 200)
			if _, err := tx.Exec(ctx, rateAllButOne, "v8"); err != nil {
				t.Fatal(err)
			}
			makeCurrent(t, "v8")
		})

		inSavepoint("DeleteADraft", func(t *testing.T, tx pgx.Tx) {
			before := everyScoredView(t)
			ask[api.RubricSaved](t, http.MethodPost, "/rubric/versions", likeV3(24, "v8"), 200)
			old := theVersion(t, theRubric(t), "v8").Stamp
			if _, err := tx.Exec(ctx, rateAllButOne, "v8"); err != nil {
				t.Fatal(err)
			}
			c := theVersion(t, theRubric(t), "v8")
			if !strings.HasPrefix(c.DeleteTitle, "Delete v8 and its ") {
				t.Error(c.DeleteTitle)
			}
			path := "/rubric/versions/v8?opId="
			ask[api.RubricRefused](t, http.MethodDelete, path+opID(25)+"&stamp="+old, nil, 409) // rated since the page read it
			saved, _ := ask[api.RubricSaved](t, http.MethodDelete, path+opID(26)+"&stamp="+c.Stamp, nil, 200)
			if saved.Message != "v8 deleted" || everyScoredView(t) != before {
				t.Error("something of the Draft is left")
			}
			left := number(t, tx, `SELECT count(*) FROM core.rating r JOIN core.rubric_version v ON v.id = r.rubric_version_id WHERE v.code = 'v8' AND r.deleted_at IS NULL`)
			if left != "0" {
				t.Errorf("%s of its ratings are left", left)
			}
			ask[api.RubricSaved](t, http.MethodPost, "/rubric/versions", likeV3(27, "v8"), 200) // its code is free again
			for _, code := range []string{"v2", "v3"} {
				ask[api.Problem](t, http.MethodDelete, "/rubric/versions/"+code+"?opId="+opID(28)+"&stamp="+theVersion(t, theRubric(t), code).Stamp, nil, 422)
			}
		})
	})
}
