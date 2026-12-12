package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

func TestDeviceNamesComeOutAsFixedWords(t *testing.T) {
	for _, tc := range []struct{ ua, want string }{
		{"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36", "Windows · Chrome"},
		{"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0", "Windows · Edge"},
		{"Mozilla/5.0 (Linux; Android 16; SM-S931B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36", "Android · Chrome"},
		{"Mozilla/5.0 (Linux; Android 16; SM-S931B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/140.0.0.0 Mobile Safari/537.36", "Android · Samsung Internet"},
		{"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "iOS · Safari"},
		{"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Gecko/20100101 Firefox/141.0", "macOS · Firefox"},
		{"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 OPR/120.0.0.0", "Linux · Opera"},
		{"", "Unknown system · Unknown browser"},
		// Whatever else a text says never comes out.
		{"made-up text CANARY#1 with a name", "Unknown system · Unknown browser"},
	} {
		if got := Device(tc.ua); got != tc.want {
			t.Errorf("Device(%q) = %q, want %q", tc.ua, got, tc.want)
		}
	}
}

func TestSourceCutsIPv6ToItsFirst64Bits(t *testing.T) {
	for _, tc := range []struct{ real, remote, want string }{
		{"203.0.113.9", "10.0.0.1:5555", "203.0.113.9"},
		{"", "127.0.0.1:5555", "127.0.0.1"},
		{" 203.0.113.9 ", "", "203.0.113.9"},
		{"2001:db8:1:2:aaaa:bbbb:cccc:dddd", "", "2001:db8:1:2::/64"},
		{"2001:db8:1:2:1111:2222:3333:4444", "", "2001:db8:1:2::/64"}, // a phone's changed tail: the same address
		{"::ffff:203.0.113.9", "", "203.0.113.9"},
		{"not an address", "", "unknown"},
		{"", "", "unknown"},
	} {
		if got := Source(tc.real, tc.remote); got != tc.want {
			t.Errorf("Source(%q, %q) = %q, want %q", tc.real, tc.remote, got, tc.want)
		}
	}
}

func TestWaitsAreSaidInWholeUnitsRoundedUp(t *testing.T) {
	for _, tc := range []struct {
		d    time.Duration
		text string
		secs int
	}{
		{0, "1 second", 1},
		{9500 * time.Millisecond, "10 seconds", 10},
		{59 * time.Second, "59 seconds", 59},
		{60 * time.Second, "1 minute", 60},
		{61 * time.Second, "2 minutes", 61},
		{15 * time.Minute, "15 minutes", 900},
	} {
		if got := WaitText(tc.d); got != tc.text {
			t.Errorf("WaitText(%v) = %q, want %q", tc.d, got, tc.text)
		}
		if got := RetryAfter(tc.d); got != tc.secs {
			t.Errorf("RetryAfter(%v) = %d, want %d", tc.d, got, tc.secs)
		}
	}
}

func TestATokenIsLongRandomAndOnlyItsHashIsKept(t *testing.T) {
	seen := map[string]bool{}
	for range 200 {
		token, hash := newToken()
		if len(token) != 43 || len(hash) != 32 {
			t.Fatalf("token %d characters and hash %d bytes; want 43 and 32", len(token), len(hash))
		}
		if seen[token] {
			t.Fatal("two tokens were the same")
		}
		seen[token] = true
		back, ok := hashToken(token)
		if !ok || string(back) != string(hash) {
			t.Fatal("a token doesn't lead back to its hash")
		}
		if strings.Contains(string(hash), token) {
			t.Fatal("the hash holds the token")
		}
	}
	for _, bad := range []string{"", "short", strings.Repeat("A", 44), strings.Repeat("!", 43), strings.Repeat("A", 42) + "="} {
		if _, ok := hashToken(bad); ok {
			t.Errorf("%q was taken for a token", bad)
		}
	}
}

func TestTheCookieIsLockedDown(t *testing.T) {
	rec := httptest.NewRecorder()
	http.SetCookie(rec, Cookie("abc"))
	got := rec.Header().Get("Set-Cookie")
	for _, want := range []string{CookieName + "=abc", "Path=/", "Max-Age=31536000", "HttpOnly", "Secure", "SameSite=Strict"} {
		if !strings.Contains(got, want) {
			t.Errorf("the cookie %q lacks %q", got, want)
		}
	}
	if strings.Contains(got, "Domain") {
		t.Errorf("the cookie %q names a domain (the __Host- prefix forbids it)", got)
	}
	if !strings.HasPrefix(got, "__Host-") {
		t.Errorf("the cookie %q lacks the __Host- prefix", got)
	}
	cleared := httptest.NewRecorder()
	http.SetCookie(cleared, ClearedCookie())
	if got := cleared.Header().Get("Set-Cookie"); !strings.Contains(got, "Max-Age=0") {
		t.Errorf("the cleared cookie %q doesn't end the cookie", got)
	}
}

// --- With a database (CI's Database job; skipped without TEST_DATABASE_URL) ---

// inTx runs fn in a test transaction, signed in as the API's own login. It
// is rolled back: nothing is ever committed.
func inTx(t *testing.T, fn func(ctx context.Context, tx pgx.Tx)) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		if os.Getenv("REQUIRE_DATABASE") == "1" {
			t.Fatal("TEST_DATABASE_URL is not set")
		}
		t.Skip("no test database (set TEST_DATABASE_URL)")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	for _, stmt := range []string{`GRANT ` + database.APILogin + ` TO current_user`, `SET LOCAL ROLE ` + database.APILogin} {
		if _, err := tx.Exec(ctx, stmt); err != nil {
			t.Fatalf("%s: %v", stmt, err)
		}
	}
	fn(ctx, tx)
}

