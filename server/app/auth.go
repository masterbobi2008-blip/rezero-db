package app

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth/password"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Sign-in (phase 12, D8 A3): one admin account, sessions in the database, a
// locked-down cookie, repeated failures slowed down. Every route needs a
// session except health and signing in; the contract says which
// (`security: []`), and TestTheOpenRoutesAreTheContractsOwn keeps this list
// the same.

// The problem types sign-in adds.
const (
	typeSignedOut    = "urn:rezero-db:problem:signed-out"
	typeCrossSite    = "urn:rezero-db:problem:cross-site"
	typeWrongSignIn  = "urn:rezero-db:problem:wrong-sign-in"
	typeTooManyTries = "urn:rezero-db:problem:too-many-tries"
)

// openRoutes are the routes that need no session. A route is locked unless
// it's listed here, so a new one is locked until someone opens it on purpose.
var openRoutes = map[string]bool{
	"GET " + BaseURL + "/health":   true,
	"POST " + BaseURL + "/session": true,
}

// jobsRoutes are the routes only the jobs service may ask (phase 69, D8 A4): its
// key opens them, a session doesn't, and its key opens nothing else.
var jobsRoutes = map[string]bool{
	"GET " + BaseURL + "/sheet/data":         true,
	"POST " + BaseURL + "/sheet/push/claim":  true,
	"POST " + BaseURL + "/sheet/push/finish": true,
	"POST " + BaseURL + "/backups/claim":     true,
	"POST " + BaseURL + "/backups/finish":    true,
	"POST " + BaseURL + "/backups/checked":   true,
}

// JobsKeyHeader carries the jobs service's key.
const JobsKeyHeader = "X-Jobs-Key"

// jobsKeyOK checks the jobs service's key. Tests that run without a database
// stand in for it.
var jobsKeyOK = func(ctx context.Context, key string) (bool, error) { return serviceKeyOK(ctx, jobsPart, key) }

// signInTimeout covers a sleeping Neon branch waking up and one passphrase
// check.
const signInTimeout = 30 * time.Second

// request is what the handlers need to know about the request that the
// strict server doesn't pass on: the session token, the address the try is
// counted under, the device's label, and the session (once found).
type request struct {
	token, source, device string
	session               *auth.Session
}

type requestKey struct{}

func requestFrom(ctx context.Context) request {
	r, _ := ctx.Value(requestKey{}).(request)
	return r
}

// authenticate finds the session behind a cookie's token. Tests that run
// without a database stand in for it.
var authenticate = authenticateInDatabase

func authenticateInDatabase(ctx context.Context, token string) (auth.Session, error) {
	db, err := database.Pool()
	if err != nil {
		return auth.Session{}, oplog.Coded("auth.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	return auth.Authenticate(ctx, db, token, now())
}

// requireSession runs inside each contract route (after the router has set
// the matched pattern). A locked route without a valid session answers the
// same plain 401, before anything is looked up, so a hidden item and a
// missing one still can't be told apart from outside; it carries no error ID
// and writes no log line, because anyone can send it.
func requireSession(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		req := request{
			token:  auth.TokenFrom(r),
			source: auth.Source(r.Header.Get("X-Real-Ip"), r.RemoteAddr),
			device: auth.Device(r.UserAgent()),
		}
		header, keyOK := JobsKeyHeader, jobsKeyOK
		if laptopRoutes[r.Pattern] {
			header, keyOK = BackupKeyHeader, backupKeyOK
		}
		if jobsRoutes[r.Pattern] || laptopRoutes[r.Pattern] {
			key := r.Header.Get(header)
			ok := false
			if key != "" {
				var err error
				if ok, err = keyOK(r.Context(), key); err != nil {
					writeProblem(w, serverError(r.Context(), oplog.Cause(err)))
					return
				}
			}
			if !ok {
				writeSignedOut(w) // whoever asked, session or not
				return
			}
		} else if !openRoutes[r.Pattern] {
			if req.token == "" {
				writeSignedOut(w)
				return
			}
			s, err := authenticate(r.Context(), req.token)
			switch {
			case errors.Is(err, auth.ErrSignedOut):
				writeSignedOut(w)
				return
			case err != nil:
				writeProblem(w, serverError(r.Context(), oplog.Cause(err)))
				return
			}
			req.session = &s
		}
		ctx := context.WithValue(r.Context(), requestKey{}, req)
		if req.session != nil {
			ctx = saves.WithDevice(ctx, req.session.Device)
		}
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// crossOrigin refuses a write that came from another site (403), before
// anything else looks at it. The cookie's SameSite=Strict already keeps it
// from being sent; this is the second lock (Go's own check, which reads the
// browser's Sec-Fetch-Site and Origin headers; a request with neither is a
// non-browser's or the same site's and passes).
var crossOriginCheck = http.NewCrossOriginProtection()

func crossOrigin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := crossOriginCheck.Check(r); err != nil {
			writeProblem(w, api.Problem{
				Type: typeCrossSite, Title: "That request came from another site.", Status: http.StatusForbidden,
			})
			return
		}
		next.ServeHTTP(w, r)
	})
}

