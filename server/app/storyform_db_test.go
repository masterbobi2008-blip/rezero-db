package app

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The story form's saves on a real database (phase 36; CI's Database job).
// Unlike the leak tests, what one call writes stays for the next; the whole
// test is rolled back.

func column(ctx context.Context, t *testing.T, tx pgx.Tx, sql string, args ...any) []string {
	t.Helper()
	rows, err := tx.Query(ctx, sql, args...)
	if err != nil {
		t.Fatal(err)
	}
	out, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		t.Fatal(err)
	}
	return out
}

func ask[T any](t *testing.T, method, path string, body any, want int) (T, answer) {
	t.Helper()
	c := call{method: method, path: BaseURL + path}
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		c.body = string(b)
	}
	a := send(c)
	var out T
	if a.status != want {
		t.Fatalf("%s %s answered %d, want %d", method, path, a.status, want)
	}
	if err := json.Unmarshal([]byte(a.body), &out); err != nil {
		t.Fatal(err)
	}
	return out, a
}

func opID(n int) string { return "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0d" + strconv.Itoa(10+n) }

func TestTheStoryFormSaves(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		d, err := views.LoadFrom(ctx, store.New(tx))
		if err != nil {
			t.Fatal(err)
		}
		w := views.Build(d, leakNow)

		// A story with someone the form doesn't see.
		story := ""
		for _, s := range d.Stories {
			if slices.ContainsFunc(d.Links[s.Work], func(l views.Link) bool { return l.Kind == "character" && !w.Listed(l.Entity) }) {
				story = s.Work
				break
			}
		}
		if story == "" {
			t.Fatal("no made-up story has a hidden person")
		}
		var hiddenLinks []string
		for _, l := range d.Links[story] {
			if !w.Listed(l.Entity) {
				hiddenLinks = append(hiddenLinks, l.Entity)
			}
		}
		linkRows := func(entity string) []string {
			return column(ctx, t, tx, `SELECT concat_ws(' ', id, role, position, version) FROM core.work_entity
				WHERE work_id = $1 AND entity_id = $2 AND deleted_at IS NULL`, story, entity)
		}
		untouched := func() []string {
			out := column(ctx, t, tx, `SELECT concat_ws(' ', coalesce(rating_note, ''), safe_after_volume, read_after_override)
				FROM core.side_story WHERE work_id = $1`, story)
			out = append(out, column(ctx, t, tx, `SELECT concat_ws(' ', r.id, r.version, v.component_id, v.value, v.version)
				FROM core.rating r JOIN core.rating_value v ON v.rating_id = r.id
				WHERE r.work_id = $1 ORDER BY r.id, v.component_id`, story)...)
			for _, e := range hiddenLinks {
				out = append(out, linkRows(e)...)
			}
			return out
		}
		before := untouched()
		if _, err := tx.Exec(ctx, `UPDATE core.side_story SET confirmed_at = NULL WHERE work_id = $1`, story); err != nil {
			t.Fatal(err)
		}

		form, a := ask[api.StoryForm](t, http.MethodGet, "/views/story-form/"+story, nil, 200)
		if strings.Contains(a.body, fakedata.Canary) {
			t.Fatal("the form shows a hidden value")
		}
		values := form.Values
		values.Name, values.Notes = "A made-up renamed story", "A made-up note"
		values.People = []api.StoryFormPerson{{Name: "A Made-up Newcomer", Role: "supporting"}}
		save := func(n int, start, values api.StoryFormValues, confirm bool) api.StoryFormSave {
			return api.StoryFormSave{OpId: opID(n), Start: start, Values: values, Confirm: &confirm}
		}
		path := "/side-stories/" + story + "/form"

		// A form with a problem saves nothing and confirms nothing.
		bad := values
		bad.Pages = "ten"
		ask[api.Problem](t, http.MethodPut, path, save(1, form.Values, bad, true), 422)
		if got, _ := ask[api.StoryForm](t, http.MethodGet, "/views/story-form/"+story, nil, 200); !got.ToConfirm || got.Values.Name != form.Values.Name {
			t.Fatal("a refused save wrote something")
		}

		// Save and confirm, then the same request again.
		_, first := ask[api.StoryFormSaved](t, http.MethodPut, path, save(2, form.Values, values, true), 200)
		changes := column(ctx, t, tx, `SELECT count(*)::text FROM core.change_log`)
		_, again := ask[api.StoryFormSaved](t, http.MethodPut, path, save(2, form.Values, values, true), 200)
		if first.body != again.body || !slices.Equal(changes, column(ctx, t, tx, `SELECT count(*)::text FROM core.change_log`)) {
			t.Error("a repeated save wrote again")
		}
		saved, a := ask[api.StoryForm](t, http.MethodGet, "/views/story-form/"+story, nil, 200)
		if saved.ToConfirm || saved.Values.Name != values.Name || saved.Values.Notes != values.Notes ||
			len(saved.Values.People) != 1 || saved.Values.People[0].Name != "A Made-up Newcomer" {
			t.Error("the save didn't take")
		}
		if strings.Contains(a.body, fakedata.Canary) {
			t.Error("the form shows a hidden value after saving")
		}
		if !slices.Equal(before, untouched()) {
			t.Error("a rating, the rating note or a hidden person's link changed")
		}

		// Changed elsewhere: the form opened before the save above.
		stale := form.Values
		stale.Pages = "3"
		refused, a := ask[api.StoryFormRefused](t, http.MethodPut, path, save(3, form.Values, stale, false), 409)
		if refused.Rows == nil || refused.Current == nil || len(*refused.Rows) == 0 || strings.Contains(a.body, fakedata.Canary) {
			t.Error("the refused save doesn't say what differs, or shows a hidden value")
		}
		if got, _ := ask[api.StoryForm](t, http.MethodGet, "/views/story-form/"+story, nil, 200); got.Values.Pages != saved.Values.Pages {
			t.Error("a refused save wrote something")
		}

		// A typed name that is someone hidden: reused, met, and the answer is
		// the one a new name gets.
		hidden := ""
		for _, e := range d.Entities {
			if e.ID == hiddenLinks[0] {
				hidden = e.Name
			}
		}
		people := saved.Values
		people.People = append(slices.Clone(people.People), api.StoryFormPerson{Name: hidden, Role: "main"})
		ask[api.StoryFormSaved](t, http.MethodPut, path, save(4, saved.Values, people, false), 200)
		got := column(ctx, t, tx, `SELECT visibility FROM core.entity WHERE kind = 'character' AND lower(name) = lower($1) AND deleted_at IS NULL`, hidden)
		if !slices.Equal(got, []string{"met"}) {
			t.Errorf("%d people with the typed name, or not met", len(got))
		}
		if len(linkRows(hiddenLinks[0])) != 1 {
			t.Error("the typed person isn't linked once")
		}
		after, _ := ask[api.StoryForm](t, http.MethodGet, "/views/story-form/"+story, nil, 200)
		if len(after.Values.People) != 2 || after.Values.People[1].Name != hidden {
			t.Error("the typed person isn't where a new name would be")
		}

		// Adding: to the end of the arc, confirmed, once.
		arc := "1"
		add := api.StoryFormAdd{OpId: opID(5), Values: api.StoryFormValues{
			Name: "A made-up added story", Arc: &arc, Status: "upcoming", Pages: "12",
			Book: &api.StoryFormRef{Name: "A Made-up Book"}, Source: &d.SourceOrder[0],
			Camp:   &api.StoryFormRef{Name: "A made-up camp"},
			People: []api.StoryFormPerson{}, Places: []api.StoryFormRef{{Name: "A made-up place"}},
		}}
		made, _ := ask[api.StoryFormSaved](t, http.MethodPost, "/side-stories", add, 200)
		twice, _ := ask[api.StoryFormSaved](t, http.MethodPost, "/side-stories", add, 200)
		if made.Id != twice.Id {
			t.Error("a repeated add made a second story")
		}
		last := column(ctx, t, tx, `SELECT work_id::text FROM core.side_story WHERE banner_arc = 1 AND deleted_at IS NULL
			ORDER BY banner_sort_key DESC LIMIT 1`)
		if !slices.Equal(last, []string{made.Id}) {
			t.Error("the new story isn't at the end of its arc")
		}
		added, _ := ask[api.StoryForm](t, http.MethodGet, "/views/story-form/"+made.Id, nil, 200)
		if added.ToConfirm || added.Values.Book == nil || added.Values.Camp == nil || len(added.Values.Places) != 1 {
			t.Error("the added story isn't as typed")
		}
		add.OpId = opID(6)
		ask[api.Problem](t, http.MethodPost, "/side-stories", add, 422) // the name is taken now

		// The rating (phase 37): saved with the form, dated today, and only
		// what changed is written.
		rows := func() []string {
			return column(ctx, t, tx, `SELECT concat_ws(' ', c.code, v.value, v.version)
				FROM core.rating r JOIN core.rating_value v ON v.rating_id = r.id AND v.deleted_at IS NULL
				JOIN core.rubric_component c ON c.id = v.component_id
				WHERE r.work_id = $1 AND r.deleted_at IS NULL ORDER BY c.code`, made.Id)
		}
		current := func() api.StoryFormValues {
			got, _ := ask[api.StoryForm](t, http.MethodGet, "/views/story-form/"+made.Id, nil, 200)
			return got.Values
		}
		rated := func(v api.StoryFormValues, values map[string]string) api.StoryFormValues {
			v.Rating = &api.StoryFormRating{Values: values}
			return v
		}
		put := func(n int, start, values api.StoryFormValues, want int) {
			t.Helper()
			ask[json.RawMessage](t, http.MethodPut, "/side-stories/"+made.Id+"/form", save(n, start, values, false), want)
		}
		four := map[string]string{"character": "2.50", "world": "1.10", "reach": "2.60", "craft": "0.30"}
		empty := current()
		put(7, empty, rated(empty, map[string]string{"character": "2"}), 422)
		if len(rows()) != 0 {
			t.Fatal("half a rating was saved")
		}
		put(8, empty, rated(empty, four), 200)
		if got := rows(); !slices.Equal(got, []string{"character 2.50 1", "craft 0.30 1", "reach 2.60 1", "world 1.10 1"}) {
			t.Fatalf("the rating: %v", got)
		}
		first37 := current()
		if first37.Rating.RatedOn == nil || *first37.Rating.RatedOn != calendar.InSofia(leakNow).String() {
			t.Fatal("the rating isn't dated today")
		}
		story37, _ := ask[api.StoryView](t, http.MethodGet, "/views/stories/"+made.Id, nil, 200)
		if story37.Page.Score == nil || story37.Page.Score.Shown != "5.08" {
			t.Error("the Story page doesn't show 5.08")
		}

		// One value changed: only it is written; the note about it too.
		note := "A made-up reason"
		changed := rated(first37, map[string]string{"character": "2.5", "world": "1.1", "reach": "2.6", "craft": "0.5"})
		changed.Rating.RatedOn = first37.Rating.RatedOn
		changed.NoteRated = &note
		put(9, first37, changed, 200)
		if got := rows(); !slices.Equal(got, []string{"character 2.50 1", "craft 0.50 2", "reach 2.60 1", "world 1.10 1"}) {
			t.Fatalf("after one change: %v", got)
		}

		// The same save from a form opened before it: one rating row.
		other := rated(first37, map[string]string{"character": "3", "world": "1.1", "reach": "2.6", "craft": "0.3"})
		other.Rating.RatedOn = first37.Rating.RatedOn
		refused37, _ := ask[api.StoryFormRefused](t, http.MethodPut, "/side-stories/"+made.Id+"/form", save(10, first37, other, false), 409)
		if refused37.Rows == nil || !slices.ContainsFunc(*refused37.Rows, func(r api.StoryFormConflictRow) bool { return r.Field == "rating" }) {
			t.Error("no rating row")
		}

		// Cleared: the values and the date go, the note keeps the row; with no
		// note either, the row goes too.
		now37 := current()
		blank := map[string]string{"character": "", "world": "", "reach": "", "craft": ""}
		put(11, now37, rated(now37, blank), 200)
		kept := column(ctx, t, tx, `SELECT concat_ws(' ', coalesce(rated_on::text, '-'), note) FROM core.rating
			WHERE work_id = $1 AND deleted_at IS NULL`, made.Id)
		if len(rows()) != 0 || !slices.Equal(kept, []string{"- " + note}) {
			t.Errorf("cleared: %v %v", rows(), kept)
		}
		cleared := current()
		none := cleared
		nothing := ""
		none.NoteRated = &nothing
		put(12, cleared, none, 200)
		if got := column(ctx, t, tx, `SELECT id::text FROM core.rating WHERE work_id = $1 AND deleted_at IS NULL`, made.Id); len(got) != 0 {
			t.Error("an empty rating row stayed")
		}
	})
}

