package app

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"slices"
	"strings"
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
	typeSheetNothing   = "urn:rezero-db:problem:sheet-nothing-to-do"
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
	toLink, err := store.New(pool).ListToLink(ctx)
	if err != nil {
		return nil, oplog.Coded("sheet.to_link", err)
	}
	w := views.Build(data, now())
	out := w.Sheet(now())
	out.Spreadsheet, out.ToLink, out.Live = link.SpreadsheetID, w.StillStories(toLink), onProduction()
	return api.GetSheetData200JSONResponse(out), nil
}

// ClaimSheetPush takes the sheet for one push. One the app starts by itself is
// refused while there is nothing for it to do.
func (server) ClaimSheetPush(ctx context.Context, req api.ClaimSheetPushRequestObject) (api.ClaimSheetPushResponseObject, error) {
	why, change := req.Body.Why, req.Body.Change
	var c checker
	switch {
	case !why.Valid():
		c.add("why", "unknown", "Send save, daily or now.")
	case (why == api.Save) != (change != nil):
		c.add("change", "missing", "Send the change with a push after a save, and only then.")
	}
	if len(c.errs) > 0 {
		return api.ClaimSheetPush422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sheet.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	q := store.New(pool)
	t := now()
	claim, err := q.ClaimSheet(ctx, store.ClaimSheetParams{Until: at(t.Add(claimLasts)), Now: at(t), Own: why != api.Now, Change: change})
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
	refused := sheetRefused(typeSheetNothing, "There is nothing for this push to do.")
	switch {
	case link.SpreadsheetID == nil:
		refused = sheetRefused(typeSheetNotLinked, "No sheet is linked.")
	case link.ClaimedUntil.Valid && link.ClaimedUntil.Time.After(t):
		refused = sheetRefused(typeSheetBusy, "Another push is running.")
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
	ended, err := finishSheet(ctx, b.Claim, "sheet_"+string(job), rows, views.SheetRunWords(b.Tabs, missing), b.Code)
	if errors.Is(err, pgx.ErrNoRows) {
		return over, nil
	}
	if err != nil {
		return nil, err
	}
	return api.FinishSheetPush200JSONResponse(ended), nil
}

// sameTrouble is how long a push that fails in the same way again keeps the first
// one's error ID and adds no line to the log: an open app tries every minute.
const sameTrouble = time.Hour

// finishSheet gives the claim back and writes the run down; pgx.ErrNoRows when the
// claim isn't held any more.
func finishSheet(ctx context.Context, claim, job string, rows int, report string, code *string) (api.SheetPushEnded, error) {
	none := api.SheetPushEnded{}
	pool, err := database.Pool()
	if err != nil {
		return none, oplog.Coded("sheet.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	tx, err := pool.Begin(ctx)
	if err != nil {
		return none, oplog.Coded("sheet.begin", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)
	until, err := q.SheetClaimedUntil(ctx, &claim)
	if errors.Is(err, pgx.ErrNoRows) {
		return none, err
	}
	if err != nil {
		return none, oplog.Coded("sheet.claim", err)
	}
	good := code == nil
	left, err := q.ReleaseSheet(ctx, store.ReleaseSheetParams{Good: good && job == pushJob, Claim: &claim})
	if err != nil {
		return none, oplog.Coded("sheet.release", err)
	}
	run := store.AddJobRunParams{
		Job: job, StartedAt: at(until.Time.Add(-claimLasts)), FinishedAt: at(now()), Status: "succeeded",
		RowsWritten: int32p(rows), Report: report,
	}
	again := false
	if !good {
		id := oplog.NewErrorID()
		if job == pushJob {
			last, err := q.LastSheetRuns(ctx, store.LastSheetRunsParams{Job: pushJob, Since: at(now().Add(-sameTrouble))})
			if err != nil {
				return none, oplog.Coded("sheet.runs", err)
			}
			if good, failed := lastRuns(last); failed != nil && failed.Code == *code && (good == nil || failed.At.After(good.At)) {
				id, again = failed.ErrorID, true
			}
		}
		run.Status, run.Code, run.ErrorID = "failed", code, &id
	}
	id, err := q.AddJobRun(ctx, run)
	if err != nil {
		return none, oplog.Coded("sheet.run", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return none, oplog.Coded("sheet.commit", err)
	}
	if !good && !again {
		info := infoFrom(ctx)
		oplog.Record(ctx, oplog.Line{
			Level: oplog.Error, Event: "sheet.push_failed", ErrorID: *run.ErrorID, Method: info.method, Route: info.route, Cause: *code,
		})
	}
	return api.SheetPushEnded{Run: id, Behind: left.Behind, Change: left.ChangeNo, ErrorId: run.ErrorID}, nil
}

// lastRuns are a job's last run that went well and the last that failed.
func lastRuns(rows []store.LastSheetRunsRow) (good, failed *views.SheetRun) {
	for _, r := range rows {
		run := &views.SheetRun{At: r.FinishedAt.Time}
		if r.RowsWritten != nil {
			run.Rows = int(*r.RowsWritten)
		}
		if r.Status == "succeeded" {
			good = run
			continue
		}
		if r.Code != nil && r.ErrorID != nil {
			run.Code, run.ErrorID = *r.Code, *r.ErrorID
		}
		failed = run
	}
	return good, failed
}

// --- The room of Settings (phase 71) --------------------------------------------------

// sheetNow is the sheet as Settings shows it; the line at the top speaks of the backups too.
func sheetNow(ctx context.Context) (api.SheetView, error) {
	s, err := sheetFacts(ctx)
	if err != nil {
		return api.SheetView{}, err
	}
	b, err := backupFacts(ctx)
	if err != nil {
		return api.SheetView{}, err
	}
	return views.SheetView(s, b, now()), nil
}

// sheetFacts is what the app knows about its sheet.
func sheetFacts(ctx context.Context) (views.SheetNow, error) {
	pool, err := database.Pool()
	if err != nil {
		return views.SheetNow{}, oplog.Coded("sheet.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	q := store.New(pool)
	link, err := q.GetSheetLink(ctx)
	if err != nil {
		return views.SheetNow{}, oplog.Coded("sheet.link", err)
	}
	s := views.SheetNow{
		Linked: link.SpreadsheetID != nil, Auto: link.PushAfterSave, Keyed: sheetKeyed(),
		Behind: link.ChangeNo > link.PushedNo, BehindSince: link.BehindSince.Time,
		ClaimedUntil: link.ClaimedUntil.Time, LastPull: link.LastPullAt.Time, Account: sheetAccount(),
	}
	if link.Title != nil {
		s.Name = *link.Title
	}
	if s.Linked {
		runs, err := q.LastSheetRuns(ctx, store.LastSheetRunsParams{Job: pushJob, Since: link.LinkedAt})
		if err != nil {
			return views.SheetNow{}, oplog.Coded("sheet.runs", err)
		}
		pulls, err := q.LastSheetRuns(ctx, store.LastSheetRunsParams{Job: pullJob, Since: link.LinkedAt})
		if err != nil {
			return views.SheetNow{}, oplog.Coded("sheet.runs", err)
		}
		s.Good, s.Failed = lastRuns(runs)
		s.Pulled, s.PullFailed = lastRuns(pulls)
	}
	return s, nil
}

// GetSheet is the Google Sheet's room, the line at the top and the Push plate.
func (server) GetSheet(ctx context.Context, _ api.GetSheetRequestObject) (api.GetSheetResponseObject, error) {
	v, err := sheetNow(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetSheet200JSONResponse(v), nil
}

// ChangeSheet turns "Push after each save" on or off. With two values nothing can
// be overwritten that he'd want to be asked about, so the last press counts.
func (server) ChangeSheet(ctx context.Context, req api.ChangeSheetRequestObject) (api.ChangeSheetResponseObject, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sheet.pool", err)
	}
	tctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	if on := req.Body.PushAfterSave; on != nil {
		if err := store.New(pool).SetSheetPush(tctx, *on); err != nil {
			return nil, oplog.Coded("sheet.push_after_save", err)
		}
	}
	v, err := sheetNow(ctx)
	if err != nil {
		return nil, err
	}
	return api.ChangeSheet200JSONResponse(v), nil
}

// sheetAddress finds the spreadsheet's ID in what he pasted.
var sheetAddress = regexp.MustCompile(`^(?:https://docs\.google\.com/spreadsheets/(?:u/[0-9]+/)?d/)?([A-Za-z0-9_-]{20,100})(?:[/?#].*)?$`)

// LinkSheet links a spreadsheet, once the jobs service could open it. Nothing is
// written into it: the first push is his, or follows the next save.
func (server) LinkSheet(ctx context.Context, req api.LinkSheetRequestObject) (api.LinkSheetResponseObject, error) {
	refuse := func(words string) (api.LinkSheetResponseObject, error) {
		return api.LinkSheet422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(
				fieldProblems(ctx, []api.FieldError{{Field: "link", Code: "refused", Message: words}})),
		}, nil
	}
	m := sheetAddress.FindStringSubmatch(strings.TrimSpace(req.Body.Link))
	if m == nil {
		return refuse("This isn’t the address of a Google Sheet.")
	}
	var seen struct{ Title, Code string }
	answer, err := askJobs(ctx, "/look", map[string]string{"spreadsheet": m[1]}, jobsLook, false)
	if err != nil {
		return refuse(views.SheetLinkRefused(err.Error()))
	}
	if err := json.Unmarshal(answer, &seen); err != nil {
		return refuse(views.SheetLinkRefused(""))
	}
	if seen.Code == "" && !onProduction() && !strings.HasSuffix(strings.TrimRight(seen.Title, " "), views.SheetTestCopy) {
		seen.Code = views.SheetNotTheTestCopy
	}
	if seen.Code != "" {
		return refuse(views.SheetLinkRefused(seen.Code))
	}
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sheet.pool", err)
	}
	tctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	if err := linkSheet(tctx, pool, m[1], seen.Title); err != nil {
		return nil, oplog.Coded("sheet.link", err)
	}
	v, err := sheetNow(ctx)
	if err != nil {
		return nil, err
	}
	return api.LinkSheet200JSONResponse(v), nil
}

// linkSheet writes the link down. Another sheet starts without Pull's memory: what
// was seen in the old one says nothing about it.
func linkSheet(ctx context.Context, pool database.DB, spreadsheet, title string) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)
	was, err := q.GetSheetLink(ctx)
	if err != nil {
		return err
	}
	if was.SpreadsheetID == nil || *was.SpreadsheetID != spreadsheet {
		if err := q.ForgetPull(ctx); err != nil {
			return err
		}
	}
	if err := q.LinkSheet(ctx, store.LinkSheetParams{Title: &title, Spreadsheet: &spreadsheet, Now: at(now())}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// PushSheet is "Push now": it takes the sheet itself, so the answer already says
// "pushing" and two presses can't start two pushes.
func (server) PushSheet(ctx context.Context, _ api.PushSheetRequestObject) (api.PushSheetResponseObject, error) {
	if sheetKeyed() {
		pool, err := database.Pool()
		if err != nil {
			return nil, oplog.Coded("sheet.pool", err)
		}
		tctx, cancel := context.WithTimeout(ctx, dbTimeout)
		defer cancel()
		t := now()
		claim, err := store.New(pool).ClaimSheet(tctx, store.ClaimSheetParams{Until: at(t.Add(claimLasts)), Now: at(t)})
		switch {
		case errors.Is(err, pgx.ErrNoRows): // none linked, or a push runs already
		case err != nil:
			return nil, oplog.Coded("sheet.claim", err)
		default:
			if _, err := askJobs(ctx, "/push", jobsPush{Why: api.Now, Claim: claim}, jobsStart, true); err != nil {
				code := errJobsUnreachable.Error()
				if _, err := finishSheet(ctx, claim, pushJob, 0, "", &code); err != nil && !errors.Is(err, pgx.ErrNoRows) {
					return nil, err
				}
			}
		}
	}
	v, err := sheetNow(ctx)
	if err != nil {
		return nil, err
	}
	return api.PushSheet200JSONResponse(v), nil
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
