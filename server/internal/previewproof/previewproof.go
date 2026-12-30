// Package previewproof is what CI's proofs on a fresh preview share (cmd/sheetproof,
// cmd/backupproof): the check that CI runs them, on a preview, and requests that get
// past the preview's sign-in wall. No part of the app imports it.
package previewproof

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Preview is the deployment and its own branch of the database.
type Preview struct {
	Address, Token string
	DB             *pgxpool.Pool
	dir            string
}

var isPreview = regexp.MustCompile(`^https://[a-z0-9-]+\.vercel\.app$`)

// Run opens the preview named on the command line and hands it to a proof.
func Run(name string, limit time.Duration, prove func(context.Context, *Preview) error) {
	if err := run(limit, prove); err != nil {
		fmt.Fprintf(os.Stderr, "::error::%s: %v\n", name, err)
		os.Exit(1)
	}
}

func run(limit time.Duration, prove func(context.Context, *Preview) error) error {
	if os.Getenv("GITHUB_ACTIONS") != "true" || len(os.Args) != 2 {
		return errors.New("only CI runs this, on a preview it has just made")
	}
	address := strings.TrimRight(os.Args[1], "/")
	if !isPreview.MatchString(address) {
		return errors.New("that isn't a preview's address")
	}
	ctx, cancel := context.WithTimeout(context.Background(), limit)
	defer cancel()
	db, err := database.Open(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer db.Close()
	p := &Preview{Address: address, DB: db}
	if p.dir, err = os.MkdirTemp("", "previewproof"); err != nil {
		return err
	}
	defer func() { _ = os.RemoveAll(p.dir) }()
	return prove(ctx, p)
}

// SignIn makes a session of the preview's own account; call the returned function when
// the proof is over.
func (p *Preview) SignIn(ctx context.Context, device string) (func() error, error) {
	account, err := store.New(p.DB).GetAccount(ctx)
	if err != nil {
		return nil, fmt.Errorf("the preview has no account to sign in as: %w", err)
	}
	token, session, err := auth.Create(ctx, p.DB, account.ID, device, time.Now())
	if err != nil {
		return nil, err
	}
	fmt.Printf("::add-mask::%s\n", token)
	p.Token = token
	return func() error { return auth.End(context.WithoutCancel(ctx), p.DB, session) }, nil
}

var answered = regexp.MustCompile(`(?m)^(\d{3}) (\d+\.\d+)\r?$`)

// Curl sends requests the way health.sh does: `vercel curl` gets them past the
// preview's sign-in wall. An address with a range ([0-9]) is one request each, all at
// once from one program: ten programs take half a minute to start here, and saves that
// far apart are rightly more than one push. Without a header of its own a request
// carries the session.
func (p *Preview) Curl(ctx context.Context, method, path, body string, want int, headers ...string) (string, []time.Duration, error) {
	file := filepath.Join(p.dir, "answer")
	args := []string{"--yes", "vercel@68", "curl", p.Address + path, "--yes", "--",
		"--silent", "--show-error", "--max-time", "120", "--parallel", "--parallel-immediate",
		"--output", file, "--write-out", "%{http_code} %{time_total}\n", "--request", method}
	if len(headers) == 0 {
		headers = []string{"Cookie: " + auth.CookieName + "=" + p.Token}
	}
	if body != "" {
		headers = append(headers, "Content-Type: application/json")
		args = append(args, "--data", body)
	}
	for _, h := range headers {
		args = append(args, "--header", h)
	}
	cmd := exec.CommandContext(ctx, "npx", args...) //nolint:gosec // CI's own command, with an address checked above
	var out bytes.Buffer
	cmd.Stdout = &out
	if err := cmd.Run(); err != nil {
		return "", nil, fmt.Errorf("%s %s: no answer", method, path)
	}
	var took []time.Duration
	for _, m := range answered.FindAllStringSubmatch(out.String(), -1) {
		seconds, err := strconv.ParseFloat(m[2], 64)
		if err != nil || m[1] != "200" {
			return "", nil, fmt.Errorf("%s %s answered %s, want 200", method, path, m[1])
		}
		took = append(took, time.Duration(seconds*float64(time.Second)))
	}
	if len(took) != want {
		return "", nil, fmt.Errorf("%s %s: %d answers, want %d", method, path, len(took), want)
	}
	answer, err := os.ReadFile(file) //nolint:gosec // written by curl a moment ago
	return string(answer), took, err
}
