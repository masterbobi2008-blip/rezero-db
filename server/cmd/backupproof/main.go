// Command backupproof proves on a preview that the nightly route makes exactly one
// backup, with every row in it, and measures it (phase 73, D9 W3). CI runs it after each
// preview's deploy; nobody else can:
//
//	DATABASE_URL=<the preview's own branch> CRON_SECRET=<this preview's> go run ./server/cmd/backupproof https://….vercel.app
//
// The preview has no store of its own: a stand-in takes the backup and keeps nothing
// (jobs/src/rezero_jobs/stand_in.py). It then presses "Back up now", checks that backup
// (phase 74) and downloads everything as Excel and JSON. It prints counts, sizes and times only, never anything
// out of a backup or a file.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/previewproof"
)

// within is how long a backup may take before the proof gives up.
const within = 2 * time.Minute

func main() {
	previewproof.Run("backupproof", 6*time.Minute, func(ctx context.Context, p *previewproof.Preview) error {
		return (&proof{p}).all(ctx)
	})
}

type proof struct{ *previewproof.Preview }

// rows counts every row a backup holds, table by table, in one snapshot.
func (p *proof) rows(ctx context.Context) (all int, err error) {
	tx, err := p.DB.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	names, err := tx.Query(ctx, `SELECT schemaname, tablename FROM pg_tables WHERE schemaname IN ('core', 'media', 'ops', 'sheet')`)
	if err != nil {
		return 0, err
	}
	tables, err := pgx.CollectRows(names, func(row pgx.CollectableRow) (pgx.Identifier, error) {
		name := make(pgx.Identifier, 2)
		return name, row.Scan(&name[0], &name[1])
	})
	if err != nil {
		return 0, err
	}
	for _, name := range tables {
		var n int
		if err := tx.QueryRow(ctx, "SELECT count(*) FROM "+name.Sanitize()).Scan(&n); err != nil {
			return 0, err
		}
		all += n
	}
	return all, nil
}

// made is one finished backup, as the app wrote it down.
type made struct {
	kind, code string
	good       bool
	size, rows int
	took       time.Duration
}

// wait waits for the one backup begun since a moment to end.
func (p *proof) wait(ctx context.Context, since time.Time) (made, error) {
	until := time.Now().Add(within)
	for {
		found, err := p.DB.Query(ctx, `SELECT b.kind, COALESCE(b.code, ''), b.status = 'succeeded', COALESCE(b.size_bytes, 0),
			COALESCE((SELECT r.rows_written FROM ops.job_run r WHERE r.job = 'backup' AND r.finished_at = b.finished_at), 0),
			EXTRACT(epoch FROM b.finished_at - b.started_at)::float8
			FROM ops.backup b WHERE b.started_at >= $1 AND b.status <> 'running'`, since)
		if err != nil {
			return made{}, err
		}
		all, err := pgx.CollectRows(found, func(row pgx.CollectableRow) (made, error) {
			var one made
			var seconds float64
			err := row.Scan(&one.kind, &one.code, &one.good, &one.size, &one.rows, &seconds)
			one.took = time.Duration(seconds * float64(time.Second))
			return one, err
		})
		switch {
		case err != nil:
			return made{}, err
		case len(all) > 1:
			return made{}, fmt.Errorf("%d backups, want one", len(all))
		case len(all) == 1 && !all[0].good:
			return made{}, fmt.Errorf("the backup didn't work: %s", all[0].code)
		case len(all) == 1:
			return all[0], nil
		case time.Now().After(until):
			return made{}, fmt.Errorf("no backup within %v", within)
		}
		time.Sleep(time.Second)
	}
}

// prove makes one backup by asking, and checks that every row was in it.
func (p *proof) prove(ctx context.Context, kind string, ask func() error) error {
	before, err := p.rows(ctx)
	if err != nil {
		return err
	}
	since := time.Now().Add(-2 * time.Second).Truncate(time.Second)
	if err := ask(); err != nil {
		return err
	}
	one, err := p.wait(ctx, since)
	if err != nil {
		return err
	}
	after, err := p.rows(ctx)
	if err != nil {
		return err
	}
	// Its own row and its run came after what it read.
	if one.kind != kind || one.rows != before || after != before+2 {
		return fmt.Errorf("a %s backup with %d rows; the database had %d before it and %d after", one.kind, one.rows, before, after)
	}
	fmt.Printf("One %s backup: %d rows, all of them, %d bytes, made in %.1f s\n", one.kind, one.rows, one.size, one.took.Seconds())
	return nil
}

