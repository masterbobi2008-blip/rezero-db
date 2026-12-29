package saves

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// These tests need a migrated database (TEST_DATABASE_URL): skipped without
// one, unless REQUIRE_DATABASE=1 (CI). Each runs in a transaction that is
// rolled back, signed in as the API's own login, so they also prove that
// login may write the change log.
func inAPITx(t *testing.T, fn func(ctx context.Context, tx pgx.Tx)) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		if os.Getenv("REQUIRE_DATABASE") == "1" {
			t.Fatal("TEST_DATABASE_URL is not set")
		}
		t.Skip("no test database (set TEST_DATABASE_URL)")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	for _, stmt := range []string{`GRANT ` + database.APILogin + ` TO current_user`, `SET LOCAL ROLE ` + database.APILogin} {
		if _, err := tx.Exec(ctx, stmt); err != nil {
			t.Fatalf("%s: %v", stmt, err)
		}
	}
	fn(ctx, tx)
}

// logRow is one change-log row as the tests read it.
type logRow struct {
	save, table, row, action, field, actor string
	old, new                               *string
}

func changeLog(t *testing.T, ctx context.Context, tx pgx.Tx) []logRow {
	t.Helper()
	rows, err := tx.Query(ctx, `SELECT save_id::text, table_name, row_id::text, action, field, old_value, new_value, actor
	                              FROM core.change_log ORDER BY id`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var out []logRow
	for rows.Next() {
		var r logRow
		var field *string
		if err := rows.Scan(&r.save, &r.table, &r.row, &r.action, &field, &r.old, &r.new, &r.actor); err != nil {
			t.Fatal(err)
		}
		if field != nil {
			r.field = *field
		}
		out = append(out, r)
	}
	return out
}

func text(s *string) string {
	if s == nil {
		return "(empty)"
	}
	return *s
}

func TestSettingsSaves(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		save := func(c SettingsChange) (SettingsNow, error) {
			var now SettingsNow
			err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
				var err error
				now, err = ChangeSettings(ctx, s, c)
				return err
			})
			return now, err
		}
		before := len(changeLog(t, ctx, tx))
		var version int
		if err := tx.QueryRow(ctx, `UPDATE core.settings SET planning_pace = NULL, list_density = 'comfortable' RETURNING version`).Scan(&version); err != nil {
			t.Fatal(err)
		}
		start, err := save(SettingsChange{Base: version}) // nothing sent: nothing to change
		if err != nil {
			t.Fatal(err)
		}
		if start.Pace.Valid || len(changeLog(t, ctx, tx)) != before {
			t.Fatalf("an empty save: %+v, change log grew", start)
		}

		// A planning pace of 20: one field changes, the version goes up.
		twenty := decimal.NewNullDecimal(rounding.MustParse("20"))
		now, err := save(SettingsChange{Base: start.Version, PaceSent: true, Pace: twenty})
		if err != nil || now.Version != start.Version+1 || !now.Pace.Decimal.Equal(twenty.Decimal) {
			t.Fatalf("pace 20: %+v, %v", now, err)
		}
		log := changeLog(t, ctx, tx)[before:]
		if len(log) != 1 || log[0].table != "core.settings" || log[0].field != "planning_pace" || log[0].action != "update" ||
			log[0].old != nil || text(log[0].new) != "20" || log[0].actor != "bobi" {
			t.Fatalf("its change log: %+v", log)
		}

		// "20.0" is the same value: nothing changes, the version stays.
		same, err := save(SettingsChange{Base: now.Version, PaceSent: true, Pace: decimal.NewNullDecimal(rounding.MustParse("20.0"))})
		if err != nil || same.Version != now.Version || len(changeLog(t, ctx, tx)) != before+1 {
			t.Fatalf("the same pace again: %+v, %v", same, err)
		}

		// The volumes out in English (phase 68) save alone, and go back.
		more, was := now.English+1, now.English
		up, err := save(SettingsChange{Base: now.Version, English: &more})
		if err != nil || up.English != more || up.Version != now.Version+1 || !up.Pace.Decimal.Equal(twenty.Decimal) {
			t.Fatalf("one volume more: %+v, %v", up, err)
		}
		if now, err = save(SettingsChange{Base: up.Version, English: &was}); err != nil || now.English != was {
			t.Fatalf("and back: %+v, %v", now, err)
		}
		if log := changeLog(t, ctx, tx)[before+1:]; len(log) != 2 || log[0].field != "english_volumes_released" {
			t.Fatalf("their change log: %+v", log)
		}
		before += 2

		// A page that started from the old version: changed elsewhere, and
		// nothing is written.
		compact := "compact"
		stale, err := save(SettingsChange{Base: start.Version, Density: &compact})
		var ce *ChangedElsewhere
		if !errors.As(err, &ce) || ce.Version != now.Version || stale.Density != "comfortable" || stale.Version != now.Version {
			t.Fatalf("a stale save: %+v, %v", stale, err)
		}
		if len(changeLog(t, ctx, tx)) != before+1 {
			t.Fatal("a stale save wrote the change log")
		}

		// Overwrite on the current version: two fields in one save.
		both, err := save(SettingsChange{Base: ce.Version, Density: &compact, PaceSent: true})
		if err != nil || both.Version != now.Version+1 || both.Pace.Valid || both.Density != "compact" {
			t.Fatalf("overwrite: %+v, %v", both, err)
		}
		log = changeLog(t, ctx, tx)[before+1:]
		if len(log) != 2 || log[0].save != log[1].save || log[0].save == changeLog(t, ctx, tx)[before].save {
			t.Fatalf("one save, one ID: %+v", log)
		}
		got := map[string]string{}
		for _, r := range log {
			got[r.field] = text(r.old) + " → " + text(r.new)
		}
		if got["planning_pace"] != "20 → (empty)" || got["list_density"] != "comfortable → compact" {
			t.Errorf("the two fields: %v", got)
		}

		// Show all covers (phase 39): off until it is turned on, and logged.
		if both.Covers {
			t.Error("covers of volumes not reached show without being asked")
		}
		on := true
		covers, err := save(SettingsChange{Base: both.Version, Covers: &on})
		if err != nil || !covers.Covers || covers.Version != both.Version+1 || covers.Density != "compact" {
			t.Fatalf("show all covers: %+v, %v", covers, err)
		}
		log = changeLog(t, ctx, tx)[before+3:]
		if len(log) != 1 || log[0].field != "show_all_covers" || text(log[0].old) != "false" || text(log[0].new) != "true" {
			t.Fatalf("its change log: %+v", log)
		}
	})
}

