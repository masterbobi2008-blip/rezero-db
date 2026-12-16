package app

import (
	"context"
	_ "embed"
	"html/template"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/golden"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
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
	AppData       appDataView
}

// appDataView is the page's "App data" section (phase 22): Bobi's own data
// against gen 1's numbers. It is made per request and only for a signed-in
// visitor, because it reads the database and the page is open to anyone. It
// isn't part of the count above (the file checks are the same everywhere; this
// one is red on any data but his real moved data, such as a preview's made-up
// rows).
type appDataView struct {
	SignedIn bool
	Problem  string // set when the data couldn't be read
	golden.AppDataResult
}

// signedIn says whether the request carries a valid session. It never fails
// the page: whatever goes wrong, the answer is "not signed in" and the section
// asks for a sign-in.
func signedIn(r *http.Request) bool {
	token := auth.TokenFrom(r)
	if token == "" {
		return false
	}
	_, err := authenticate(r.Context(), token)
	return err == nil
}

// appDataWorld loads the World the section is worked out from. Tests that run
// without a database stand in for it.
var appDataWorld = world

// appData works the section out through the views, so what it counts is what
// the API shows (D8): nothing hidden is in any number. The log gets a code,
// never the error's text.
func appData(r *http.Request) appDataView {
	if !signedIn(r) {
		return appDataView{}
	}
	w, err := appDataWorld(r.Context())
	if err != nil {
		log.Printf("golden page: app data: %s", oplog.Cause(err))
		return appDataView{SignedIn: true, Problem: "The app data could not be read just now."}
	}
	return appDataView{SignedIn: true, AppDataResult: golden.AppData(w)}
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
// production as well as on previews (phase 2, option A). The one exception is
// the "App data" section (phase 22, his pick 4A): his own data, counted
// through the views, shown only to a signed-in visitor.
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
		Today:    golden.TodayLine(now()),
		Sections: report.Sections,
		Database: checkDatabase(r.Context()),
		AppData:  appData(r),
	}); err != nil {
		log.Printf("golden page: %v", err)
	}
}
