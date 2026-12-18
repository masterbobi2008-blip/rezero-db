package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// Log reading's routes (phase 25, D8): the opening view, the preview, the
// save (safe to repeat), the edit page and its save, and the status answer
// to "Set Completed?". The rules live in views.LogCheck and the writes in
// saves; this file reads the request, runs the two and words the answer.

// typeOperationReused is the problem of an operation ID that came back with
// a different request.
const typeOperationReused = "urn:rezero-db:problem:operation-reused"

// loadData reads every row the views need.
func loadData(ctx context.Context) (*views.Data, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("views.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	return views.Load(ctx, pool)
}

// worldWithout is the world for a form that edits a session (or any form
// when id is empty): the session's own pages are left out, so they aren't
// counted twice. ErrNotFound when there is no such session.
func worldWithout(ctx context.Context, id string) (*views.World, views.Session, error) {
	d, err := loadData(ctx)
	if err != nil {
		return nil, views.Session{}, err
	}
	var s views.Session
	if id != "" {
		if !uuidText.MatchString(id) {
			return nil, views.Session{}, views.ErrNotFound
		}
		var ok bool
		if d, s, ok = views.WithoutSession(d, id); !ok {
			return nil, views.Session{}, views.ErrNotFound
		}
	}
	return views.Build(d, now()), s, nil
}

// GetLogView is Log reading, opened.
func (server) GetLogView(ctx context.Context, req api.GetLogViewRequestObject) (api.GetLogViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	var story, volume string
	if req.Params.Story != nil {
		story = *req.Params.Story
	}
	if req.Params.Volume != nil {
		volume = *req.Params.Volume
	}
	v, err := w.LogView(story, volume)
	if err != nil {
		return nil, err
	}
	return api.GetLogView200JSONResponse(v), nil
}

// --- Reading the form ---------------------------------------------------------------------

// Limits the contract states for the form's text (a longer value is refused).
const (
	maxWorkRef    = 64
	maxPageText   = 20
	maxDateText   = 10
	maxTitleText  = 200
	maxEditingRef = 64
)

func orEmpty(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func isTrue(b *bool) bool { return b != nil && *b }

// text checks a form's text against the contract's limit and zero-byte rule.
func (c *checker) formText(field string, s *string, limit int) string {
	v := orEmpty(s)
	switch {
	case utf8.RuneCountInString(v) > limit:
		c.add(field, "too_long", "Keep it to "+itoa(limit)+" characters.")
	case strings.ContainsRune(v, 0):
		c.add(field, "not_text", "This text holds a character that can't be stored (a zero byte): remove it.")
	}
	return v
}

func itoa(n int) string { b, _ := json.Marshal(n); return string(b) }

// logForm reads the form's fields, naming every one that breaks the
// contract's limits (never one that is only half-typed: that is a message of
// the answer).
func (c *checker) logForm(work string, from, to *string, mode *api.DateMode, otherDate *string, reread, estimated *bool, otherTitle, otherPages *string) views.LogForm {
	f := views.LogForm{Work: work, DateMode: "today", Reread: isTrue(reread), Estimated: isTrue(estimated)}
	if utf8.RuneCountInString(work) > maxWorkRef || work == "" {
		c.add("work", "out_of_range", "Name the item.")
	}
	f.From, f.To = c.formText("from", from, maxPageText), c.formText("to", to, maxPageText)
	f.OtherDate = c.formText("otherDate", otherDate, maxDateText)
	f.OtherTitle = c.formText("otherTitle", otherTitle, maxTitleText)
	f.OtherPages = c.formText("otherPages", otherPages, maxPageText)
	if mode != nil {
		if !mode.Valid() {
			c.add("dateMode", "out_of_range", "Use today, yesterday or other.")
		} else {
			f.DateMode = string(*mode)
		}
	}
	return f
}

// invalidFields turns the preview's messages into a 422's field errors. The
// words are the page's own; the code is one for the form's own rules.
func invalidFields(f views.LogForm, p api.LogPreview) []api.FieldError {
	var out []api.FieldError
	add := func(field string, msg *string) {
		if msg != nil {
			out = append(out, api.FieldError{Field: field, Code: "invalid", Message: *msg})
		}
	}
	add("from", p.Errors.From)
	add("to", p.Errors.To)
	date := "dateMode"
	if f.DateMode == "other" {
		date = "otherDate"
	}
	add(date, p.Errors.Date)
	add("otherTitle", p.Errors.Title)
	add("otherPages", p.Errors.Pages)
	if len(out) == 0 { // not allowed to save, with no message of its own
		out = append(out, api.FieldError{Field: "to", Code: "invalid", Message: "Enter the page you reached."})
	}
	return out
}

// --- The preview --------------------------------------------------------------------------

// PreviewLog answers the form as it stands.
func (server) PreviewLog(ctx context.Context, req api.PreviewLogRequestObject) (api.PreviewLogResponseObject, error) {
	b := req.Body
	var c checker
	form := c.logForm(b.Work, b.From, b.To, b.DateMode, b.OtherDate, b.Reread, b.Estimated, b.OtherTitle, b.OtherPages)
	form.Offline, form.Tried = isTrue(b.Offline), isTrue(b.Tried)
	editing := c.formText("editing", b.Editing, maxEditingRef)
	if len(c.errs) > 0 {
		return api.PreviewLog422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	w, _, err := worldWithout(ctx, editing)
	if err != nil {
		return nil, err
	}
	preview, _, err := w.LogCheck(form, editing != "")
	if err != nil {
		return nil, err
	}
	return api.PreviewLog200JSONResponse(preview), nil
}

// --- Logging a session ------------------------------------------------------------------------

// fingerprint says whether two requests are the same one: a hash of the
// request as read, never stored with anything readable.
func fingerprint(v any) (string, error) {
	b, err := json.Marshal(v)
	if err != nil {
		return "", oplog.Coded("op.fingerprint", err)
	}
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:]), nil
}

// loggedAtSlack is how far ahead of the server's clock a device's "logged at"
// may be (clocks differ a little).
const loggedAtSlack = 10 * time.Minute

// checkLoggedAt reads the time a device says it logged a session (D15 N1) and
// returns it as UTC text for the database, or the field error's code and
// message. It may not be after the server's time plus ten minutes, and not
// before the journey began (in Sofia's calendar).
func checkLoggedAt(raw string, at time.Time, start calendar.Date) (text, code, message string) {
	t, err := time.Parse(time.RFC3339Nano, raw)
	if err != nil {
		return "", "bad_format", `Send the time as the device read it, such as "2026-12-19T21:50:03Z".`
	}
	if t.After(at.Add(loggedAtSlack)) || calendar.InSofia(t).Before(start) {
		return "", "out_of_range", "Send the time this was logged on the device."
	}
	return t.UTC().Format(time.RFC3339Nano), "", ""
}

// errNotSaved stops a save's transaction when the form needs fixing.
var errNotSaved = errors.New("app: the form needs fixing")

// LogSession logs a session, safe to repeat (D15 N1).
func (server) LogSession(ctx context.Context, req api.LogSessionRequestObject) (api.LogSessionResponseObject, error) {
	b := req.Body
	var c checker
	form := c.logForm(b.Work, b.From, b.To, b.DateMode, b.OtherDate, b.Reread, b.Estimated, b.OtherTitle, b.OtherPages)
	form.Tried = true // an empty "Pages to" says so
	note := c.note("notes", b.Notes)
	if !uuidText.MatchString(b.OpId) {
		c.add("opId", "bad_format", "Send the operation's ID, made on the device.")
	}
	if len(c.errs) > 0 {
		return api.LogSession422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	fp, err := fingerprint(b)
	if err != nil {
		return nil, err
	}
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("session.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()

	var (
		replay  *saves.Replay
		invalid []api.FieldError
		saved   api.ReadingSessionSaved
	)
	err = saves.Run(ctx, pool, func(ctx context.Context, s *saves.Save) error {
		if r, found, err := saves.Replayed(ctx, s, b.OpId, fp); err != nil || found {
			if found {
				replay = &r
			}
			return err
		}
		w, _, err := worldWithout(ctx, "")
		if err != nil {
			return err
		}
		preview, draft, err := w.LogCheck(form, false)
		if err != nil {
			return err
		}
		if !preview.SaveAllowed {
			invalid = invalidFields(form, preview)
			return errNotSaved
		}
		var loggedAt *string
		if b.LoggedAt != nil {
			text, code, message := checkLoggedAt(*b.LoggedAt, now(), w.JourneyStart())
			if code != "" {
				invalid = []api.FieldError{{Field: "loggedAt", Code: code, Message: message}}
				return errNotSaved
			}
			loggedAt = &text
		}
		done, err := saves.LogSession(ctx, s, saves.SessionParams{
			Work: draft.Work, OtherTitle: draft.OtherTitle, OtherPages: draft.OtherPages, Date: draft.Date,
			From: draft.From, To: draft.To, Reread: draft.Reread, Estimated: draft.Estimated, Note: note,
			LoggedAt: loggedAt,
		})
		if err != nil {
			return err
		}
		saved = sessionSaved(draft, done)
		answer, err := json.Marshal(saved)
		if err != nil {
			return oplog.Coded("session.marshal", err)
		}
		return saves.RememberOp(ctx, s, b.OpId, fp, 201, answer)
	})
	switch {
	case errors.Is(err, errNotSaved):
		return api.LogSession422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, invalid)),
		}, nil
	case errors.Is(err, saves.ErrOpReused):
		p := logged(ctx, api.Problem{
			Type: typeOperationReused, Title: "This operation ID was already used for a different session.", Status: 409,
		}, oplog.Warning, "save.op_reused", "", nil)
		return api.LogSession409ApplicationProblemPlusJSONResponse(p), nil
	case err != nil:
		return nil, err
	}
	if replay != nil {
		if err := json.Unmarshal(replay.Answer, &saved); err != nil {
			return nil, oplog.Coded("session.replay", err)
		}
	}
	return api.LogSession201JSONResponse(saved), nil
}

