package app

import (
	"context"
	"errors"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The chapter map editor (phase 47): the page as it opens, the check while the
// start pages are typed, and the save, for a volume and for a side story.

const (
	maxChapterParts = 200
	maxChapterLine  = 2000
	maxChapterLabel = 200
	maxChapterID    = 60
	maxChapterTitle = 300
)

// volumeChapters finds a volume's editor on the data as it is.
func volumeChapters(w *views.World, number string) (views.ChaptersOf, error) {
	n, ok := volumeNumber(number)
	if !ok {
		return views.ChaptersOf{}, views.ErrNotFound
	}
	return w.VolumeChaptersOf(int(n))
}

func storyChapters(w *views.World, id string) (views.ChaptersOf, error) {
	if !uuidText.MatchString(id) {
		return views.ChaptersOf{}, views.ErrNotFound
	}
	return w.StoryChaptersOf(id)
}

// editor answers with a page of the editor.
func editor(ctx context.Context, id string, find func(*views.World, string) (views.ChaptersOf, error)) (api.ChapterEditor, error) {
	w, err := world(ctx)
	if err != nil {
		return api.ChapterEditor{}, err
	}
	e, err := find(w, id)
	if err != nil {
		return api.ChapterEditor{}, err
	}
	return e.Editor(), nil
}

// GetVolumeChapters is a volume's chapter editor.
func (server) GetVolumeChapters(ctx context.Context, req api.GetVolumeChaptersRequestObject) (api.GetVolumeChaptersResponseObject, error) {
	out, err := editor(ctx, req.Number, volumeChapters)
	if err != nil {
		return nil, err
	}
	return api.GetVolumeChapters200JSONResponse(out), nil
}

// GetStoryChapters is a side story's chapter editor.
func (server) GetStoryChapters(ctx context.Context, req api.GetStoryChaptersRequestObject) (api.GetStoryChaptersResponseObject, error) {
	out, err := editor(ctx, req.Id, storyChapters)
	if err != nil {
		return nil, err
	}
	return api.GetStoryChapters200JSONResponse(out), nil
}

// parts checks the typed parts against the contract's own limits.
func (c *checker) parts(parts []api.ChapterTyped) {
	if len(parts) > maxChapterParts {
		c.add("parts", "too_long", "Keep it to "+itoa(maxChapterParts)+" parts.")
		return
	}
	number := func(field string, text *string) {
		if text != nil && (len(*text) > chapters.MaxPageDigits || strings.Trim(*text, "0123456789") != "") {
			c.add(field, "bad_format", "Type a whole number of at most "+itoa(chapters.MaxPageDigits)+" digits.")
		}
	}
	for i, p := range parts {
		at := "parts[" + itoa(i) + "]."
		number(at+"start", &p.Start)
		number(at+"number", p.Number)
		c.queueText(at+"id", orEmpty(p.Id), maxChapterID)
		c.queueText(at+"label", orEmpty(p.Label), maxChapterLabel)
		c.queueText(at+"title", orEmpty(p.Title), maxChapterTitle)
	}
}

// chapterPreview checks the parts as they are typed.
func chapterPreview(ctx context.Context, id string, body api.ChapterPreview, find func(*views.World, string) (views.ChaptersOf, error)) (api.ChapterPreviewed, *api.Problem, error) {
	var c checker
	c.parts(body.Parts)
	c.queueText("line", orEmpty(body.Line), maxChapterLine)
	if len(c.errs) > 0 {
		p := fieldProblems(ctx, c.errs)
		return api.ChapterPreviewed{}, &p, nil
	}
	w, err := world(ctx)
	if err != nil {
		return api.ChapterPreviewed{}, nil, err
	}
	e, err := find(w, id)
	if err != nil {
		return api.ChapterPreviewed{}, nil, err
	}
	return e.Preview(body), nil, nil
}

// PreviewVolumeChapters checks a volume's start pages.
func (server) PreviewVolumeChapters(ctx context.Context, req api.PreviewVolumeChaptersRequestObject) (api.PreviewVolumeChaptersResponseObject, error) {
	out, bad, err := chapterPreview(ctx, req.Number, *req.Body, volumeChapters)
	if err != nil {
		return nil, err
	}
	if bad != nil {
		return api.PreviewVolumeChapters422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(*bad)}, nil
	}
	return api.PreviewVolumeChapters200JSONResponse(out), nil
}

// PreviewStoryChapters checks a story's start pages.
func (server) PreviewStoryChapters(ctx context.Context, req api.PreviewStoryChaptersRequestObject) (api.PreviewStoryChaptersResponseObject, error) {
	out, bad, err := chapterPreview(ctx, req.Id, *req.Body, storyChapters)
	if err != nil {
		return nil, err
	}
	if bad != nil {
		return api.PreviewStoryChapters422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(*bad)}, nil
	}
	return api.PreviewStoryChapters200JSONResponse(out), nil
}

