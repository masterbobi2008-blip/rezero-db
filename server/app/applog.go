package app

import (
	"context"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// maxLogSearch is the most characters the log's search takes.
const maxLogSearch = 100

// GetAppLog is the log page (phase 68): views puts each stored line into words
// from a fixed list.
func (server) GetAppLog(ctx context.Context, req api.GetAppLogRequestObject) (api.GetAppLogResponseObject, error) {
	q, problems := orEmpty(req.Params.Q), req.Params.Problems != nil && *req.Params.Problems
	var c checker
	c.queueText("q", q, maxLogSearch)
	if len(c.errs) > 0 {
		return api.GetAppLog422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("log.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	rows, err := store.New(pool).RecentLog(ctx, store.RecentLogParams{Problems: problems, Most: views.AppLogRead})
	if err != nil {
		return nil, oplog.Coded("log.read", err)
	}
	lines := make([]views.LogLine, len(rows))
	for i, r := range rows {
		lines[i] = views.LogLine{
			ID: r.ID, At: r.LoggedAt.Time, Problem: r.Level != string(oplog.Info), Event: r.Event,
			ErrorID: orEmpty(r.ErrorID), Method: orEmpty(r.Method), Route: orEmpty(r.Route), Cause: orEmpty(r.Cause),
		}
	}
	return api.GetAppLog200JSONResponse(views.AppLog(lines, now(), q, problems)), nil
}
