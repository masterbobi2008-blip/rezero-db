// Package auth is sign-in (D8 A3, phase 12): sessions kept in the database,
// the cookie that carries one, the slow-down for repeated failures, and the
// labels of the devices. The passphrase's hashing is in auth/password.
//
// A session is a random 32-byte token in a locked-down cookie. The database
// keeps only the token's SHA-256 hash, so a copy of the table (a preview's
// branch, a backup) can't be used to sign in. Ending a session deletes its
// row: a revoked session is simply gone.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// CookieName is the session cookie's name. The __Host- prefix makes the
// browser insist on Secure, Path=/ and no Domain, so production's cookie can
// never reach a preview, nor a preview's reach production.
const CookieName = "__Host-rezero_session"

// How long a session lives (phase 12, pick 3a: "signed in once per device",
// D13): 90 days unused, and a year after signing in whatever happens. The
// year stays under Chrome's 400-day cap on a cookie's life.
const (
	IdleLimit    = 90 * 24 * time.Hour
	AbsoluteLife = 365 * 24 * time.Hour
)

// ErrSignedOut means no valid session: no cookie, a malformed token, an
// unknown or ended session, or one that has expired.
var ErrSignedOut = errors.New("auth: signed out")

// Session is a signed-in device.
type Session struct {
	ID        string
	AccountID string
	Device    string
	SignedIn  time.Time
	LastUsed  time.Time
	// PictureKey signs the addresses of the pictures in this session's answers
	// (views.SignPictures); empty when the media service isn't set up.
	PictureKey string
}

// newToken makes a session token: 32 random bytes as text for the cookie,
// and their hash for the database.
func newToken() (token string, hash []byte) {
	var raw [32]byte
	_, _ = rand.Read(raw[:]) // never fails (crypto/rand, Go 1.24+)
	sum := sha256.Sum256(raw[:])
	return base64.RawURLEncoding.EncodeToString(raw[:]), sum[:]
}

// hashToken is the hash a cookie's token is stored under; false when the
// text can't be a token we made.
func hashToken(token string) ([]byte, bool) {
	raw, err := base64.RawURLEncoding.Strict().DecodeString(token)
	if err != nil || len(raw) != 32 {
		return nil, false
	}
	sum := sha256.Sum256(raw)
	return sum[:], true
}

func at(t time.Time) pgtype.Timestamptz { return pgtype.Timestamptz{Time: t, Valid: true} }

// Create signs a device in: a new session for the account, and its token for
// the cookie. Expired sessions are cleared in the same statement.
func Create(ctx context.Context, db store.DBTX, accountID, device string, now time.Time) (token, id string, err error) {
	token, hash := newToken()
	id, err = store.New(db).CreateSession(ctx, store.CreateSessionParams{
		AccountID: accountID, TokenHash: hash, Device: device, Now: at(now),
	})
	if err != nil {
		return "", "", oplog.Coded("auth.create_session", err)
	}
	return token, id, nil
}

// Authenticate finds the session behind a cookie's token. It answers
// ErrSignedOut for anything that isn't a valid session, and an error only
// when the database can't be asked. "Last used" moves at most once an hour.
func Authenticate(ctx context.Context, db store.DBTX, token string, now time.Time) (Session, error) {
	hash, ok := hashToken(token)
	if !ok {
		return Session{}, ErrSignedOut
	}
	q := store.New(db)
	row, err := q.FindSession(ctx, store.FindSessionParams{TokenHash: hash, Now: at(now)})
	if errors.Is(err, pgx.ErrNoRows) {
		return Session{}, ErrSignedOut
	}
	if err != nil {
		return Session{}, oplog.Coded("auth.find_session", err)
	}
	s := Session{ID: row.ID, AccountID: row.AccountID, Device: row.Device, SignedIn: row.SignedInAt.Time, LastUsed: row.LastUsedAt.Time, PictureKey: row.PictureKey}
	if now.Sub(s.LastUsed) >= time.Hour {
		if err := q.TouchSession(ctx, store.TouchSessionParams{ID: s.ID, Now: at(now)}); err != nil {
			return Session{}, oplog.Coded("auth.touch_session", err)
		}
		s.LastUsed = now
	}
	return s, nil
}

// List is every valid session, the most recently used first.
func List(ctx context.Context, db store.DBTX, now time.Time) ([]Session, error) {
	rows, err := store.New(db).ListSignedIn(ctx, at(now))
	if err != nil {
		return nil, oplog.Coded("auth.list_sessions", err)
	}
	out := make([]Session, len(rows))
	for i, r := range rows {
		out[i] = Session{ID: r.ID, Device: r.Device, SignedIn: r.SignedInAt.Time, LastUsed: r.LastUsedAt.Time}
	}
	return out, nil
}

// End signs one device out.
func End(ctx context.Context, db store.DBTX, id string) error {
	if _, err := store.New(db).EndSession(ctx, id); err != nil {
		return oplog.Coded("auth.end_session", err)
	}
	return nil
}

// EndAll signs every device out and says how many were signed in.
func EndAll(ctx context.Context, db store.DBTX) (int64, error) {
	n, err := store.New(db).EndEverySession(ctx)
	if err != nil {
		return 0, oplog.Coded("auth.end_all_sessions", err)
	}
	return n, nil
}

// Cookie is the session cookie for a new session's token: locked down
// (HttpOnly, Secure, SameSite=Strict, D8) and ending with the session's
// absolute life.
func Cookie(token string) *http.Cookie {
	return &http.Cookie{
		Name: CookieName, Value: token, Path: "/",
		MaxAge:   int(AbsoluteLife / time.Second),
		HttpOnly: true, Secure: true, SameSite: http.SameSiteStrictMode,
	}
}

// ClearedCookie tells the browser to forget the session cookie.
func ClearedCookie() *http.Cookie {
	c := Cookie("")
	c.MaxAge = -1
	return c
}

// TokenFrom reads the session cookie's token from a request ("" if none).
func TokenFrom(r *http.Request) string {
	c, err := r.Cookie(CookieName)
	if err != nil {
		return ""
	}
	return c.Value
}
