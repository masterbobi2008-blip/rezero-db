package app

import (
	"context"
	"errors"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Characters page (phase 54): its view, the picture of a merge, and the
// saves. An ID that isn't a name he knows, malformed ones and unmet ones
// included, gets the same plain "not found".

// The names' limits the contract states.
const (
	maxOtherNamesText = 2000
	maxStampText      = 64
)

// GetLocationsView is the Locations page (phase 56).
func (server) GetLocationsView(ctx context.Context, _ api.GetLocationsViewRequestObject) (api.GetLocationsViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetLocationsView200JSONResponse(w.Locations()), nil
}

// GetCampsView is the Camps page (phase 58).
func (server) GetCampsView(ctx context.Context, _ api.GetCampsViewRequestObject) (api.GetCampsViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetCampsView200JSONResponse(w.Camps()), nil
}

// GetCharactersView is the Characters page.
func (server) GetCharactersView(ctx context.Context, _ api.GetCharactersViewRequestObject) (api.GetCharactersViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetCharactersView200JSONResponse(w.Characters()), nil
}

// PreviewNameMerge is the picture of a merge; nothing is saved.
func (server) PreviewNameMerge(ctx context.Context, req api.PreviewNameMergeRequestObject) (api.PreviewNameMergeResponseObject, error) {
	var c checker
	c.queueText("from", req.Body.From, maxWorkRef)
	c.queueText("into", req.Body.Into, maxWorkRef)
	bad := func(errs []api.FieldError) api.PreviewNameMergeResponseObject {
		return api.PreviewNameMerge422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, errs)),
		}
	}
	if len(c.errs) > 0 {
		return bad(c.errs), nil
	}
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	out, err := w.NameMerge(req.Body.From, req.Body.Into)
	var wrong *views.Refused
	if errors.As(err, &wrong) {
		return bad(wrong.Problems), nil
	}
	if err != nil {
		return nil, err
	}
	return api.PreviewNameMerge200JSONResponse(out), nil
}

// nameSave is one save of a name: its operation, what it was asked, the rows
// to lock and the plan.
type nameSave struct {
	c       checker
	opID    string
	request []any
	lock    []string
	plan    func(*views.World) (views.NamePlan, error)
}

// run makes the save; refused is its 409, bad its 422.
func (b *nameSave) run(ctx context.Context) (out api.NameSaved, refused *api.NameRefused, bad *api.Problem, err error) {
	b.c.opID("opId", b.opID)
	if len(b.c.errs) > 0 {
		p := fieldProblems(ctx, b.c.errs)
		return out, nil, &p, nil
	}
	out, err = repeatable(ctx, b.opID, b.request, func(ctx context.Context, s *saves.Save) (api.NameSaved, error) {
		if len(b.lock) > 0 {
			if err := saves.LockNames(ctx, s, b.lock...); err != nil {
				return api.NameSaved{}, err
			}
		}
		w, err := formWorld(ctx, s)
		if err != nil {
			return api.NameSaved{}, err
		}
		plan, err := b.plan(w)
		if err != nil {
			return api.NameSaved{}, err
		}
		id, err := saves.SaveName(ctx, s, plan)
		if err != nil {
			return api.NameSaved{}, err
		}
		return plan.Saved(id), nil
	})
	var (
		conflict *views.NameConflict
		wrong    *views.Refused
	)
	switch {
	case err == nil:
		return out, nil, nil, nil
	case errors.Is(err, saves.ErrNotFound):
		return out, nil, nil, views.ErrNotFound
	case errors.As(err, &wrong):
		p := fieldProblems(ctx, wrong.Problems)
		return out, nil, &p, nil
	case errors.As(err, &conflict):
		return out, nameRefused(ctx, conflict), nil, nil
	case errors.Is(err, saves.ErrNameTaken):
		// Another device took the name in the same moment.
		return out, nameRefused(ctx, &views.NameConflict{}), nil, nil
	case errors.Is(err, saves.ErrOpReused):
		p := logged(ctx, api.Problem{Type: typeOperationReused, Title: "This operation ID was already used for a different request.", Status: 409}, oplog.Warning, "save.op_reused", "", nil)
		return out, &api.NameRefused{Type: p.Type, Title: p.Title, Status: p.Status, ErrorId: p.ErrorId}, nil, nil
	}
	return out, nil, nil, err
}

func nameRefused(ctx context.Context, c *views.NameConflict) *api.NameRefused {
	p, code := api.Problem{Type: typeNameTaken, Status: 409}, "save.name_taken"
	reason, other := api.NameRefusedReasonTaken, c.Taken
	switch {
	case c.Taken != nil:
		p.Title = "You already have " + c.Taken.Name + "."
	case c.Hidden != nil:
		reason, other = api.NameRefusedReasonHidden, c.Hidden
		p.Title = c.Hidden.Name + " is hidden by you."
	default:
		reason, code = api.NameRefusedReasonChanged, "save.changed_elsewhere"
		p.Type, p.Title = typeChangedElsewhere, "This was changed on another device."
		if c.Name != "" {
			p.Title = c.Name + " was changed on another device."
		}
	}
	p = logged(ctx, p, oplog.Warning, code, "", nil)
	return &api.NameRefused{Type: p.Type, Title: p.Title, Status: p.Status, ErrorId: p.ErrorId, Reason: &reason, Other: other}
}