func TestStoryNotesSaves(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		if _, err := fakedata.Fill(ctx, tx, fakedata.Generate()); err != nil {
			t.Fatal(err)
		}
		var work string
		if err := tx.QueryRow(ctx, `SELECT work_id::text FROM core.side_story ORDER BY banner_arc, banner_sort_key LIMIT 1`).Scan(&work); err != nil {
			t.Fatal(err)
		}
		save := func(id string, c NotesChange) (NotesNow, error) {
			var now NotesNow
			err := RunIn(ctx, tx, func(ctx context.Context, s *Save) error {
				var err error
				now, err = ChangeStoryNotes(ctx, s, id, c)
				return err
			})
			return now, err
		}
		before := len(changeLog(t, ctx, tx))
		first, err := save(work, NotesChange{Base: 1})
		if err != nil || text(first.FocusNote) != "Made-up focus note" || first.RatingNote != nil {
			t.Fatalf("as filled: %+v, %v", first, err)
		}
		note := "A made-up rating note"
		now, err := save(work, NotesChange{Base: first.Version, RatingSent: true, RatingNote: &note})
		if err != nil || now.Version != first.Version+1 || text(now.RatingNote) != note || text(now.FocusNote) != "Made-up focus note" {
			t.Fatalf("a rating note, the focus note left alone: %+v, %v", now, err)
		}
		cleared, err := save(work, NotesChange{Base: now.Version, FocusSent: true})
		if err != nil || cleared.FocusNote != nil || text(cleared.RatingNote) != note {
			t.Fatalf("clearing the focus note: %+v, %v", cleared, err)
		}
		log := changeLog(t, ctx, tx)[before:]
		if len(log) != 2 || log[0].row != work || log[0].table != "core.side_story" || log[0].field != "rating_note" ||
			log[1].field != "focus_note" || log[1].new != nil {
			t.Errorf("the change log: %+v", log)
		}
		if _, err := save(work, NotesChange{Base: first.Version, FocusSent: true}); !errors.As(err, new(*ChangedElsewhere)) {
			t.Errorf("a stale save: %v", err)
		}
		if _, err := save("0b6c1f43-6d8e-4a7c-9a51-3f2a1d0e9b7c", NotesChange{Base: 1}); !errors.Is(err, ErrNotFound) {
			t.Errorf("a missing story: %v", err)
		}
	})
}