// sessionSaved words what logging did.
func sessionSaved(d views.LogDraft, done saves.SessionSaved) api.ReadingSessionSaved {
	message, completed := d.SavedWords()
	out := api.ReadingSessionSaved{Id: done.ID, Version: done.Version, Message: message, AskCompleted: d.ReachesEnd}
	if d.ReachesEnd {
		out.CompletedMessage = &completed
	}
	if done.Story != nil {
		out.Story = &api.LogStoryState{Id: done.Story.ID, Version: done.Story.Version, Status: api.StoryStatus(done.Story.Status)}
	}
	if d.BarFrom != nil && d.BarTo != nil {
		from, to := wire.NewDecimal(*d.BarFrom), wire.NewDecimal(*d.BarTo)
		out.BarFrom, out.BarTo = &from, &to
	}
	return out
}

// --- Editing a session --------------------------------------------------------------------------

// GetReadingSession opens a logged session for editing.
func (server) GetReadingSession(ctx context.Context, req api.GetReadingSessionRequestObject) (api.GetReadingSessionResponseObject, error) {
	w, s, err := worldWithout(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	v, err := w.ReadingSessionView(s)
	if err != nil {
		return nil, err
	}
	return api.GetReadingSession200JSONResponse(v), nil
}

// ChangeReadingSession saves a change to a logged session. The item can't
// change; editing never moves a story's status.
func (server) ChangeReadingSession(ctx context.Context, req api.ChangeReadingSessionRequestObject) (api.ChangeReadingSessionResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	var c checker
	c.baseVersion(b.BaseVersion)
	form := c.logForm(b.Work, b.From, b.To, b.DateMode, b.OtherDate, b.Reread, b.Estimated, b.OtherTitle, b.OtherPages)
	form.Tried = true
	note := c.note("notes", b.Notes)
	if len(c.errs) > 0 {
		return api.ChangeReadingSession422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	w, was, err := worldWithout(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	current, _ := w.FormOf(was)
	if form.Work != current.Work {
		return api.ChangeReadingSession422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, []api.FieldError{
				{Field: "work", Code: "invalid", Message: "The item can't be changed. Log the pages again under the other item instead."},
			})),
		}, nil
	}
	preview, draft, err := w.LogCheck(form, true)
	if err != nil {
		return nil, err
	}
	if !preview.SaveAllowed {
		return api.ChangeReadingSession422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, invalidFields(form, preview))),
		}, nil
	}

	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("session.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	var now saves.SessionNow
	err = saves.Run(ctx, pool, func(ctx context.Context, s *saves.Save) error {
		var err error
		now, err = saves.ChangeSession(ctx, s, req.Id, saves.SessionChange{
			Base: b.BaseVersion, NoteSent: b.Notes.Sent(),
			SessionParams: saves.SessionParams{
				Work: draft.Work, OtherTitle: draft.OtherTitle, OtherPages: draft.OtherPages, Date: draft.Date,
				From: draft.From, To: draft.To, Reread: draft.Reread, Estimated: draft.Estimated, Note: note,
			},
		})
		return err
	})
	var conflict *saves.ChangedElsewhere
	if errors.As(err, &conflict) {
		return api.ChangeReadingSession409ApplicationProblemPlusJSONResponse(changedElsewhere(ctx, conflict.Version)), nil
	}
	if err != nil {
		return nil, err
	}
	return api.ChangeReadingSession200JSONResponse{Id: now.ID, Version: now.Version, Message: views.ChangedWords}, nil
}

