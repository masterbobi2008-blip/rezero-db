// Package saves runs the API's writes (D8 A2, phase 9). Every save:
//   - runs in one transaction;
//   - locks the row it changes and compares its version with the one the
//     page started from (FRM-5). A row changed elsewhere stops the save
//     with ChangedElsewhere, and nothing is written;
//   - changes only the fields the page sent (D8: a save never drops what
//     the page couldn't see);
//   - writes one change_log row per field whose value really changed, all
//     sharing the save's ID (D6). A save that changes nothing writes
//     nothing, and the database keeps the version (the track_change
//     trigger raises it only on a real change).
//
// The change log keeps old and new values as text. It is never sent by the
// API until History (phase 97), which filters it through the reveal rules.
package saves

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// ChangedElsewhere stops a save whose row changed since the page read it.
type ChangedElsewhere struct {
	// Version is the row's version now; the page may overwrite by sending
	// the same change again with this as its base.
	Version int
}

func (e *ChangedElsewhere) Error() string {
	return fmt.Sprintf("saves: changed elsewhere (now version %d)", e.Version)
}

// Actor is who saved (the change log's check allows bobi, job, move). Every
// API save is Bobi's until the jobs' keys arrive (D8 A4).
const Actor = "bobi"

// Save is one save in progress.
type Save struct {
	q      *store.Queries
	id     string
	device *string // the signed-in device's label, for the change log
	sheet  bool    // something the Google Sheet shows changed (phase 71)
	via    *string // "pull" for a save of Pull (phase 72)
}

// SheetMark says what a save left for the Google Sheet (phase 71): the number of
// its change, and whether a push should follow by itself. Zero: nothing changed
// that the sheet shows.
type SheetMark struct {
	Change int64
	Push   bool
}

type markKey struct{}

// WithSheetMark lets the caller see the mark of the saves made with ctx, once
// they are committed.
func WithSheetMark(ctx context.Context, m *SheetMark) context.Context {
	return context.WithValue(ctx, markKey{}, m)
}

// notInSheet are the changes the Google Sheet doesn't show: whole tables, and
// single fields. Everything else marks it as behind, so a new table counts until
// someone says otherwise.
var notInSheet = map[string]bool{
	"core.volume_spine": true, "core.work_attachment": true, "core.rubric_item": true,
	"core.settings.list_density": true, "core.settings.show_all_covers": true, "core.settings.english_volumes_released": true,
	"core.publication.cover_file_id": true, "core.side_story.cover_file_id": true,
	"core.rubric_component.definition": true, "core.rubric_component.note": true, "core.rubric_version.introduced_on": true,
}

func (s *Save) shows(table string, fields []Field) {
	if notInSheet[table] {
		return
	}
	for _, f := range fields {
		s.sheet = s.sheet || !notInSheet[table+"."+f.Name]
	}
	s.sheet = s.sheet || len(fields) == 0 // a row made, deleted or brought back
}

type deviceKey struct{}

// WithDevice says which device the saves made with ctx come from (the
// session's label, "Windows · Chrome"): every change-log row of a save
// carries it (D6; phase 12 can name the device now).
func WithDevice(ctx context.Context, label string) context.Context {
	return context.WithValue(ctx, deviceKey{}, label)
}

func deviceFrom(ctx context.Context) *string {
	if label, ok := ctx.Value(deviceKey{}).(string); ok && label != "" {
		return &label
	}
	return nil
}

// Queries runs a query inside the save's transaction.
func (s *Save) Queries() *store.Queries { return s.q }

// Run runs fn as one save, in one transaction: committed when fn returns
// nil, rolled back otherwise.
func Run(ctx context.Context, pool database.DB, fn func(context.Context, *Save) error) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return oplog.Coded("save.begin", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	mark, err := runIn(ctx, tx, fn)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return oplog.Coded("save.commit", err)
	}
	if m, ok := ctx.Value(markKey{}).(*SheetMark); ok && mark.Change > 0 {
		*m = mark
	}
	return nil
}

// RunIn runs fn as one save inside a transaction the caller owns (tests).
func RunIn(ctx context.Context, tx pgx.Tx, fn func(context.Context, *Save) error) error {
	_, err := runIn(ctx, tx, fn)
	return err
}

func runIn(ctx context.Context, tx pgx.Tx, fn func(context.Context, *Save) error) (SheetMark, error) {
	q := store.New(tx)
	id, err := q.NewSaveID(ctx)
	if err != nil {
		return SheetMark{}, oplog.Coded("save.id", err)
	}
	s := &Save{q: q, id: id, device: deviceFrom(ctx)}
	if err := fn(ctx, s); err != nil || !s.sheet {
		return SheetMark{}, err
	}
	// Last, so the one row every save shares is locked for a moment only.
	m, err := q.MarkSheet(ctx)
	if err != nil {
		return SheetMark{}, oplog.Coded("save.sheet", err)
	}
	return SheetMark{Change: m.ChangeNo, Push: m.Push}, nil
}

// Check stops the save when the row's version isn't the one the page
// started from.
func Check(current, base int) error {
	if current != base {
		return &ChangedElsewhere{Version: current}
	}
	return nil
}

// Field is one field of a row as it was and as the save leaves it. nil is
// "empty" (SQL NULL).
type Field struct {
	Name     string // the column's name
	Old, New *string
}

func (f Field) changed() bool {
	if f.Old == nil || f.New == nil {
		return f.Old != f.New
	}
	return *f.Old != *f.New
}

// Changed keeps only the fields whose value really changes.
func Changed(fields ...Field) []Field {
	var out []Field
	for _, f := range fields {
		if f.changed() {
			out = append(out, f)
		}
	}
	return out
}

// LogInsert writes the change-log row of a row made by the save (action
// "insert", no field): the row's later changes are logged field by field.
func (s *Save) LogInsert(ctx context.Context, table, row string) error {
	s.shows(table, nil)
	if err := s.q.LogChange(ctx, store.LogChangeParams{
		SaveID: s.id, TableName: table, RowID: row, Action: "insert", Device: s.device, Actor: Actor, Via: s.via,
	}); err != nil {
		return oplog.Coded("save.change_log", err)
	}
	return nil
}

// Log writes one change-log row per field (D6): the table ("core.settings"),
// the row, the field, its old and new values, the save's ID, and the device
// the save came from (empty when no one is signed in, as in a test).
func (s *Save) Log(ctx context.Context, table, row string, fields []Field) error {
	if len(fields) == 0 {
		return errors.New("saves: a save with nothing changed logs nothing")
	}
	s.shows(table, fields)
	for _, f := range fields {
		name := f.Name
		if err := s.q.LogChange(ctx, store.LogChangeParams{
			SaveID: s.id, TableName: table, RowID: row, Action: "update",
			Field: &name, OldValue: f.Old, NewValue: f.New, Device: s.device, Actor: Actor, Via: s.via,
		}); err != nil {
			return oplog.Coded("save.change_log", err)
		}
	}
	return nil
}

// LogAction writes the change-log row of a delete or a restore (no field):
// the row is marked deleted, or brought back from the Trash (D6, phase 28).
func (s *Save) LogAction(ctx context.Context, table, row, action string) error {
	s.shows(table, nil)
	if err := s.q.LogChange(ctx, store.LogChangeParams{
		SaveID: s.id, TableName: table, RowID: row, Action: action, Device: s.device, Actor: Actor, Via: s.via,
	}); err != nil {
		return oplog.Coded("save.change_log", err)
	}
	return nil
}
