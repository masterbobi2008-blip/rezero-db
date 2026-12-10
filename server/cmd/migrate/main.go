// Command migrate applies the database's migrations (db/migrations/, goose,
// D6 DB2). CI runs it before each deploy; on the laptop, run it from the
// repository's root folder:
//
//	go run ./server/cmd/migrate up        apply every new migration
//	go run ./server/cmd/migrate status    list migrations, applied or pending
//	go run ./server/cmd/migrate pending   print how many are pending
//	go run ./server/cmd/migrate version   print the last one applied
//	go run ./server/cmd/migrate reset     undo every migration (empties the database!)
//
// The connection string is read from DATABASE_URL, or from the variable
// named by -env (for example -env TEST_DATABASE_URL). It is never printed.
package main

import (
	"context"
	"database/sql"
	"errors"
	"flag"
	"fmt"
	"os"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib" // the "pgx" driver for database/sql
	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/lock"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "migrate:", err)
		os.Exit(1)
	}
}

func run() error {
	envName := flag.String("env", "DATABASE_URL", "the environment variable holding the connection string")
	dir := flag.String("dir", "db/migrations", "the migrations folder")
	flag.Usage = func() {
		fmt.Fprintln(os.Stderr, "usage: migrate [-env NAME] [-dir FOLDER] up | status | pending | version | reset")
	}
	flag.Parse()
	if flag.NArg() != 1 {
		flag.Usage()
		return errors.New("say what to do")
	}

	url := os.Getenv(*envName)
	if url == "" {
		return fmt.Errorf("%s is not set (on the laptop: load .env first, see docs/runbook.md)", *envName)
	}
	if _, err := os.Stat(*dir); err != nil {
		return fmt.Errorf("no migrations folder at %s (run from the repository's root folder)", *dir)
	}

	db, err := sql.Open("pgx", url)
	if err != nil {
		return errors.New("the connection string is not valid")
	}
	defer func() { _ = db.Close() }()

	// A Neon branch may be asleep: allow time for it to wake up.
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	// The session lock stops two runs (two CI jobs) migrating at once.
	locker, err := lock.NewPostgresSessionLocker()
	if err != nil {
		return err
	}
	provider, err := goose.NewProvider(goose.DialectPostgres, db, os.DirFS(*dir), goose.WithSessionLocker(locker))
	if err != nil {
		return err
	}

	switch flag.Arg(0) {
	case "up":
		results, err := provider.Up(ctx)
		for _, r := range results {
			fmt.Printf("up    %s (%s)\n", r.Source.Path, r.Duration.Round(time.Millisecond))
		}
		if err != nil {
			return err
		}
		if len(results) == 0 {
			fmt.Println("Nothing to apply: the database is up to date.")
		}
	case "reset":
		results, err := provider.DownTo(ctx, 0)
		for _, r := range results {
			fmt.Printf("down  %s (%s)\n", r.Source.Path, r.Duration.Round(time.Millisecond))
		}
		if err != nil {
			return err
		}
	case "status":
		statuses, err := provider.Status(ctx)
		if err != nil {
			return err
		}
		for _, s := range statuses {
			when := "pending"
			if s.State == goose.StateApplied {
				when = "applied " + s.AppliedAt.UTC().Format("2 Jan 2006 15:04 UTC")
			}
			fmt.Printf("%-40s %s\n", s.Source.Path, when)
		}
	case "pending":
		statuses, err := provider.Status(ctx)
		if err != nil {
			return err
		}
		n := 0
		for _, s := range statuses {
			if s.State == goose.StatePending {
				n++
			}
		}
		fmt.Println(n)
	case "version":
		v, err := provider.GetDBVersion(ctx)
		if err != nil {
			return err
		}
		fmt.Println(v)
	default:
		flag.Usage()
		return fmt.Errorf("unknown command %q", flag.Arg(0))
	}
	return nil
}
