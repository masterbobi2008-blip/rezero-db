// Command sheetproof proves on a preview that a burst of saves is one push into
// the sheet, within a minute (phase 71, D9 W2). CI runs it after each preview's
// deploy; nobody else can:
//
//	DATABASE_URL=<the preview's own branch> go run ./server/cmd/sheetproof https://….vercel.app
//
// The preview has no Google key. Its sheet is a stand-in that takes every write and
// keeps nothing (jobs/src/rezero_jobs/stand_in.py), and the pushes are counted where
// each one writes its end down, in ops.job_run. Everything it needs it makes in the
// preview's own copy of the database and takes away again: a session, the link to
// the stand-in, ten made-up stories. It prints counts and times only.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

const (
	saves = 10
	// within is what D9 W2 promises.
	within = time.Minute
	// quiet is how long after the push nothing more may come: longer than the wait
	// after a save.
	quiet = 12 * time.Second
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "::error::sheetproof:", err)
		os.Exit(1)
	}
}

func run() error {
	if os.Getenv("GITHUB_ACTIONS") != "true" || len(os.Args) != 2 {
		return errors.New("only CI runs this, on a preview it has just made")
	}
	address := strings.TrimRight(os.Args[1], "/")
	if !regexp.MustCompile(`^https://[a-z0-9-]+\.vercel\.app$`).MatchString(address) {
		return errors.New("that isn't a preview's address")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Minute)
	defer cancel()
	db, err := database.Open(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer db.Close()
	p := &proof{address: address, db: db}
	if p.dir, err = os.MkdirTemp("", "sheetproof"); err != nil {
		return err
	}
	defer func() { _ = os.RemoveAll(p.dir) }()
	return p.all(ctx)
}

type proof struct {
	address, dir, token string
	db                  *pgxpool.Pool
	asked               int
	mu                  sync.Mutex
}

// ask sends one request the way health.sh does: `vercel curl` gets it past the
// preview's sign-in wall.
func (p *proof) ask(ctx context.Context, method, path, body string) (string, time.Duration, error) {
	p.mu.Lock()
	p.asked++
	file := filepath.Join(p.dir, strconv.Itoa(p.asked))
	p.mu.Unlock()
	args := []string{"--yes", "vercel@68", "curl", p.address + "/api/v1" + path, "--yes", "--",
		"--silent", "--show-error", "--max-time", "60", "--output", file, "--write-out", "%{http_code} %{time_total}",
		"--request", method, "--header", "Cookie: " + auth.CookieName + "=" + p.token}
	if body != "" {
		args = append(args, "--header", "Content-Type: application/json", "--data", body)
	}
	cmd := exec.CommandContext(ctx, "npx", args...) //nolint:gosec // CI's own command, with an address checked above
	var out bytes.Buffer
	cmd.Stdout = &out
	if err := cmd.Run(); err != nil {
		return "", 0, fmt.Errorf("%s %s: no answer", method, path)
	}
	said := strings.Fields(out.String())
	if len(said) < 2 || said[len(said)-2] != "200" {
		return "", 0, fmt.Errorf("%s %s answered %v, want 200", method, path, said)
	}
	seconds, err := strconv.ParseFloat(said[len(said)-1], 64)
	if err != nil {
		return "", 0, fmt.Errorf("%s %s: no time", method, path)
	}
	answer, err := os.ReadFile(file) //nolint:gosec // written by curl a moment ago
	return string(answer), time.Duration(seconds * float64(time.Second)), err
}

func (p *proof) sheet(ctx context.Context, method, path, body, want string) error {
	answer, took, err := p.ask(ctx, method, path, body)
	if err != nil {
		return err
	}
	var v struct{ State string }
	if err := json.Unmarshal([]byte(answer), &v); err != nil || v.State != want {
		return fmt.Errorf("%s %s says %q, want %q", method, path, v.State, want)
	}
	fmt.Printf("%s %s: %s, after %.1f s\n", method, path, v.State, took.Seconds())
	return nil
}

// pushes are the pushes that ended since a moment, and when the last one did.
func (p *proof) pushes(ctx context.Context, since time.Time) (all, good int, last time.Time, err error) {
	err = p.db.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE status = 'succeeded'), COALESCE(max(finished_at), 'epoch')
		FROM ops.job_run WHERE job = 'sheet_push' AND started_at >= $1`, since).Scan(&all, &good, &last)
	return all, good, last, err
}

// waitFor waits until so many pushes went well, and then that no other comes.
func (p *proof) waitFor(ctx context.Context, since time.Time, limit time.Duration) (time.Time, error) {
	until := time.Now().Add(limit)
	for {
		all, good, last, err := p.pushes(ctx, since)
		if err != nil {
			return last, err
		}
		if all != good || all > 1 {
			return last, fmt.Errorf("%d pushes, %d of them good; want one good one", all, good)
		}
		if all == 1 {
			time.Sleep(quiet)
			if again, _, _, err := p.pushes(ctx, since); err != nil || again != 1 {
				return last, fmt.Errorf("%d pushes in the end, want one (%w)", again, err)
			}
			return last, nil
		}
		if time.Now().After(until) {
			return last, fmt.Errorf("no push within %v", limit)
		}
		time.Sleep(time.Second)
	}
}

type story struct {
	id      string
	version int
}

// stories makes the ten stories the burst saves. The preview's database is a copy of
// production, so none of its own rows is touched.
func (p *proof) stories(ctx context.Context) ([]story, error) {
	var out []story
	for i := range saves {
		var s story
		err := p.db.QueryRow(ctx, `WITH made AS (
				INSERT INTO core.work (kind, title) VALUES ('side_story', $1) RETURNING id)
			INSERT INTO core.side_story (work_id, status, banner_arc, banner_sort_key)
			SELECT id, 'upcoming', 1, 9000 + $2::integer FROM made
			RETURNING work_id::text, version`, fmt.Sprintf("Sheet proof %d", i+1), i).Scan(&s.id, &s.version)
		if err != nil {
			return out, fmt.Errorf("making the stories: %w", err)
		}
		out = append(out, s)
	}
	return out, nil
}

func (p *proof) all(ctx context.Context) (err error) {
	account, err := store.New(p.db).GetAccount(ctx)
	if err != nil {
		return fmt.Errorf("the preview has no account to save as: %w", err)
	}
	token, session, err := auth.Create(ctx, p.db, account.ID, "CI · sheet proof", time.Now())
	if err != nil {
		return err
	}
	fmt.Printf("::add-mask::%s\n", token)
	p.token = token
	var made []story
	defer func() {
		end := context.WithoutCancel(ctx)
		err = errors.Join(err, auth.End(end, p.db, session))
		for _, s := range made {
			_, e := p.db.Exec(end, `DELETE FROM core.side_story WHERE work_id = $1`, s.id)
			_, f := p.db.Exec(end, `DELETE FROM core.work WHERE id = $1`, s.id)
			err = errors.Join(err, e, f)
		}
		_, e := p.db.Exec(end, `UPDATE sheet.link SET spreadsheet_id = NULL, title = NULL, linked_at = NULL, pushed_no = change_no,
			behind_since = NULL, claim = NULL, claimed_no = NULL, claimed_until = NULL`)
		err = errors.Join(err, e)
	}()

	if made, err = p.stories(ctx); err != nil {
		return err
	}

	link := `{"link":"https://docs.google.com/spreadsheets/d/made-up-sheet-0123456789-abcdefghijklmnop/edit"}`
	if err := p.sheet(ctx, "PUT", "/sheet/link", link, "linked"); err != nil {
		return err
	}

	// The burst.
	began := time.Now().Add(-time.Second)
	took := make([]time.Duration, saves)
	failed := make([]error, saves)
	var wg sync.WaitGroup
	for i, s := range made {
		wg.Go(func() {
			body := fmt.Sprintf(`{"baseVersion":%d,"focusNote":"A made-up note of the sheet proof"}`, s.version)
			_, took[i], failed[i] = p.ask(ctx, "PATCH", "/side-stories/"+s.id, body)
		})
	}
	wg.Wait()
	if err := errors.Join(failed...); err != nil {
		return err
	}
	saved := time.Now()
	slowest := time.Duration(0)
	for _, d := range took {
		slowest = max(slowest, d)
	}
	pushed, err := p.waitFor(ctx, began, within)
	if err != nil {
		return err
	}
	fmt.Printf("%d saves in %.1f s (the slowest answer took %.1f s): 1 push, done %.1f s after the last save\n",
		saves, saved.Sub(began).Seconds(), slowest.Seconds(), pushed.Sub(saved).Seconds())
	if err := p.sheet(ctx, "GET", "/sheet", "", "good"); err != nil {
		return err
	}

	// Push now.
	began = time.Now().Add(-time.Second)
	if err := p.sheet(ctx, "POST", "/sheet/push", "", "pushing"); err != nil {
		return err
	}
	if pushed, err = p.waitFor(ctx, began, within); err != nil {
		return err
	}
	fmt.Printf("Push now: 1 push, done after %.1f s\n", pushed.Sub(began).Seconds())
	return p.sheet(ctx, "GET", "/sheet", "", "good")
}
