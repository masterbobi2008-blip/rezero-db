package app

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"strconv"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// Covers and files (phase 38). The bytes are the media service's (media/);
// the API keeps what only it may: which record a file belongs to, and whether
// it may be shown now (D8 A4, DB3).

// mediaPart is the media service's row in auth.service_key.
const mediaPart = "media"

// worldNow loads the views' world, under the database's time limit.
func worldNow(ctx context.Context) (*views.World, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("media.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	data, err := views.Load(ctx, pool)
	if err != nil {
		return nil, err
	}
	return views.Build(data, now()), nil
}

// serviceKeyOK compares the hash of the key a service sent with the stored one.
func serviceKeyOK(ctx context.Context, part, key string) (bool, error) {
	pool, err := database.Pool()
	if err != nil {
		return false, oplog.Coded("service_key.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	want, err := store.New(pool).GetServiceKey(ctx, part)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, oplog.Coded("service_key.read", err)
	}
	got := sha256.Sum256([]byte(key))
	return subtle.ConstantTimeCompare([]byte(hex.EncodeToString(got[:])), []byte(want)) == 1, nil
}

// CheckMediaAccess answers the media service: 204 when the file may be shown,
// else the plain "not found" (a wrong key too, so it says nothing).
func (server) CheckMediaAccess(ctx context.Context, req api.CheckMediaAccessRequestObject) (api.CheckMediaAccessResponseObject, error) {
	if req.Params.XMediaKey == nil || !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	ok, err := serviceKeyOK(ctx, mediaPart, *req.Params.XMediaKey)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, views.ErrNotFound
	}
	w, err := worldNow(ctx)
	if err != nil {
		return nil, err
	}
	if !w.FileVisible(req.Id) {
		return nil, views.ErrNotFound
	}
	return api.CheckMediaAccess204Response{}, nil
}

// missingFile is the field problem of a body without a file.
func missingFile(ctx context.Context, file string) *api.Problem {
	var c checker
	switch {
	case file == "":
		c.add("file", "missing", "Send the file's ID.")
	case !uuidText.MatchString(file):
		c.add("file", "bad_format", "That isn't a file's ID.")
	default:
		return nil
	}
	p := fieldProblems(ctx, c.errs)
	return &p
}

// mediaSave runs one link or unlink; a story or file that isn't there is the
// plain "not found".
func mediaSave(ctx context.Context, fn func(context.Context, *saves.Save) error) error {
	err := storySave(ctx, fn)
	if errors.Is(err, saves.ErrNotFound) {
		return views.ErrNotFound
	}
	return err
}

// SetStoryCover links a checked picture as the story's cover.
func (server) SetStoryCover(ctx context.Context, req api.SetStoryCoverRequestObject) (api.SetStoryCoverResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	if p := missingFile(ctx, req.Body.File); p != nil {
		return api.SetStoryCover422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(*p),
		}, nil
	}
	err := mediaSave(ctx, func(ctx context.Context, s *saves.Save) error {
		return saves.SetCover(ctx, s, req.Id, req.Body.File)
	})
	if err != nil {
		return nil, err
	}
	return api.SetStoryCover204Response{}, nil
}

// RemoveStoryCover unlinks the cover the story shows, or would show. The
// answer is the same whether there was one or not.
func (server) RemoveStoryCover(ctx context.Context, req api.RemoveStoryCoverRequestObject) (api.RemoveStoryCoverResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	w, err := worldNow(ctx)
	if err != nil {
		return nil, err
	}
	book, own, ok := w.RemoveCoverTarget(req.Id)
	if !ok {
		return nil, views.ErrNotFound
	}
	err = mediaSave(ctx, func(ctx context.Context, s *saves.Save) error {
		return saves.RemoveCover(ctx, s, req.Id, book, own)
	})
	if err != nil {
		return nil, err
	}
	return api.RemoveStoryCover204Response{}, nil
}

// AttachStoryFile links a checked file to the story.
func (server) AttachStoryFile(ctx context.Context, req api.AttachStoryFileRequestObject) (api.AttachStoryFileResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	if p := missingFile(ctx, req.Body.File); p != nil {
		return api.AttachStoryFile422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(*p),
		}, nil
	}
	err := mediaSave(ctx, func(ctx context.Context, s *saves.Save) error {
		return saves.AttachFile(ctx, s, req.Id, req.Body.File)
	})
	if err != nil {
		return nil, err
	}
	return api.AttachStoryFile204Response{}, nil
}

// RemoveStoryFile takes a file off the story.
func (server) RemoveStoryFile(ctx context.Context, req api.RemoveStoryFileRequestObject) (api.RemoveStoryFileResponseObject, error) {
	if !uuidText.MatchString(req.Id) || !uuidText.MatchString(req.FileId) {
		return nil, views.ErrNotFound
	}
	err := mediaSave(ctx, func(ctx context.Context, s *saves.Save) error {
		return saves.DetachFile(ctx, s, req.Id, req.FileId)
	})
	if err != nil {
		return nil, err
	}
	return api.RemoveStoryFile204Response{}, nil
}

// GetSpinesView is Settings' list of spines (phase 39.1).
func (server) GetSpinesView(ctx context.Context, _ api.GetSpinesViewRequestObject) (api.GetSpinesViewResponseObject, error) {
	w, err := worldNow(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetSpinesView200JSONResponse(w.Spines()), nil
}

// volumeNumber reads a volume's number from an address.
func volumeNumber(text string) (int16, bool) {
	n, err := strconv.ParseInt(text, 10, 16)
	return int16(n), err == nil && n > 0
}

// SetVolumeSpine links a checked picture as a volume's spine.
func (server) SetVolumeSpine(ctx context.Context, req api.SetVolumeSpineRequestObject) (api.SetVolumeSpineResponseObject, error) {
	n, ok := volumeNumber(req.Number)
	if !ok {
		return nil, views.ErrNotFound
	}
	if p := missingFile(ctx, req.Body.File); p != nil {
		return api.SetVolumeSpine422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(*p),
		}, nil
	}
	err := mediaSave(ctx, func(ctx context.Context, s *saves.Save) error {
		return saves.SetSpine(ctx, s, n, req.Body.File)
	})
	if err != nil {
		return nil, err
	}
	return api.SetVolumeSpine204Response{}, nil
}

// RestoreVolumeSpine is the Undo of a removed spine (phase 68).
func (server) RestoreVolumeSpine(ctx context.Context, req api.RestoreVolumeSpineRequestObject) (api.RestoreVolumeSpineResponseObject, error) {
	n, ok := volumeNumber(req.Number)
	if !ok {
		return nil, views.ErrNotFound
	}
	err := mediaSave(ctx, func(ctx context.Context, s *saves.Save) error {
		return saves.RestoreSpine(ctx, s, n)
	})
	if err != nil {
		return nil, err
	}
	return api.RestoreVolumeSpine204Response{}, nil
}

// RemoveVolumeSpine takes a volume's spine off; the invented one is back.
func (server) RemoveVolumeSpine(ctx context.Context, req api.RemoveVolumeSpineRequestObject) (api.RemoveVolumeSpineResponseObject, error) {
	n, ok := volumeNumber(req.Number)
	if !ok {
		return nil, views.ErrNotFound
	}
	err := mediaSave(ctx, func(ctx context.Context, s *saves.Save) error {
		return saves.RemoveSpine(ctx, s, n)
	})
	if err != nil {
		return nil, err
	}
	return api.RemoveVolumeSpine204Response{}, nil
}
