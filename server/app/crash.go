package app

import (
	"context"
	"regexp"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
)

// The shapes the contract gives a crash report's text fields (CrashReport).
var (
	errorIDShape   = regexp.MustCompile(`^E-[2-9A-HJKMNP-Z]{6}$`)
	pageShape      = regexp.MustCompile(`^/[a-z0-9/$._-]*$`)
	webCommitShape = regexp.MustCompile(`^([0-9a-f]{7}|local)$`)
)

// maxPage is the contract's maxLength for a page's route pattern.
const maxPage = 100

// ReportCrash records a crash in the web app (D13 O2, phase 11) under the
// error ID its crash panel already shows (pick 4a: the browser makes the
// ID). The report holds codes only, and the log line keeps only them (D8):
// the kind of crash, the built-in error type, the page's route pattern
// (never the address) and whether the tab runs an older build than this
// server. If the ID is already in the log, oplog gives the line a new one
// and the answer says which, so the panel can show it.
func (server) ReportCrash(ctx context.Context, req api.ReportCrashRequestObject) (api.ReportCrashResponseObject, error) {
	b := req.Body
	var c checker
	c.shape("errorId", b.ErrorId, errorIDShape, 0, `Send an error ID such as "E-7K2QXM".`)
	if b.Kind == "" {
		c.add("kind", "missing", "Fill this in.")
	} else if !b.Kind.Valid() {
		c.add("kind", "unknown", "Use one of the kinds of crash the contract lists.")
	}
	if b.ErrorType == "" {
		c.add("errorType", "missing", "Fill this in.")
	} else if !b.ErrorType.Valid() {
		c.add("errorType", "unknown", "Use one of the error types the contract lists, or other.")
	}
	c.shape("page", b.Page, pageShape, maxPage, `Send the page's route pattern, such as "/stories/$id".`)
	c.shape("webCommit", b.WebCommit, webCommitShape, 0, "Send the web app's commit (7 characters) or local.")
	if len(c.errs) > 0 {
		return api.ReportCrash422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	cause := "web." + string(b.Kind) + " " + string(b.ErrorType) + " page=" + b.Page
	if server := buildinfo.Current().Commit; b.WebCommit != "local" && server != "local" && b.WebCommit != server {
		cause += " stale" // an open tab from an earlier deploy
	}
	info := infoFrom(ctx)
	id := oplog.Record(ctx, oplog.Line{
		Level: oplog.Error, Event: "web.crash", ErrorID: b.ErrorId,
		Method: info.method, Route: info.route, Cause: cause,
	})
	return api.ReportCrash200JSONResponse{ErrorId: id}, nil
}

// shape reports a required text field that is empty, too long, or not of
// the shape its pattern gives (code bad_format). maxLen 0 means the
// pattern alone limits the length.
func (c *checker) shape(field, value string, shape *regexp.Regexp, maxLen int, message string) {
	switch {
	case value == "":
		c.add(field, "missing", "Fill this in.")
	case maxLen > 0 && len([]rune(value)) > maxLen:
		c.add(field, "too_long", "This is too long.")
	case !shape.MatchString(value):
		c.add(field, "bad_format", message)
	}
}
