package saves

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Logging and editing a reading session (phase 25, D8). The checks (pages,
// dates, "Something else") were made by views.LogCheck on the same form;
// the save lands what it said, in one transaction, and re-reads whatever a
// concurrent save could have moved (a story's status).

// ErrOpReused means an operation ID came back with a different request: the
// first one's answer is not this one's, and nothing is written.
var ErrOpReused = errors.New("saves: operation ID reused for a different request")

// stored is what core.processed_ops keeps: the request's fingerprint beside
// the answer that was sent (D15 N1).
type stored struct {
	Fingerprint string          `json:"fingerprint"`
	Answer      json.RawMessage `json:"answer"`
}

// Replay is a save the server has answered before.
type Replay struct {
	Status int
	Answer []byte
}

// Replayed looks for an earlier answer to the operation. It takes a lock on
// the operation ID first, so a second request with the same ID waits for the
// first and then finds its answer. found is false when the operation is new;
// ErrOpReused when the ID was used for a different request.
func Replayed(ctx context.Context, s *Save, opID, fingerprint string) (r Replay, found bool, err error) {
	if err := s.q.LockOperation(ctx, opID); err != nil {
		return Replay{}, false, oplog.Coded("op.lock", err)
	}
	row, err := s.q.GetProcessedOp(ctx, opID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Replay{}, false, nil
	}
	if err != nil {
		return Replay{}, false, oplog.Coded("op.read", err)
	}
	var was stored
	if err := json.Unmarshal(row.Result, &was); err != nil {
		return Replay{}, false, oplog.Coded("op.unreadable", err)
	}
	if was.Fingerprint != fingerprint {
		return Replay{}, false, ErrOpReused
	}
	return Replay{Status: int(row.ResultStatus), Answer: was.Answer}, true, nil
}

// RememberOp records an operation's answer, in the same transaction as its
// writes: a retry gets this answer and writes nothing.
func RememberOp(ctx context.Context, s *Save, opID, fingerprint string, status int, answer []byte) error {
	b, err := json.Marshal(stored{Fingerprint: fingerprint, Answer: answer})
	if err != nil {
		return oplog.Coded("op.marshal", err)
	}
	if err := s.q.InsertProcessedOp(ctx, store.InsertProcessedOpParams{
		OpID: opID, ResultStatus: int16(status), Result: string(b),
	}); err != nil {
		return oplog.Coded("op.insert", err)
	}
	return nil
}

// SessionParams is a checked session to write.
type SessionParams struct {
	Work       string // the work's ID; empty for something typed
	OtherTitle string // "Something else": what was read, without outer spaces
	OtherPages int    // and how many pages it has
	Date       calendar.Date
	From, To   int
	Reread     bool
	Estimated  bool
	Note       *string
	LoggedAt   *string // when the device logged it, as UTC text; nil = now (D15 N1)
}

// StoryState is a story's status and version after a save.
type StoryState struct {
	ID      string
	Version int
	Status  string
}

// SessionSaved is what logging a session did.
type SessionSaved struct {
	ID      string
	Version int
	Story   *StoryState // the story the session belongs to, when it is one
	Moved   bool        // the story moved from Upcoming, Bypassed or Dropped to Reading
}

// workFor is the session's work: the work given, or the typed one, found by
// its title ignoring case or made.
func workFor(ctx context.Context, s *Save, work, title string, pages int) (string, error) {
	if work != "" {
		return work, nil
	}
	id, err := s.q.FindOtherWork(ctx, title)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return "", oplog.Coded("work.find", err)
	}
	id, err = s.q.InsertOtherWork(ctx, store.InsertOtherWorkParams{Title: title, Pages: pagesOrNil(pages)})
	if errors.Is(err, pgx.ErrNoRows) { // made a moment ago by another save
		if id, err = s.q.FindOtherWork(ctx, title); err != nil {
			return "", oplog.Coded("work.find", err)
		}
		return id, nil
	}
	if err != nil {
		return "", oplog.Coded("work.insert", err)
	}
	if err := s.LogInsert(ctx, "core.work", id); err != nil {
		return "", err
	}
	return id, nil
}

// LogSession writes a session and, for a story read for the first time over
// again, moves it to Reading (03, "Status automation"): an Upcoming, Bypassed
// or Dropped story, never on a re-read. It never sets Completed (the app
// asks, and the answer arrives as ChangeStoryStatus).
func LogSession(ctx context.Context, s *Save, p SessionParams) (SessionSaved, error) {
	work, err := workFor(ctx, s, p.Work, p.OtherTitle, p.OtherPages)
	if err != nil {
		return SessionSaved{}, err
	}
	out := SessionSaved{}
	if p.Work != "" {
		row, err := s.q.LockSideStoryStatus(ctx, work)
		switch {
		case errors.Is(err, pgx.ErrNoRows): // a volume: no status
		case err != nil:
			return SessionSaved{}, oplog.Coded("story.lock", err)
		default:
			state := StoryState{ID: work, Version: int(row.Version), Status: row.Status}
			if !p.Reread && (row.Status == "upcoming" || row.Status == "bypassed" || row.Status == "dropped") {
				v, err := s.q.UpdateSideStoryStatus(ctx, store.UpdateSideStoryStatusParams{Status: "reading", WorkID: work})
				if err != nil {
					return SessionSaved{}, oplog.Coded("story.status", err)
				}
				from, to := row.Status, "reading"
				if err := s.Log(ctx, "core.side_story", work, []Field{{Name: "status", Old: &from, New: &to}}); err != nil {
					return SessionSaved{}, err
				}
				state.Version, state.Status, out.Moved = int(v), to, true
			}
			out.Story = &state
		}
	}
	added, err := s.q.AddSession(ctx, store.AddSessionParams{
		SessionDate: store.PgDate(p.Date), WorkID: work, PageFrom: int32(p.From), PageTo: int32(p.To),
		IsReread: p.Reread, IsEstimated: p.Estimated, Note: p.Note, LoggedAt: p.LoggedAt,
	})
	if err != nil {
		return SessionSaved{}, oplog.Coded("session.insert", err)
	}
	if err := s.LogInsert(ctx, "core.reading_session", added.ID); err != nil {
		return SessionSaved{}, err
	}
	out.ID, out.Version = added.ID, int(added.Version)
	return out, nil
}

