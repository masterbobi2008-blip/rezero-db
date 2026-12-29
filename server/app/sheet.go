package app

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Google Sheet (phase 69, D9 W1). The API never talks to Google: the jobs
// service (jobs/, Python) does. It asks here for what to write, takes the sheet
// for one push at a time, and says how the push ended.

const (
	// jobsPart is the jobs service's row in auth.service_key.
	jobsPart = "jobs"
	// pushJob is a push's name in ops.job_run.
	pushJob = "sheet_push"
	// claimLasts is how long a push may hold the sheet. The jobs service stops
	// writing well before (jobs/src/rezero_jobs/push.py), so a push that died is
	// never still at work when the next one starts.
	claimLasts = 4 * time.Minute

	typeSheetBusy      = "urn:rezero-db:problem:sheet-busy"
	typeSheetNotLinked = "urn:rezero-db:problem:sheet-not-linked"
	typeSheetClaimOver = "urn:rezero-db:problem:sheet-claim-over"
)

var runCode = regexp.MustCompile(`^[a-z0-9_.]{1,60}$`)

func at(t time.Time) pgtype.Timestamptz { return pgtype.Timestamptz{Time: t, Valid: true} }

func sheetRefused(kind, title string) api.SheetRefusedApplicationProblemPlusJSONResponse {
	return api.SheetRefusedApplicationProblemPlusJSONResponse(api.Problem{Type: kind, Title: title, Status: http.StatusConflict})
}

// GetSheetData answers the jobs service with everything a push writes.
func (server) GetSheetData(ctx context.Context, _ api.GetSheetDataRequestObject) (api.GetSheetDataResponseObject, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sheet.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	link, err := store.New(pool).GetSheetLink(ctx)
	if err != nil {
		return nil, oplog.Coded("sheet.link", err)
	}
	data, err := views.Load(ctx, pool)
	if err != nil {
		return nil, err
	}
	out := views.Build(data, now()).Sheet(now())
	out.Spreadsheet = link.SpreadsheetID
	return api.GetSheetData200JSONResponse(out), nil
}

// ClaimSheetPush takes the sheet for one push.
func (server) ClaimSheetPush(ctx context.Context, _ api.ClaimSheetPushRequestObject) (api.ClaimSheetPushResponseObject, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sheet.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	q := store.New(pool)
	t := now()
	claim, err := q.ClaimSheet(ctx, store.ClaimSheetParams{Until: at(t.Add(claimLasts)), Now: at(t)})
	if err == nil {
		return api.ClaimSheetPush200JSONResponse{Claim: claim}, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, oplog.Coded("sheet.claim", err)
	}
	link, err := q.GetSheetLink(ctx)
	if err != nil {
		return nil, oplog.Coded("sheet.link", err)
	}
	refused := sheetRefused(typeSheetBusy, "Another push is running.")
	if link.SpreadsheetID == nil {
		refused = sheetRefused(typeSheetNotLinked, "No sheet is linked.")
	}
	return api.ClaimSheetPush409ApplicationProblemPlusJSONResponse{SheetRefusedApplicationProblemPlusJSONResponse: refused}, nil
}

// FinishSheetPush gives the sheet back and writes the run down: counts, tab
// names, a code and an ID, never a name.
func (server) FinishSheetPush(ctx context.Context, req api.FinishSheetPushRequestObject) (api.FinishSheetPushResponseObject, error) {
	b := req.Body
	var c checker
	if b.Claim == "" {
		c.add("claim", "missing", "Send the claim.")
	}
	if b.Code != nil && !runCode.MatchString(*b.Code) {
		c.add("code", "bad_format", "Send a short code.")
	}
	missing := []api.SheetMissing{}
	if b.Missing != nil {
		missing = *b.Missing
	}
	for _, m := range missing {
		if !sheetTabs[m.Tab] || m.Count < 0 || slices.ContainsFunc(m.Rows, func(r string) bool { return !missingRow.MatchString(r) }) {
			c.add("missing", "unknown", "Name the tabs the push writes, and their rows by the sheet's own words.")
			break
		}
	}
	job := api.Push
	if b.Job != nil {
		job = *b.Job
	}
	if !job.Valid() {
		c.add("job", "unknown", "Send push or link.")
	}
	rows := 0
	for _, t := range b.Tabs {
		if !sheetTabs[t.Tab] || t.Rows < 0 || t.Cells < 0 {
			c.add("tabs", "unknown", "Name the tabs the push writes, with their counts.")
			break
		}
		rows += t.Rows
	}
	if len(c.errs) > 0 {
		return api.FinishSheetPush422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	over := api.FinishSheetPush409ApplicationProblemPlusJSONResponse{
		SheetRefusedApplicationProblemPlusJSONResponse: sheetRefused(typeSheetClaimOver, "This push is over."),
	}
	if !uuidText.MatchString(b.Claim) {
		return over, nil
	}
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sheet.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	tx, err := pool.Begin(ctx)
	if err != nil {
		return nil, oplog.Coded("sheet.begin", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)
	until, err := q.SheetClaimedUntil(ctx, &b.Claim)
	if errors.Is(err, pgx.ErrNoRows) {
		return over, nil
	}
	if err != nil {
		return nil, oplog.Coded("sheet.claim", err)
	}
	good := b.Code == nil
	behind, err := q.ReleaseSheet(ctx, store.ReleaseSheetParams{Good: good && job == api.Push, Claim: &b.Claim})
	if err != nil {
		return nil, oplog.Coded("sheet.release", err)
	}
	run := store.AddJobRunParams{
		Job: "sheet_" + string(job), StartedAt: at(until.Time.Add(-claimLasts)), FinishedAt: at(now()), Status: "succeeded",
		RowsWritten: int32p(rows), Report: views.SheetRunWords(b.Tabs, missing),
	}
	if !good {
		id := oplog.NewErrorID()
		run.Status, run.Code, run.ErrorID = "failed", b.Code, &id
	}
	id, err := q.AddJobRun(ctx, run)
	if err != nil {
		return nil, oplog.Coded("sheet.run", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, oplog.Coded("sheet.commit", err)
	}
	if !good {
		info := infoFrom(ctx)
		oplog.Record(ctx, oplog.Line{
			Level: oplog.Error, Event: "sheet.push_failed", ErrorID: *run.ErrorID, Method: info.method, Route: info.route, Cause: *b.Code,
		})
	}
	return api.FinishSheetPush200JSONResponse{Run: id, Behind: behind, ErrorId: run.ErrorID}, nil
}

// sheetTabs are the tabs a push may name in its report: a name can't get into
// the log this way.
var sheetTabs = map[string]bool{
	"app_Stories": true, "app_Ratings": true, "app_Sessions": true, "app_Volumes": true,
	"app_Queue": true, "app_Index": true, "app_Meta": true, "app_Chapters": true,
	"Daily Log": true, "Mainline Volumes": true, "Journey Timeline": true, "Sidecontent": true,
}

// missingRow is how a push may name a row it didn't find: a volume, a block or a
// setting in the sheet's own words, or a story's ID. Never a name.
var missingRow = regexp.MustCompile(`^(Volume [0-9]{1,2}|Side content after Volume [0-9]{1,2}|Arc [0-9]{1,2} length|Total days|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$`)

func int32p(n int) *int32 {
	x := int32(min(n, 1<<30))
	return &x
}