// chapterSave is one save of the editor; refused is its 409, bad its 422.
type chapterSave struct {
	id, opID, version string
	parts             []api.ChapterTyped
	track             *bool // nil for a volume
	lock              func(context.Context, *saves.Save) error
	find              func(*views.World, string) (views.ChaptersOf, error)
}

func (b chapterSave) run(ctx context.Context) (out api.ChaptersSaved, refused *api.ChaptersRefused, bad *api.Problem, err error) {
	var c checker
	c.opID("opId", b.opID)
	c.parts(b.parts)
	c.queueText("version", b.version, maxChapterID)
	if len(c.errs) > 0 {
		p := fieldProblems(ctx, c.errs)
		return out, nil, &p, nil
	}
	out, err = repeatable(ctx, b.opID, []any{"chapters", b.id, b.version, b.parts, b.track}, func(ctx context.Context, s *saves.Save) (api.ChaptersSaved, error) {
		if err := b.lock(ctx, s); err != nil {
			return api.ChaptersSaved{}, err
		}
		w, err := formWorld(ctx, s)
		if err != nil {
			return api.ChaptersSaved{}, err
		}
		e, err := b.find(w, b.id)
		if err != nil {
			return api.ChaptersSaved{}, err
		}
		plan, err := e.Plan(b.version, b.parts, b.track)
		if err != nil {
			return api.ChaptersSaved{}, err
		}
		return api.ChaptersSaved{Message: "Pages saved"}, saves.SaveChapters(ctx, s, plan)
	})
	var (
		differ *views.ChaptersDiffer
		wrong  *views.Refused
	)
	switch {
	case err == nil:
		return out, nil, nil, nil
	case errors.Is(err, saves.ErrNotFound):
		return out, nil, nil, views.ErrNotFound
	case errors.As(err, &wrong):
		p := fieldProblems(ctx, wrong.Problems)
		return out, nil, &p, nil
	case errors.As(err, &differ):
		p := logged(ctx, api.Problem{Type: typeChangedElsewhere, Title: "These pages were changed on your other device.", Status: 409}, oplog.Warning, "save.changed_elsewhere", "", nil)
		return out, &api.ChaptersRefused{Type: p.Type, Title: p.Title, Status: p.Status, ErrorId: p.ErrorId, Rows: &differ.Rows, Version: &differ.Version}, nil, nil
	case errors.Is(err, saves.ErrOpReused):
		p := logged(ctx, api.Problem{Type: typeOperationReused, Title: "This operation ID was already used for a different request.", Status: 409}, oplog.Warning, "save.op_reused", "", nil)
		return out, &api.ChaptersRefused{Type: p.Type, Title: p.Title, Status: p.Status, ErrorId: p.ErrorId}, nil, nil
	}
	return out, nil, nil, err
}

// SaveVolumeChapters saves a volume's parts.
func (server) SaveVolumeChapters(ctx context.Context, req api.SaveVolumeChaptersRequestObject) (api.SaveVolumeChaptersResponseObject, error) {
	n, ok := volumeNumber(req.Number)
	if !ok {
		return nil, views.ErrNotFound
	}
	b := req.Body
	out, refused, bad, err := chapterSave{
		id: req.Number, opID: b.OpId, version: b.Version, parts: b.Parts, find: volumeChapters,
		lock: func(ctx context.Context, s *saves.Save) error { return saves.LockVolume(ctx, s, int(n)) },
	}.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.SaveVolumeChapters409ApplicationProblemPlusJSONResponse(*refused), nil
	case bad != nil:
		return api.SaveVolumeChapters422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(*bad)}, nil
	}
	return api.SaveVolumeChapters200JSONResponse(out), nil
}

// SaveStoryChapters saves a story's parts and its switch.
func (server) SaveStoryChapters(ctx context.Context, req api.SaveStoryChaptersRequestObject) (api.SaveStoryChaptersResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	out, refused, bad, err := chapterSave{
		id: req.Id, opID: b.OpId, version: b.Version, parts: b.Parts, track: &b.Track, find: storyChapters,
		lock: func(ctx context.Context, s *saves.Save) error { return saves.LockStory(ctx, s, req.Id) },
	}.run(ctx)
	switch {
	case err != nil:
		return nil, err
	case refused != nil:
		return api.SaveStoryChapters409ApplicationProblemPlusJSONResponse(*refused), nil
	case bad != nil:
		return api.SaveStoryChapters422ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(*bad)}, nil
	}
	return api.SaveStoryChapters200JSONResponse(out), nil
}
