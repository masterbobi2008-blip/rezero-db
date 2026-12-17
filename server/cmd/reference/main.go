// Command reference is the reference loader (phase 23, D6 DB4). Bobi runs it
// in his own window, from the repository's root folder, with .env loaded
// (docs/runbook.md, "The reference loader"). Claude never runs it: its files
// hold every later volume's names.
//
//	go run ./server/cmd/reference load [--check] [--production]
//	      adds the master lists' and research files' missing names and chapter
//	      maps, in one transaction; --check does everything and rolls back
//	go run ./server/cmd/reference guard-names
//	      writes data/sealed/reference/guard-names.json for the spoiler guard's
//	      `build --names`
//	go run ./server/cmd/reference leakcheck
//	      builds every view from the real data and searches it for every
//	      hidden phrase
//
// Nothing it prints or records holds a name: counts, short codes, a file's
// role and a row number only. The connection string (REF_DATABASE_URL, the
// rezero_ref login) is read from the environment and never printed.
package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/reference"
)

// Exit codes: 0 fine; 1 the checks failed (a leak, or a result that didn't
// hold: nothing was written); 2 a refusal or a bad file; 3 something
// unexpected.
const (
	exitFailed     = 1
	exitRefused    = 2
	exitUnexpected = 3
)

var (
	out    = &reference.Printer{W: os.Stdout}
	errOut = &reference.Printer{W: os.Stderr}
	step   = "start"
)

func main() {
	defer func() {
		// A crash prints the step and the kind of panic only: its text may
		// quote a value.
		if r := recover(); r != nil {
			_ = errOut.Say("reference: crashed at step %q (%T)", step, r)
			os.Exit(exitUnexpected)
		}
	}()
	os.Exit(run(os.Args[1:]))
}

func run(args []string) int {
	if len(args) < 1 {
		_ = errOut.Say("usage: reference load [--check] [--production] | guard-names | leakcheck")
		return exitRefused
	}
	var err error
	switch args[0] {
	case "load":
		err = load(args[1:])
	case "guard-names":
		err = guardNames(args[1:])
	case "leakcheck":
		err = leakcheck(args[1:])
	default:
		_ = errOut.Say("reference: unknown command (load, guard-names, leakcheck)")
		return exitRefused
	}
	if err == nil {
		return 0
	}
	var e *reference.Error
	if !errors.As(err, &e) {
		e = reference.Guarded(err).(*reference.Error) //nolint:errcheck // Guarded always returns an *Error
	}
	_ = errOut.Say("reference: stopped at step %q: %s", step, e)
	switch {
	case strings.HasPrefix(e.Code, "verify."), strings.HasPrefix(e.Code, "leak.found"):
		return exitFailed
	case strings.HasPrefix(e.Code, "db."), e.Code == "output.withheld":
		return exitUnexpected
	}
	return exitRefused
}

// connect reads the login's connection string from the environment (and
// applies the production lock when load asks for it) and opens the pool.
func connect(ctx context.Context, lock bool, production bool) (database.DB, func(), error) {
	step = "connect"
	url := os.Getenv(reference.URLVariable)
	if lock {
		var err error
		url, err = reference.ChooseTarget(os.Getenv, production, ask)
		if err != nil {
			return nil, nil, err
		}
	} else if url == "" {
		return nil, nil, &reference.Error{Code: "lock.no_database_url"}
	}
	pool, err := database.Open(ctx, url)
	if err != nil {
		return nil, nil, &reference.Error{Code: "db.bad_connection_string"}
	}
	return pool, pool.Close, nil
}

func ask(prompt string) (string, error) {
	fmt.Fprint(os.Stderr, prompt)
	return bufio.NewReader(os.Stdin).ReadString('\n')
}

// the default places of the files (never printed back): see the runbook.
const (
	defaultCharacters = "data/sealed/data/spoiler-guarded/characters.tsv"
	defaultLocations  = "data/sealed/data/spoiler-guarded/locations.tsv"
	defaultResearch   = "data/sealed/data/research/rezero-entries-research.json"
	defaultMaps       = "data/sealed/data/research/rezero-chapter-maps.json"
	defaultNames      = "data/sealed/reference/guard-names.json"
)