func (p *proof) all(ctx context.Context) (err error) {
	secret := os.Getenv("CRON_SECRET")
	if secret == "" {
		return errors.New("CRON_SECRET is empty")
	}
	// The preview's branch is a copy of production: a backup production made last night
	// would rightly stop this one. In this copy it is made a day older.
	if _, err := p.DB.Exec(ctx, `UPDATE ops.backup SET started_at = started_at - interval '1 day', finished_at = finished_at - interval '1 day'
		WHERE kind = 'daily' AND status = 'succeeded' AND started_at > now() - interval '20 hours'`); err != nil {
		return err
	}
	// With a linked sheet the same route pushes after the backup, and the push writes its
	// own run down: one more row, at a moment of its own. cmd/sheetproof, which comes
	// next, proves the push; here only the backup counts.
	if err := p.Unlink(ctx); err != nil {
		return err
	}
	nightly := func() error {
		_, _, err := p.Curl(ctx, "GET", "/api/jobs", "", 1, "Authorization: Bearer "+secret)
		return err
	}
	began := time.Now().Add(-2 * time.Second).Truncate(time.Second)
	if err := p.prove(ctx, "daily", nightly); err != nil {
		return err
	}
	// Asked again the same night, it makes no second one.
	if err := nightly(); err != nil {
		return err
	}
	time.Sleep(5 * time.Second)
	if _, err := p.wait(ctx, began); err != nil {
		return err
	}
	fmt.Println("Asked again the same night: still one")

	signOut, err := p.SignIn(ctx, "CI · backup proof")
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, signOut()) }()
	time.Sleep(3 * time.Second) // so that the next one's moment is its own
	if err := p.prove(ctx, "manual", func() error {
		_, _, err := p.Curl(ctx, "POST", "/api/v1/backups", "", 1)
		return err
	}); err != nil {
		return err
	}
	if err := p.check(ctx); err != nil {
		return err
	}
	return p.download(ctx)
}

// checkTries is how often a check may find the stand-in empty: it keeps a backup only on
// the machine that made it, and Vercel may answer the next request from another.
const checkTries = 3

// check presses "Check this backup" on the newest one and waits for what it says.
func (p *proof) check(ctx context.Context) error {
	var id string
	if err := p.DB.QueryRow(ctx, `SELECT id FROM ops.backup WHERE status = 'succeeded' AND gone_at IS NULL
		ORDER BY started_at DESC, id DESC LIMIT 1`).Scan(&id); err != nil {
		return err
	}
	for range checkTries {
		began := time.Now()
		if _, _, err := p.Curl(ctx, "POST", "/api/v1/backups/"+id+"/check", "", 1); err != nil {
			return err
		}
		code := ""
		for ended := false; !ended; time.Sleep(time.Second) {
			if time.Since(began) > within {
				return fmt.Errorf("no end of the check within %v", within)
			}
			if err := p.DB.QueryRow(ctx, `SELECT checking_since IS NULL, COALESCE(check_code, '') FROM ops.backup WHERE id = $1`, id).Scan(&ended, &code); err != nil {
				return err
			}
		}
		switch code {
		case "":
			fmt.Printf("Check this backup: all right, after %.1f s\n", time.Since(began).Seconds())
			return nil
		case "check.gone":
			fmt.Println("Check this backup: the stand-in had it on another machine")
		default:
			return fmt.Errorf("the check found %s", code)
		}
	}
	fmt.Println("NOT PROVEN here: no check met the machine that keeps the backup (jobs/tests has the check's own tests)")
	return nil
}

// download fetches both files of "Download everything" and looks at what they are.
func (p *proof) download(ctx context.Context) error {
	for _, format := range []string{"excel", "json"} {
		file, took, err := p.Curl(ctx, "GET", "/api/v1/jobs/export/"+format, "", 1)
		if err != nil {
			return err
		}
		good := strings.HasPrefix(file, "PK")
		if format == "json" {
			good = json.Valid([]byte(file))
		}
		if !good {
			return fmt.Errorf("the %s file isn't one", format)
		}
		fmt.Printf("Download everything, %s: %d bytes, after %.1f s\n", format, len(file), took[0].Seconds())
	}
	return nil
}
