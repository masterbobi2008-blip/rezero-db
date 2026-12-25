package app

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Story page's saves (phase 34): "Confirm entry", Delete and its Undo.
// The rules are saves' (03, "Story form rules"); these check the request,
// make the retry safe and turn a refusal into its 409.

// Problem types of the two other ways a story save is refused.
const (
	typeStoryBlocked = "urn:rezero-db:problem:story-blocked"
	typeNameTaken    = "urn:rezero-db:problem:name-taken"
)

// storyConflict is the 409 of a story save: changed elsewhere (with the
// version now), an operation ID used for another request, something in the
// way, or the name taken.
func storyConflict(ctx context.Context, err error) (api.StoryConflict, bool) {
	var (
		changed *saves.ChangedElsewhere
		blocked *saves.StoryBlocked
		p       api.Problem
	)
	switch {
	case errors.As(err, &changed):
		ce := changedElsewhere(ctx, changed.Version)
		return api.StoryConflict{
			Type: ce.Type, Title: ce.Title, Status: ce.Status, Detail: ce.Detail, ErrorId: ce.ErrorId, CurrentVersion: &ce.CurrentVersion,
		}, true
	case errors.Is(err, saves.ErrOpReused):
		p = api.Problem{Type: typeOperationReused, Title: "This operation ID was already used for a different request.", Status: 409}
		p = logged(ctx, p, oplog.Warning, "save.op_reused", "", nil)
	case errors.As(err, &blocked):
		_, words := views.Blockers(blocked.Sessions, blocked.Queued, blocked.Files)
		p = api.Problem{Type: typeStoryBlocked, Title: "This story can’t be deleted.", Status: 409, Detail: words}
		p = logged(ctx, p, oplog.Warning, "save.story_blocked", "", nil)
	case errors.Is(err, saves.ErrNameTaken):
		p = api.Problem{Type: typeNameTaken, Title: "Another story has that name now.", Status: 409}
		p = logged(ctx, p, oplog.Warning, "save.name_taken", "", nil)
	default:
		return api.StoryConflict{}, false
	}
	return api.StoryConflict{Type: p.Type, Title: p.Title, Status: p.Status, Detail: p.Detail, ErrorId: p.ErrorId}, true
}

// storySave runs fn as one save with the time limit of every database call.
func storySave(ctx context.Context, fn func(context.Context, *saves.Save) error) error {
	pool, err := database.Pool()
	if err != nil {
		return oplog.Coded("story.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	return saves.Run(ctx, pool, fn)
}

// ConfirmSideStory is "Confirm entry".
func (server) ConfirmSideStory(ctx context.Context, req api.ConfirmSideStoryRequestObject) (api.ConfirmSideStoryResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	var c checker
	c.baseVersion(req.Body.BaseVersion)
	if len(c.errs) > 0 {
		return api.ConfirmSideStory422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	var done saves.StoryConfirmed
	err := storySave(ctx, func(ctx context.Context, s *saves.Save) error {
		var err error
		done, err = saves.ConfirmStory(ctx, s, req.Id, req.Body.BaseVersion)
		return err
	})
	if conflict, ok := storyConflict(ctx, err); ok {
		return api.ConfirmSideStory409ApplicationProblemPlusJSONResponse(conflict), nil
	}
	if err != nil {
		return nil, err
	}
	return api.ConfirmSideStory200JSONResponse{Id: done.Work, Version: done.Version}, nil
}

// repeatable runs a delete or a restore once: a second request with the same
// operation ID gets the first answer back and writes nothing.
func repeatable[T any](ctx context.Context, opID string, request any, do func(context.Context, *saves.Save) (T, error)) (T, error) {
	var out T
	fp, err := fingerprint(request)
	if err != nil {
		return out, err
	}
	err = storySave(ctx, func(ctx context.Context, s *saves.Save) error {
		r, found, err := saves.Replayed(ctx, s, opID, fp)
		if err != nil {
			return err
		}
		if found {
			if err := json.Unmarshal(r.Answer, &out); err != nil {
				return oplog.Coded("story.replay", err)
			}
			return nil
		}
		if out, err = do(ctx, s); err != nil {
			return err
		}
		answer, err := json.Marshal(out)
		if err != nil {
			return oplog.Coded("story.marshal", err)
		}
		return saves.RememberOp(ctx, s, opID, fp, 200, answer)
	})
	return out, err
}

type storyRequest struct {
	Op      string
	ID      string
	Version int
}

// DeleteSideStory puts a story in the Trash, safe to repeat.
func (server) DeleteSideStory(ctx context.Context, req api.DeleteSideStoryRequestObject) (api.DeleteSideStoryResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	base := int(req.Params.BaseVersion)
	var c checker
	c.baseVersion(base)
	if !uuidText.MatchString(req.Params.OpId) {
		c.add("opId", "bad_format", "Send the operation's ID, made on the device.")
	}
	if len(c.errs) > 0 {
		return api.DeleteSideStory422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	out, err := repeatable(ctx, req.Params.OpId, storyRequest{"story.delete", req.Id, base},
		func(ctx context.Context, s *saves.Save) (api.StoryDeleted, error) {
			v, err := saves.DeleteStory(ctx, s, req.Id, base)
			return api.StoryDeleted{Id: req.Id, Version: v, Message: views.StoryDeletedWords}, err
		})
	if conflict, ok := storyConflict(ctx, err); ok {
		return api.DeleteSideStory409ApplicationProblemPlusJSONResponse(conflict), nil
	}
	if err != nil {
		return nil, err
	}
	return api.DeleteSideStory200JSONResponse(out), nil
}

// RestoreSideStory is the Undo of a delete, safe to repeat.
func (server) RestoreSideStory(ctx context.Context, req api.RestoreSideStoryRequestObject) (api.RestoreSideStoryResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	base := int(req.Body.BaseVersion)
	var c checker
	c.baseVersion(base)
	if !uuidText.MatchString(req.Body.OpId) {
		c.add("opId", "bad_format", "Send the operation's ID, made on the device.")
	}
	if len(c.errs) > 0 {
		return api.RestoreSideStory422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	out, err := repeatable(ctx, req.Body.OpId, storyRequest{"story.restore", req.Id, base},
		func(ctx context.Context, s *saves.Save) (api.StoryRestored, error) {
			v, err := saves.RestoreStory(ctx, s, req.Id, base)
			return api.StoryRestored{Id: req.Id, Version: v, Message: views.StoryRestoredWords}, err
		})
	if conflict, ok := storyConflict(ctx, err); ok {
		return api.RestoreSideStory409ApplicationProblemPlusJSONResponse(conflict), nil
	}
	if err != nil {
		return nil, err
	}
	return api.RestoreSideStory200JSONResponse(out), nil
}
