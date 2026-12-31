package app

import (
	"context"
	"errors"
	"net/http"
	"os"
	"regexp"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// Backups (phase 73, D9 W3). The API never reads the tables for one and never sees
// one: the jobs service (jobs/, Python) makes it with a login that only reads, and
// says here how it ended. This file holds the list, the claim, the keep rule's answer
// and what the laptop's command may ask.

const (
	// backupPart is the laptop's command's row in auth.service_key.
	backupPart = "backup"
	// BackupKeyHeader carries its key.
	BackupKeyHeader = "X-Backup-Key"
	// backupJob is a backup's name in ops.job_run.
	backupJob = "backup"

	typeBackupBusy = "urn:rezero-db:problem:backup-busy"
	typeBackupMade = "urn:rezero-db:problem:backup-made"
	typeBackupOver = "urn:rezero-db:problem:backup-over"

	backupDied = "backup.died"

	maxCheckCount = 1_000_000
)

var sha256Text = regexp.MustCompile(`^[0-9a-f]{64}$`)

// laptopRoutes are the routes only the laptop's command may ask (phase 73): its key
// opens them, a session doesn't, and its key opens nothing else.
var laptopRoutes = map[string]bool{
	"GET " + BaseURL + "/backups/stored":               true,
	"GET " + BaseURL + "/backups/stored/{id}":          true,
	"POST " + BaseURL + "/backups/stored/{id}/arrived": true,
}

// backupKeyOK checks the laptop's key. Tests that run without a database stand in for it.
var backupKeyOK = func(ctx context.Context, key string) (bool, error) { return serviceKeyOK(ctx, backupPart, key) }

// backupKeyed says whether this deployment can make a backup: the reading login and the
// store (on a preview the stand-in, which keeps nothing).
var backupKeyed = func() bool {
	return len(os.Getenv("JOBS_API_KEY")) >= 32 && os.Getenv("BACKUP_DATABASE_URL") != "" &&
		(os.Getenv("BLOB_READ_WRITE_TOKEN") != "" || (os.Getenv("BACKUP_STORE") == "stand-in" && !onProduction()))
}

func backupRefused(kind, title string) api.BackupRefusedApplicationProblemPlusJSONResponse {
	return api.BackupRefusedApplicationProblemPlusJSONResponse(api.Problem{Type: kind, Title: title, Status: http.StatusConflict})
}

func backupsPool() (database.DB, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("backup.pool", err)
	}
	return pool, nil
}