func TestChanged(t *testing.T) {
	a, b := "a", "b"
	got := Changed(Field{"same", &a, &a}, Field{"text", &a, &b}, Field{"cleared", &a, nil}, Field{"set", nil, &a}, Field{"empty", nil, nil})
	if len(got) != 3 || got[0].Name != "text" || got[1].Name != "cleared" || got[2].Name != "set" {
		t.Errorf("%+v", got)
	}
	if err := Check(3, 3); err != nil {
		t.Error(err)
	}
	if err := Check(4, 3); !errors.As(err, new(*ChangedElsewhere)) {
		t.Errorf("version 4 against 3: %v", err)
	}
}

// TestWhatMarksTheSheet: a change the Google Sheet shows counts, one it doesn't
// show doesn't, and a table nobody has thought of counts (phase 71).
func TestWhatMarksTheSheet(t *testing.T) {
	one := func(name string) []Field { return []Field{{Name: name}} }
	for _, c := range []struct {
		table  string
		fields []Field
		want   bool
	}{
		{"core.reading_session", nil, true},
		{"core.rating_value", one("value"), true},
		{"core.settings", one("planning_pace"), true},
		{"core.settings", one("list_density"), false},
		{"core.settings", []Field{{Name: "show_all_covers"}, {Name: "planning_pace"}}, true},
		{"core.side_story", one("cover_file_id"), false},
		{"core.side_story", one("status"), true},
		{"core.volume_spine", nil, false},
		{"core.work_attachment", nil, false},
		{"core.rubric_item", one("worth"), false},
		{"core.rubric_component", one("note"), false},
		{"core.rubric_component", one("name"), true},
		{"core.something_new", nil, true},
	} {
		s := &Save{}
		if s.shows(c.table, c.fields); s.sheet != c.want {
			t.Errorf("%s %v: marks %v, want %v", c.table, c.fields, s.sheet, c.want)
		}
	}
}

// TestTheMarkIsPartOfTheSave: the sheet is behind from the save's own transaction
// on, and only once it is committed does the caller hear of it.
func TestTheMarkIsPartOfTheSave(t *testing.T) {
	inAPITx(t, func(ctx context.Context, tx pgx.Tx) {
		read := func() (change int64, behind bool) {
			t.Helper()
			if err := tx.QueryRow(ctx, `SELECT change_no, behind_since IS NOT NULL FROM sheet.link`).Scan(&change, &behind); err != nil {
				t.Fatal(err)
			}
			return change, behind
		}
		before, _ := read()
		var mark SheetMark
		marked := WithSheetMark(ctx, &mark)
		db := database.InTx{Tx: tx}
		save := func(fn func(context.Context, *Save) error) error { return Run(marked, db, fn) }
		row := "00000000-0000-4000-8000-000000000001"
		if err := save(func(ctx context.Context, s *Save) error {
			return s.LogInsert(ctx, "core.reading_session", row)
		}); err != nil {
			t.Fatal(err)
		}
		if n, behind := read(); n != before+1 || !behind || mark.Change != n || mark.Push {
			t.Errorf("after a save: change %d (was %d), behind %v, mark %+v", n, before, behind, mark)
		}
		mark = SheetMark{}
		if err := save(func(ctx context.Context, s *Save) error {
			return s.LogInsert(ctx, "core.volume_spine", row)
		}); err != nil {
			t.Fatal(err)
		}
		if n, _ := read(); n != before+1 || mark.Change != 0 {
			t.Errorf("a picture marked the sheet: %d, %+v", n, mark)
		}
		wrong := errors.New("made up")
		if err := save(func(ctx context.Context, s *Save) error {
			if err := s.LogInsert(ctx, "core.reading_session", row); err != nil {
				return err
			}
			return wrong
		}); !errors.Is(err, wrong) {
			t.Fatal(err)
		}
		if n, _ := read(); n != before+1 || mark.Change != 0 {
			t.Errorf("a save that failed marked the sheet: %d, %+v", n, mark)
		}
	})
}