// --- "Set Completed?" -----------------------------------------------------------------------------

// ChangeSideStoryStatus saves a story's status.
func (server) ChangeSideStoryStatus(ctx context.Context, req api.ChangeSideStoryStatusRequestObject) (api.ChangeSideStoryStatusResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	var c checker
	c.baseVersion(b.BaseVersion)
	if !b.Status.Valid() {
		c.add("status", "out_of_range", "Use upcoming, reading, completed, bypassed or dropped.")
	}
	if len(c.errs) > 0 {
		return api.ChangeSideStoryStatus422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("story.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	var now saves.StoryStatusNow
	err = saves.Run(ctx, pool, func(ctx context.Context, s *saves.Save) error {
		var err error
		now, err = saves.ChangeStoryStatus(ctx, s, req.Id, b.BaseVersion, string(b.Status))
		return err
	})
	var conflict *saves.ChangedElsewhere
	if errors.As(err, &conflict) {
		return api.ChangeSideStoryStatus409ApplicationProblemPlusJSONResponse(changedElsewhere(ctx, conflict.Version)), nil
	}
	if err != nil {
		return nil, err
	}
	return api.ChangeSideStoryStatus200JSONResponse{Id: now.ID, Version: now.Version, Status: api.StoryStatus(now.Status)}, nil
}
