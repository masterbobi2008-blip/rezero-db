package app

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth/password"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Sign-in on a real database (phase 12; CI's Database job, skipped without
// TEST_DATABASE_URL). Real sessions, the real argon2 check, the real slow-down:
// each test makes its own made-up account in the test transaction, which is
// rolled back. Names with "SignIn", "Session" or "Locked" are the ones CI
// runs for this phase.

const (
	testName        = "made-up"
	testPassphrase  = "a made-up passphrase for tests"
	chromeOnWindows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"
	samsungPhone    = "Mozilla/5.0 (Linux; Android 16; SM-S931B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/140.0.0.0 Mobile Safari/537.36"
)

// withAccount runs fn with the real session lookup, the made-up account
// (testName, testPassphrase) and the request database being the test
// transaction.
func withAccount(t *testing.T, fn func(ctx context.Context, tx pgx.Tx, accountID string)) {
	t.Helper()
	inJourney(t, false, func(ctx context.Context, tx pgx.Tx, _ ids) {
		useRealSessions(t, "")
		hash, err := password.Hash(testPassphrase)
		if err != nil {
			t.Fatal(err)
		}
		q := store.New(tx)
		id, err := q.CreateAccount(ctx, store.CreateAccountParams{
			Name: testName, PasswordHash: hash, Now: pgtype.Timestamptz{Time: leakNow, Valid: true},
		})
		if err != nil {
			t.Fatal(err)
		}
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		fn(ctx, tx, id)
	})
}

// try is one request from a browser: a cookie (or none), its description and
// its address.
type try struct {
	method, path, body string
	token              string // the session cookie's value; "" sends none
	agent              string
	address            string
}

func (r try) do() *httptest.ResponseRecorder {
	var req *http.Request
	if r.body == "" {
		req = httptest.NewRequest(r.method, r.path, nil)
	} else {
		req = httptest.NewRequest(r.method, r.path, strings.NewReader(r.body))
		req.Header.Set("Content-Type", "application/json")
	}
	if r.token != "" {
		req.AddCookie(&http.Cookie{Name: auth.CookieName, Value: r.token})
	}
	req.Header.Set("User-Agent", r.agent)
	if r.address != "" {
		req.Header.Set("X-Real-IP", r.address)
	}
	rec := httptest.NewRecorder()
	Handler(rec, req)
	return rec
}

func signInBody(name, passphrase string) string {
	b, _ := json.Marshal(map[string]string{"name": name, "passphrase": passphrase})
	return string(b)
}

func signIn(name, passphrase, agent, address string) *httptest.ResponseRecorder {
	return try{method: http.MethodPost, path: "/api/v1/session", body: signInBody(name, passphrase), agent: agent, address: address}.do()
}

// cookieOf is the session cookie a sign-in set.
func cookieOf(t *testing.T, rec *httptest.ResponseRecorder) *http.Cookie {
	t.Helper()
	for _, c := range rec.Result().Cookies() {
		if c.Name == auth.CookieName {
			return c
		}
	}
	t.Fatalf("no session cookie in %q", rec.Header().Values("Set-Cookie"))
	return nil
}

func TestSignInGivesAPlainCookieAndASession(t *testing.T) {
	withAccount(t, func(ctx context.Context, _ pgx.Tx, _ string) {
		rec := signIn("Made-Up", testPassphrase, chromeOnWindows, "203.0.113.9") // capitals don't matter
		if rec.Code != http.StatusNoContent {
			t.Fatalf("sign-in: %d %s", rec.Code, rec.Body)
		}
		raw := rec.Header().Get("Set-Cookie")
		for _, want := range []string{auth.CookieName + "=", "HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=31536000"} {
			if !strings.Contains(raw, want) {
				t.Errorf("the cookie %q lacks %q", raw, want)
			}
		}
		if strings.Contains(raw, "Domain") {
			t.Errorf("the cookie has a Domain: %q", raw)
		}
		c := cookieOf(t, rec)
		got := try{method: http.MethodGet, path: "/api/v1/session", token: c.Value, agent: chromeOnWindows}.do()
		if got.Code != http.StatusOK {
			t.Fatalf("GET /session: %d %s", got.Code, got.Body)
		}
		var view struct {
			Name    string
			Devices []struct {
				Device  string
				Current bool
			}
		}
		if err := json.Unmarshal(got.Body.Bytes(), &view); err != nil {
			t.Fatal(err)
		}
		if view.Name != testName || len(view.Devices) != 1 || view.Devices[0].Device != "Windows · Chrome" || !view.Devices[0].Current {
			t.Errorf("the session view: %+v", view)
		}
		if strings.Contains(got.Body.String(), c.Value) {
			t.Error("the session view holds the token")
		}
	})
}

