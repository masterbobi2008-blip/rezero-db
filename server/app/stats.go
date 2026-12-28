package app

import (
	"context"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// GetStatsView is the Stats page (phase 52).
func (server) GetStatsView(ctx context.Context, _ api.GetStatsViewRequestObject) (api.GetStatsViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetStatsView200JSONResponse(w.Stats()), nil
}
