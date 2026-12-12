package auth

import (
	"context"
	"fmt"
	"math"
	"net/netip"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Repeated failures slow down; they never lock anyone out (phase 12, pick
// 4a: a lockout would let a stranger keep Bobi from signing in on a new
// device). Two counts, both in Postgres (auth.sign_in_try, kept 24 hours):
//
//   - per address: after FreeTries failures in a row from one address (a
//     success clears the count), each next try must wait FirstWait, then
//     double, up to MaxWait;
//   - overall: once FloodFailures tries have failed in the last hour,
//     anywhere, the API checks a passphrase at most once every FloodWait.
//     This protects the free plan's CPU allowance: every check costs about a
//     third of a second of it.
//
// While a wait runs the API doesn't check the passphrase and doesn't count
// the try. A device already signed in is never affected.
const (
	FreeTries     = 3
	FirstWait     = 10 * time.Second
	MaxWait       = 15 * time.Minute
	FloodFailures = 10
	FloodWait     = 5 * time.Minute
)

// Decision says whether a passphrase may be checked now.
type Decision struct {
	// Wait is how long to wait before trying again; zero means go ahead.
	Wait time.Duration
	// Flood is true when the overall slow-down, not this address's own,
	// decided.
	Flood bool
}

// Check reads the tries and says whether a passphrase may be checked now.
func Check(ctx context.Context, db store.DBTX, source string, now time.Time) (Decision, error) {
	st, err := store.New(db).SignInState(ctx, store.SignInStateParams{Now: at(now), Source: source})
	if err != nil {
		return Decision{}, oplog.Coded("auth.read_tries", err)
	}
	var d Decision
	if st.SourceFailures >= FreeTries && st.SourceLastFailure.Valid {
		wait := FirstWait
		for range int(st.SourceFailures) - FreeTries {
			wait *= 2
			if wait >= MaxWait {
				wait = MaxWait
				break
			}
		}
		d.Wait = max(0, st.SourceLastFailure.Time.Add(wait).Sub(now))
	}
	if st.HourFailures >= FloodFailures && st.LastCheck.Valid {
		if left := st.LastCheck.Time.Add(FloodWait).Sub(now); left > d.Wait {
			d.Wait, d.Flood = left, true
		}
	}
	return d, nil
}

// Tripped says what a failure just recorded set off, for the log: the first
// time an address is slowed (it has used its free tries) and the first time
// the overall slow-down starts. It reads the state again, after Record.
func Tripped(ctx context.Context, db store.DBTX, source string, now time.Time) (address, flood bool, err error) {
	st, err := store.New(db).SignInState(ctx, store.SignInStateParams{Now: at(now), Source: source})
	if err != nil {
		return false, false, oplog.Coded("auth.read_tries", err)
	}
	return st.SourceFailures == FreeTries, st.HourFailures == FloodFailures, nil
}

// Record keeps one password check (and clears tries older than 24 hours).
func Record(ctx context.Context, db store.DBTX, source string, succeeded bool, now time.Time) error {
	err := store.New(db).RecordTry(ctx, store.RecordTryParams{Now: at(now), Source: source, Succeeded: succeeded})
	if err != nil {
		return oplog.Coded("auth.record_try", err)
	}
	return nil
}

// ClearTries ends every slow-down (the account command).
func ClearTries(ctx context.Context, db store.DBTX) error {
	if err := store.New(db).ClearTries(ctx); err != nil {
		return oplog.Coded("auth.clear_tries", err)
	}
	return nil
}

// Source is the address a try is counted under: Vercel's x-real-ip (the
// request's own address when there is none, on the laptop and in CI). An
// IPv6 address is cut to its /64, because a phone changes the rest of it
// all the time. The text is never logged.
func Source(realIP, remoteAddr string) string {
	text := strings.TrimSpace(realIP)
	if text == "" {
		text = remoteAddr
		if ap, err := netip.ParseAddrPort(remoteAddr); err == nil {
			text = ap.Addr().String()
		}
	}
	addr, err := netip.ParseAddr(text)
	if err != nil {
		return "unknown"
	}
	addr = addr.Unmap().WithZone("")
	if addr.Is6() {
		prefix, _ := addr.Prefix(64)
		return prefix.String()
	}
	return addr.String()
}

// WaitText says a wait in plain words, rounded up, for the sign-in page
// (React never rounds, D7 R2): "10 seconds", "1 minute", "15 minutes".
func WaitText(d time.Duration) string {
	secs := int(math.Ceil(d.Seconds()))
	if secs < 1 {
		secs = 1
	}
	if secs < 60 {
		return plural(secs, "second")
	}
	return plural((secs+59)/60, "minute")
}

func plural(n int, unit string) string {
	if n == 1 {
		return fmt.Sprintf("1 %s", unit)
	}
	return fmt.Sprintf("%d %ss", n, unit)
}

// RetryAfter is the wait as whole seconds, for the Retry-After header.
func RetryAfter(d time.Duration) int {
	return max(1, int(math.Ceil(d.Seconds())))
}
