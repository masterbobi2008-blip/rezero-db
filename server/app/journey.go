package app

import (
	"context"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// GetJourneyView is the Journey page (phase 49).
func (server) GetJourneyView(ctx context.Context, _ api.GetJourneyViewRequestObject) (api.GetJourneyViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetJourneyView200JSONResponse(w.Journey()), nil
}
