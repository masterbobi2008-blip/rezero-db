package app

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// Pull from the Google Sheet (phase 72, D9 W1): the jobs service hands over the
// Sidecontent tab as it stands, views.Pull says what differs, and what Bobi ticks is
// saved like any change of his. Looking changes nothing.

const (
	// pullJob is a Pull's name in ops.job_run.
	pullJob = "sheet_pull"

	typeSheetNotRead = "urn:rezero-db:problem:sheet-not-read"
)

// readSheet asks for the tab's rows. A code says why there are none.
func readSheet(ctx context.Context, spreadsheet string) (rows [][]views.SheetCell, code string) {
	answer, err := askJobs(ctx, "/read", map[string]string{"spreadsheet": spreadsheet}, jobsLook, false)
	if err != nil {
		return nil, err.Error()
	}
	var tab struct {
		Code string
		Rows [][]views.SheetCell
	}
	switch err := json.Unmarshal(answer, &tab); {
	case err != nil, tab.Code != "" && !runCode.MatchString(tab.Code):
		return nil, errJobsUnreachable.Error()
	}
	return tab.Rows, tab.Code
}

// pullFailed writes down that the sheet couldn't be read, and returns the error ID.
// A deployment without Google's key hasn't failed: it never tried.
func pullFailed(ctx context.Context, began time.Time, code string) (string, error) {
	if code == errJobsNotSetUp.Error() {
		return "", nil
	}
	pool, err := database.Pool()
	if err != nil {
		return "", oplog.Coded("pull.pool", err)
	}
	info := infoFrom(ctx)
	id := oplog.Record(ctx, oplog.Line{Level: oplog.Error, Event: "sheet.pull_failed", Method: info.method, Route: info.route, Cause: code})
	tctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	if _, err := store.New(pool).AddJobRun(tctx, store.AddJobRunParams{
		Job: pullJob, StartedAt: at(began), FinishedAt: at(now()), Status: "failed", RowsWritten: int32p(0), Code: &code, ErrorID: &id,
	}); err != nil {
		return "", oplog.Coded("pull.run", err)
	}
	return id, nil
}

// pullFits holds a new row's texts to the form's own limits.
func pullFits(v api.StoryFormValues) bool {
	var c checker
	c.formValues(v, nil)
	return len(c.errs) == 0
}

// pullFrom works the offers out against the rows of the save's transaction.
func pullFrom(ctx context.Context, q *store.Queries, rows [][]views.SheetCell) (*views.World, views.Pull, error) {
	d, err := views.LoadFrom(ctx, q)
	if err != nil {
		return nil, views.Pull{}, err
	}
	w := views.Build(d, now())
	m, err := saves.PullMemory(ctx, q, w.CurrentRubric())
	if err != nil {
		return nil, views.Pull{}, err
	}
	return w, w.Pull(rows, m, pullFits), nil
}

// PreviewSheetPull reads the sheet and offers what could be taken.
func (server) PreviewSheetPull(ctx context.Context, _ api.PreviewSheetPullRequestObject) (api.PreviewSheetPullResponseObject, error) {
	began := now()
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("pull.pool", err)
	}
	link, err := sheetLinked(ctx, pool)
	if err != nil {
		return nil, err
	}
	if link.SpreadsheetID == nil {
		return api.PreviewSheetPull200JSONResponse(views.PullUnlinked()), nil
	}
	failed := func(code string) (api.PreviewSheetPullResponseObject, error) {
		id, err := pullFailed(ctx, began, code)
		if err != nil {
			return nil, err
		}
		return api.PreviewSheetPull200JSONResponse(views.PullFailed(code, id, now())), nil
	}
	rows, code := readSheet(ctx, *link.SpreadsheetID)
	if code != "" {
		return failed(code)
	}
	tctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	_, p, err := pullFrom(tctx, store.New(pool), rows)
	if err != nil {
		return nil, err
	}
	if p.Code != "" {
		return failed(p.Code)
	}
	return api.PreviewSheetPull200JSONResponse(p.View(link.LastPullAt.Time, now())), nil
}

func sheetLinked(ctx context.Context, pool database.DB) (store.GetSheetLinkRow, error) {
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	link, err := store.New(pool).GetSheetLink(ctx)
	if err != nil {
		return link, oplog.Coded("sheet.link", err)
	}
	return link, nil
}

type pullRequest struct {
	Op          string
	Take, Leave []string
}

