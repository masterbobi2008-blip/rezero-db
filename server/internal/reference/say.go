// Package reference is the reference loader (phase 23, D6 DB4): it adds the
// master lists' and the research files' missing names and chapter maps to
// the database, builds the spoiler guard's names file from the database's
// own reveal rule, and searches every view for hidden phrases (leakcheck).
//
// It sees everything, later volumes included, and Bobi runs it in his own
// window. So nothing it prints or writes to the database may hold a value
// from its files: only counts, short codes and where a problem is (a file's
// role, a row number, a column). The rules, as for the move tool:
//   - every line goes through Printer, which refuses the CANARY marker;
//   - an error is an *Error (code, file, row, column, constraint), never text
//     taken from a cell; database errors are reduced to SQLSTATE and the
//     constraint's name (Guarded);
//   - ops.job_run is not filtered by reveal, so its report is counts only.
package reference

import (
	"errors"
	"fmt"
	"io"
	"strings"
)

// Canary is the marker the made-up data's hidden values carry. A line that
// holds it is never printed (the tests plant it in every hidden value).
const Canary = "CANARY#"

// Error says what went wrong and where, never what the value was. File is a
// role ("characters", "locations", "research.maps"), not a path; Row is the
// row's number in that file (1 is the header's row for a table).
type Error struct {
	Code       string // "master.bad_volume", "db.23505"…
	File       string
	Row        int
	Column     string
	Constraint string
}

func (e *Error) Error() string {
	parts := []string{e.Code}
	if e.File != "" {
		parts = append(parts, "file="+e.File)
	}
	if e.Row > 0 {
		parts = append(parts, fmt.Sprintf("row=%d", e.Row))
	}
	if e.Column != "" {
		parts = append(parts, "column="+e.Column)
	}
	if e.Constraint != "" {
		parts = append(parts, "constraint="+e.Constraint)
	}
	return strings.Join(parts, " ")
}

// fail makes an *Error. A call site writes where, never what.
func fail(code, file string, row int, column string) *Error {
	return &Error{Code: code, File: file, Row: row, Column: column}
}

// ErrWithheld is what Say returns when a line held the canary marker: the
// line was not written. A real run never sees it; the tests plant the marker
// to prove nothing slips through.
var ErrWithheld = errors.New("output.withheld")

// Printer writes the loader's lines. It is the only thing that writes to the
// terminal or to the saved report.
type Printer struct {
	W io.Writer
	// Withheld counts the lines refused for holding the marker.
	Withheld int
}

// Say writes one line, unless it holds the canary marker.
func (p *Printer) Say(format string, args ...any) error {
	line := fmt.Sprintf(format, args...)
	if strings.Contains(line, Canary) {
		p.Withheld++
		return ErrWithheld
	}
	_, err := fmt.Fprintln(p.W, line)
	return err
}
