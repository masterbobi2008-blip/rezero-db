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
// -ci-passphrase FILE (phase 30, with -ci-session only) is for CI's browser
// tests: the made-up account's passphrase is also written to FILE (mode 0600,
// never printed), so a test can sign in through the real form. It belongs to
// the throwaway account of one CI run and dies with the runner.
//
// -ci-jobs-key FILE (phase 69, with -ci-session only): a made-up key for the jobs
// service's routes, stored as its hash and written to FILE the same way.
//
// -ci-backup-key FILE (phase 73, with -ci-session only): the same for the routes of the
// laptop's backup command.
//
// The database comes from DATABASE_URL, as on Vercel (on the laptop: load
// .env first, see docs/runbook.md); without it every route that reads data
// answers 500. It listens on this computer only, never on the network.
package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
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
	ciPassphrase := flag.String("ci-passphrase", "", "CI only, with -ci-session: also write the made-up account's passphrase to this file (for the browser tests' sign-in)")
	ciJobsKey := flag.String("ci-jobs-key", "", "CI only, with -ci-session: also make a key for the jobs service's routes and write it to this file")
	ciBackupKey := flag.String("ci-backup-key", "", "CI only, with -ci-session: also make a key for the backup command's routes and write it to this file")
	flag.Parse()
	if (*ciJobsKey != "" || *ciBackupKey != "") && *ciSession == "" {
		log.Fatal("-ci-jobs-key and -ci-backup-key only work together with -ci-session")
	}
	if *ciPassphrase != "" && *ciSession == "" {
		log.Fatal("-ci-passphrase only works together with -ci-session")
	}
	if *ciSession != "" {
		if err := madeUpSession(*ciSession, *ciPassphrase); err != nil {
			log.Fatal(err)
		}
	}
	for part, path := range map[string]string{"jobs": *ciJobsKey, "backup": *ciBackupKey} {
		if path == "" {
			continue
		}
		if err := madeUpKey(part, path); err != nil {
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

// madeUpKey stores the hash of a made-up key for one service and writes the key to
// path (mode 0600, never printed).
func madeUpKey(part, path string) error {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	db, err := database.Pool()
	if err != nil {
		return err
	}
	secret := make([]byte, 32)
	_, _ = rand.Read(secret)
	key := hex.EncodeToString(secret)
	sum := sha256.Sum256([]byte(key))
	if err := store.New(db).PutServiceKey(ctx, store.PutServiceKeyParams{Part: part, KeySha256: hex.EncodeToString(sum[:])}); err != nil {
		return err
	}
	if err := os.WriteFile(path, []byte(key), 0o600); err != nil {
		return fmt.Errorf("write the made-up %s key: %w", part, err)
	}
	log.Printf("A made-up %s key is in %s", part, path)
	return nil
}

// madeUpSession makes the made-up account and session for CI's Schemathesis
// run and writes the cookie's value to path. With a passphrasePath it also
// writes the account's passphrase there (phase 30: the browser tests sign in
// through the real form); both files are mode 0600 and nothing is printed.
func madeUpSession(path, passphrasePath string) error {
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
	passphrase := base64.RawStdEncoding.EncodeToString(secret)
	hash, err := password.Hash(passphrase)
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
	if passphrasePath != "" {
		if err := os.WriteFile(passphrasePath, []byte(passphrase), 0o600); err != nil {
			return fmt.Errorf("write the made-up passphrase: %w", err)
		}
		log.Printf("The made-up account's passphrase is in %s", passphrasePath)
	}
	return nil
}