var t0 = time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC)

// anAccount makes the one account, with a hash that is only text (these
// tests never check a passphrase).
func anAccount(ctx context.Context, t *testing.T, tx pgx.Tx) string {
	t.Helper()
	id, err := store.New(tx).CreateAccount(ctx, store.CreateAccountParams{
		Name: "made-up", PasswordHash: "$argon2id$v=19$m=8,t=1,p=1$made-up$made-up", Now: at(t0),
	})
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func TestASessionLivesUntilItIsIdleOrOld(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		account := anAccount(ctx, t, tx)
		token, id, err := Create(ctx, tx, account, "Windows · Chrome", t0)
		if err != nil {
			t.Fatal(err)
		}
		// Valid now, and a minute later.
		for _, when := range []time.Time{t0, t0.Add(time.Minute)} {
			s, err := Authenticate(ctx, tx, token, when)
			if err != nil || s.ID != id || s.Device != "Windows · Chrome" {
				t.Fatalf("at %v: %+v, %v", when, s, err)
			}
		}
		// A wrong token, a malformed one and none are all "signed out".
		other, _ := newToken()
		for _, bad := range []string{other, "x", ""} {
			if _, err := Authenticate(ctx, tx, bad, t0); err != ErrSignedOut {
				t.Errorf("token %q: %v, want signed out", bad, err)
			}
		}
		// Used every 80 days it lasts until its year is up; never longer.
		day := 24 * time.Hour
		for d := 80; d < 365; d += 80 {
			if _, err := Authenticate(ctx, tx, token, t0.Add(time.Duration(d)*day)); err != nil {
				t.Fatalf("day %d: %v", d, err)
			}
		}
		if _, err := Authenticate(ctx, tx, token, t0.Add(366*day)); err != ErrSignedOut {
			t.Errorf("a year and a day after signing in: %v, want signed out", err)
		}
	})
}

func TestASessionUnusedFor90DaysEnds(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		account := anAccount(ctx, t, tx)
		token, _, err := Create(ctx, tx, account, "Android · Chrome", t0)
		if err != nil {
			t.Fatal(err)
		}
		day := 24 * time.Hour
		if _, err := Authenticate(ctx, tx, token, t0.Add(89*day)); err != nil {
			t.Fatalf("after 89 idle days: %v", err)
		}
		// That use moved "last used" (an hour had passed): 90 days after it is out.
		if _, err := Authenticate(ctx, tx, token, t0.Add(89*day).Add(90*day)); err != ErrSignedOut {
			t.Errorf("90 days after its last use: %v, want signed out", err)
		}
	})
}