// backupFacts is what the app knows about its backups.
func backupFacts(ctx context.Context) (views.BackupsNow, error) {
	pool, err := backupsPool()
	if err != nil {
		return views.BackupsNow{}, err
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	rows, err := store.New(pool).ListBackups(ctx)
	if err != nil {
		return views.BackupsNow{}, oplog.Coded("backup.list", err)
	}
	b := views.BackupsNow{Keyed: backupKeyed()}
	for _, r := range rows {
		run := views.BackupRun{ID: r.ID, Status: r.Status, Started: r.StartedAt.Time, Laptop: r.LaptopAt.Time}
		if r.SizeBytes != nil {
			run.Size = *r.SizeBytes
		}
		if r.Code != nil && r.ErrorID != nil {
			run.Code, run.ErrorID = *r.Code, *r.ErrorID
		}
		run.Check = views.BackupCheckRun{Since: r.CheckingSince.Time, At: r.CheckedAt.Time}
		if r.CheckCode != nil {
			run.Check.Code = *r.CheckCode
		}
		if r.CheckCount != nil {
			run.Check.Count = int(*r.CheckCount)
		}
		b.Runs = append(b.Runs, run)
	}
	return b, nil
}

func backupsNow(ctx context.Context) (api.BackupsView, error) {
	b, err := backupFacts(ctx)
	if err != nil {
		return api.BackupsView{}, err
	}
	return views.BackupsView(b, now()), nil
}

// GetBackups is the Backups room and its plate.
func (server) GetBackups(ctx context.Context, _ api.GetBackupsRequestObject) (api.GetBackupsResponseObject, error) {
	v, err := backupsNow(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetBackups200JSONResponse(v), nil
}

// jobsBackup is what the jobs service is told about a backup that may begin.
type jobsBackup struct {
	Claim     string    `json:"claim"`
	StartedAt time.Time `json:"startedAt"`
	App       string    `json:"app"`
}

// beginBackup writes off one that died and makes the new one's row; "" when it may not begin.
func beginBackup(ctx context.Context, kind string) (string, time.Time, error) {
	t := now().UTC().Truncate(time.Second) // the moment in its name
	pool, err := backupsPool()
	if err != nil {
		return "", t, err
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	q := store.New(pool)
	id := oplog.NewErrorID()
	died, err := q.WriteOffBackup(ctx, store.WriteOffBackupParams{Now: at(t), ErrorID: &id, BegunBefore: at(t.Add(-views.BackupLasts))})
	if err != nil {
		return "", t, oplog.Coded("backup.write_off", err)
	}
	for range died {
		logBackupFailure(ctx, id, backupDied)
	}
	claim, err := q.BeginBackup(ctx, store.BeginBackupParams{Kind: kind, Now: at(t)})
	if errors.Is(err, pgx.ErrNoRows) {
		return "", t, nil
	}
	if err != nil {
		return "", t, oplog.Coded("backup.begin", err)
	}
	return claim, t, nil
}

func logBackupFailure(ctx context.Context, id, code string) {
	info := infoFrom(ctx)
	oplog.Record(ctx, oplog.Line{Level: oplog.Error, Event: "backup.failed", ErrorID: id, Method: info.method, Route: info.route, Cause: code})
}

// MakeBackup is "Back up now": its row is made first, so the answer already says
// "running" and two presses can't start two.
func (server) MakeBackup(ctx context.Context, _ api.MakeBackupRequestObject) (api.MakeBackupResponseObject, error) {
	if backupKeyed() {
		claim, t, err := beginBackup(ctx, "manual")
		if err != nil {
			return nil, err
		}
		if claim != "" {
			if _, err := askJobs(ctx, "/backup", jobsBackup{Claim: claim, StartedAt: t, App: buildinfo.Version}, jobsStart, true); err != nil {
				code := errJobsUnreachable.Error()
				if _, err := endBackup(ctx, api.BackupResult{Claim: claim, Code: &code}); err != nil && !errors.Is(err, pgx.ErrNoRows) {
					return nil, err
				}
			}
		}
	}
	v, err := backupsNow(ctx)
	if err != nil {
		return nil, err
	}
	return api.MakeBackup200JSONResponse(v), nil
}

// ClaimBackup begins the night's backup.
func (server) ClaimBackup(ctx context.Context, _ api.ClaimBackupRequestObject) (api.ClaimBackupResponseObject, error) {
	claim, t, err := beginBackup(ctx, "daily")
	if err != nil {
		return nil, err
	}
	if claim != "" {
		return api.ClaimBackup200JSONResponse{Claim: claim, StartedAt: t, App: buildinfo.Version}, nil
	}
	b, err := backupFacts(ctx)
	if err != nil {
		return nil, err
	}
	refused := backupRefused(typeBackupMade, "This night's backup is made already.")
	for _, r := range b.Runs {
		if r.Status == "running" {
			refused = backupRefused(typeBackupBusy, "Another backup is running.")
		}
	}
	return api.ClaimBackup409ApplicationProblemPlusJSONResponse{BackupRefusedApplicationProblemPlusJSONResponse: refused}, nil
}

// FinishBackup writes a backup's end down and answers with what the keep rule lets go.
func (server) FinishBackup(ctx context.Context, req api.FinishBackupRequestObject) (api.FinishBackupResponseObject, error) {
	b := *req.Body
	var c checker
	if b.Claim == "" {
		c.add("claim", "missing", "Send the claim.")
	}
	if b.Code != nil && !runCode.MatchString(*b.Code) {
		c.add("code", "bad_format", "Send a short code.")
	}
	if b.Code == nil && (b.Name == nil || !views.BackupName.MatchString(*b.Name) ||
		b.Size == nil || *b.Size < 1 || b.Sha256 == nil || !sha256Text.MatchString(*b.Sha256)) {
		c.add("name", "missing", "Send the name, the size and the checksum of a backup that went well.")
	}
	for _, n := range []*int{b.Tables, b.Rows, b.Files} {
		if n != nil && *n < 0 {
			c.add("rows", "out_of_range", "A count can't be below 0.")
			break
		}
	}
	if len(c.errs) > 0 {
		return api.FinishBackup422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	over := api.FinishBackup409ApplicationProblemPlusJSONResponse{
		BackupRefusedApplicationProblemPlusJSONResponse: backupRefused(typeBackupOver, "This backup is over."),
	}
	if !uuidText.MatchString(b.Claim) {
		return over, nil
	}
	ended, err := endBackup(ctx, b)
	if errors.Is(err, pgx.ErrNoRows) {
		return over, nil
	}
	if err != nil {
		return nil, err
	}
	return api.FinishBackup200JSONResponse(ended), nil
}

func countOf(n *int) int {
	if n == nil {
		return 0
	}
	return *n
}

// endBackup writes the end down, in ops.backup and as a job's run; pgx.ErrNoRows when
// the backup isn't running any more.
func endBackup(ctx context.Context, b api.BackupResult) (api.BackupEnded, error) {
	out := api.BackupEnded{Remove: []string{}}
	pool, err := backupsPool()
	if err != nil {
		return out, err
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	tx, err := pool.Begin(ctx)
	if err != nil {
		return out, oplog.Coded("backup.begin_end", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)
	t := now()
	run := store.AddJobRunParams{Job: backupJob, FinishedAt: at(t), RowsWritten: int32p(0)}
	if b.Code != nil {
		id := oplog.NewErrorID()
		row, err := q.BackupFailed(ctx, store.BackupFailedParams{ID: b.Claim, Now: at(t), Code: b.Code, ErrorID: &id})
		if err != nil {
			return out, endCause("backup.failed", err)
		}
		run.StartedAt, run.Status, run.Code, run.ErrorID = row.StartedAt, "failed", b.Code, &id
		run.Report = row.Kind
		out.ErrorId = &id
	} else {
		row, err := q.BackupMade(ctx, store.BackupMadeParams{ID: b.Claim, Now: at(t), Name: b.Name, Size: *b.Size, Sha256: b.Sha256})
		if err != nil {
			return out, endCause("backup.made", err)
		}
		if b.Stored != nil {
			out.Remove = views.BackupsToRemove(*b.Name, *b.Stored)
			gone := map[string]bool{}
			for _, name := range out.Remove {
				gone[name] = true
			}
			held := []string{*b.Name}
			for _, name := range *b.Stored {
				if !gone[name] {
					held = append(held, name)
				}
			}
			if err := q.BackupsGone(ctx, store.BackupsGoneParams{Now: at(t), Held: held}); err != nil {
				return out, oplog.Coded("backup.gone", err)
			}
		}
		run.StartedAt, run.Status = row.StartedAt, "succeeded"
		run.RowsWritten = int32p(countOf(b.Rows))
		run.Report = views.BackupRunWords(row.Kind, countOf(b.Tables), countOf(b.Rows), countOf(b.Files), len(out.Remove))
	}
	if run.StartedAt.Time.After(t) {
		run.StartedAt = at(t)
	}
	if _, err := q.AddJobRun(ctx, run); err != nil {
		return out, oplog.Coded("backup.run", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return out, oplog.Coded("backup.commit", err)
	}
	if out.ErrorId != nil {
		logBackupFailure(ctx, *out.ErrorId, *b.Code)
	}
	return out, nil
}

// endCause keeps "not running any more" apart from a database that failed.
func endCause(code string, err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	return oplog.Coded(code, err)
}

// --- Check this backup ------------------------------------------------------------------

// jobsCheck is what the jobs service is told about a backup to check.
type jobsCheck struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Sha256 string `json:"sha256"`
}

// CheckBackup is "Check this backup" (phase 74). Its row says "checking" before the
// jobs service is asked, so two presses are one check.
func (server) CheckBackup(ctx context.Context, req api.CheckBackupRequestObject) (api.CheckBackupResponseObject, error) {
	b, err := backupFacts(ctx)
	if err != nil {
		return nil, err
	}
	if !slices.ContainsFunc(b.Runs, func(r views.BackupRun) bool { return r.ID == req.Id && r.Status == "succeeded" }) {
		return nil, views.ErrNotFound
	}
	pool, err := backupsPool()
	if err != nil {
		return nil, err
	}
	short, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	t := now()
	row, err := store.New(pool).BeginBackupCheck(short, store.BeginBackupCheckParams{ID: req.Id, Now: at(t), BegunBefore: at(t.Add(-views.BackupLasts))})
	switch {
	case errors.Is(err, pgx.ErrNoRows): // it runs already
	case err != nil:
		return nil, oplog.Coded("backup.begin_check", err)
	default:
		if _, err := askJobs(ctx, "/check", jobsCheck{ID: req.Id, Name: *row.Name, Sha256: *row.Sha256}, jobsStart, true); err != nil {
			code := errJobsUnreachable.Error()
			if errors.Is(err, errJobsNotSetUp) {
				code = errJobsNotSetUp.Error()
			}
			if err := endCheck(ctx, api.BackupChecked{Id: req.Id, Code: &code}); err != nil && !errors.Is(err, pgx.ErrNoRows) {
				return nil, err
			}
		}
	}
	v, err := backupsNow(ctx)
	if err != nil {
		return nil, err
	}
	return api.CheckBackup200JSONResponse(v), nil
}

// BackupChecked writes down how a check ended.
func (server) BackupChecked(ctx context.Context, req api.BackupCheckedRequestObject) (api.BackupCheckedResponseObject, error) {
	b := *req.Body
	var c checker
	if b.Id == "" {
		c.add("id", "missing", "Send the backup's ID.")
	}
	if b.Code != nil && !runCode.MatchString(*b.Code) {
		c.add("code", "bad_format", "Send a short code.")
	}
	if b.Count != nil && (*b.Count < 0 || *b.Count > maxCheckCount) {
		c.add("count", "out_of_range", "A count is between 0 and 1,000,000.")
	}
	if len(c.errs) > 0 {
		return api.BackupChecked422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	err := pgx.ErrNoRows
	if uuidText.MatchString(b.Id) {
		err = endCheck(ctx, b)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return api.BackupChecked409ApplicationProblemPlusJSONResponse{
			BackupRefusedApplicationProblemPlusJSONResponse: backupRefused(typeBackupOver, "No check of this backup is running."),
		}, nil
	}
	if err != nil {
		return nil, err
	}
	return api.BackupChecked204Response{}, nil
}

// endCheck writes it down, and a line in the log when all isn't right; pgx.ErrNoRows
// when no check runs.
func endCheck(ctx context.Context, b api.BackupChecked) error {
	pool, err := backupsPool()
	if err != nil {
		return err
	}
	short, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	p := store.EndBackupCheckParams{ID: b.Id, Now: at(now()), Code: b.Code}
	if b.Code != nil && b.Count != nil {
		p.Count = int32p(*b.Count)
	}
	if _, err := store.New(pool).EndBackupCheck(short, p); err != nil {
		return endCause("backup.end_check", err)
	}
	if b.Code != nil {
		info := infoFrom(ctx)
		oplog.Record(ctx, oplog.Line{Level: oplog.Error, Event: "backup.check_failed", ErrorID: oplog.NewErrorID(), Method: info.method, Route: info.route, Cause: *b.Code})
	}
	return nil
}

// --- The laptop's command -------------------------------------------------------------

func storedBackups(ctx context.Context) ([]api.StoredBackup, error) {
	pool, err := backupsPool()
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	rows, err := store.New(pool).ListStoredBackups(ctx)
	if err != nil {
		return nil, oplog.Coded("backup.stored", err)
	}
	out := []api.StoredBackup{}
	for _, r := range rows {
		out = append(out, api.StoredBackup{Id: r.ID, Name: *r.Name, Size: *r.SizeBytes, Sha256: *r.Sha256, OnLaptop: r.LaptopAt.Valid})
	}
	return out, nil
}

// GetStoredBackups lists the finished backups for the laptop's command.
func (server) GetStoredBackups(ctx context.Context, _ api.GetStoredBackupsRequestObject) (api.GetStoredBackupsResponseObject, error) {
	all, err := storedBackups(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetStoredBackups200JSONResponse{Backups: all}, nil
}

// GetStoredBackup is one of them, for the jobs service before it sends the bytes.
func (server) GetStoredBackup(ctx context.Context, req api.GetStoredBackupRequestObject) (api.GetStoredBackupResponseObject, error) {
	all, err := storedBackups(ctx)
	if err != nil {
		return nil, err
	}
	for _, b := range all {
		if b.Id == req.Id {
			return api.GetStoredBackup200JSONResponse(b), nil
		}
	}
	return nil, views.ErrNotFound
}

// BackupArrived notes that the laptop holds a checked copy.
func (server) BackupArrived(ctx context.Context, req api.BackupArrivedRequestObject) (api.BackupArrivedResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	pool, err := backupsPool()
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	if _, err := store.New(pool).BackupArrived(ctx, store.BackupArrivedParams{ID: req.Id, Now: at(now())}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, views.ErrNotFound
		}
		return nil, oplog.Coded("backup.arrived", err)
	}
	return api.BackupArrived204Response{}, nil
}

// --- Download everything ----------------------------------------------------------------

// GetExport is everything the app shows, as tables.
func (server) GetExport(ctx context.Context, _ api.GetExportRequestObject) (api.GetExportResponseObject, error) {
	pool, err := backupsPool()
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	data, err := views.Load(ctx, pool)
	if err != nil {
		return nil, err
	}
	return api.GetExport200JSONResponse(views.Build(data, now()).Export(now())), nil
}