// guarded locks a page Go serves outside the contract (the dev page) the
// same way. Its pattern isn't in openRoutes, so it needs a session.
func guarded(h http.Handler) http.Handler { return crossOrigin(requireSession(h)) }

// writeSignedOut is every locked route's answer without a session.
func writeSignedOut(w http.ResponseWriter) {
	writeProblem(w, api.Problem{Type: typeSignedOut, Title: "Sign in first.", Status: http.StatusUnauthorized})
}

// wrongSignIn is the answer to a wrong name or passphrase: the same
// whichever it was.
func wrongSignIn() api.SignInResponseObject {
	return api.SignIn401ApplicationProblemPlusJSONResponse(api.Problem{
		Type: typeWrongSignIn, Title: "That name and passphrase don't match.", Status: http.StatusUnauthorized,
	})
}

// tooManyTries is the answer to a try that has to wait.
func tooManyTries(wait time.Duration) api.SignInResponseObject {
	detail := "Try again in " + auth.WaitText(wait) + "."
	return api.SignIn429ApplicationProblemPlusJSONResponse{
		TooManyTriesApplicationProblemPlusJSONResponse: api.TooManyTriesApplicationProblemPlusJSONResponse{
			Body: api.Problem{
				Type: typeTooManyTries, Title: "Too many tries.", Status: http.StatusTooManyRequests, Detail: &detail,
			},
			Headers: api.TooManyTriesResponseHeaders{RetryAfter: auth.RetryAfter(wait)},
		},
	}
}

// event writes a key event to the log: a code and an ID, nothing typed.
func event(ctx context.Context, name, subject, cause string) {
	info := infoFrom(ctx)
	oplog.Record(ctx, oplog.Line{
		Level: oplog.Info, Event: name, Method: info.method, Route: info.route, SubjectID: subject, Cause: cause,
	})
}

// SignIn checks the name and passphrase and, if they are right, starts a
// session on this device.
func (server) SignIn(ctx context.Context, req api.SignInRequestObject) (api.SignInResponseObject, error) {
	b := req.Body
	name := strings.ToLower(strings.TrimSpace(b.Name))
	var c checker
	switch {
	case name == "":
		c.add("name", "missing", "Fill this in.")
	case utf8.RuneCountInString(b.Name) > 64:
		c.add("name", "too_long", "This is too long.")
	}
	switch {
	case b.Passphrase == "":
		c.add("passphrase", "missing", "Fill this in.")
	case utf8.RuneCountInString(b.Passphrase) > password.MaxLength:
		c.add("passphrase", "too_long", "This is too long.")
	}
	if len(c.errs) > 0 {
		return api.SignIn422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}

	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sign_in.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, signInTimeout)
	defer cancel()
	meta := requestFrom(ctx)

	var out api.SignInResponseObject
	// Inside the gate, after the tries before it were recorded: a burst sent
	// at the same instant can't all pass an empty count.
	err = auth.Exclusive(ctx, func() error {
		var err error
		out, err = checkSignIn(ctx, pool, meta, name, b.Passphrase)
		return err
	})
	if errors.Is(err, auth.ErrBusy) {
		return tooManyTries(8 * time.Second), nil
	}
	if err != nil {
		return nil, err
	}
	return out, nil
}

