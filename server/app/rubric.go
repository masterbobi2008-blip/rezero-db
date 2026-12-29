package app

import (
	"context"
	"errors"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Rubric page (phase 60) and its saves (phase 61). A code that isn't a
// version's gets the plain "not found".

// The limits the contract states for what is typed about a version.
const (
	maxRubricList  = 12 // parts of a version, items of a part
	maxRubricName  = 80 // a part's or an item's name
	maxRubricValue = 12
	maxRubricNote  = 1000
	maxRubricText  = 2000
	maxCodeText    = 40
)

// GetRubricView is the Rubric page.
func (server) GetRubricView(ctx context.Context, _ api.GetRubricViewRequestObject) (api.GetRubricViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetRubricView200JSONResponse(w.Rubric()), nil
}

func (c *checker) rubricParts(parts []api.RubricPartTyped) {
	if parts == nil {
		c.add("parts", "missing", "Send its parts.")
		return
	}
	if len(parts) > maxRubricList {
		c.add("parts", "too_long", "Keep it to "+itoa(maxRubricList)+" parts.")
		return
	}
	for i, p := range parts {
		at := "parts[" + itoa(i) + "]."
		c.queueText(at+"name", p.Name, maxRubricName)
		c.queueText(at+"from", p.From, maxRubricValue)
		c.queueText(at+"to", p.To, maxRubricValue)
	}
}

// PreviewRubricDraft is the formula of a Draft being typed; nothing is saved.
func (server) PreviewRubricDraft(ctx context.Context, req api.PreviewRubricDraftRequestObject) (api.PreviewRubricDraftResponseObject, error) {
	var c checker
	var parts []api.RubricPartTyped
	if req.Body.Parts != nil {
		parts = make([]api.RubricPartTyped, len(req.Body.Parts))
	}
	for i, p := range req.Body.Parts {
		if p == nil {
			continue // a row with nothing in it
		}
		parts[i] = api.RubricPartTyped{Name: orEmpty(p.Name), From: orEmpty(p.From), To: orEmpty(p.To)}
	}
	c.rubricParts(parts)
	if len(c.errs) > 0 {
		return api.PreviewRubricDraft422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	return api.PreviewRubricDraft200JSONResponse(views.RubricDraftFormula(parts)), nil
}

// rubricSave is one save about the versions: its operation, what it was asked
// and what it does once every version is locked and read.
type rubricSave struct {
	c       checker
	opID    string
	request []any
	do      func(context.Context, *saves.Save, *views.World) (api.RubricSaved, error)
}

// run makes the save; refused is its 409, bad its 422.
func (b *rubricSave) run(ctx context.Context) (out api.RubricSaved, refused *api.RubricRefused, bad *api.Problem, err error) {
	b.c.opID("opId", b.opID)
	if len(b.c.errs) > 0 {
		p := fieldProblems(ctx, b.c.errs)
		return out, nil, &p, nil
	}
	out, err = repeatable(ctx, b.opID, b.request, func(ctx context.Context, s *saves.Save) (api.RubricSaved, error) {
		if err := saves.LockRubric(ctx, s); err != nil {
			return api.RubricSaved{}, err
		}
		w, err := formWorld(ctx, s)
		if err != nil {
			return api.RubricSaved{}, err
		}
		return b.do(ctx, s, w)
	})
	var (
		changed *views.RubricChanged
		wrong   *views.Refused
	)
	refuse := func(p api.Problem, code, stamp string) *api.RubricRefused {
		p = logged(ctx, p, oplog.Warning, code, "", nil)
		r := api.RubricRefused{Type: p.Type, Title: p.Title, Status: p.Status, ErrorId: p.ErrorId}
		if stamp != "" {
			r.Stamp = &stamp
		}
		return &r
	}
	switch {
	case err == nil:
		return out, nil, nil, nil
	case errors.Is(err, saves.ErrNotFound):
		return out, nil, nil, views.ErrNotFound
	case errors.As(err, &wrong):
		p := fieldProblems(ctx, wrong.Problems)
		return out, nil, &p, nil
	case errors.As(err, &changed):
		return out, refuse(api.Problem{Type: typeChangedElsewhere, Title: changed.Words, Status: 409}, "save.changed_elsewhere", changed.Stamp), nil, nil
	case errors.Is(err, saves.ErrOpReused):
		return out, refuse(api.Problem{Type: typeOperationReused, Title: "This operation ID was already used for a different request.", Status: 409}, "save.op_reused", ""), nil, nil
	}
	return out, nil, nil, err
}

func rubricConflict(r *api.RubricRefused) api.RubricConflictApplicationProblemPlusJSONResponse {
	return api.RubricConflictApplicationProblemPlusJSONResponse(*r)
}

// AddRubricVersion is "Add Draft".
func (server) AddRubricVersion(ctx context.Context, req api.AddRubricVersionRequestObject) (api.AddRubricVersionResponseObject, error) {
	b := req.Body
	s := rubricSave{opID: b.OpId, request: []any{"rubric.add", b.Code, b.Name, b.Formula, b.Parts}}
	if !b.Formula.Valid() {
		s.c.add("formula", "unknown", "Choose one of the two formulas.")
	}
	s.c.queueText("code", b.Code, maxCodeText)
	s.c.queueText("name", b.Name, maxTitleText)
	s.c.rubricParts(b.Parts)
	s.do = func(ctx context.Context, s *saves.Save, w *views.World) (api.RubricSaved, error) {
		r, err := w.PlanAddRubric(b.Code, b.Name, string(b.Formula), b.Parts)
		if err != nil {
			return api.RubricSaved{}, err
		}
		return api.RubricSaved{Code: r.Code, Message: r.Code + " added"}, saves.AddRubric(ctx, s, r)
	}
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.AddRubricVersion409ApplicationProblemPlusJSONResponse{RubricConflictApplicationProblemPlusJSONResponse: rubricConflict(refused)}, nil
	case bad != nil:
		return api.AddRubricVersion422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.AddRubricVersion200JSONResponse(out), nil
}

// RenameRubricVersion is "Rename".
func (server) RenameRubricVersion(ctx context.Context, req api.RenameRubricVersionRequestObject) (api.RenameRubricVersionResponseObject, error) {
	b := req.Body
	s := rubricSave{opID: b.OpId, request: []any{"rubric.rename", req.Code, b.Stamp, b.Name}}
	s.c.queueText("stamp", b.Stamp, maxStampText)
	s.c.queueText("name", b.Name, maxTitleText)
	s.do = func(ctx context.Context, s *saves.Save, w *views.World) (api.RubricSaved, error) {
		p, err := w.PlanRenameRubric(req.Code, b.Stamp, b.Name)
		if err != nil {
			return api.RubricSaved{}, err
		}
		return api.RubricSaved{Code: p.Code, Message: "Name saved"}, saves.RenameRubric(ctx, s, p)
	}
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.RenameRubricVersion409ApplicationProblemPlusJSONResponse{RubricConflictApplicationProblemPlusJSONResponse: rubricConflict(refused)}, nil
	case bad != nil:
		return api.RenameRubricVersion422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.RenameRubricVersion200JSONResponse(out), nil
}

// ChangeRubricSince is Settings' "v3 is Current since" (phase 68).
func (server) ChangeRubricSince(ctx context.Context, req api.ChangeRubricSinceRequestObject) (api.ChangeRubricSinceResponseObject, error) {
	b := req.Body
	s := rubricSave{opID: b.OpId, request: []any{"rubric.since", req.Code, b.Stamp, b.Since}}
	s.c.queueText("stamp", b.Stamp, maxStampText)
	since := s.c.date("since", b.Since)
	s.do = func(ctx context.Context, s *saves.Save, w *views.World) (api.RubricSaved, error) {
		r, err := w.PlanRubricSince(req.Code, b.Stamp, since)
		if err != nil {
			return api.RubricSaved{}, err
		}
		return api.RubricSaved{Code: r.Code, Message: "Saved"}, saves.SetRubricSince(ctx, s, r, since)
	}
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.ChangeRubricSince409ApplicationProblemPlusJSONResponse{RubricConflictApplicationProblemPlusJSONResponse: rubricConflict(refused)}, nil
	case bad != nil:
		return api.ChangeRubricSince422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.ChangeRubricSince200JSONResponse(out), nil
}

// MakeRubricCurrent is "Make Current" and its Undo.
func (server) MakeRubricCurrent(ctx context.Context, req api.MakeRubricCurrentRequestObject) (api.MakeRubricCurrentResponseObject, error) {
	b := req.Body
	s := rubricSave{opID: b.OpId, request: []any{"rubric.current", req.Code, b.Stamp, b.Now, b.Undo, b.Undated, b.Draft}}
	s.c.queueText("stamp", b.Stamp, maxStampText)
	s.c.queueText("now", b.Now, maxCodeText)
	s.do = func(ctx context.Context, s *saves.Save, w *views.World) (api.RubricSaved, error) {
		p, err := w.PlanMakeCurrent(req.Code, *b)
		if err != nil {
			return api.RubricSaved{}, err
		}
		return p.Saved, saves.SwitchRubric(ctx, s, p)
	}
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.MakeRubricCurrent409ApplicationProblemPlusJSONResponse{RubricConflictApplicationProblemPlusJSONResponse: rubricConflict(refused)}, nil
	case bad != nil:
		return api.MakeRubricCurrent422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.MakeRubricCurrent200JSONResponse(out), nil
}

// DeleteRubricVersion is "Delete Draft". It can't be undone.
func (server) DeleteRubricVersion(ctx context.Context, req api.DeleteRubricVersionRequestObject) (api.DeleteRubricVersionResponseObject, error) {
	s := rubricSave{opID: req.Params.OpId, request: []any{"rubric.delete", req.Code, req.Params.Stamp}}
	s.c.queueText("stamp", req.Params.Stamp, maxStampText)
	s.do = func(ctx context.Context, s *saves.Save, w *views.World) (api.RubricSaved, error) {
		r, err := w.PlanDeleteRubric(req.Code, req.Params.Stamp)
		if err != nil {
			return api.RubricSaved{}, err
		}
		return api.RubricSaved{Code: r.Code, Message: r.Code + " deleted"}, saves.DeleteRubric(ctx, s, r.ID)
	}
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.DeleteRubricVersion409ApplicationProblemPlusJSONResponse{RubricConflictApplicationProblemPlusJSONResponse: rubricConflict(refused)}, nil
	case bad != nil:
		return api.DeleteRubricVersion422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.DeleteRubricVersion200JSONResponse(out), nil
}

// ChangeRubricPart is "Save changes" on a part.
func (server) ChangeRubricPart(ctx context.Context, req api.ChangeRubricPartRequestObject) (api.ChangeRubricPartResponseObject, error) {
	b := req.Body
	s := rubricSave{opID: b.OpId, request: []any{"rubric.part", req.Code, req.Part, b.Stamp, b.Name, b.From, b.To, b.Items, b.Note, b.Text}}
	s.c.queueText("stamp", b.Stamp, maxStampText)
	s.c.queueText("name", b.Name, maxRubricName)
	s.c.queueText("from", b.From, maxRubricValue)
	s.c.queueText("to", b.To, maxRubricValue)
	s.c.queueText("note", b.Note, maxRubricNote)
	s.c.queueText("text", b.Text, maxRubricText)
	if b.Items == nil { // never read as "no items": that would clear them
		s.c.add("items", "missing", "Send its items.")
	}
	if len(b.Items) > maxRubricList {
		s.c.add("items", "too_long", "Keep it to "+itoa(maxRubricList)+" items.")
	} else {
		for i, item := range b.Items {
			s.c.queueText("items["+itoa(i)+"].name", item.Name, maxRubricName)
			s.c.queueText("items["+itoa(i)+"].worth", item.Worth, maxRubricValue)
		}
	}
	s.do = func(ctx context.Context, s *saves.Save, w *views.World) (api.RubricSaved, error) {
		r, part, err := w.RubricPart(req.Code, req.Part)
		if err != nil {
			return api.RubricSaved{}, err
		}
		given, err := saves.GivenTo(ctx, s, r.ID, part.ID)
		if err != nil {
			return api.RubricSaved{}, err
		}
		next, err := views.PlanRubricPart(r, part, given, *b)
		if err != nil {
			return api.RubricSaved{}, err
		}
		return api.RubricSaved{Code: r.Code, Message: next.Name + " saved"}, saves.ChangeRubricPart(ctx, s, *part, next)
	}
	out, refused, bad, err := s.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.ChangeRubricPart409ApplicationProblemPlusJSONResponse{RubricConflictApplicationProblemPlusJSONResponse: rubricConflict(refused)}, nil
	case bad != nil:
		return api.ChangeRubricPart422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: nameProblem(bad)}, nil
	}
	return api.ChangeRubricPart200JSONResponse(out), nil
}

// GetRubricVersionView is the page of a version that isn't Current (phase 63).
func (server) GetRubricVersionView(ctx context.Context, req api.GetRubricVersionViewRequestObject) (api.GetRubricVersionViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	v, err := w.RubricVersion(req.Code)
	if err != nil {
		return nil, err
	}
	return api.GetRubricVersionView200JSONResponse(v), nil
}
