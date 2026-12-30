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
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/previewproof"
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
	previewproof.Run("sheetproof", 6*time.Minute, func(ctx context.Context, p *previewproof.Preview) error {
		return (&proof{p}).all(ctx)
	})
}

type proof struct{ *previewproof.Preview }

func (p *proof) sheet(ctx context.Context, method, path, body, want string) error {
	answer, took, err := p.Curl(ctx, method, "/api/v1"+path, body, 1)
	if err != nil {
		return err
	}
	var v struct{ State string }
	if err := json.Unmarshal([]byte(answer), &v); err != nil || v.State != want {
		return fmt.Errorf("%s %s says %q, want %q", method, path, v.State, want)
	}
	fmt.Printf("%s %s: %s, after %.1f s\n", method, path, v.State, took[0].Seconds())
	return nil
}

// pushes are the pushes that ended since a moment, and when the last one did.
func (p *proof) pushes(ctx context.Context, since time.Time) (all, good int, last time.Time, err error) {
	err = p.DB.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE status = 'succeeded'), COALESCE(max(finished_at), 'epoch')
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

// madeUp are the ten stories the burst saves: IDs that differ in their last digit, so
// one address with a range names them all.
const madeUp = "5eed0f00-0071-4000-8000-00000000000"

// stories makes them. The preview's database is a copy of production, so none of its
// own rows is touched.
func (p *proof) stories(ctx context.Context) error {
	for i := range saves {
		if _, err := p.DB.Exec(ctx, `INSERT INTO core.work (id, kind, title) VALUES ($1, 'side_story', $2)`,
			madeUp+strconv.Itoa(i), fmt.Sprintf("Sheet proof %d", i+1)); err != nil {
			return fmt.Errorf("making the stories: %w", err)
		}
		if _, err := p.DB.Exec(ctx, `INSERT INTO core.side_story (work_id, status, banner_arc, banner_sort_key)
			VALUES ($1, 'upcoming', 1, 9000 + $2::integer)`, madeUp+strconv.Itoa(i), i); err != nil {
			return fmt.Errorf("making the stories: %w", err)
		}
	}
	return nil
}

func (p *proof) all(ctx context.Context) (err error) {
	signOut, err := p.SignIn(ctx, "CI · sheet proof")
	if err != nil {
		return err
	}
	defer func() {
		end := context.WithoutCancel(ctx)
		err = errors.Join(err, signOut())
		for i := range saves {
			_, e := p.DB.Exec(end, `DELETE FROM core.work WHERE id = $1`, madeUp+strconv.Itoa(i)) // its story goes with it
			err = errors.Join(err, e)
		}
		_, e := p.DB.Exec(end, `UPDATE sheet.link SET spreadsheet_id = NULL, title = NULL, linked_at = NULL, pushed_no = change_no,
			behind_since = NULL, claim = NULL, claimed_no = NULL, claimed_until = NULL`)
		err = errors.Join(err, e)
	}()

	if err := p.stories(ctx); err != nil {
		return err
	}

	link := `{"link":"https://docs.google.com/spreadsheets/d/made-up-sheet-0123456789-abcdefghijklmnop/edit"}`
	if err := p.sheet(ctx, "PUT", "/sheet/link", link, "linked"); err != nil {
		return err
	}

	// The burst: every new story has version 1.
	began := time.Now().Add(-time.Second)
	_, took, err := p.Curl(ctx, "PATCH", fmt.Sprintf("/api/v1/side-stories/%s[0-%d]", madeUp, saves-1),
		`{"baseVersion":1,"focusNote":"A made-up note of the sheet proof"}`, saves)
	if err != nil {
		return err
	}
	saved := time.Now()
	slowest := slices.Max(took)
	pushed, err := p.waitFor(ctx, began, within)
	if err != nil {
		return err
	}
	fmt.Printf("%d saves at once (the slowest answer took %.1f s): 1 push, done %.1f s after the last save\n",
		saves, slowest.Seconds(), pushed.Sub(saved).Seconds())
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
