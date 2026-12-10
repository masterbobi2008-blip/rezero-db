package app

import (
	"context"
	_ "embed"
	"html/template"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/golden"
)

//go:embed golden.html
var goldenHTML string

var goldenPage = template.Must(template.New("golden").Parse(goldenHTML))

// The golden files are built into the program, so the report never changes
// while it runs: work it out once.
var goldenReport = sync.OnceValues(golden.Run)

type goldenView struct {
	Info          buildinfo.Info
	Passed, Total int
	AllGreen      bool
	Today         string // "9 Dec 2026 · journey day 162", worked out per request
	Sections      []golden.Section
	Database      databaseView
}

// databaseView is the page's "Database" section (phase 6): which areas and
// tables this deploy's database has. Structure only, never a row. It isn't
// part of the golden count.
type databaseView struct {
	database.Status
	Areas, AreasTotal, Tables, TablesTotal int
	AllPresent                             bool
}

// checkDatabase inspects this deploy's database. A sleeping Neon branch
// takes a moment to wake, and the very first connection to a new branch's
// pooled address took 15 seconds on the laptop (phase 6), hence the
// generous timeout.
func checkDatabase(ctx context.Context) databaseView {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	status, err := database.Check(ctx)
	if err != nil {
		log.Printf("golden page: database: %v", err)
	}
	v := databaseView{Status: status}
	v.Areas, v.AreasTotal, v.Tables, v.TablesTotal = status.Report.Counts()
	v.AllPresent = status.Configured && status.Problem == "" && status.Report.AllPresent()
	return v
}

// goldenChecks serves the golden-check page (D12, S3): every golden number,
// expected and actual, green or red. It shows only the golden files' numbers
// and titles, which are public in the repository; Bobi chose to show it on
// production as well as on previews (phase 2, option A).
func goldenChecks(w http.ResponseWriter, r *http.Request) {
	report, err := goldenReport()
	if err != nil {
		log.Printf("golden checks: %v", err)
		http.Error(w, "The golden files could not be read.", http.StatusInternalServerError)
		return
	}
	passed, total := report.Counts()
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	// Handler has set the security headers (SEC-3); the page only needs its
	// own inline styles on top.
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	if err := goldenPage.Execute(w, goldenView{
		Info:     buildinfo.Current(),
		Passed:   passed,
		Total:    total,
		AllGreen: passed == total,
		Today:    golden.TodayLine(time.Now()),
		Sections: report.Sections,
		Database: checkDatabase(r.Context()),
	}); err != nil {
		log.Printf("golden page: %v", err)
	}
}
