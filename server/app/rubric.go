package app

import (
	"context"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// GetRubricView is the Rubric page (phase 60).
func (server) GetRubricView(ctx context.Context, _ api.GetRubricViewRequestObject) (api.GetRubricViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetRubricView200JSONResponse(w.Rubric()), nil
}