func TestSignInDoesNotTellAWrongNameFromAWrongPassphrase(t *testing.T) {
	withAccount(t, func(ctx context.Context, tx pgx.Tx, _ string) {
		wrongPass := signIn(testName, "not the passphrase at all", chromeOnWindows, "203.0.113.1")
		wrongName := signIn("someone-else", testPassphrase, chromeOnWindows, "203.0.113.2")
		if wrongPass.Code != http.StatusUnauthorized || wrongName.Code != http.StatusUnauthorized {
			t.Fatalf("answers: %d and %d, want 401 twice", wrongPass.Code, wrongName.Code)
		}
		if wrongPass.Body.String() != wrongName.Body.String() {
			t.Errorf("different bodies:\n%s\n%s", wrongPass.Body, wrongName.Body)
		}
		if strings.Contains(wrongPass.Body.String(), "errorId") || wrongPass.Header().Get("Set-Cookie") != "" {
			t.Errorf("a wrong try carries an ID or a cookie: %s", wrongPass.Body)
		}
		var sessions int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM auth.session`).Scan(&sessions); err != nil || sessions != 0 {
			t.Errorf("sessions after wrong tries: %d, %v", sessions, err)
		}
	})
}

func TestSignInSlowsDownAfterThreeFailuresWithoutHashing(t *testing.T) {
	withAccount(t, func(ctx context.Context, tx pgx.Tx, _ string) {
		const address = "203.0.113.50"
		for i := 0; i < 3; i++ {
			if rec := signIn(testName, "wrong passphrase number "+strconv.Itoa(i), samsungPhone, address); rec.Code != http.StatusUnauthorized {
				t.Fatalf("try %d: %d", i+1, rec.Code)
			}
		}
		// The right passphrase too is made to wait, and costs nothing: no hash.
		started := time.Now()
		rec := signIn(testName, testPassphrase, samsungPhone, address)
		took := time.Since(started)
		if rec.Code != http.StatusTooManyRequests {
			t.Fatalf("the 4th try: %d %s", rec.Code, rec.Body)
		}
		if rec.Header().Get("Retry-After") != "10" || rec.Header().Get("Set-Cookie") != "" {
			t.Errorf("headers: Retry-After %q, Set-Cookie %q", rec.Header().Get("Retry-After"), rec.Header().Get("Set-Cookie"))
		}
		if !strings.Contains(rec.Body.String(), "Try again in 10 seconds.") {
			t.Errorf("the wait isn't said in words: %s", rec.Body)
		}
		if took > 100*time.Millisecond {
			t.Errorf("a blocked try took %v: the passphrase was hashed", took)
		}
		var tries int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM auth.sign_in_try`).Scan(&tries); err != nil || tries != 3 {
			t.Errorf("tries counted: %d, %v; a blocked try is not counted", tries, err)
		}
		// Another address is unaffected.
		if rec := signIn(testName, "wrong", samsungPhone, "203.0.113.51"); rec.Code != http.StatusUnauthorized {
			t.Errorf("another address: %d", rec.Code)
		}
		// Once the wait has passed the right passphrase works and clears the count.
		later := leakNow.Add(11 * time.Second)
		saved := now
		now = func() time.Time { return later }
		defer func() { now = saved }()
		if rec := signIn(testName, testPassphrase, samsungPhone, address); rec.Code != http.StatusNoContent {
			t.Fatalf("after the wait: %d %s", rec.Code, rec.Body)
		}
		if rec := signIn(testName, "wrong again", samsungPhone, address); rec.Code != http.StatusUnauthorized {
			t.Errorf("the count wasn't cleared by the success: %d", rec.Code)
		}
	})
}

