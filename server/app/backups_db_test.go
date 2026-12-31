package app

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

func laptopAsk[T any](t *testing.T, method, path string, want int) (out T) {
	t.Helper()
	a := send(call{method: method, path: BaseURL + path, laptop: true})
	if a.status != want {
		t.Fatalf("%s %s answered %d, want %d: %s", method, path, a.status, want, a.body)
	}
	if a.body != "" {
		if err := json.Unmarshal([]byte(a.body), &out); err != nil {
			t.Fatal(err)
		}
	}
	return out
}

// TestABackupsLife follows backups through their rows (phase 73): one at a time, one a
// night, one that died, one that failed, the keep rule and the laptop's copy.
func TestABackupsLife(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		savedNow, savedAsk, savedKeyed := now, askJobs, backupKeyed
		defer func() { now, askJobs, backupKeyed = savedNow, savedAsk, savedKeyed }()
		clock := time.Date(2026, 11, 27, 23, 5, 0, 0, time.UTC)
		now = func() time.Time { return clock }
		backupKeyed = func() bool { return true }
		var asked []jobsBackup
		var unreachable error
		askJobs = func(_ context.Context, path string, body any, _ time.Duration, startOnly bool) ([]byte, error) {
			b, ok := body.(jobsBackup)
			if !ok || path != "/backup" || !startOnly {
				t.Errorf("the jobs service was asked for %s", path)
			}
			asked = append(asked, b)
			return nil, unreachable
		}
		name := func(kind string) string {
			return "backups/dev/" + clock.Format("20060102T150405Z") + "-" + kind + ".zip"
		}
		var stored []string
		finish := func(claim, file string) api.BackupEnded {
			t.Helper()
			stored = append(stored, file)
			all, _ := json.Marshal(stored)
			return jobsAsk[api.BackupEnded](t, http.MethodPost, "/backups/finish",
				`{"claim":"`+claim+`","name":"`+file+`","size":1258291,"sha256":"`+strings.Repeat("a", 64)+`","tables":40,"rows":5210,"files":12,"stored":`+string(all)+`}`, http.StatusOK)
		}
		claim := func() string {
			t.Helper()
			return jobsAsk[api.BackupClaim](t, http.MethodPost, "/backups/claim", "", http.StatusOK).Claim
		}
		refused := func(want string) {
			t.Helper()
			if p := jobsAsk[api.Problem](t, http.MethodPost, "/backups/claim", "", http.StatusConflict); p.Type != want {
				t.Errorf("refused with %s, want %s", p.Type, want)
			}
		}
		state := func(method string, want api.BackupsViewState) api.BackupsView {
			t.Helper()
			a := send(call{method: method, path: BaseURL + "/backups"})
			var v api.BackupsView
			if err := json.Unmarshal([]byte(a.body), &v); err != nil || a.status != http.StatusOK || v.State != want {
				t.Fatalf("%s /backups: %d, %s, want %s", method, a.status, a.body, want)
			}
			return v
		}

		state(http.MethodGet, "empty")
		first := claim()
		refused(typeBackupBusy)
		state(http.MethodPost, "running") // a press meanwhile starts none
		if len(asked) != 0 {
			t.Error("a second backup was started")
		}
		if e := finish(first, name("daily")); e.ErrorId != nil || len(e.Remove) != 0 {
			t.Errorf("the first one ended with %+v", e)
		}
		jobsAsk[api.Problem](t, http.MethodPost, "/backups/finish", `{"claim":"`+first+`","code":"backup.database"}`, http.StatusConflict)
		refused(typeBackupMade)
		if v := state(http.MethodGet, "good"); len(v.Backups) != 1 || *v.Laptop != "Not on your laptop yet" {
			t.Errorf("after the first night: %+v", v)
		}

		// The laptop takes it.
		list := laptopAsk[api.StoredBackups](t, http.MethodGet, "/backups/stored", http.StatusOK).Backups
		if len(list) != 1 || list[0].Id != first || list[0].Name != stored[0] || list[0].Size != 1258291 || list[0].OnLaptop {
			t.Fatalf("the laptop is told %+v", list)
		}
		if one := laptopAsk[api.StoredBackup](t, http.MethodGet, "/backups/stored/"+first, http.StatusOK); one != list[0] {
			t.Errorf("one backup is %+v", one)
		}
		laptopAsk[struct{}](t, http.MethodPost, "/backups/stored/"+first+"/arrived", http.StatusNoContent)
		if v := state(http.MethodGet, "good"); *v.Laptop != "On your laptop since 28 Nov 2026, 01:05" {
			t.Errorf("on the laptop: %s", *v.Laptop)
		}

		// Twenty nights later only fourteen are kept, and the one of an earlier month.
		var last api.BackupEnded
		for range 20 {
			clock = clock.AddDate(0, 0, 1)
			last = finish(claim(), name("daily"))
			for _, gone := range last.Remove {
				for i, s := range stored {
					if s == gone {
						stored = append(stored[:i], stored[i+1:]...)
						break
					}
				}
			}
		}
		if len(stored) != 15 || len(last.Remove) != 1 {
			t.Errorf("%d are kept, and the last night let go %d", len(stored), len(last.Remove))
		}
		if v := state(http.MethodGet, "good"); len(v.Backups) != 15 {
			t.Errorf("the room lists %d", len(v.Backups))
		}

		// By hand; the jobs service gets the row's ID, its moment and the app's version.
		clock = clock.Add(12 * time.Hour)
		state(http.MethodPost, "running")
		if len(asked) != 1 || !asked[0].StartedAt.Equal(clock) || asked[0].App == "" {
			t.Fatalf("asked for %+v", asked)
		}
		finish(asked[0].Claim, name("manual"))

		// One that can't be started, one that fails, one that dies.
		clock = clock.Add(time.Hour)
		unreachable = errJobsUnreachable
		v := state(http.MethodPost, "failed")
		if v.ErrorId == nil || !strings.Contains(strings.Join(logRows(ctx, t, tx), "\n"), *v.ErrorId) {
			t.Errorf("a backup that couldn't be started: %+v", v)
		}
		unreachable = nil
		clock = clock.Add(11 * time.Hour)
		failed := jobsAsk[api.BackupEnded](t, http.MethodPost, "/backups/finish", `{"claim":"`+claim()+`","code":"backup.store_full"}`, http.StatusOK)
		if failed.ErrorId == nil || len(failed.Remove) != 0 {
			t.Errorf("a failed backup: %+v", failed)
		}
		claim() // this one is never heard of again
		clock = clock.Add(9 * time.Minute)
		refused(typeBackupBusy)
		clock = clock.Add(time.Minute)
		state(http.MethodGet, "failed")
		finish(claim(), name("daily"))
		state(http.MethodGet, "good")

		var runs, good, died int
		if err := tx.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE status = 'succeeded' AND report LIKE '%: 40 tables, 5,210 rows, 12 files named%'),
			(SELECT count(*) FROM ops.backup WHERE code = $2) FROM ops.job_run WHERE job = $1`, backupJob, backupDied).Scan(&runs, &good, &died); err != nil {
			t.Fatal(err)
		}
		if runs != 25 || good != 23 || died != 1 {
			t.Errorf("%d runs written down, %d good, %d died; want 25, 23 and 1", runs, good, died)
		}
	})
}

// TestABackupIsChecked follows "Check this backup" through its row (phase 74): one check
// at a time, one that found something, one that couldn't start, one that died.
func TestABackupIsChecked(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		savedNow, savedAsk := now, askJobs
		defer func() { now, askJobs = savedNow, savedAsk }()
		clock := time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)
		now = func() time.Time { return clock }
		var asked []jobsCheck
		var unreachable error
		askJobs = func(_ context.Context, path string, body any, _ time.Duration, startOnly bool) ([]byte, error) {
			b, ok := body.(jobsCheck)
			if !ok || path != "/check" || !startOnly {
				t.Errorf("the jobs service was asked for %s", path)
			}
			asked = append(asked, b)
			return nil, unreachable
		}
		const name = "backups/dev/20261127T230500Z-daily.zip"
		sum := strings.Repeat("a", 64)
		var id, failed string
		if err := tx.QueryRow(ctx, `INSERT INTO ops.backup (kind, status, started_at, finished_at, name, size_bytes, sha256)
			VALUES ('daily', 'succeeded', $1, $1, $2, 10, $3) RETURNING id`, at(clock.Add(-13*time.Hour)), name, sum).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if err := tx.QueryRow(ctx, `INSERT INTO ops.backup (kind, status, started_at, finished_at, code, error_id)
			VALUES ('daily', 'failed', $1, $1, 'backup.database', 'E-7K2M4P') RETURNING id`, at(clock.Add(-40*time.Hour))).Scan(&failed); err != nil {
			t.Fatal(err)
		}
		press := func(want string) {
			t.Helper()
			a := send(call{method: http.MethodPost, path: BaseURL + "/backups/" + id + "/check"})
			var v api.BackupsView
			if err := json.Unmarshal([]byte(a.body), &v); err != nil || a.status != http.StatusOK || len(v.Backups) != 1 || v.Backups[0].Check == nil {
				t.Fatalf("a check answered %d: %s", a.status, a.body)
			}
			if got := v.Backups[0].Check.Text; got != want {
				t.Errorf("the check says %q, want %q", got, want)
			}
		}
		ended := func(more string, want int) {
			t.Helper()
			jobsAsk[api.Problem](t, http.MethodPost, "/backups/checked", `{"id":"`+id+`"`+more+`}`, want)
		}
		words := func(want string) {
			t.Helper()
			b, err := backupsNow(ctx)
			if err != nil || b.Backups[0].Check == nil || b.Backups[0].Check.Text != want {
				t.Errorf("the room says %+v (%v), want %q", b.Backups[0].Check, err, want)
			}
		}

		if a := send(call{method: http.MethodPost, path: BaseURL + "/backups/" + failed + "/check"}); a.status != http.StatusNotFound {
			t.Errorf("a backup that failed can be checked: %d", a.status)
		}
		ended("", http.StatusConflict) // none runs
		press("Checking…")
		press("Checking…") // pressed twice, asked once
		if len(asked) != 1 || asked[0] != (jobsCheck{ID: id, Name: name, Sha256: sum}) {
			t.Fatalf("asked for %+v", asked)
		}
		ended("", http.StatusNoContent)
		words("All right, checked today")
		ended(`,"code":"check.gone"`, http.StatusConflict) // it is over

		press("Checking…")
		ended(`,"code":"check.tables_damaged","count":2`, http.StatusNoContent)
		words("2 tables are damaged (check.tables_damaged)")
		if log := strings.Join(logRows(ctx, t, tx), "\n"); !strings.Contains(log, "backup.check_failed") || !strings.Contains(log, "check.tables_damaged") {
			t.Error("what was found isn't in the log")
		}

		unreachable = errJobsNotSetUp
		press("The check didn’t work (jobs.not_set_up)")
		unreachable = nil

		press("Checking…")
		clock = clock.Add(views.BackupLasts)
		words("The check stopped on the way")
		press("Checking…")
		ended("", http.StatusNoContent)
		words("All right, checked today")
		if len(asked) != 5 {
			t.Errorf("asked %d times, want 5", len(asked))
		}
	})
}

// TestABackupIsAskedWithoutGooglesKey: only the backup's own settings count for it.
func TestABackupIsAskedWithoutGooglesKey(t *testing.T) {
	path := ""
	ctx := jobsAt(t, func(_ http.ResponseWriter, r *http.Request) { path = r.URL.Path })
	t.Setenv("GOOGLE_KEY_FILE", "")
	t.Setenv("GOOGLE_SERVICE_ACCOUNT", "")
	t.Setenv("JOBS_SHEET", "")
	t.Setenv("BLOB_READ_WRITE_TOKEN", "")
	t.Setenv("BACKUP_STORE", "")
	t.Setenv("BACKUP_DATABASE_URL", "")
	ask := func() error {
		_, err := askJobs(ctx, "/backup", jobsBackup{}, time.Second, true)
		return err
	}
	if err := ask(); !errors.Is(err, errJobsNotSetUp) || path != "" {
		t.Errorf("without its settings: %v, %q", err, path)
	}
	t.Setenv("BACKUP_DATABASE_URL", "made-up")
	t.Setenv("BACKUP_STORE", "stand-in")
	if err := ask(); err != nil || path != "/api/v1/jobs/backup" {
		t.Errorf("on a preview: %v, %q", err, path)
	}
	t.Setenv("VERCEL_ENV", "production")
	if backupKeyed() {
		t.Error("the stand-in store counts on production")
	}
}