func nameProblem(p *api.Problem) api.ProblemApplicationProblemPlusJSONResponse {
	return api.ProblemApplicationProblemPlusJSONResponse(*p)
}

// AddName is "Add character".
func (server) AddName(ctx context.Context, req api.AddNameRequestObject) (api.AddNameResponseObject, error) {
	b := req.Body
	s := nameSave{opID: b.OpId, request: []any{"name.add", b.Kind, b.Name, b.Also, b.First}}
	if !b.Kind.Valid() {
		s.c.add("kind", "unknown", "Choose what to add.")
	}
	s.c.queueText("name", b.Name, maxTitleText)
	s.c.queueText("also", b.Also, maxOtherNamesText)
	s.c.queueText("first", b.First, maxWorkRef)
	s.plan = func(w *views.World) (views.NamePlan, error) {
		return w.PlanAddName(string(b.Kind), b.Name, b.Also, b.First)
	}
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.AddName409ApplicationProblemPlusJSONResponse{NameConflictApplicationProblemPlusJSONResponse: api.NameConflictApplicationProblemPlusJSONResponse(*refused)}, nil
	case bad != nil:
		return api.AddName422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.AddName200JSONResponse(out), nil
}

// RenameName is "Rename".
func (server) RenameName(ctx context.Context, req api.RenameNameRequestObject) (api.RenameNameResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	s := nameSave{opID: b.OpId, request: []any{"name.rename", req.Id, b.Stamp, b.Name}, lock: []string{req.Id}}
	s.c.queueText("stamp", b.Stamp, maxStampText)
	s.c.queueText("name", b.Name, maxTitleText)
	s.plan = func(w *views.World) (views.NamePlan, error) { return w.PlanRenameName(req.Id, b.Stamp, b.Name) }
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.RenameName409ApplicationProblemPlusJSONResponse{NameConflictApplicationProblemPlusJSONResponse: api.NameConflictApplicationProblemPlusJSONResponse(*refused)}, nil
	case bad != nil:
		return api.RenameName422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.RenameName200JSONResponse(out), nil
}

// SetOtherNames is "Other names".
func (server) SetOtherNames(ctx context.Context, req api.SetOtherNamesRequestObject) (api.SetOtherNamesResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	s := nameSave{opID: b.OpId, request: []any{"name.also", req.Id, b.Stamp, b.Also}, lock: []string{req.Id}}
	s.c.queueText("stamp", b.Stamp, maxStampText)
	s.c.queueText("also", b.Also, maxOtherNamesText)
	s.plan = func(w *views.World) (views.NamePlan, error) { return w.PlanOtherNames(req.Id, b.Stamp, b.Also) }
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.SetOtherNames409ApplicationProblemPlusJSONResponse{NameConflictApplicationProblemPlusJSONResponse: api.NameConflictApplicationProblemPlusJSONResponse(*refused)}, nil
	case bad != nil:
		return api.SetOtherNames422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.SetOtherNames200JSONResponse(out), nil
}

// HideName is "Hide", its Undo and "Show again".
func (server) HideName(ctx context.Context, req api.HideNameRequestObject) (api.HideNameResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	s := nameSave{opID: b.OpId, request: []any{"name.hidden", req.Id, b.Stamp, b.Hidden}, lock: []string{req.Id}}
	s.c.queueText("stamp", b.Stamp, maxStampText)
	s.plan = func(w *views.World) (views.NamePlan, error) { return w.PlanHideName(req.Id, b.Stamp, b.Hidden) }
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.HideName409ApplicationProblemPlusJSONResponse{NameConflictApplicationProblemPlusJSONResponse: api.NameConflictApplicationProblemPlusJSONResponse(*refused)}, nil
	case bad != nil:
		return api.HideName422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.HideName200JSONResponse(out), nil
}

// MergeName merges one name into another. It can't be undone.
func (server) MergeName(ctx context.Context, req api.MergeNameRequestObject) (api.MergeNameResponseObject, error) {
	b := req.Body
	if !uuidText.MatchString(req.Id) || !uuidText.MatchString(b.Into) {
		return nil, views.ErrNotFound
	}
	s := nameSave{
		opID: b.OpId, request: []any{"name.merge", req.Id, b.Stamp, b.Into, b.IntoStamp}, lock: []string{req.Id, b.Into},
	}
	s.c.queueText("stamp", b.Stamp, maxStampText)
	s.c.queueText("intoStamp", b.IntoStamp, maxStampText)
	if req.Id == b.Into {
		s.c.add("into", "same", "Choose another one.")
	}
	s.plan = func(w *views.World) (views.NamePlan, error) {
		return w.PlanMergeName(req.Id, b.Stamp, b.Into, b.IntoStamp)
	}
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.MergeName409ApplicationProblemPlusJSONResponse{NameConflictApplicationProblemPlusJSONResponse: api.NameConflictApplicationProblemPlusJSONResponse(*refused)}, nil
	case bad != nil:
		return api.MergeName422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.MergeName200JSONResponse(out), nil
}
