package app

import (
	_ "embed"
	"html/template"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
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
}

// goldenChecks serves the golden-check page (D12, S3): every golden number,
// expected and actual, green or red. It shows only the golden files' numbers
// and titles, which are public in the repository; Bobi chose to show it on
// production as well as on previews (phase 2, option A).
func goldenChecks(w http.ResponseWriter, _ *http.Request) {
	report, err := goldenReport()
	if err != nil {
		log.Printf("golden checks: %v", err)
		http.Error(w, "The golden files could not be read.", http.StatusInternalServerError)
		return
	}
	passed, total := report.Counts()
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	h.Set("X-Robots-Tag", "noindex")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
	if err := goldenPage.Execute(w, goldenView{
		Info:     buildinfo.Current(),
		Passed:   passed,
		Total:    total,
		AllGreen: passed == total,
		Today:    golden.TodayLine(time.Now()),
		Sections: report.Sections,
	}); err != nil {
		log.Printf("golden page: %v", err)
	}
}