// SessionChange is a checked change to a session. Every field is the whole
// form's value: the fields that really change are the ones logged.
type SessionChange struct {
	Base int
	SessionParams
	NoteSent bool // the note was sent (null or "" clears it)
}

// SessionNow is a session as it is after a save, or as found when it
// changed elsewhere.
type SessionNow struct {
	ID      string
	Version int
	Work    string // the session's work ID, which a change may not move for a volume or a story
}

// ChangeSession saves a change to a session (the edit page). ErrNotFound
// when the session isn't there; on ChangedElsewhere the version as it is now
// comes back with the error. Editing never moves a story's status.
func ChangeSession(ctx context.Context, s *Save, id string, c SessionChange) (SessionNow, error) {
	row, err := s.q.LockSession(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return SessionNow{}, ErrNotFound
	}
	if err != nil {
		return SessionNow{}, oplog.Coded("session.lock", err)
	}
	now := SessionNow{ID: row.ID, Version: int(row.Version), Work: row.WorkID}
	if err := Check(now.Version, c.Base); err != nil {
		return now, err
	}
	work := row.WorkID
	if c.Work != "" {
		work = c.Work
	} else if work, err = workFor(ctx, s, "", c.OtherTitle, c.OtherPages); err != nil {
		return now, err
	}
	note := row.Note
	if c.NoteSent {
		note = c.Note
	}
	old := store.Date(row.SessionDate)
	changed := Changed(
		Field{Name: "session_date", Old: ptr(old.String()), New: ptr(c.Date.String())},
		Field{Name: "work_id", Old: &row.WorkID, New: &work},
		Field{Name: "page_from", Old: ptr(strconv.Itoa(int(row.PageFrom))), New: ptr(strconv.Itoa(c.From))},
		Field{Name: "page_to", Old: ptr(strconv.Itoa(int(row.PageTo))), New: ptr(strconv.Itoa(c.To))},
		Field{Name: "is_reread", Old: ptr(strconv.FormatBool(row.IsReread)), New: ptr(strconv.FormatBool(c.Reread))},
		Field{Name: "is_estimated", Old: ptr(strconv.FormatBool(row.IsEstimated)), New: ptr(strconv.FormatBool(c.Estimated))},
		Field{Name: "note", Old: row.Note, New: note},
	)
	if len(changed) == 0 {
		return now, nil
	}
	v, err := s.q.UpdateSession(ctx, store.UpdateSessionParams{
		SessionDate: store.PgDate(c.Date), WorkID: work, PageFrom: int32(c.From), PageTo: int32(c.To),
		IsReread: c.Reread, IsEstimated: c.Estimated, Note: note, ID: row.ID,
	})
	if err != nil {
		return now, oplog.Coded("session.update", err)
	}
	if err := s.Log(ctx, "core.reading_session", row.ID, changed); err != nil {
		return now, err
	}
	return SessionNow{ID: row.ID, Version: int(v), Work: work}, nil
}

func ptr[T any](v T) *T { return &v }

// StoryStatusNow is a story's status and version.
type StoryStatusNow = StoryState

// ChangeStoryStatus saves a story's status: the answer to "Set Completed?"
// (and later the status control, phase 36). Asking for the status the story
// already has changes nothing and succeeds whatever the version, so a retry
// is harmless. ErrNotFound when the story isn't there; on ChangedElsewhere
// the story as it is now comes back with the error.
func ChangeStoryStatus(ctx context.Context, s *Save, work string, base int, status string) (StoryStatusNow, error) {
	row, err := s.q.LockSideStoryStatus(ctx, work)
	if errors.Is(err, pgx.ErrNoRows) {
		return StoryState{}, ErrNotFound
	}
	if err != nil {
		return StoryState{}, oplog.Coded("story.lock", err)
	}
	now := StoryState{ID: row.WorkID, Version: int(row.Version), Status: row.Status}
	if row.Status == status {
		return now, nil
	}
	if err := Check(now.Version, base); err != nil {
		return now, err
	}
	v, err := s.q.UpdateSideStoryStatus(ctx, store.UpdateSideStoryStatusParams{Status: status, WorkID: row.WorkID})
	if err != nil {
		return now, oplog.Coded("story.status", err)
	}
	if err := s.Log(ctx, "core.side_story", row.WorkID, []Field{{Name: "status", Old: &row.Status, New: &status}}); err != nil {
		return now, err
	}
	return StoryState{ID: row.WorkID, Version: int(v), Status: status}, nil
}
