package app

import (
	"context"
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// Add entry and Edit story (phase 36): the form's opening views, its check and
// its two saves. The rules are views.FormCheck's and the writes saves'; a
// refused save names every field, or every difference.

// GetNewStoryForm is what Add entry offers.
func (server) GetNewStoryForm(ctx context.Context, _ api.GetNewStoryFormRequestObject) (api.GetNewStoryFormResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetNewStoryForm200JSONResponse{Choices: w.FormChoices()}, nil
}

// GetStoryForm is Edit story, opened.
func (server) GetStoryForm(ctx context.Context, req api.GetStoryFormRequestObject) (api.GetStoryFormResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	values, toConfirm, ok := w.StoryForm(req.Id)
	if !ok {
		return nil, views.ErrNotFound
	}
	return api.GetStoryForm200JSONResponse{Id: req.Id, ToConfirm: toConfirm, Values: values, Choices: w.FormChoices()}, nil
}

// formValues checks every text of a form for its limit and for zero bytes. With
// a start, only what differs from it is held to the limit: a long value that
// was already stored must not block the save of another field.
func (c *checker) formValues(v api.StoryFormValues, start *api.StoryFormValues) {
	var changed map[api.StoryFormField]bool
	if start != nil {
		changed = views.ChangedFields(*start, v)
	}
	check := func(field api.StoryFormField, limit int, values ...string) {
		for _, s := range values {
			switch {
			case strings.ContainsRune(s, 0):
				c.add(string(field), "not_text", "This text holds a character that can't be stored (a zero byte): remove it.")
				return
			case utf8.RuneCountInString(s) > limit && (start == nil || changed[field]):
				c.add(string(field), "too_long", "Keep it to "+itoa(limit)+" characters.")
				return
			}
		}
	}
	ref := func(field api.StoryFormField, id *string, name string) {
		check(field, maxWorkRef, orEmpty(id))
		check(field, maxTitleText, name)
	}
	check("name", maxTitleText, v.Name)
	check("arc", maxWorkRef, orEmpty(v.Arc))
	check("status", maxWorkRef, string(v.Status))
	check("placement", maxWorkRef, orEmpty(v.Placement))
	check("pages", maxPageText, v.Pages)
	check("source", maxWorkRef, orEmpty(v.Source))
	check("period", maxWorkRef, orEmpty(v.Period))
	if v.Book != nil {
		ref("book", v.Book.Id, v.Book.Name)
	}
	if v.Camp != nil {
		ref("camp", v.Camp.Id, v.Camp.Name)
	}
	check("focusNote", noteLength, v.FocusNote)
	if len(v.People) > maxNames {
		c.add("people", "out_of_range", "That is too many people.")
	}
	for _, p := range v.People {
		ref("people", p.Id, p.Name)
	}
	if len(v.Places) > maxNames {
		c.add("places", "out_of_range", "That is too many places.")
	}
	for _, p := range v.Places {
		ref("places", p.Id, p.Name)
	}
	check("notes", maxStoryNotes, v.Notes)
	check("noteUnscored", noteLength, orEmpty(v.NoteUnscored))
	check("noteRated", noteLength, orEmpty(v.NoteRated))
	if utf8.RuneCountInString(orEmpty(v.Library)) > maxWorkRef {
		c.add("library", "too_long", "Keep it to "+itoa(maxWorkRef)+" characters.")
	}
	c.ratingLimits(v)
	if start != nil {
		c.ratingLimits(*start)
	}
}

// ratingLimits holds the rating's texts to the contract's limits, in what a
// form was opened with too: unlike a note, a date or a value is never stored
// longer than this, so no stored one can be in the way.
func (c *checker) ratingLimits(v api.StoryFormValues) {
	text := func(field, s string, limit int) {
		switch {
		case strings.ContainsRune(s, 0):
			c.add(field, "not_text", "This text holds a character that can't be stored (a zero byte): remove it.")
		case utf8.RuneCountInString(s) > limit:
			c.add(field, "too_long", "Keep it to "+itoa(limit)+" characters.")
		}
	}
	values := func(field string, typed api.StoryFormRatingValues) {
		if len(typed) > maxVersions {
			c.add(field, "out_of_range", "That is too many values.")
			return
		}
		for _, s := range typed {
			text(field, s, maxTypedValue)
		}
	}
	if v.Rating != nil {
		values("rating", v.Rating.Values)
		text("rating", orEmpty(v.Rating.RatedOn), maxDateText)
	}
	if v.Drafts == nil {
		return
	}
	if len(*v.Drafts) > maxVersions {
		c.add("drafts", "out_of_range", "That is too many drafts.")
		return
	}
	for _, d := range *v.Drafts {
		text("drafts", d.Version, maxWorkRef)
		values("drafts", d.Values)
	}
}

// The form's limits the contract states.
const (
	maxNames      = 100
	maxStoryNotes = 20_000
	maxTypedValue = 20
	maxVersions   = 20
)

// PreviewStory answers the form as it stands.
func (server) PreviewStory(ctx context.Context, req api.PreviewStoryRequestObject) (api.PreviewStoryResponseObject, error) {
	id := orEmpty(req.Body.Id)
	if id != "" && !uuidText.MatchString(id) {
		return nil, views.ErrNotFound
	}
	var c checker
	// Half-typed input is answered, not refused: only what the contract doesn't allow.
	c.formValues(req.Body.Values, nil)
	if len(c.errs) > 0 {
		return api.PreviewStory422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	if id != "" {
		if _, _, ok := w.StoryForm(id); !ok {
			return nil, views.ErrNotFound
		}
	}
	return api.PreviewStory200JSONResponse(w.FormCheck(id, req.Body.Values)), nil
}

// SuggestFromLibrary answers a name being typed on Add entry (phase 39.2).
func (server) SuggestFromLibrary(ctx context.Context, req api.SuggestFromLibraryRequestObject) (api.SuggestFromLibraryResponseObject, error) {
	var c checker
	switch name := req.Body.Name; {
	case strings.ContainsRune(name, 0):
		c.add("name", "not_text", "This text holds a character that can't be stored (a zero byte): remove it.")
	case utf8.RuneCountInString(name) > maxTitleText:
		c.add("name", "too_long", "Keep it to "+itoa(maxTitleText)+" characters.")
	}
	if len(c.errs) > 0 {
		return api.SuggestFromLibrary422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.SuggestFromLibrary200JSONResponse(w.LibrarySuggestions(req.Body.Name)), nil
}

// formInvalid stops a save whose form has problems.
type formInvalid struct{ errs []api.FieldError }

func (*formInvalid) Error() string { return "story form: problems" }

// formDiffers stops a save of a story changed elsewhere.
type formDiffers struct {
	rows      []api.StoryFormConflictRow
	current   api.StoryFormValues
	toConfirm bool
}

func (*formDiffers) Error() string { return "story form: changed elsewhere" }

func invalidForm(problems []api.StoryFormProblem) error {
	errs := make([]api.FieldError, len(problems))
	for i, p := range problems {
		errs[i] = api.FieldError{Field: string(p.Field), Code: "invalid", Message: p.Message}
	}
	return &formInvalid{errs}
}

// formRefused is the 409 of a form's save.
func formRefused(ctx context.Context, err error) (api.StoryFormRefused, bool) {
	var differs *formDiffers
	var p api.Problem
	out := api.StoryFormRefused{}
	switch {
	case errors.As(err, &differs):
		p = logged(ctx, api.Problem{Type: typeChangedElsewhere, Title: "This was changed elsewhere.", Status: 409},
			oplog.Warning, "save.changed_elsewhere", "", nil)
		out.Rows, out.Current, out.ToConfirm = &differs.rows, &differs.current, &differs.toConfirm
	case errors.Is(err, saves.ErrOpReused):
		p = logged(ctx, api.Problem{Type: typeOperationReused, Title: "This operation ID was already used for a different request.", Status: 409},
			oplog.Warning, "save.op_reused", "", nil)
	case errors.Is(err, saves.ErrNameTaken):
		p = logged(ctx, api.Problem{Type: typeNameTaken, Title: "That name was just taken. Save again.", Status: 409},
			oplog.Warning, "save.name_taken", "", nil)
	default:
		return api.StoryFormRefused{}, false
	}
	out.Type, out.Title, out.Status, out.ErrorId = p.Type, p.Title, p.Status, p.ErrorId
	return out, true
}

// formWorld reads everything inside the save's transaction, so the form is
// checked and compared against the rows it is about to write.
func formWorld(ctx context.Context, s *saves.Save) (*views.World, error) {
	d, err := views.LoadFrom(ctx, s.Queries())
	if err != nil {
		return nil, err
	}
	return views.Build(d, now()), nil
}

type formAddRequest struct {
	Op     string
	Values api.StoryFormValues
}

// AddSideStory adds a story, safe to repeat.
func (server) AddSideStory(ctx context.Context, req api.AddSideStoryRequestObject) (api.AddSideStoryResponseObject, error) {
	b := req.Body
	var c checker
	if !uuidText.MatchString(b.OpId) {
		c.add("opId", "bad_format", "Send the operation's ID, made on the device.")
	}
	c.formValues(b.Values, nil)
	invalid := func(errs []api.FieldError) api.AddSideStoryResponseObject {
		return api.AddSideStory422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, errs)),
		}
	}
	if len(c.errs) > 0 {
		return invalid(c.errs), nil
	}
	out, err := repeatable(ctx, b.OpId, formAddRequest{"story.add", b.Values},
		func(ctx context.Context, s *saves.Save) (api.StoryFormSaved, error) {
			w, err := formWorld(ctx, s)
			if err != nil {
				return api.StoryFormSaved{}, err
			}
			views.FillForm(&b.Values, w.BlankForm())
			if check := w.FormCheck("", b.Values); len(check.Problems) > 0 {
				return api.StoryFormSaved{}, invalidForm(check.Problems)
			}
			id, err := saves.AddStory(ctx, s, w.FormPlan("", b.Values, nil), w.Listed)
			return api.StoryFormSaved{Id: id}, err
		})
	var bad *formInvalid
	if errors.As(err, &bad) {
		return invalid(bad.errs), nil
	}
	if refused, ok := formRefused(ctx, err); ok {
		return api.AddSideStory409ApplicationProblemPlusJSONResponse(refused), nil
	}
	if err != nil {
		return nil, err
	}
	return api.AddSideStory200JSONResponse(out), nil
}