func TestSignOutEndsOnlyThisSession(t *testing.T) {
	withAccount(t, func(ctx context.Context, _ pgx.Tx, _ string) {
		phone := cookieOf(t, signIn(testName, testPassphrase, samsungPhone, "203.0.113.7"))
		laptop := cookieOf(t, signIn(testName, testPassphrase, chromeOnWindows, "203.0.113.8"))

		out := try{method: http.MethodDelete, path: "/api/v1/session", token: laptop.Value, agent: chromeOnWindows}.do()
		if out.Code != http.StatusNoContent {
			t.Fatalf("sign out: %d %s", out.Code, out.Body)
		}
		if c := cookieOf(t, out); c.Value != "" || c.MaxAge >= 0 {
			t.Errorf("the cookie isn't cleared: %q", out.Header().Get("Set-Cookie"))
		}
		if rec := (try{method: http.MethodGet, path: "/api/v1/session", token: laptop.Value}).do(); rec.Code != http.StatusUnauthorized {
			t.Errorf("a signed-out session still works: %d", rec.Code)
		}
		if rec := (try{method: http.MethodGet, path: "/api/v1/session", token: phone.Value}).do(); rec.Code != http.StatusOK {
			t.Errorf("the other device was signed out too: %d", rec.Code)
		}
	})
}

func TestSignOutEverywhereEndsEverySession(t *testing.T) {
	withAccount(t, func(ctx context.Context, _ pgx.Tx, _ string) {
		phone := cookieOf(t, signIn(testName, testPassphrase, samsungPhone, "203.0.113.7"))
		laptop := cookieOf(t, signIn(testName, testPassphrase, chromeOnWindows, "203.0.113.8"))
		if rec := (try{method: http.MethodDelete, path: "/api/v1/sessions", token: laptop.Value}).do(); rec.Code != http.StatusNoContent {
			t.Fatalf("sign out everywhere: %d %s", rec.Code, rec.Body)
		}
		for name, c := range map[string]*http.Cookie{"laptop": laptop, "phone": phone} {
			if rec := (try{method: http.MethodGet, path: "/api/v1/views/home", token: c.Value}).do(); rec.Code != http.StatusUnauthorized {
				t.Errorf("the %s still works: %d", name, rec.Code)
			}
		}
	})
}

func TestSignInAgainEndsTheCookiesOldSession(t *testing.T) {
	withAccount(t, func(ctx context.Context, _ pgx.Tx, _ string) {
		first := cookieOf(t, signIn(testName, testPassphrase, chromeOnWindows, "203.0.113.8"))
		again := try{method: http.MethodPost, path: "/api/v1/session", body: signInBody(testName, testPassphrase), token: first.Value, agent: chromeOnWindows, address: "203.0.113.8"}.do()
		second := cookieOf(t, again)
		if first.Value == second.Value {
			t.Fatal("the new session reused the token")
		}
		if rec := (try{method: http.MethodGet, path: "/api/v1/session", token: first.Value}).do(); rec.Code != http.StatusUnauthorized {
			t.Errorf("the old session still works: %d", rec.Code)
		}
		if rec := (try{method: http.MethodGet, path: "/api/v1/session", token: second.Value}).do(); rec.Code != http.StatusOK {
			t.Errorf("the new session: %d", rec.Code)
		}
	})
}

func TestASessionNamesItsDeviceInTheChangeLog(t *testing.T) {
	withAccount(t, func(ctx context.Context, tx pgx.Tx, _ string) {
		c := cookieOf(t, signIn(testName, testPassphrase, samsungPhone, "203.0.113.7"))
		var version int
		if err := tx.QueryRow(ctx, `SELECT version FROM core.settings`).Scan(&version); err != nil {
			t.Fatal(err)
		}
		body := `{"baseVersion":` + strconv.Itoa(version) + `,"planningPace":"37.5"}`
		if rec := (try{method: http.MethodPatch, path: "/api/v1/settings", body: body, token: c.Value, agent: samsungPhone}).do(); rec.Code != http.StatusOK {
			t.Fatalf("a save: %d %s", rec.Code, rec.Body)
		}
		var device *string
		if err := tx.QueryRow(ctx, `SELECT device FROM core.change_log ORDER BY id DESC LIMIT 1`).Scan(&device); err != nil {
			t.Fatal(err)
		}
		if device == nil || *device != "Android · Samsung Internet" {
			t.Errorf("the change log's device: %v", device)
		}
	})
}

func TestEveryLockedRouteRefusesWithoutASessionOnTheDatabase(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
		useRealSessions(t, "")
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		calls := signedOut(everyCall(x))
		answers := sendAll(ctx, t, tx, calls)
		plain := answers[plainSignedOut.key()]
		for _, f := range signedOutLeaks(calls, answers, plain) {
			t.Error(f)
		}
	})
}
