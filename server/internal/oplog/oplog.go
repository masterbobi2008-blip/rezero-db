// Package oplog writes the app's log (D13 O2): warnings, errors with their
// error IDs, and key events, into ops.log (migration 00011), with a copy on
// standard error for Vercel's own log (kept one hour on Hobby).
//
// A line holds IDs and codes only, never a name, a title, a value someone
// typed or an error's raw text (D8): a database error can quote the value
// that broke it. Cause keeps only the safe parts of an error.
package oplog

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Level is how serious a line is.
type Level string

// The three levels (the table's check allows only these).
const (
	Info    Level = "info"
	Warning Level = "warning"
	Error   Level = "error" // always carries an error ID
)

// Line is one log line. Every field is an ID, a code or a number.
type Line struct {
	Level Level
	// Event is a fixed code from the code, such as "request.invalid".
	Event string
	// ErrorID is filled in by Record for warnings and errors.
	ErrorID string
	// Method and Route are the request's method and the route's pattern
	// ("POST /api/v1/dev/form-check"), never the address as typed.
	Method, Route string
	Status        int
	// SubjectID is the ID of the row the line is about, if any.
	SubjectID string
	// Cause is Cause(err), or one of our own codes.
	Cause string
	// Fields are the form fields that failed, by their contract names.
	Fields []string
}

// idAlphabet is gen 1's: no 0, O, 1, I or L, which are easy to misread.
const idAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

// NewErrorID makes an error ID: "E-" and six random characters from
// idAlphabet (about 887 million possibilities).
func NewErrorID() string {
	id := []byte("E-")
	var b [1]byte
	for len(id) < 8 {
		_, _ = rand.Read(b[:]) // never fails (crypto/rand, Go 1.24+)
		// 248 is the largest multiple of 31 under 256: drawing only below
		// it keeps every character equally likely.
		if b[0] < 248 {
			id = append(id, idAlphabet[int(b[0])%len(idAlphabet)])
		}
	}
	return string(id)
}

// coded is an error with one of our own codes saying where it happened.
type coded struct {
	code string
	err  error
}

func (c coded) Error() string { return c.code + ": " + c.err.Error() }
func (c coded) Unwrap() error { return c.err }

// Coded marks an error with a fixed code ("health.read_migration") that
// Cause can log, because the error's own text may not be logged.
func Coded(code string, err error) error {
	if err == nil {
		return nil
	}
	return coded{code, err}
}

// Cause keeps the safe parts of an error: our own code (Coded), Postgres's
// error code and the constraint's name, or a timeout. Never the error's
// text, which can quote a value (D8).
func Cause(err error) string {
	if err == nil {
		return ""
	}
	cause := "internal"
	var c coded
	if errors.As(err, &c) {
		cause = c.code
	}
	var pg *pgconn.PgError
	switch {
	case errors.As(err, &pg):
		cause += " db " + pg.Code
		if pg.ConstraintName != "" {
			cause += " " + pg.ConstraintName
		}
	case errors.Is(err, context.DeadlineExceeded):
		cause += " timeout"
	case errors.Is(err, context.Canceled):
		cause += " canceled"
	case errors.Is(err, database.ErrNotConfigured):
		cause += " no_database"
	}
	return cause
}

// out is where Print writes.
var out io.Writer = os.Stderr

// SetOutput sends Print's lines to w until the returned function is called
// (for tests that check what reaches the log).
func SetOutput(w io.Writer) (restore func()) {
	old := out
	out = w
	return func() { out = old }
}

// Record writes a line to ops.log and to standard error, and returns its
// error ID. Warnings and errors get a new ID unless they already carry one.
// It never fails the request: if the database can't be reached, the line
// still reaches Vercel's own log (with the reason it missed the table).
func Record(ctx context.Context, line Line) string {
	if line.ErrorID == "" && line.Level != Info {
		line.ErrorID = NewErrorID()
	}
	// The line is written even if the caller has gone away.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	missed := ""
	pool, err := database.Pool()
	if err == nil {
		err = write(ctx, pool, &line)
	}
	if err != nil {
		missed = Cause(err)
	}
	Print(line, missed)
	return line.ErrorID
}

// write inserts the line. A clash of error IDs (one in 887 million per
// line in the table) writes nothing; the line gets a fresh ID and another
// try.
func write(ctx context.Context, db store.DBTX, line *Line) error {
	info := buildinfo.Current()
	for try := 0; ; try++ {
		_, err := store.New(db).WriteLog(ctx, store.WriteLogParams{
			Level:     string(line.Level),
			Event:     line.Event,
			ErrorID:   text(line.ErrorID),
			Method:    text(line.Method),
			Route:     text(line.Route),
			Status:    status(line.Status),
			SubjectID: text(line.SubjectID),
			Cause:     text(line.Cause),
			Fields:    append([]string{}, line.Fields...),
			Version:   info.Version,
			GitCommit: info.Commit,
			Region:    info.Region,
		})
		if errors.Is(err, pgx.ErrNoRows) && try < 2 {
			line.ErrorID = NewErrorID() // the ID was taken: nothing was written
			continue
		}
		if err != nil {
			return Coded("log.write", err)
		}
		return nil
	}
}

// Print writes the line to standard error as one JSON object, for Vercel's
// own log. missed is why the line didn't reach ops.log, if it didn't.
func Print(line Line, missed string) {
	b, err := json.Marshal(struct {
		Level   Level    `json:"level"`
		Event   string   `json:"event"`
		ErrorID string   `json:"errorId,omitempty"`
		Method  string   `json:"method,omitempty"`
		Route   string   `json:"route,omitempty"`
		Status  int      `json:"status,omitempty"`
		Subject string   `json:"subjectId,omitempty"`
		Cause   string   `json:"cause,omitempty"`
		Fields  []string `json:"fields,omitempty"`
		Missed  string   `json:"notInLogTable,omitempty"`
	}{line.Level, line.Event, line.ErrorID, line.Method, line.Route, line.Status,
		line.SubjectID, line.Cause, line.Fields, missed})
	if err != nil {
		return
	}
	_, _ = fmt.Fprintln(out, string(b))
}

func text(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func status(code int) *int16 {
	if code == 0 {
		return nil
	}
	s := int16(code)
	return &s
}