type formSaveRequest struct {
	Op, ID        string
	Start, Values api.StoryFormValues
	Confirm       bool
}

// SaveSideStory saves the whole edit form, safe to repeat: the fields that
// differ between what it was opened with and what it holds, and with confirm
// the confirmation, together or not at all.
func (server) SaveSideStory(ctx context.Context, req api.SaveSideStoryRequestObject) (api.SaveSideStoryResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	var c checker
	if !uuidText.MatchString(b.OpId) {
		c.add("opId", "bad_format", "Send the operation's ID, made on the device.")
	}
	c.formValues(b.Values, &b.Start)
	invalid := func(errs []api.FieldError) api.SaveSideStoryResponseObject {
		return api.SaveSideStory422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, errs)),
		}
	}
	if len(c.errs) > 0 {
		return invalid(c.errs), nil
	}
	confirm := isTrue(b.Confirm)
	out, err := repeatable(ctx, b.OpId, formSaveRequest{"story.save", req.Id, b.Start, b.Values, confirm},
		func(ctx context.Context, s *saves.Save) (api.StoryFormSaved, error) {
			if err := saves.LockStory(ctx, s, req.Id); err != nil {
				return api.StoryFormSaved{}, err
			}
			w, err := formWorld(ctx, s)
			if err != nil {
				return api.StoryFormSaved{}, err
			}
			stored, toConfirm, ok := w.StoryForm(req.Id)
			if !ok {
				return api.StoryFormSaved{}, views.ErrNotFound
			}
			// A tab opened before the rating was on the form leaves it alone.
			views.FillForm(&b.Start, stored)
			views.FillForm(&b.Values, b.Start)
			if rows := w.FormConflicts(b.Start, b.Values, stored); rows != nil {
				return api.StoryFormSaved{}, &formDiffers{rows, stored, toConfirm}
			}
			changed := views.ChangedFields(b.Start, b.Values)
			if len(changed) > 0 {
				if check := w.FormCheck(req.Id, b.Values); len(check.Problems) > 0 {
					return api.StoryFormSaved{}, invalidForm(check.Problems)
				}
				if err := saves.SaveStory(ctx, s, req.Id, w.FormPlan(req.Id, b.Values, changed), w.Listed); err != nil {
					return api.StoryFormSaved{}, err
				}
			}
			if confirm {
				if err := saves.ConfirmLocked(ctx, s, req.Id); err != nil {
					return api.StoryFormSaved{}, err
				}
			}
			return api.StoryFormSaved{Id: req.Id}, nil
		})
	var bad *formInvalid
	if errors.As(err, &bad) {
		return invalid(bad.errs), nil
	}
	if refused, ok := formRefused(ctx, err); ok {
		return api.SaveSideStory409ApplicationProblemPlusJSONResponse(refused), nil
	}
	if err != nil {
		return nil, err
	}
	return api.SaveSideStory200JSONResponse(out), nil
}