// checkSignIn is SignIn's work once it has its place at the gate.
func checkSignIn(ctx context.Context, db database.DB, meta request, name, passphrase string) (api.SignInResponseObject, error) {
	at := now()
	d, err := auth.Check(ctx, db, meta.source, at)
	if err != nil {
		return nil, err
	}
	if d.Wait > 0 {
		return tooManyTries(d.Wait), nil // not checked, not counted, not logged
	}

	q := store.New(db)
	account, err := q.GetAccount(ctx)
	hasAccount := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, oplog.Coded("sign_in.account", err)
	}
	// One check of the same cost whatever went wrong: a wrong name, no account
	// at all, or a wrong passphrase.
	ok, rehash := false, false
	if hasAccount && account.Name == name {
		ok, rehash = password.Verify(passphrase, account.PasswordHash)
	} else {
		password.VerifyDummy(passphrase)
	}

	if !ok {
		if err := auth.Record(ctx, db, meta.source, false, at); err != nil {
			return nil, err
		}
		event(ctx, "auth.sign_in_failed", "", "")
		if address, flood, err := auth.Tripped(ctx, db, meta.source, at); err == nil {
			if address {
				event(ctx, "auth.slowed", "", "address")
			}
			if flood {
				event(ctx, "auth.slowed", "", "flood")
			}
		}
		return wrongSignIn(), nil
	}

	if err := auth.Record(ctx, db, meta.source, true, at); err != nil {
		return nil, err
	}
	if rehash {
		// The passphrase is right and its hash is older than today's settings.
		if hash, err := password.Hash(passphrase); err == nil {
			_ = q.RehashPassword(ctx, store.RehashPasswordParams{PasswordHash: hash, ID: account.ID})
		}
	}
	// Signing in again on a device ends that device's earlier session.
	if old, err := auth.Authenticate(ctx, db, meta.token, at); err == nil {
		_ = auth.End(ctx, db, old.ID)
	}
	token, id, err := auth.Create(ctx, db, account.ID, meta.device, at)
	if err != nil {
		return nil, err
	}
	event(ctx, "auth.signed_in", id, "")
	return api.SignIn204Response{Headers: api.SignIn204ResponseHeaders{SetCookie: auth.Cookie(token).String()}}, nil
}

// GetSession says who is signed in and on which devices.
func (server) GetSession(ctx context.Context, _ api.GetSessionRequestObject) (api.GetSessionResponseObject, error) {
	current := requestFrom(ctx).session
	if current == nil {
		return nil, errors.New("sessions: no session in a locked route")
	}
	db, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("session.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	account, err := store.New(db).GetAccount(ctx)
	if err != nil {
		return nil, oplog.Coded("session.account", err)
	}
	list, err := auth.List(ctx, db, now())
	if err != nil {
		return nil, err
	}
	out := api.SessionView{Name: account.Name, Devices: make([]api.SignedInDevice, len(list))}
	for i, s := range list {
		out.Devices[i] = api.SignedInDevice{
			Device: s.Device, SignedIn: s.SignedIn.UTC(), LastUsed: s.LastUsed.UTC(), Current: s.ID == current.ID,
		}
	}
	return api.GetSession200JSONResponse(out), nil
}

// SignOut ends this device's session.
func (server) SignOut(ctx context.Context, _ api.SignOutRequestObject) (api.SignOutResponseObject, error) {
	current := requestFrom(ctx).session
	if current == nil {
		return nil, errors.New("sessions: no session in a locked route")
	}
	db, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sign_out.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	if err := auth.End(ctx, db, current.ID); err != nil {
		return nil, err
	}
	event(ctx, "auth.signed_out", current.ID, "")
	return api.SignOut204Response{Headers: api.SignOut204ResponseHeaders{SetCookie: auth.ClearedCookie().String()}}, nil
}

// SignOutEverywhere ends every session, this device's too.
func (server) SignOutEverywhere(ctx context.Context, _ api.SignOutEverywhereRequestObject) (api.SignOutEverywhereResponseObject, error) {
	current := requestFrom(ctx).session
	if current == nil {
		return nil, errors.New("sessions: no session in a locked route")
	}
	db, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("sign_out.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	if _, err := auth.EndAll(ctx, db); err != nil {
		return nil, err
	}
	event(ctx, "auth.signed_out_everywhere", current.ID, "")
	return api.SignOutEverywhere204Response{Headers: api.SignOutEverywhere204ResponseHeaders{SetCookie: auth.ClearedCookie().String()}}, nil
}