func TestLastUsedMovesAtMostOnceAnHour(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		account := anAccount(ctx, t, tx)
		token, id, err := Create(ctx, tx, account, "Windows · Chrome", t0)
		if err != nil {
			t.Fatal(err)
		}
		lastUsed := func() time.Time {
			var u time.Time
			if err := tx.QueryRow(ctx, `SELECT last_used_at FROM auth.session WHERE id = $1`, id).Scan(&u); err != nil {
				t.Fatal(err)
			}
			return u
		}
		if _, err := Authenticate(ctx, tx, token, t0.Add(59*time.Minute)); err != nil {
			t.Fatal(err)
		}
		if got := lastUsed(); !got.Equal(t0) {
			t.Errorf("after 59 minutes last used moved to %v", got)
		}
		if _, err := Authenticate(ctx, tx, token, t0.Add(61*time.Minute)); err != nil {
			t.Fatal(err)
		}
		if got := lastUsed(); !got.Equal(t0.Add(61 * time.Minute)) {
			t.Errorf("after 61 minutes last used is %v", got)
		}
	})
}

func TestEndingSessionsSignsDevicesOut(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		account := anAccount(ctx, t, tx)
		laptop, laptopID, _ := Create(ctx, tx, account, "Windows · Chrome", t0)
		phone, _, _ := Create(ctx, tx, account, "Android · Chrome", t0.Add(time.Minute))

		list, err := List(ctx, tx, t0.Add(2*time.Minute))
		if err != nil || len(list) != 2 || list[0].Device != "Android · Chrome" {
			t.Fatalf("the list: %+v, %v", list, err)
		}
		if err := End(ctx, tx, laptopID); err != nil {
			t.Fatal(err)
		}
		if _, err := Authenticate(ctx, tx, laptop, t0.Add(time.Minute)); err != ErrSignedOut {
			t.Errorf("the ended session: %v, want signed out", err)
		}
		if _, err := Authenticate(ctx, tx, phone, t0.Add(time.Minute)); err != nil {
			t.Errorf("the other device: %v", err)
		}
		n, err := EndAll(ctx, tx)
		if err != nil || n != 1 {
			t.Fatalf("EndAll: %d, %v", n, err)
		}
		if _, err := Authenticate(ctx, tx, phone, t0.Add(time.Minute)); err != ErrSignedOut {
			t.Errorf("after signing out everywhere: %v, want signed out", err)
		}
	})
}

func TestNewSessionsClearTheExpiredOnes(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		account := anAccount(ctx, t, tx)
		if _, _, err := Create(ctx, tx, account, "Windows · Chrome", t0); err != nil {
			t.Fatal(err)
		}
		if _, _, err := Create(ctx, tx, account, "Android · Chrome", t0.Add(400*24*time.Hour)); err != nil {
			t.Fatal(err)
		}
		var n int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM auth.session`).Scan(&n); err != nil || n != 1 {
			t.Errorf("%d sessions left, want 1 (%v)", n, err)
		}
	})
}

func TestThereCanBeOnlyOneAccount(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		anAccount(ctx, t, tx)
		sp, err := tx.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = sp.Rollback(ctx) }()
		_, err = store.New(sp).CreateAccount(ctx, store.CreateAccountParams{Name: "another", PasswordHash: "$argon2id$x", Now: at(t0)})
		if err == nil {
			t.Error("a second account was made")
		}
	})
}

func TestRepeatedFailuresSlowDownPerAddress(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		const here, elsewhere = "203.0.113.9", "203.0.113.10"
		fail := func(source string, at time.Time) {
			t.Helper()
			if err := Record(ctx, tx, source, false, at); err != nil {
				t.Fatal(err)
			}
		}
		wait := func(source string, now time.Time) time.Duration {
			t.Helper()
			d, err := Check(ctx, tx, source, now)
			if err != nil {
				t.Fatal(err)
			}
			return d.Wait
		}
		// Three free tries.
		for i := range FreeTries {
			if w := wait(here, t0.Add(time.Duration(i)*time.Second)); w != 0 {
				t.Fatalf("try %d must be free, waits %v", i+1, w)
			}
			fail(here, t0.Add(time.Duration(i)*time.Second))
		}
		last := t0.Add(2 * time.Second)
		// Then 10 s, 20 s, 40 s, … counted from the last failure.
		for i, want := range []time.Duration{10, 20, 40, 80, 160, 320, 640, 900, 900} {
			want *= time.Second
			if i == 1 { // four failures here: another address is untouched
				if w := wait(elsewhere, last); w != 0 {
					t.Errorf("another address waits %v", w)
				}
			}
			if w := wait(here, last); w != want {
				t.Fatalf("after %d failures: waits %v, want %v", FreeTries+i, w, want)
			}
			if w := wait(here, last.Add(want)); w != 0 {
				t.Fatalf("after waiting %v: still waits %v", want, w)
			}
			if w := wait(here, last.Add(want/2)); w != want-want/2 {
				t.Fatalf("halfway: waits %v, want %v", w, want-want/2)
			}
			last = last.Add(want)
			fail(here, last)
		}
		// Twelve failures in the hour have started the overall slow-down: even
		// another address waits, for the flood's own time, not its own count.
		if d, err := Check(ctx, tx, elsewhere, last); err != nil || d.Wait != FloodWait || !d.Flood {
			t.Errorf("another address after %d failures: %+v, %v; want the flood's %v", FreeTries+9, d, err, FloodWait)
		}
		// A success clears the count.
		if err := Record(ctx, tx, here, true, last.Add(time.Hour)); err != nil {
			t.Fatal(err)
		}
		if w := wait(here, last.Add(time.Hour)); w != 0 {
			t.Errorf("after a success: waits %v", w)
		}
		// And the tries are forgotten after a day.
		if err := Record(ctx, tx, elsewhere, false, last.Add(26*time.Hour)); err != nil {
			t.Fatal(err)
		}
		var n int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM auth.sign_in_try`).Scan(&n); err != nil || n != 1 {
			t.Errorf("%d tries kept after a day, want 1 (%v)", n, err)
		}
	})
}

