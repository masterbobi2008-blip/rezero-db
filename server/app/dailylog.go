package app

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Daily Log's routes (phase 28, D10): the view, the diary's pages, and
// the delete and restore that go with its Undo and Trash. The words and
// numbers are views.World's; the writes are saves'.

// GetDailyLogView is the Daily Log, opened.
func (server) GetDailyLogView(ctx context.Context, _ api.GetDailyLogViewRequestObject) (api.GetDailyLogViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetDailyLogView200JSONResponse(w.DailyLog()), nil
}

// GetDailyLogDiary is a page of one month's diary.
func (server) GetDailyLogDiary(ctx context.Context, req api.GetDailyLogDiaryRequestObject) (api.GetDailyLogDiaryResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	page, err := w.DiaryPage(req.Params.Month, orEmpty(req.Params.Before), orEmpty(req.Params.Through))
	if err != nil {
		return nil, err
	}
	return api.GetDailyLogDiary200JSONResponse(page), nil
}

// sessionConflict is the 409 of a delete or a restore: the session changed
// elsewhere (with its version now), or the operation ID was used for another
// request (without one).
func sessionConflict(ctx context.Context, version *int) api.SessionConflict {
	if version == nil {
		p := logged(ctx, api.Problem{
			Type: typeOperationReused, Title: "This operation ID was already used for a different request.", Status: 409,
		}, oplog.Warning, "save.op_reused", "", nil)
		return api.SessionConflict{Type: p.Type, Title: p.Title, Status: p.Status, ErrorId: p.ErrorId}
	}
	ce := changedElsewhere(ctx, *version)
	return api.SessionConflict{
		Type: ce.Type, Title: ce.Title, Status: ce.Status, Detail: ce.Detail, ErrorId: ce.ErrorId, CurrentVersion: version,
	}
}

// trashPurged logs the clean-up of the Trash (a count only), after the save
// committed.
func trashPurged(ctx context.Context, n int) {
	if n > 0 {
		oplog.Record(ctx, oplog.Line{Level: oplog.Info, Event: "trash.purged", Cause: "removed " + strconv.Itoa(n)})
	}
}

// DeleteReadingSession puts a session in the Trash, safe to repeat. It
// never moves a story's status.
func (server) DeleteReadingSession(ctx context.Context, req api.DeleteReadingSessionRequestObject) (api.DeleteReadingSessionResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	var c checker
	c.baseVersion(int(req.Params.BaseVersion))
	if !uuidText.MatchString(req.Params.OpId) {
		c.add("opId", "bad_format", "Send the operation's ID, made on the device.")
	}
	if len(c.errs) > 0 {
		return api.DeleteReadingSession422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	fp, err := fingerprint(struct {
		Op      string
		ID      string
		Version int
	}{"delete", req.Id, int(req.Params.BaseVersion)})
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
		replay *saves.Replay
		done   saves.SessionDeleted
		out    api.SessionDeleted
	)
	err = saves.Run(ctx, pool, func(ctx context.Context, s *saves.Save) error {
		if r, found, err := saves.Replayed(ctx, s, req.Params.OpId, fp); err != nil || found {
			if found {
				replay = &r
			}
			return err
		}
		var err error
		if done, err = saves.DeleteSession(ctx, s, req.Id, int(req.Params.BaseVersion)); err != nil {
			return err
		}
		out = api.SessionDeleted{Id: done.ID, Version: done.Version, Message: views.DeletedWords}
		answer, err := json.Marshal(out)
		if err != nil {
			return oplog.Coded("session.marshal", err)
		}
		return saves.RememberOp(ctx, s, req.Params.OpId, fp, 200, answer)
	})
	var conflict *saves.ChangedElsewhere
	switch {
	case errors.As(err, &conflict):
		return api.DeleteReadingSession409ApplicationProblemPlusJSONResponse(sessionConflict(ctx, &conflict.Version)), nil
	case errors.Is(err, saves.ErrOpReused):
		return api.DeleteReadingSession409ApplicationProblemPlusJSONResponse(sessionConflict(ctx, nil)), nil
	case err != nil:
		return nil, err
	}
	if replay != nil {
		if err := json.Unmarshal(replay.Answer, &out); err != nil {
			return nil, oplog.Coded("session.replay", err)
		}
	}
	trashPurged(ctx, done.Purged)
	return api.DeleteReadingSession200JSONResponse(out), nil
}

// RestoreReadingSession brings a session back from the Trash, safe to
// repeat. An overlap with a session logged since never stops it: the
// answer's words say so.
func (server) RestoreReadingSession(ctx context.Context, req api.RestoreReadingSessionRequestObject) (api.RestoreReadingSessionResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	var c checker
	c.baseVersion(int(b.BaseVersion))
	if !uuidText.MatchString(b.OpId) {
		c.add("opId", "bad_format", "Send the operation's ID, made on the device.")
	}
	if len(c.errs) > 0 {
		return api.RestoreReadingSession422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	fp, err := fingerprint(struct {
		Op      string
		ID      string
		Version int
	}{"restore", req.Id, int(b.BaseVersion)})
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
		replay *saves.Replay
		done   saves.SessionRestored
		out    api.SessionRestored
	)
	err = saves.Run(ctx, pool, func(ctx context.Context, s *saves.Save) error {
		if r, found, err := saves.Replayed(ctx, s, b.OpId, fp); err != nil || found {
			if found {
				replay = &r
			}
			return err
		}
		var err error
		if done, err = saves.RestoreSession(ctx, s, req.Id, int(b.BaseVersion)); err != nil {
			return err
		}
		out = api.SessionRestored{Id: done.ID, Version: done.Version, Message: views.RestoredWords}
		if done.Overlap != nil {
			// Only the item's title is needed: the committed state has it already.
			w, _, err := worldWithout(ctx, "")
			if err != nil {
				return err
			}
			out.Overlaps = true
			out.Message = w.RestoredMessage(done.Work, done.Overlap.From, done.Overlap.To, true)
		}
		answer, err := json.Marshal(out)
		if err != nil {
			return oplog.Coded("session.marshal", err)
		}
		return saves.RememberOp(ctx, s, b.OpId, fp, 200, answer)
	})
	var conflict *saves.ChangedElsewhere
	switch {
	case errors.As(err, &conflict):
		return api.RestoreReadingSession409ApplicationProblemPlusJSONResponse(sessionConflict(ctx, &conflict.Version)), nil
	case errors.Is(err, saves.ErrOpReused):
		return api.RestoreReadingSession409ApplicationProblemPlusJSONResponse(sessionConflict(ctx, nil)), nil
	case err != nil:
		return nil, err
	}
	if replay != nil {
		if err := json.Unmarshal(replay.Answer, &out); err != nil {
			return nil, oplog.Coded("session.replay", err)
		}
	}
	trashPurged(ctx, done.Purged)
	return api.RestoreReadingSession200JSONResponse(out), nil
}
