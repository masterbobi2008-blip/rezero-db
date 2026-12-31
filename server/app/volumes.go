package app

import (
	"context"
	"errors"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Volumes pages (phase 45): two views and four saves. Each save works out
// what to write on the data as it is inside its own transaction (views' plans)
// and answers with the open volume's page as it is afterwards.

// GetVolumesView is the Volumes page.
func (server) GetVolumesView(ctx context.Context, _ api.GetVolumesViewRequestObject) (api.GetVolumesViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetVolumesView200JSONResponse(w.Volumes()), nil
}

// GetVolumeView is one volume's page.
func (server) GetVolumeView(ctx context.Context, req api.GetVolumeViewRequestObject) (api.GetVolumeViewResponseObject, error) {
	n, ok := volumeNumber(req.Number)
	if !ok {
		return nil, views.ErrNotFound
	}
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	v, err := w.Volume(int(n))
	if err != nil {
		return nil, err
	}
	return api.GetVolumeView200JSONResponse(v), nil
}

// volumeDone is what a retry gets again: the words and the undo. The page
// itself is always read fresh.
type volumeDone struct {
	Message     string               `json:"message"`
	Undo        *api.StoryUndo       `json:"undo,omitempty"`
	CoverBefore *api.VolumeCoverFile `json:"coverBefore,omitempty"`
}

// volumeRefusal is a 409 or a 422 with its problem; nil when the save is done.
type volumeRefusal struct {
	status  int
	problem api.Problem
}

func (r *volumeRefusal) conflict() api.VolumeConflictApplicationProblemPlusJSONResponse {
	return api.VolumeConflictApplicationProblemPlusJSONResponse(r.problem)
}

func (r *volumeRefusal) fields() api.ProblemApplicationProblemPlusJSONResponse {
	return api.ProblemApplicationProblemPlusJSONResponse(r.problem)
}

// refusal turns a save's refusal into its answer.
func refusal(ctx context.Context, err error) *volumeRefusal {
	var (
		refused   *views.Refused
		meanwhile *views.Meanwhile
	)
	conflict := func(kind, title, event string) *volumeRefusal {
		return &volumeRefusal{409, logged(ctx, api.Problem{Type: kind, Title: title, Status: 409}, oplog.Warning, event, "", nil)}
	}
	switch {
	case errors.As(err, &refused):
		return &volumeRefusal{422, fieldProblems(ctx, refused.Problems)}
	case errors.As(err, &meanwhile):
		return conflict(typeChangedElsewhere, meanwhile.Words, "save.changed_elsewhere")
	case errors.Is(err, saves.ErrPlaceTaken):
		return conflict(typeChangedElsewhere, "The queue changed on another device. Try again.", "save.changed_elsewhere")
	case errors.Is(err, saves.ErrOpReused):
		return conflict(typeOperationReused, "This operation ID was already used for a different request.", "save.op_reused")
	}
	return nil
}

// volumeSave runs one save of volume n's page. plan is run on the data inside
// the save, after lock.
func volumeSave(ctx context.Context, number, opID string, request any, lock, do func(context.Context, *saves.Save, int) error,
	plan func(*views.World, int) (volumeDone, error),
) (api.VolumeSaved, *volumeRefusal, error) {
	n, ok := volumeNumber(number)
	if !ok {
		return api.VolumeSaved{}, nil, views.ErrNotFound
	}
	if !uuidText.MatchString(opID) {
		return api.VolumeSaved{}, &volumeRefusal{422, fieldProblems(ctx, []api.FieldError{
			{Field: "opId", Code: "bad_format", Message: "Send the operation's ID, made on the device."},
		})}, nil
	}
	done, err := repeatable(ctx, opID, []any{number, request}, func(ctx context.Context, s *saves.Save) (volumeDone, error) {
		if err := lock(ctx, s, int(n)); err != nil {
			return volumeDone{}, err
		}
		data, err := views.LoadFrom(ctx, s.Queries())
		if err != nil {
			return volumeDone{}, err
		}
		out, err := plan(views.Build(data, now()), int(n))
		if err != nil {
			return volumeDone{}, err
		}
		return out, do(ctx, s, int(n))
	})
	if errors.Is(err, saves.ErrNotFound) {
		err = views.ErrNotFound
	}
	if r := refusal(ctx, err); r != nil {
		return api.VolumeSaved{}, r, nil
	}
	if err != nil {
		return api.VolumeSaved{}, nil, err
	}
	w, err := world(ctx)
	if err != nil {
		return api.VolumeSaved{}, nil, err
	}
	v, err := w.Volume(int(n))
	return api.VolumeSaved{Message: done.Message, Undo: done.Undo, CoverBefore: done.CoverBefore, Volume: v}, nil, err
}

func lockTheQueue(ctx context.Context, s *saves.Save, _ int) error { return saves.LockQueue(ctx, s) }

// ChangeVolume saves a volume's own values.
func (server) ChangeVolume(ctx context.Context, req api.ChangeVolumeRequestObject) (api.ChangeVolumeResponseObject, error) {
	b := req.Body
	var p views.VolumePlan
	out, refused, err := volumeSave(ctx, req.Number, b.OpId, []any{"volume", b.Start, b.Values}, saves.LockVolume,
		func(ctx context.Context, s *saves.Save, n int) error {
			return saves.ChangeVolume(ctx, s, n, saves.VolumeFacts(p.Old), saves.VolumeFacts(p.New))
		},
		func(w *views.World, n int) (volumeDone, error) {
			var err error
			p, err = w.PlanVolumeChange(n, b.Start, b.Values)
			return volumeDone{Message: "Saved"}, err
		})
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.ChangeVolume409ApplicationProblemPlusJSONResponse{VolumeConflictApplicationProblemPlusJSONResponse: refused.conflict()}, nil
	case refused != nil:
		return api.ChangeVolume422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.ChangeVolume200JSONResponse(out), nil
}

// SetVolumeQueued adds a volume to the queue, or takes it out again (Undo).
func (server) SetVolumeQueued(ctx context.Context, req api.SetVolumeQueuedRequestObject) (api.SetVolumeQueuedResponseObject, error) {
	b := req.Body
	var p views.QueuePlan
	out, refused, err := volumeSave(ctx, req.Number, b.OpId, []any{"queued", b.Queued}, lockTheQueue,
		func(ctx context.Context, s *saves.Save, _ int) error {
			if p.Remove != "" {
				return saves.RemoveFromQueue(ctx, s, p.Remove)
			}
			if !p.Add {
				return nil
			}
			_, err := saves.AddToQueue(ctx, s, p.Work, p.Key)
			return err
		},
		func(w *views.World, n int) (volumeDone, error) {
			var err error
			p, err = w.PlanVolumeQueued(n, b.Queued)
			return volumeDone{Message: p.Message}, err
		})
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.SetVolumeQueued409ApplicationProblemPlusJSONResponse{VolumeConflictApplicationProblemPlusJSONResponse: refused.conflict()}, nil
	case refused != nil:
		return api.SetVolumeQueued422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.SetVolumeQueued200JSONResponse(out), nil
}

// SetVolumeCover sets, changes or removes a volume's cover (phase 76). Undo is
// the same request with the cover there was before.
func (server) SetVolumeCover(ctx context.Context, req api.SetVolumeCoverRequestObject) (api.SetVolumeCoverResponseObject, error) {
	b := req.Body
	file := ""
	if b.File != nil {
		if p := missingFile(ctx, *b.File); p != nil {
			return api.SetVolumeCover422ApplicationProblemPlusJSONResponse{
				ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(*p),
			}, nil
		}
		file = strings.ToLower(*b.File)
	}
	var p views.CoverPlan
	out, refused, err := volumeSave(ctx, req.Number, b.OpId, []any{"cover", file}, saves.LockVolume,
		func(ctx context.Context, s *saves.Save, _ int) error {
			return saves.SetVolumeCover(ctx, s, p.Book, p.Old, p.New)
		},
		func(w *views.World, n int) (volumeDone, error) {
			var err error
			p, err = w.PlanVolumeCover(n, file)
			return volumeDone{Message: p.Message, CoverBefore: p.Before()}, err
		})
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.SetVolumeCover409ApplicationProblemPlusJSONResponse{VolumeConflictApplicationProblemPlusJSONResponse: refused.conflict()}, nil
	case refused != nil:
		return api.SetVolumeCover422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.SetVolumeCover200JSONResponse(out), nil
}

// movesStory is the save both a story's move and its undo make.
func movesStory(ctx context.Context, number, opID string, request any, plan func(*views.World, int) (views.PlacePlan, error)) (api.VolumeSaved, *volumeRefusal, error) {
	var p views.PlacePlan
	return volumeSave(ctx, number, opID, request, lockTheQueue,
		func(ctx context.Context, s *saves.Save, _ int) error {
			if !p.Changes() {
				return nil
			}
			return saves.PlaceStory(ctx, s, p.Work, saves.Place(p.Old), saves.Place(p.New))
		},
		func(w *views.World, n int) (volumeDone, error) {
			var err error
			p, err = plan(w, n)
			return volumeDone{Message: p.Message, Undo: p.Undo()}, err
		})
}

func orNone(n *int) int {
	if n == nil {
		return 0
	}
	return *n
}

// PlaceStory moves a story to another volume, or adds one.
func (server) PlaceStory(ctx context.Context, req api.PlaceStoryRequestObject) (api.PlaceStoryResponseObject, error) {
	b := req.Body
	if !uuidText.MatchString(b.Story) {
		return nil, views.ErrNotFound
	}
	var c checker
	for field, n := range map[string]*int{"from": b.From, "to": b.To} {
		if n != nil && (*n < 1 || *n > 1000) {
			c.add(field, "out_of_range", "Send a volume's number, or null for no volume.")
		}
	}
	if len(c.errs) > 0 {
		return api.PlaceStory422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	out, refused, err := movesStory(ctx, req.Number, b.OpId, []any{"move", b.Story, b.From, b.To},
		func(w *views.World, n int) (views.PlacePlan, error) {
			return w.PlanMove(n, b.Story, orNone(b.From), orNone(b.To))
		})
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.PlaceStory409ApplicationProblemPlusJSONResponse{VolumeConflictApplicationProblemPlusJSONResponse: refused.conflict()}, nil
	case refused != nil:
		return api.PlaceStory422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.PlaceStory200JSONResponse(out), nil
}

// PutStoryBack is the undo of a move or an add.
func (server) PutStoryBack(ctx context.Context, req api.PutStoryBackRequestObject) (api.PutStoryBackResponseObject, error) {
	b := req.Body
	if !uuidText.MatchString(b.Undo.Story) {
		return nil, views.ErrNotFound
	}
	out, refused, err := movesStory(ctx, req.Number, b.OpId, []any{"back", b.Undo},
		func(w *views.World, n int) (views.PlacePlan, error) { return w.PlanPutBack(n, b.Undo) })
	out.Undo = nil // an undo has none of its own
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.PutStoryBack409ApplicationProblemPlusJSONResponse{VolumeConflictApplicationProblemPlusJSONResponse: refused.conflict()}, nil
	case refused != nil:
		return api.PutStoryBack422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.PutStoryBack200JSONResponse(out), nil
}