func TestAFloodLimitsPasswordChecksEverywhere(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		// Ten failures from ten addresses within the hour.
		var last time.Time
		for i := range FloodFailures {
			last = t0.Add(time.Duration(i) * time.Minute)
			if err := Record(ctx, tx, "198.51.100."+strconv.Itoa(i+1), false, last); err != nil {
				t.Fatal(err)
			}
		}
		// A stranger's address, with no failures of its own, still waits.
		d, err := Check(ctx, tx, "192.0.2.77", last.Add(time.Minute))
		if err != nil {
			t.Fatal(err)
		}
		if !d.Flood || d.Wait != FloodWait-time.Minute {
			t.Errorf("during the flood: %+v, want a %v wait", d, FloodWait-time.Minute)
		}
		// Five minutes after the last check, one try may go.
		d, _ = Check(ctx, tx, "192.0.2.77", last.Add(FloodWait))
		if d.Wait != 0 {
			t.Errorf("after the flood's wait: %+v", d)
		}
		// An hour later the failures have aged out.
		d, _ = Check(ctx, tx, "192.0.2.77", t0.Add(2*time.Hour))
		if d.Wait != 0 || d.Flood {
			t.Errorf("an hour on: %+v", d)
		}
	})
}

func TestTheLogLearnsOnlyWhenASlowDownStarts(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		for i := 1; i <= FreeTries+2; i++ {
			if err := Record(ctx, tx, "203.0.113.9", false, t0.Add(time.Duration(i)*time.Second)); err != nil {
				t.Fatal(err)
			}
			address, flood, err := Tripped(ctx, tx, "203.0.113.9", t0.Add(time.Minute))
			if err != nil {
				t.Fatal(err)
			}
			if address != (i == FreeTries) || flood {
				t.Errorf("failure %d: address %v, flood %v", i, address, flood)
			}
		}
	})
}

func TestClearingTriesEndsEverySlowDown(t *testing.T) {
	inTx(t, func(ctx context.Context, tx pgx.Tx) {
		for i := range 5 {
			_ = Record(ctx, tx, "203.0.113.9", false, t0.Add(time.Duration(i)*time.Second))
		}
		if d, _ := Check(ctx, tx, "203.0.113.9", t0.Add(5*time.Second)); d.Wait == 0 {
			t.Fatal("no slow-down to clear")
		}
		if err := ClearTries(ctx, tx); err != nil {
			t.Fatal(err)
		}
		if d, _ := Check(ctx, tx, "203.0.113.9", t0.Add(5*time.Second)); d.Wait != 0 {
			t.Errorf("after clearing: %+v", d)
		}
	})
}
