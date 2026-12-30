// Command account makes and looks after the one admin account (D8 A3, phase
// 12): the only way an account comes to exist, never a web form. Run it from
// the repository's root folder, in your own PowerShell window, with the
// database's connection string in an environment variable (-env, like
// migrate):
//
//	go run ./server/cmd/account create                  make the account
//	go run ./server/cmd/account password                a new passphrase (signs every device out)
//	go run ./server/cmd/account sign-out-everywhere     sign every device out
//	go run ./server/cmd/account clear-tries             end a slow-down after wrong tries
//	go run ./server/cmd/account status                  who, and on which devices
//	go run ./server/cmd/account service-key             store the media service's key
//	go run ./server/cmd/account jobs-key                store the jobs service's key
//	go run ./server/cmd/account backup-key              store the key of the laptop's backup command
//
// service-key (phase 38) reads the key from MEDIA_API_KEY and keeps only its
// hash. jobs-key (phase 69) does the same with JOBS_API_KEY, and backup-key (phase 73)
// with BACKUP_FETCH_KEY, the key of the laptop's command that fetches backups. They
// print none.
//
// The name is typed in the open; the passphrase is typed twice with nothing
// shown. It goes straight into the hash: never into PowerShell's history, a
// file, the clipboard or a log, and this program prints neither it nor the
// connection string. It refuses to run where no one is typing (a pipe or a
// script), so the passphrase can't come from anywhere else.
package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"os"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"golang.org/x/term"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth/password"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "account:", err)
		os.Exit(1)
	}
}

func run() error {
	envName := flag.String("env", "DATABASE_URL", "the environment variable holding the connection string")
	flag.Usage = func() {
		fmt.Fprintln(os.Stderr, "usage: account [-env NAME] create | password | sign-out-everywhere | clear-tries | status | service-key | jobs-key | backup-key")
	}
	flag.Parse()
	if flag.NArg() != 1 {
		flag.Usage()
		return errors.New("say what to do")
	}
	command := flag.Arg(0)
	switch command {
	case "create", "password", "sign-out-everywhere", "clear-tries", "status", "service-key", "jobs-key", "backup-key":
	default:
		flag.Usage()
		return fmt.Errorf("unknown command %q", command)
	}
	url := os.Getenv(*envName)
	if url == "" {
		return fmt.Errorf("%s is not set (load .env first, or set it for this window: docs/runbook.md)", *envName)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, url)
	if err != nil {
		return err
	}
	defer pool.Close()
	// A Neon branch may be asleep: the first query wakes it.
	if v, err := database.Migrated(ctx, pool); err != nil {
		return errors.New("the database can't be reached (is the connection string right?)")
	} else if v < 12 {
		return fmt.Errorf("the database is at migration %d: sign-in needs 12 (go run ./server/cmd/migrate up)", v)
	}

	switch command {
	case "create":
		return create(ctx, pool)
	case "password":
		return changePassword(ctx, pool)
	case "sign-out-everywhere":
		n, err := auth.EndAll(ctx, pool)
		if err != nil {
			return err
		}
		fmt.Printf("Signed out %d device(s).\n", n)
	case "clear-tries":
		if err := auth.ClearTries(ctx, pool); err != nil {
			return err
		}
		fmt.Println("Every slow-down is cleared.")
	case "status":
		return status(ctx, pool)
	case "service-key":
		return serviceKey(ctx, pool, "media", "MEDIA_API_KEY")
	case "jobs-key":
		return serviceKey(ctx, pool, "jobs", "JOBS_API_KEY")
	case "backup-key":
		return serviceKey(ctx, pool, "backup", "BACKUP_FETCH_KEY")
	}
	return nil
}

// serviceKey stores a service's key as its hash (D8 A4).
func serviceKey(ctx context.Context, pool database.DB, part, env string) error {
	key := os.Getenv(env)
	if len(key) < 32 {
		return fmt.Errorf("%s is not set, or shorter than 32 characters (docs/runbook.md)", env)
	}
	if v, err := database.Migrated(ctx, pool); err != nil || v < 16 {
		return errors.New("the database needs migration 16 first (go run ./server/cmd/migrate up)")
	}
	sum := sha256.Sum256([]byte(key))
	if err := store.New(pool).PutServiceKey(ctx, store.PutServiceKeyParams{Part: part, KeySha256: hex.EncodeToString(sum[:])}); err != nil {
		return errors.New("the key could not be stored")
	}
	fmt.Printf("The %s service's key is stored (only its hash).\n", part)
	return nil
}

