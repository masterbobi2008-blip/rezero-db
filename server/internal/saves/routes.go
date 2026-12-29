package saves

import (
	"context"
	"errors"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// ErrNotFound means the row to save isn't there (or is in the Trash).
var ErrNotFound = errors.New("saves: not found")

// --- The settings (phase 9: planning pace and list density; 39: covers) -----------------

// SettingsChange is a checked change to the settings. Only what was sent
// changes.
type SettingsChange struct {
	Base     int                 // the version the page started from
	PaceSent bool                // planning pace sent (null included)
	Pace     decimal.NullDecimal // empty: the measured pace
	Density  *string             // nil: not sent
	Covers   *bool               // show all covers (phase 39); nil: not sent
	English  *int                // volumes out in English (phase 68); nil: not sent
}

// SettingsNow is the settings row as it is (after the save, or as found
// when it changed elsewhere).
type SettingsNow struct {
	Version int
	Pace    decimal.NullDecimal
	Density string
	Covers  bool
	English int
}

// ChangeSettings saves a change to the settings. On ChangedElsewhere, the
// row as it is now comes back with the error.
func ChangeSettings(ctx context.Context, s *Save, c SettingsChange) (SettingsNow, error) {
	row, err := s.q.LockSettings(ctx)
	if err != nil {
		return SettingsNow{}, oplog.Coded("settings.lock", err)
	}
	p, ok, err := store.Decimal(row.PlanningPace)
	if err != nil {
		return SettingsNow{}, oplog.Coded("settings.pace", err)
	}
	now := SettingsNow{Version: int(row.Version), Pace: decimal.NullDecimal{Decimal: p, Valid: ok}, Density: row.ListDensity, Covers: row.ShowAllCovers, English: int(row.EnglishVolumesReleased)}
	if err := Check(now.Version, c.Base); err != nil {
		return now, err
	}
	next := now
	if c.PaceSent {
		next.Pace = c.Pace
	}
	if c.Density != nil {
		next.Density = *c.Density
	}
	if c.Covers != nil {
		next.Covers = *c.Covers
	}
	if c.English != nil {
		next.English = *c.English
	}
	changed := Changed(
		Field{Name: "planning_pace", Old: decimalText(now.Pace), New: decimalText(next.Pace)},
		Field{Name: "list_density", Old: &now.Density, New: &next.Density},
		Field{Name: "show_all_covers", Old: ptr(strconv.FormatBool(now.Covers)), New: ptr(strconv.FormatBool(next.Covers))},
		Field{Name: "english_volumes_released", Old: ptr(strconv.Itoa(now.English)), New: ptr(strconv.Itoa(next.English))},
	)
	if len(changed) == 0 {
		return now, nil
	}
	params := store.UpdateSettingsParams{ListDensity: next.Density, ShowAllCovers: next.Covers, EnglishVolumesReleased: int16(next.English), ID: row.ID} //nolint:gosec // 1 to 46, checked
	if next.Pace.Valid {
		params.PlanningPace = store.Numeric(next.Pace.Decimal)
	}
	v, err := s.q.UpdateSettings(ctx, params)
	if err != nil {
		return now, oplog.Coded("settings.update", err)
	}
	if err := s.Log(ctx, "core.settings", row.ID, changed); err != nil {
		return now, err
	}
	next.Version = int(v)
	return next, nil
}

// decimalText is a decimal as the change log keeps it: exact text, nil when
// empty. 20 and 20.0 are the same value, so they are the same text.
func decimalText(d decimal.NullDecimal) *string {
	if !d.Valid {
		return nil
	}
	s := d.Decimal.String()
	return &s
}

// --- A story's notes (phase 9: focus note and rating note) ------------------

// NotesChange is a checked change to a story's notes. nil clears a note.
type NotesChange struct {
	Base                  int
	FocusSent, RatingSent bool
	FocusNote, RatingNote *string
}

// NotesNow is a story's notes as they are.
type NotesNow struct {
	Work                  string
	Version               int
	FocusNote, RatingNote *string
}

// ChangeStoryNotes saves a change to a story's notes. ErrNotFound when the
// story isn't there; on ChangedElsewhere the notes as they are now come
// back with the error.
func ChangeStoryNotes(ctx context.Context, s *Save, work string, c NotesChange) (NotesNow, error) {
	row, err := s.q.LockSideStoryNotes(ctx, work)
	if errors.Is(err, pgx.ErrNoRows) {
		return NotesNow{}, ErrNotFound
	}
	if err != nil {
		return NotesNow{}, oplog.Coded("story.lock", err)
	}
	now := NotesNow{Work: row.WorkID, Version: int(row.Version), FocusNote: row.FocusNote, RatingNote: row.RatingNote}
	if err := Check(now.Version, c.Base); err != nil {
		return now, err
	}
	next := now
	if c.FocusSent {
		next.FocusNote = c.FocusNote
	}
	if c.RatingSent {
		next.RatingNote = c.RatingNote
	}
	changed := Changed(
		Field{Name: "focus_note", Old: now.FocusNote, New: next.FocusNote},
		Field{Name: "rating_note", Old: now.RatingNote, New: next.RatingNote},
	)
	if len(changed) == 0 {
		return now, nil
	}
	v, err := s.q.UpdateSideStoryNotes(ctx, store.UpdateSideStoryNotesParams{
		FocusNote: next.FocusNote, RatingNote: next.RatingNote, WorkID: row.WorkID,
	})
	if err != nil {
		return now, oplog.Coded("story.update", err)
	}
	if err := s.Log(ctx, "core.side_story", row.WorkID, changed); err != nil {
		return now, err
	}
	next.Version = int(v)
	return next, nil
}
