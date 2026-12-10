// Package golden runs the golden checks (docs/spec/10-golden-checks.md)
// against the rules engine. The same checks back the Go tests (CI fails if
// one is red) and the golden-check page (/golden), so the page shows exactly
// what the tests prove.
//
// files/ holds copies of the golden files from docs/spec/golden/, with LF
// line endings; a test keeps the copies identical to the originals. Each
// rules phase adds its files and its sections: scoring (phase 2), the
// journey (phase 3), the queue and chapters (phase 4), then reveal (phase
// 5).
package golden

import (
	"bufio"
	"bytes"
	"embed"
	"fmt"
	"strings"
)

//go:embed files/*.tsv
var files embed.FS

// Check is one golden number: what the sheet or the spec says, what the
// rules engine says, and whether they agree.
type Check struct {
	Name     string
	Expected string
	Actual   string
	Note     string // why an expected value differs from the sheet, or what went wrong
	OK       bool
}

// Section is a group of checks from one source.
type Section struct {
	Title  string
	Source string // where the expected values come from
	Checks []Check
}

// Report is every section.
type Report struct {
	Sections []Section
}

// Counts returns how many checks are green, and how many there are.
func (r Report) Counts() (passed, total int) {
	for _, s := range r.Sections {
		for _, c := range s.Checks {
			total++
			if c.OK {
				passed++
			}
		}
	}
	return passed, total
}

// Run runs every golden check. An error means a golden file couldn't be
// read, which is a bug in the build, not a red check.
func Run() (Report, error) {
	scoring, err := scoringSections()
	if err != nil {
		return Report{}, err
	}
	journey, err := journeySections()
	if err != nil {
		return Report{}, err
	}
	sections := append(scoring, journey...)
	sessions, err := goldenSessions()
	if err != nil {
		return Report{}, err
	}
	sections = append(sections, queueSections(sessions, volumes())...)
	sections = append(sections, chapterSection())
	sections = append(sections, revealSections(sessions, volumes())...)
	return Report{Sections: sections}, nil
}

// table is a parsed golden file: its rows as column name → text.
type table struct {
	name string
	rows []map[string]string
}

// readTable reads files/<name> and checks its header is exactly columns.
func readTable(name string, columns ...string) (table, error) {
	raw, err := files.ReadFile("files/" + name)
	if err != nil {
		return table{}, err
	}
	t := table{name: name}
	sc := bufio.NewScanner(bytes.NewReader(raw))
	line := 0
	for sc.Scan() {
		line++
		fields := strings.Split(strings.TrimRight(sc.Text(), "\r"), "\t")
		if line == 1 {
			if strings.Join(fields, "\t") != strings.Join(columns, "\t") {
				return table{}, fmt.Errorf("%s: header %q, want %q", name, fields, columns)
			}
			continue
		}
		if len(fields) == 1 && fields[0] == "" {
			continue
		}
		if len(fields) != len(columns) {
			return table{}, fmt.Errorf("%s line %d: %d columns, want %d", name, line, len(fields), len(columns))
		}
		row := make(map[string]string, len(columns))
		for i, c := range columns {
			row[c] = strings.TrimSpace(fields[i])
		}
		t.rows = append(t.rows, row)
	}
	return t, sc.Err()
}
