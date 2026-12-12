package app

import (
	"context"
	"encoding/json"
	"sync"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/whatsnew"
)

// notes is the built-in "What's new" file read into the contract's types,
// once. It is made from docs/phase-notes/ (go run ./server/cmd/whatsnew).
var notes = sync.OnceValues(func() (api.WhatsNew, error) {
	var w api.WhatsNew
	err := json.Unmarshal(whatsnew.JSON(), &w)
	return w, err
})

// GetWhatsNew is the page of what each finished phase built (REL-2, HELP-2,
// phase 13). It holds no database data and nothing about a reading
// position, so it doesn't go through the reveal rules; it is locked like
// every route but health (phase 12).
func (server) GetWhatsNew(_ context.Context, _ api.GetWhatsNewRequestObject) (api.GetWhatsNewResponseObject, error) {
	w, err := notes()
	if err != nil {
		return nil, oplog.Coded("whatsnew.read", err)
	}
	return api.GetWhatsNew200JSONResponse(w), nil
}
