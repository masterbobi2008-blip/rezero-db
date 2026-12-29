package app

import (
	"context"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// GetGuideView is How it's calculated (phase 65).
func (server) GetGuideView(ctx context.Context, _ api.GetGuideViewRequestObject) (api.GetGuideViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetGuideView200JSONResponse(w.Guide()), nil
}