// A story picked from the made-up library (phase 39.2; internal/fakedata's
// 9001): the link is stored, its pages follow the library until he types a
// number, a new name keeps the link, and a hidden or unknown ID changes nothing.
func TestAStoryPickedFromTheLibrary(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		const title = "The Lamplighter's Cat"
		offered := func() []api.LibrarySuggestion {
			got, _ := ask[api.LibrarySuggestions](t, http.MethodPost, "/previews/library", api.LibrarySearch{Name: "lamplighter's c"}, 200)
			return got.Suggestions
		}
		first := offered()
		if len(first) != 1 || first[0].Title != title || first[0].Pages != "24" {
			t.Fatalf("offered: %+v", first)
		}
		stored := func(work string) string {
			got := column(ctx, t, tx, `SELECT concat_ws(' ', coalesce(library_story::text, '-'), library_pages) FROM core.side_story WHERE work_id = $1`, work)
			return strings.Join(got, ",")
		}
		add := func(n int, name, pages, library string) string {
			arc := first[0].Arc
			got, _ := ask[api.StoryFormSaved](t, http.MethodPost, "/side-stories", api.StoryFormAdd{OpId: opID(n), Values: api.StoryFormValues{
				Name: name, Arc: &arc, Status: "upcoming", Pages: pages, Library: &library,
				People: []api.StoryFormPerson{}, Places: []api.StoryFormRef{},
			}}, 200)
			return got.Id
		}

		// A hidden story's ID, and one of nothing, are both as if not sent.
		hidden := column(ctx, t, tx, `SELECT id::text FROM core.library_story WHERE number = 9005`)
		for i, id := range []string{hidden[0], "00000000-0000-4000-8000-00000000dead"} {
			if got := stored(add(20+i, "A made-up story "+strconv.Itoa(i), "24", id)); got != "- f" && got != "- false" {
				t.Errorf("story %d is linked: %s", i, got)
			}
		}

		work := add(22, title, "24", first[0].Id)
		if got := stored(work); got != "9001 t" && got != "9001 true" {
			t.Fatalf("stored: %s", got)
		}
		if len(offered()) != 0 {
			t.Error("a story that is his is still offered")
		}
		page, _ := ask[api.StoryView](t, http.MethodGet, "/views/stories/"+work, nil, 200)
		if page.Page.Library == nil || page.Page.Library.Open == nil || len(page.Page.Library.Notes) != 1 {
			t.Error("the story page has no PDF or no notes")
		}

		// A new name keeps the link; a typed number is his own.
		put := func(n int, change func(*api.StoryFormValues)) {
			form, _ := ask[api.StoryForm](t, http.MethodGet, "/views/story-form/"+work, nil, 200)
			values := form.Values
			change(&values)
			no := false
			ask[api.StoryFormSaved](t, http.MethodPut, "/side-stories/"+work+"/form",
				api.StoryFormSave{OpId: opID(n), Start: form.Values, Values: values, Confirm: &no}, 200)
		}
		put(23, func(v *api.StoryFormValues) { v.Name = "A made-up new name" })
		if got := stored(work); got != "9001 t" && got != "9001 true" {
			t.Errorf("after a new name: %s", got)
		}
		put(24, func(v *api.StoryFormValues) { v.Pages = "30" })
		if got := stored(work); got != "9001 f" && got != "9001 false" {
			t.Errorf("after a typed number: %s", got)
		}
	})
}