// typed reads one line the person types: shown, or (hidden) not.
func typed(prompt string, hidden bool) (string, error) {
	fd := int(os.Stdin.Fd())
	if !term.IsTerminal(fd) {
		return "", errors.New("this has to be typed in a terminal window, not piped in")
	}
	fmt.Print(prompt)
	if hidden {
		b, err := term.ReadPassword(fd)
		fmt.Println()
		return string(b), err
	}
	var line strings.Builder
	var one [1]byte
	for {
		n, err := os.Stdin.Read(one[:])
		if n == 1 {
			if one[0] == '\n' {
				break
			}
			line.WriteByte(one[0])
		}
		if err != nil {
			return "", err
		}
	}
	return strings.TrimSpace(line.String()), nil
}

// newPassphrase asks twice and checks the rules: long, plain, typed the same.
func newPassphrase() (string, error) {
	first, err := typed("Passphrase (at least 20 characters, nothing is shown): ", true)
	if err != nil {
		return "", err
	}
	if n := utf8.RuneCountInString(first); n < password.MinLength {
		return "", fmt.Errorf("that is %d characters; use at least %d (four or five words)", n, password.MinLength)
	}
	if utf8.RuneCountInString(first) > password.MaxLength {
		return "", fmt.Errorf("use at most %d characters", password.MaxLength)
	}
	// The Windows console can turn other characters into something else, and
	// then a sign-in from a browser would never match.
	for _, r := range first {
		if r < ' ' || r > '~' {
			return "", errors.New("use only plain letters, digits, spaces and the usual punctuation (the Windows terminal can change any other character, and then you couldn't sign in)")
		}
	}
	second, err := typed("Again: ", true)
	if err != nil {
		return "", err
	}
	if first != second {
		return "", errors.New("the two didn't match: nothing was changed")
	}
	return first, nil
}

func create(ctx context.Context, db database.DB) error {
	if _, err := store.New(db).GetAccount(ctx); err == nil {
		return errors.New("an account already exists here: use `password` to change its passphrase")
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	name, err := typed("Name to sign in with: ", false)
	if err != nil {
		return err
	}
	name = strings.ToLower(strings.TrimSpace(name))
	if name == "" || utf8.RuneCountInString(name) > 64 {
		return errors.New("the name must be 1 to 64 characters")
	}
	pass, err := newPassphrase()
	if err != nil {
		return err
	}
	if strings.EqualFold(pass, name) {
		return errors.New("the passphrase can't be the name")
	}
	hash, err := password.Hash(pass)
	if err != nil {
		return err
	}
	_, err = store.New(db).CreateAccount(ctx, store.CreateAccountParams{
		Name: name, PasswordHash: hash, Now: pgTime(time.Now()),
	})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return errors.New("an account already exists here")
	}
	if err != nil {
		return err
	}
	fmt.Println("The account is made. You can sign in with it now.")
	return nil
}

func changePassword(ctx context.Context, db database.DB) error {
	if _, err := store.New(db).GetAccount(ctx); errors.Is(err, pgx.ErrNoRows) {
		return errors.New("there is no account here: use `create`")
	} else if err != nil {
		return err
	}
	pass, err := newPassphrase()
	if err != nil {
		return err
	}
	hash, err := password.Hash(pass)
	if err != nil {
		return err
	}
	tx, err := db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := store.New(tx).ChangePassword(ctx, store.ChangePasswordParams{PasswordHash: hash, Now: pgTime(time.Now())}); err != nil {
		return err
	}
	n, err := auth.EndAll(ctx, tx)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	fmt.Printf("The passphrase is changed, and %d device(s) were signed out.\n", n)
	return nil
}

func status(ctx context.Context, db database.DB) error {
	account, err := store.New(db).GetAccount(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		fmt.Println("There is no account here yet: use `create`.")
		return nil
	}
	if err != nil {
		return err
	}
	fmt.Printf("Account: %s (made %s, passphrase last changed %s)\n", account.Name,
		account.CreatedAt.Time.UTC().Format("2 Jan 2006"), account.PasswordChangedAt.Time.UTC().Format("2 Jan 2006"))
	list, err := auth.List(ctx, db, time.Now())
	if err != nil {
		return err
	}
	fmt.Printf("Signed in on %d device(s):\n", len(list))
	for _, s := range list {
		fmt.Printf("  %-32s signed in %s, last used %s\n", s.Device,
			s.SignedIn.UTC().Format("2 Jan 2006 15:04 UTC"), s.LastUsed.UTC().Format("2 Jan 2006 15:04 UTC"))
	}
	return nil
}

func pgTime(t time.Time) pgtype.Timestamptz { return pgtype.Timestamptz{Time: t, Valid: true} }
