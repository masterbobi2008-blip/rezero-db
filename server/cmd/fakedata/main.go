// Command fakedata puts the made-up reading journey (internal/fakedata) into
// a database, or takes it out again (phase 7). Run it from the repository's
// root folder, against the laptop's dev branch:
//
//	go run ./server/cmd/fakedata check   count the made-up and the real rows
//	go run ./server/cmd/fakedata fill    add the made-up data
//	go run ./server/cmd/fakedata reset   take it out again (the seeds stay)
//	go run ./server/cmd/fakedata fill-if-safe
//	                                     fill only a database with no real rows
//	                                     and no made-up ones yet; otherwise say
//	                                     so and leave it (CI's previews, phase 9)
//
// Every name is invented; every value that must stay hidden carries a
// CANARY# marker. fill and reset refuse a database that holds any row the
// generator didn't make, so they never touch real data. The connection
// string is read from DATABASE_URL, or from the variable named by -env. It is
// never printed.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "fakedata:", err)
		os.Exit(1)
	}
}

func run() error {
	envName := flag.String("env", database.URLVariable, "the environment variable holding the connection string")
	flag.Usage = func() { fmt.Fprintln(os.Stderr, "usage: fakedata [-env NAME] check | fill | fill-if-safe | reset") }
	flag.Parse()
	if flag.NArg() != 1 {
		flag.Usage()
		return errors.New("say what to do")
	}
	url := os.Getenv(*envName)
	if url == "" {
		return fmt.Errorf("%s is not set (on the laptop: load .env first, see docs/runbook.md)", *envName)
	}

	// A Neon branch may be asleep: allow time for it to wake up.
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, url)
	if err != nil {
		return err
	}
	defer pool.Close()

	switch flag.Arg(0) {
	case "check":
		q := store.New(pool)
		made, err := q.CountMadeUpRows(ctx, fakedata.Marker)
		if err != nil {
			return err
		}
		real, err := q.CountRealRows(ctx, store.CountRealRowsParams{Marker: fakedata.Marker, ParkedKey: fakedata.ParkedKey})
		if err != nil {
			return err
		}
		fmt.Printf("made-up stories and sessions: %d · rows not made up: %d\n", made, real)
		return nil
	case "fill-if-safe":
		q := store.New(pool)
		real, err := q.CountRealRows(ctx, store.CountRealRowsParams{Marker: fakedata.Marker, ParkedKey: fakedata.ParkedKey})
		if err != nil {
			return err
		}
		made, err := q.CountMadeUpRows(ctx, fakedata.Marker)
		if err != nil {
			return err
		}
		if real > 0 || made > 0 {
			fmt.Printf("Left as it is: %d rows not made up, %d made-up stories and sessions.\n", real, made)
			return nil
		}
	case "fill", "reset":
	default:
		flag.Usage()
		return fmt.Errorf("unknown command %q", flag.Arg(0))
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("start a transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if flag.Arg(0) != "reset" {
		sum, err := fakedata.Fill(ctx, tx, fakedata.Generate())
		if err != nil {
			return err
		}
		if err := tx.Commit(ctx); err != nil {
			return fmt.Errorf("save: %w", err)
		}
		fmt.Println("Added: " + sum.String() + ".")
		return nil
	}
	if err := fakedata.Reset(ctx, tx); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("save: %w", err)
	}
	fmt.Println("The made-up data is gone; the seeds are as they were.")
	return nil
}