func load(args []string) error {
	fs := flag.NewFlagSet("load", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	check := fs.Bool("check", false, "do everything, then roll back: nothing is written")
	production := fs.Bool("production", false, "allow a load on production (it still asks you to type the words)")
	characters := fs.String("characters", defaultCharacters, "the characters master list")
	locations := fs.String("locations", defaultLocations, "the locations master list")
	research := fs.String("research", defaultResearch, "the research file with the character and location sections")
	maps := fs.String("maps", defaultMaps, "the research file of chapter maps")
	if err := fs.Parse(args); err != nil {
		return &reference.Error{Code: "args.bad"}
	}

	// Read and check every file before the database is touched.
	step = "read the files"
	var src reference.Source
	var err error
	if src.Master, err = reference.ReadMasterList(*characters, reference.RoleCharacters, reference.KindCharacter); err != nil {
		return err
	}
	locs, err := reference.ReadMasterList(*locations, reference.RoleLocations, reference.KindLocation)
	if err != nil {
		return err
	}
	src.Master = append(src.Master, locs...)
	rc, rl, err := reference.ReadResearchNames(*research)
	if err != nil {
		return err
	}
	src.Research = append(rc, rl...)
	read, err := reference.ReadResearchMaps(*maps)
	if err != nil {
		return err
	}
	src.Maps, src.Notes, src.Kinds = read.Maps, read.Notes, read.Kinds

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute) // a Neon branch may be asleep
	defer cancel()
	db, closeDB, err := connect(ctx, true, *production)
	if err != nil {
		return err
	}
	defer closeDB()

	step = "load"
	res, err := reference.Run(ctx, db, src, *check, time.Now())
	if err != nil {
		if !*check {
			_ = reference.RecordFailure(ctx, db, err) // best effort: a failed run leaves its one line
		}
		return err
	}
	step = "report"
	return finish(res)
}

// finish prints the report and saves it (counts only).
func finish(res reference.Result) error {
	lines := res.Lines()
	for _, l := range lines {
		if err := out.Say("%s", l); err != nil {
			return err
		}
	}
	if err := save("report", lines); err != nil {
		return err
	}
	return nil
}

// save writes lines to data/reference/<name>-<date>-<time>.txt (gitignored,
// counts only).
func save(name string, lines []string) error {
	dir := filepath.Join("data", "reference")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return &reference.Error{Code: "save.failed"}
	}
	for _, l := range lines {
		if strings.Contains(l, reference.Canary) {
			return reference.ErrWithheld
		}
	}
	path := filepath.Join(dir, fmt.Sprintf("%s-%s.txt", name, time.Now().Format("2006-01-02-150405")))
	if err := os.WriteFile(path, []byte(strings.Join(lines, "\n")+"\n"), 0o600); err != nil {
		return &reference.Error{Code: "save.failed"}
	}
	_ = out.Say("Saved to %s.", filepath.ToSlash(path))
	return nil
}

func guardNames(args []string) error {
	fs := flag.NewFlagSet("guard-names", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	to := fs.String("out", defaultNames, "where to write the names file")
	maps := fs.String("maps", defaultMaps, "the research file of chapter maps (its titles are guarded too)")
	if err := fs.Parse(args); err != nil {
		return &reference.Error{Code: "args.bad"}
	}
	step = "read the files"
	read, err := reference.ReadResearchMaps(*maps)
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()
	db, closeDB, err := connect(ctx, false, false)
	if err != nil {
		return err
	}
	defer closeDB()

	step = "read the names"
	names, err := reference.ReadNames(ctx, db, time.Now(), read.GuardTexts)
	if err != nil {
		return err
	}
	file := names.File()
	body, err := file.JSON()
	if err != nil {
		return &reference.Error{Code: "names.marshal"}
	}
	step = "write the names file"
	if err := os.MkdirAll(filepath.Dir(*to), 0o700); err != nil {
		return &reference.Error{Code: "save.failed"}
	}
	if err := os.WriteFile(*to, body, 0o600); err != nil {
		return &reference.Error{Code: "save.failed"}
	}

	// Counts only, by what kind of name they are.
	classes := map[string]int{}
	for _, g := range names.Sets.Hidden {
		classes[g.Class]++
	}
	keys := make([]string, 0, len(classes))
	for k := range classes {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	var parts []string
	for _, k := range keys {
		parts = append(parts, fmt.Sprintf("%s %d", k, classes[k]))
	}
	_ = out.Say("Reading position: Volume %d finished.", names.Position)
	_ = out.Say("Names file: %d hidden phrases (%s) and %d shown phrases, written to the names file.", len(file.Hidden), strings.Join(parts, ", "), len(file.Shown))
	_ = out.Say("Next: go run ./tools/spoiler-guard build --position %d --names <that file> <the master list files> (docs/runbook.md).", names.Position)
	return nil
}

func leakcheck(args []string) error {
	fs := flag.NewFlagSet("leakcheck", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	maps := fs.String("maps", defaultMaps, "the research file of chapter maps (its titles are searched for too)")
	if err := fs.Parse(args); err != nil {
		return &reference.Error{Code: "args.bad"}
	}
	step = "read the files"
	read, err := reference.ReadResearchMaps(*maps)
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()
	db, closeDB, err := connect(ctx, false, false)
	if err != nil {
		return err
	}
	defer closeDB()

	step = "leak check"
	rep, err := reference.LeakCheck(ctx, db, time.Now(), read.GuardTexts)
	if err != nil {
		return err
	}
	step = "report"
	lines := rep.Lines()
	for _, l := range lines {
		if err := out.Say("%s", l); err != nil {
			return err
		}
	}
	if err := save("leakcheck", lines); err != nil {
		return err
	}
	if rep.Failures() > 0 {
		return &reference.Error{Code: "leak.found"}
	}
	return nil
}
