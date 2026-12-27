// Command library is the story library's importer (phase 39.2, D18 L1). Bobi
// runs it in his own window, from the repository's root folder, with .env
// loaded (docs/runbook.md, "The story library"). Claude never runs it on the
// real database: it needs a password.
//
//	go run ./server/cmd/library import [--check] [--production]
//	      adds the stories, chapters, page counts, Drive links, notes and
//	      credits that aren't there yet, in one transaction; --check does
//	      everything and rolls back
//
// It prints and records counts, story numbers and short codes, never a title.
// The connection string (LIBRARY_DATABASE_URL, the rezero_library login) is
// read from the environment and never printed.
package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/library"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/reference"
)

// Exit codes, as the reference loader's: 0 fine; 1 the result didn't hold and
// nothing was written; 2 a refusal or a bad file; 3 something unexpected.
const (
	exitFailed     = 1
	exitRefused    = 2
	exitUnexpected = 3
)

const defaultFolder = "data/sealed/library"

var (
	out    = &reference.Printer{W: os.Stdout}
	errOut = &reference.Printer{W: os.Stderr}
	step   = "start"
)

func main() {
	defer func() {
		// Only the step and the kind of panic: its text may quote a value.
		if r := recover(); r != nil {
			_ = errOut.Say("library: crashed at step %q (%T)", step, r)
			os.Exit(exitUnexpected)
		}
	}()
	os.Exit(run(os.Args[1:]))
}

func run(args []string) int {
	if len(args) < 1 || args[0] != "import" {
		_ = errOut.Say("usage: library import [--check] [--production]")
		return exitRefused
	}
	err := load(args[1:])
	if err == nil {
		return 0
	}
	var e *reference.Error
	if !errors.As(err, &e) {
		e = reference.Guarded(err).(*reference.Error) //nolint:errcheck // Guarded always returns an *Error
	}
	_ = errOut.Say("library: stopped at step %q: %s", step, e)
	switch {
	case strings.HasPrefix(e.Code, "verify."):
		return exitFailed
	case strings.HasPrefix(e.Code, "db."), e.Code == "output.withheld":
		return exitUnexpected
	}
	return exitRefused
}

func load(args []string) error {
	fs := flag.NewFlagSet("import", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	check := fs.Bool("check", false, "do everything, then roll back: nothing is written")
	production := fs.Bool("production", false, "allow an import on production (it still asks you to type the words)")
	folder := fs.String("folder", defaultFolder, "the library folder")
	if err := fs.Parse(args); err != nil {
		return &reference.Error{Code: "args.bad"}
	}

	// Read and check every file before the database is touched.
	step = "read the files"
	src, err := library.Read(*folder)
	if err != nil {
		return err
	}

	step = "connect"
	url, err := reference.ChooseTargetFrom(library.URLVariable, os.Getenv, *production, func(prompt string) (string, error) {
		fmt.Fprint(os.Stderr, prompt)
		return bufio.NewReader(os.Stdin).ReadString('\n')
	})
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute) // a Neon branch may be asleep
	defer cancel()
	pool, err := database.Open(ctx, url)
	if err != nil {
		return &reference.Error{Code: "db.bad_connection_string"}
	}
	defer pool.Close()

	step = "import"
	res, err := library.Run(ctx, pool, src, *check, time.Now())
	if err != nil {
		if !*check {
			_ = library.RecordFailure(ctx, pool, err) // best effort: a failed run leaves its one line
		}
		return err
	}

	step = "report"
	lines := res.Lines()
	for _, l := range lines {
		if err := out.Say("%s", l); err != nil {
			return err
		}
	}
	dir := filepath.Join("data", "library")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return &reference.Error{Code: "save.failed"}
	}
	path := filepath.Join(dir, time.Now().Format("import-2006-01-02-150405")+".txt")
	if err := os.WriteFile(path, []byte(strings.Join(lines, "\n")+"\n"), 0o600); err != nil {
		return &reference.Error{Code: "save.failed"}
	}
	return out.Say("Saved to %s.", filepath.ToSlash(path))
}