// PullSheet takes the ticked changes, all or none, safe to repeat.
func (server) PullSheet(ctx context.Context, req api.PullSheetRequestObject) (api.PullSheetResponseObject, error) {
	began, b := now(), req.Body
	var c checker
	if !uuidText.MatchString(b.OpId) {
		c.add("opId", "bad_format", "Send the operation's ID, made on the device.")
	}
	if len(b.Take) == 0 || len(b.Take) > maxPulled || len(b.Leave) > maxPulled {
		c.add("take", "out_of_range", "Tick a change first.")
	}
	take, leave := map[string]bool{}, map[string]bool{}
	for _, stamp := range b.Take {
		take[stamp] = true
	}
	for _, stamp := range b.Leave {
		leave[stamp] = true
	}
	if len(c.errs) > 0 {
		return api.PullSheet422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	refuse := func(p api.Problem) (api.PullSheetResponseObject, error) {
		return api.PullSheet409ApplicationProblemPlusJSONResponse{
			SheetRefusedApplicationProblemPlusJSONResponse: api.SheetRefusedApplicationProblemPlusJSONResponse(p),
		}, nil
	}
	request := pullRequest{b.OpId, b.Take, b.Leave}
	// A press that was answered but never heard back: said again, without the sheet.
	if out, done, err := pulledBefore(ctx, request); err != nil {
		if p, ok := pullConflict(ctx, err); ok {
			return refuse(p)
		}
		return nil, err
	} else if done {
		return api.PullSheet200JSONResponse(out), nil
	}
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("pull.pool", err)
	}
	link, err := sheetLinked(ctx, pool)
	if err != nil {
		return nil, err
	}
	if link.SpreadsheetID == nil {
		return refuse(api.Problem{Type: typeSheetNotLinked, Title: "No sheet is linked.", Status: http.StatusConflict})
	}
	failed := func(code string) (api.PullSheetResponseObject, error) {
		id, err := pullFailed(ctx, began, code)
		if err != nil {
			return nil, err
		}
		p := api.Problem{Type: typeSheetNotRead, Title: views.PullWhy(code, now()), Status: http.StatusConflict}
		if id != "" {
			p.ErrorId = &id
		}
		return refuse(p)
	}
	rows, code := readSheet(ctx, *link.SpreadsheetID)
	if code != "" {
		return failed(code)
	}
	var unreadable string
	out, err := repeatable(ctx, b.OpId, request, func(ctx context.Context, s *saves.Save) (api.PullTaken, error) {
		_, p, err := pullFrom(ctx, s.Queries(), rows)
		if err != nil {
			return api.PullTaken{}, err
		}
		if unreadable = p.Code; unreadable != "" {
			return api.PullTaken{}, errPullUnreadable
		}
		// Once more with the rows locked, so nothing saved in between is lost.
		if err := saves.LockTaken(ctx, s, p, take); err != nil {
			return api.PullTaken{}, err
		}
		w, p, err := pullFrom(ctx, s.Queries(), rows)
		if err != nil {
			return api.PullTaken{}, err
		}
		done, err := saves.TakePull(ctx, s, w, p, take, leave)
		if err != nil {
			return api.PullTaken{}, err
		}
		all := done.Counts.All()
		if err := s.Queries().SetLastPull(ctx, at(now())); err != nil {
			return api.PullTaken{}, oplog.Coded("pull.last", err)
		}
		if _, err := s.Queries().AddJobRun(ctx, store.AddJobRunParams{
			Job: pullJob, StartedAt: at(began), FinishedAt: at(now()), Status: "succeeded", RowsWritten: int32p(all),
			Report: done.Counts.Report(done.Left, done.Again, len(p.Refused)),
		}); err != nil {
			return api.PullTaken{}, oplog.Coded("pull.run", err)
		}
		return api.PullTaken{Taken: all, Again: done.Again, Words: views.TakenWords(all, done.Again)}, nil
	})
	if errors.Is(err, errPullUnreadable) {
		return failed(unreadable)
	}
	if p, ok := pullConflict(ctx, err); ok {
		return refuse(p)
	}
	if err != nil {
		return nil, err
	}
	return api.PullSheet200JSONResponse(out), nil
}

// maxPulled is the most stamps one Pull may name (the contract's limit).
const maxPulled = 1000

var errPullUnreadable = errors.New("pull: the tab isn't as it was")

// pulledBefore is the answer an operation got already.
func pulledBefore(ctx context.Context, request pullRequest) (out api.PullTaken, done bool, err error) {
	fp, err := fingerprint(request)
	if err != nil {
		return out, false, err
	}
	err = storySave(ctx, func(ctx context.Context, s *saves.Save) error {
		r, found, err := saves.Replayed(ctx, s, request.Op, fp)
		if err != nil || !found {
			return err
		}
		done = true
		if err := json.Unmarshal(r.Answer, &out); err != nil {
			return oplog.Coded("pull.replay", err)
		}
		return nil
	})
	return out, done, err
}

func pullConflict(ctx context.Context, err error) (api.Problem, bool) {
	refused, ok := formRefused(ctx, err)
	if !ok {
		return api.Problem{}, false
	}
	return api.Problem{Type: refused.Type, Title: refused.Title, Status: refused.Status, ErrorId: refused.ErrorId}, true
}
