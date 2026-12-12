// Command serve runs the API as an ordinary program on this computer, the
// same handler Vercel runs (app.Handler), for the contract tests in CI
// (Schemathesis, phase 10) and for trying the API on the laptop.
//
//	go run ./server/cmd/serve              # http://127.0.0.1:8080
//	go run ./server/cmd/serve -addr 127.0.0.1:9000
//
// -ci-session FILE (phase 12) is for CI's Schemathesis run only: in a database
// with no account it makes a made-up one, with a passphrase nobody ever sees,
// and one signed-in session, and writes that session's cookie value to FILE
// (never to the screen) so the run can send it. It refuses a database that
// already has an account.
//
// The database comes from DATABASE_URL, as on Vercel (on the laptop: load
// .env first, see docs/runbook.md); without it every route that reads data
// answers 500. It listens on this computer only, never on the network.
package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/masterbobi2008-blip/rezero-db/server/app"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth/password"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "the address to listen on (this computer only)")
	ciSession := flag.String("ci-session", "", "CI only: make a made-up account and one session in a database with no account, and write the session's cookie value to this file")
	flag.Parse()
	if *ciSession != "" {
		if err := madeUpSession(*ciSession); err != nil {
			log.Fatal(err)
		}
	}
	srv := &http.Server{
		Addr:              *addr,
		Handler:           http.HandlerFunc(app.Handler),
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("Serving the API on http://%s%s (Ctrl+C stops it)", *addr, app.BaseURL)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}

// madeUpSession makes the made-up account and session for CI's Schemathesis
// run and writes the cookie's value to path.
func madeUpSession(path string) error {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	db, err := database.Pool()
	if err != nil {
		return err
	}
	q := store.New(db)
	if _, err := q.GetAccount(ctx); err == nil {
		return errors.New("-ci-session: this database already has an account; it only works in an empty one")
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	secret := make([]byte, 32)
	_, _ = rand.Read(secret) // the passphrase nobody sees
	hash, err := password.Hash(base64.RawStdEncoding.EncodeToString(secret))
	if err != nil {
		return err
	}
	now := time.Now()
	id, err := q.CreateAccount(ctx, store.CreateAccountParams{
		Name: "ci", PasswordHash: hash, Now: pgtype.Timestamptz{Time: now, Valid: true},
	})
	if err != nil {
		return err
	}
	token, _, err := auth.Create(ctx, db, id, "CI · Schemathesis", now)
	if err != nil {
		return err
	}
	if err := os.WriteFile(path, []byte(token), 0o600); err != nil {
		return fmt.Errorf("write the session's cookie value: %w", err)
	}
	log.Printf("A made-up session's cookie value is in %s", path)
	return nil
}
