package app

import (
	"context"
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Reading Queue (phase 43): its view, the places for one item, a tried
// pace, the search, and seven saves. Each save works out what to write on the
// data as it is inside its own transaction (views' plans) and answers with the
// whole queue, with by how much each date moved.

// GetQueueView is the Reading Queue.
func (server) GetQueueView(ctx context.Context, req api.GetQueueViewRequestObject) (api.GetQueueViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	seen := orEmpty(req.Params.Seen)
	if len(seen) > 8000 {
		seen = ""
	}
	return api.GetQueueView200JSONResponse(w.QueueSince(seen)), nil
}

// GetQueuePlaces is the date one item would have at every place.
func (server) GetQueuePlaces(ctx context.Context, req api.GetQueuePlacesRequestObject) (api.GetQueuePlacesResponseObject, error) {
	if !uuidText.MatchString(req.Item) {
		return nil, views.ErrNotFound
	}
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	out, err := w.QueuePlaces(req.Item)
	if err != nil {
		return nil, err
	}
	return api.GetQueuePlaces200JSONResponse(out), nil
}

// queueText checks a typed text for its limit and for zero bytes.
func (c *checker) queueText(field, text string, limit int) {
	switch {
	case strings.ContainsRune(text, 0):
		c.add(field, "not_text", "This text holds a character that can't be stored (a zero byte): remove it.")
	case utf8.RuneCountInString(text) > limit:
		c.add(field, "too_long", "Keep it to "+itoa(limit)+" characters.")
	}
}

func (c *checker) opID(field, id string) {
	if !uuidText.MatchString(id) {
		c.add(field, "bad_format", "Send the operation's ID, made on the device.")
	}
}

// PreviewQueuePace tries a pace; nothing is saved.
func (server) PreviewQueuePace(ctx context.Context, req api.PreviewQueuePaceRequestObject) (api.PreviewQueuePaceResponseObject, error) {
	var c checker
	c.queueText("pace", req.Body.Pace, maxPaceText)
	if len(c.errs) > 0 {
		return api.PreviewQueuePace422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.PreviewQueuePace200JSONResponse(w.TryPace(req.Body.Pace)), nil
}

// SearchForQueue is what can be added, for a text being typed.
func (server) SearchForQueue(ctx context.Context, req api.SearchForQueueRequestObject) (api.SearchForQueueResponseObject, error) {
	var c checker
	c.queueText("text", req.Body.Text, maxTitleText)
	if len(c.errs) > 0 {
		return api.SearchForQueue422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.SearchForQueue200JSONResponse(w.QueueSearch(req.Body.Text)), nil
}

// The queue's own limits the contract states.
const (
	maxPaceText = 20
	maxItemID   = 64
)

// queueDone is what a retry gets again, and what the save's Undo needs. The
// queue itself is always read fresh.
type queueDone struct {
	Message string           `json:"message"`
	Entry   string           `json:"entry,omitempty"`
	Queue   *views.QueueUndo `json:"queue,omitempty"` // nil when nothing can be undone
}

// queueSave runs one save of the queue. plan works on the data read inside the
// save; what it returns writes it. The dates before the change make the marks.
func queueSave(ctx context.Context, opID string, request any,
	do func(context.Context, *saves.Save, *views.World) (queueDone, error),
) (api.QueueSaved, *volumeRefusal, error) {
	var before map[string]int
	done, err := repeatable(ctx, opID, request, func(ctx context.Context, s *saves.Save) (queueDone, error) {
		if err := saves.LockQueue(ctx, s); err != nil {
			return queueDone{}, err
		}
		data, err := views.LoadFrom(ctx, s.Queries())
		if err != nil {
			return queueDone{}, err
		}
		w := views.Build(data, now())
		before = w.QueueDays()
		return do(ctx, s, w)
	})
	if errors.Is(err, saves.ErrNotFound) {
		err = views.ErrNotFound
	}
	if errors.Is(err, saves.ErrNameTaken) {
		err = &views.Meanwhile{Words: "That name was just taken. Try again."}
	}
	if r := refusal(ctx, err); r != nil {
		return api.QueueSaved{}, r, nil
	}
	if err != nil {
		return api.QueueSaved{}, nil, err
	}
	w, err := world(ctx)
	if err != nil {
		return api.QueueSaved{}, nil, err
	}
	out := api.QueueSaved{Message: done.Message, CanUndo: done.Queue != nil, Queue: w.Queue(before)}
	if done.Entry != "" {
		out.Item = &done.Entry
	}
	out.Said = w.QueueSaid(done.Message, done.Entry, out.Queue)
	return out, nil, nil
}

func queueInvalid(ctx context.Context, errs []api.FieldError) *volumeRefusal {
	return &volumeRefusal{422, fieldProblems(ctx, errs)}
}

func (r *volumeRefusal) queueConflict() api.QueueConflictApplicationProblemPlusJSONResponse {
	return api.QueueConflictApplicationProblemPlusJSONResponse(r.problem)
}

// AddToQueue adds a volume, a story, a library story or something typed.
func (server) AddToQueue(ctx context.Context, req api.AddToQueueRequestObject) (api.AddToQueueResponseObject, error) {
	b := req.Body
	var c checker
	c.opID("opId", b.OpId)
	what := views.QueueWhat{Story: orEmpty(b.Story), Library: orEmpty(b.Library)}
	sent := 0
	if b.Volume != nil {
		what.Volume = *b.Volume
		if sent++; what.Volume < 1 || what.Volume > 1000 {
			c.add("volume", "out_of_range", "Send a volume's number.")
		}
	}
	if b.Story != nil {
		sent++
		c.queueText("story", *b.Story, maxItemID)
	}
	if b.Library != nil {
		sent++
		c.queueText("library", *b.Library, maxItemID)
	}
	if b.Typed != nil {
		what.Name, what.Pages = b.Typed.Name, b.Typed.Pages
		sent++
		c.queueText("name", what.Name, maxTitleText)
		c.queueText("pages", what.Pages, maxPageText)
	}
	if sent != 1 {
		c.add("typed", "missing", "Send one thing to add: a volume, a story, a library story or something typed.")
	}
	after := orEmpty(b.After)
	c.queueText("after", after, maxItemID)
	var (
		out     api.QueueSaved
		refused *volumeRefusal
		err     error
	)
	if len(c.errs) > 0 {
		refused = queueInvalid(ctx, c.errs)
	} else if (b.Story != nil && !uuidText.MatchString(what.Story)) || (b.Library != nil && what.Library == "") {
		return nil, views.ErrNotFound
	} else {
		out, refused, err = queueSave(ctx, b.OpId, []any{"queue.add", b.After, what},
			func(ctx context.Context, s *saves.Save, w *views.World) (queueDone, error) {
				plan, err := w.PlanQueueAdd(after, what)
				if err != nil {
					return queueDone{}, err
				}
				undo, err := saves.AddItem(ctx, s, plan, w.Listed)
				return queueDone{Message: plan.Message, Entry: undo.Entry, Queue: &undo}, err
			})
	}
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.AddToQueue409ApplicationProblemPlusJSONResponse{QueueConflictApplicationProblemPlusJSONResponse: refused.queueConflict()}, nil
	case refused != nil:
		return api.AddToQueue422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.AddToQueue200JSONResponse{QueueSavedJSONResponse: api.QueueSavedJSONResponse(out)}, nil
}

// itemSave is a save of one item, after its checks.
func itemSave(ctx context.Context, item, opID string, c *checker, request any,
	do func(context.Context, *saves.Save, *views.World) (queueDone, error),
) (api.QueueSaved, *volumeRefusal, error) {
	if !uuidText.MatchString(item) {
		return api.QueueSaved{}, nil, views.ErrNotFound
	}
	c.opID("opId", opID)
	if len(c.errs) > 0 {
		return api.QueueSaved{}, queueInvalid(ctx, c.errs), nil
	}
	return queueSave(ctx, opID, []any{item, request}, do)
}

// RemoveFromQueue takes an item out.
func (server) RemoveFromQueue(ctx context.Context, req api.RemoveFromQueueRequestObject) (api.RemoveFromQueueResponseObject, error) {
	out, refused, err := itemSave(ctx, req.Item, req.Params.OpId, &checker{}, "queue.remove",
		func(ctx context.Context, s *saves.Save, w *views.World) (queueDone, error) {
			undo, message, err := w.PlanQueueRemove(req.Item)
			if err != nil {
				return queueDone{}, err
			}
			return queueDone{Message: message, Queue: &undo}, saves.RemoveFromQueue(ctx, s, req.Item)
		})
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.RemoveFromQueue409ApplicationProblemPlusJSONResponse{QueueConflictApplicationProblemPlusJSONResponse: refused.queueConflict()}, nil
	case refused != nil:
		return api.RemoveFromQueue422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.RemoveFromQueue200JSONResponse{QueueSavedJSONResponse: api.QueueSavedJSONResponse(out)}, nil
}

// MoveInQueue moves an item right after another.
func (server) MoveInQueue(ctx context.Context, req api.MoveInQueueRequestObject) (api.MoveInQueueResponseObject, error) {
	b := req.Body
	var c checker
	c.queueText("after", b.After, maxItemID)
	c.queueText("version", orEmpty(b.Version), maxItemID)
	out, refused, err := itemSave(ctx, req.Item, b.OpId, &c, []any{"queue.move", b.After, b.Version},
		func(ctx context.Context, s *saves.Save, w *views.World) (queueDone, error) {
			m, err := w.PlanQueueMove(req.Item, b.After, orEmpty(b.Version))
			if err != nil {
				return queueDone{}, err
			}
			done := queueDone{Message: m.Message, Entry: m.Entry}
			if m.Changes() {
				done.Queue = &views.QueueUndo{Kind: "move", Entry: m.Entry, Work: m.Work, Old: m.Old, New: m.New}
			}
			return done, saves.MoveItem(ctx, s, m)
		})
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.MoveInQueue409ApplicationProblemPlusJSONResponse{QueueConflictApplicationProblemPlusJSONResponse: refused.queueConflict()}, nil
	case refused != nil:
		return api.MoveInQueue422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.MoveInQueue200JSONResponse{QueueSavedJSONResponse: api.QueueSavedJSONResponse(out)}, nil
}

// SetQueuePages changes an item's page count.
func (server) SetQueuePages(ctx context.Context, req api.SetQueuePagesRequestObject) (api.SetQueuePagesResponseObject, error) {
	b := req.Body
	var c checker
	c.queueText("start", b.Start, maxPageText)
	c.queueText("pages", b.Pages, maxPageText)
	out, refused, err := itemSave(ctx, req.Item, b.OpId, &c, []any{"queue.pages", b.Start, b.Pages},
		func(ctx context.Context, s *saves.Save, w *views.World) (queueDone, error) {
			plan, err := w.PlanQueuePages(req.Item, b.Start, b.Pages)
			if err != nil {
				return queueDone{}, err
			}
			done := queueDone{Message: "Saved", Entry: req.Item}
			if plan.Undo.OldPages != plan.Undo.NewPages {
				done.Queue = &plan.Undo
			}
			return done, saves.ChangePages(ctx, s, plan)
		})
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.SetQueuePages409ApplicationProblemPlusJSONResponse{QueueConflictApplicationProblemPlusJSONResponse: refused.queueConflict()}, nil
	case refused != nil:
		return api.SetQueuePages422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.SetQueuePages200JSONResponse{QueueSavedJSONResponse: api.QueueSavedJSONResponse(out)}, nil
}

// SetQueueLabel names the group before the first volume.
func (server) SetQueueLabel(ctx context.Context, req api.SetQueueLabelRequestObject) (api.SetQueueLabelResponseObject, error) {
	b := req.Body
	var c checker
	c.queueText("start", b.Start, maxTitleText)
	c.queueText("label", b.Label, maxTitleText)
	out, refused, err := itemSave(ctx, req.Item, b.OpId, &c, []any{"queue.label", b.Start, b.Label},
		func(ctx context.Context, s *saves.Save, w *views.World) (queueDone, error) {
			undo, err := w.PlanQueueLabel(req.Item, b.Start, b.Label)
			if err != nil {
				return queueDone{}, err
			}
			done := queueDone{Message: "Saved"}
			if undo.OldLabel != undo.NewLabel {
				done.Queue = &undo
			}
			return done, saves.ChangeLabel(ctx, s, req.Item, undo.OldLabel, undo.NewLabel)
		})
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.SetQueueLabel409ApplicationProblemPlusJSONResponse{QueueConflictApplicationProblemPlusJSONResponse: refused.queueConflict()}, nil
	case refused != nil:
		return api.SetQueueLabel422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.SetQueueLabel200JSONResponse{QueueSavedJSONResponse: api.QueueSavedJSONResponse(out)}, nil
}

// SetQueuePace saves the pace the queue plans with.
func (server) SetQueuePace(ctx context.Context, req api.SetQueuePaceRequestObject) (api.SetQueuePaceResponseObject, error) {
	b := req.Body
	var c checker
	c.opID("opId", b.OpId)
	c.queueText("pace", b.Pace, maxPaceText)
	var (
		out     api.QueueSaved
		refused *volumeRefusal
		err     error
	)
	if len(c.errs) > 0 {
		refused = queueInvalid(ctx, c.errs)
	} else {
		out, refused, err = queueSave(ctx, b.OpId, []any{"queue.pace", b.Pace},
			func(ctx context.Context, s *saves.Save, w *views.World) (queueDone, error) {
				pace, message, err := w.PlanQueuePace(b.Pace)
				if err != nil {
					return queueDone{}, err
				}
				return queueDone{Message: message}, saves.ChangePace(ctx, s, pace)
			})
	}
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.SetQueuePace409ApplicationProblemPlusJSONResponse{QueueConflictApplicationProblemPlusJSONResponse: refused.queueConflict()}, nil
	case refused != nil:
		return api.SetQueuePace422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.SetQueuePace200JSONResponse{QueueSavedJSONResponse: api.QueueSavedJSONResponse(out)}, nil
}

// UndoInQueue puts back what a save changed. The save is named by its opId:
// what it did is kept beside its answer, never on the page.
func (server) UndoInQueue(ctx context.Context, req api.UndoInQueueRequestObject) (api.UndoInQueueResponseObject, error) {
	b := req.Body
	last := orEmpty(b.Last)
	if last == "" {
		last = b.First
	}
	var c checker
	c.opID("opId", b.OpId)
	c.opID("first", b.First)
	c.opID("last", last)
	var (
		out     api.QueueSaved
		refused *volumeRefusal
		err     error
	)
	if len(c.errs) > 0 {
		refused = queueInvalid(ctx, c.errs)
	} else {
		out, refused, err = queueSave(ctx, b.OpId, []any{"queue.undo", b.First, last},
			func(ctx context.Context, s *saves.Save, w *views.World) (queueDone, error) {
				var from, to queueDone
				if err := saves.OperationAnswer(ctx, s, b.First, &from); err != nil {
					return queueDone{}, err
				}
				if err := saves.OperationAnswer(ctx, s, last, &to); err != nil {
					return queueDone{}, err
				}
				if from.Queue == nil || to.Queue == nil {
					return queueDone{}, views.ErrNotFound
				}
				undo, err := w.PlanQueueUndo(*from.Queue, *to.Queue)
				if err != nil {
					return queueDone{}, err
				}
				done := queueDone{Message: "Put back", Entry: undo.Entry}
				if undo.Kind == "add" {
					done.Entry = ""
				}
				return done, saves.UndoQueue(ctx, s, undo, w.VolumePagesBack(undo), w.IsStory(undo.Work))
			})
	}
	switch {
	case err != nil:
		return nil, err
	case refused != nil && refused.status == 409:
		return api.UndoInQueue409ApplicationProblemPlusJSONResponse{QueueConflictApplicationProblemPlusJSONResponse: refused.queueConflict()}, nil
	case refused != nil:
		return api.UndoInQueue422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: refused.fields()}, nil
	}
	return api.UndoInQueue200JSONResponse{QueueSavedJSONResponse: api.QueueSavedJSONResponse(out)}, nil
}
