// Package app is the Go API: it routes every /api/v1/... request, and the
// golden-check page at /golden. Vercel's single function (api/index.go) hands
// each request to Handler.
//
// The /api/v1 routes are generated from the contract (contract/openapi.yaml,
// D8 A1) into internal/api; this package implements them (server.go) and
// wraps every answer: security headers (SEC-3), a cap on body size, and
// problem-details errors with error IDs for anything that goes wrong
// (problems.go).
package app

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"os"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// BaseURL is where the contract's routes live (D8: /api/v1/...).
const BaseURL = "/api/v1"

// maxBody caps a request's body. No route takes more than a small form yet;
// files never pass through the API (D5, S3).
const maxBody = 64 << 10

// maxFormBody is the cap of the story form's routes (phase 36): a save carries
// the form twice (as opened and as it is), each with notes of up to 20,000
// characters. The chapter editor's too (phase 47): up to 200 parts, each with a
// title of up to 300 characters.
const maxFormBody = 512 << 10

func bodyCap(path string) int64 {
	if path == BaseURL+"/previews/story" || path == BaseURL+"/side-stories" ||
		(strings.HasPrefix(path, BaseURL+"/side-stories/") && strings.HasSuffix(path, "/form")) ||
		strings.HasSuffix(path, "/chapters") {
		return maxFormBody
	}
	return maxBody
}

var mux = newMux()

func newMux() *http.ServeMux {
	m := http.NewServeMux()
	// Middlewares: the last runs first. Closed on production, then the route
	// noted for the log, then the body's shape (phase 10).
	api.HandlerWithOptions(
		api.NewStrictHandlerWithOptions(server{}, nil, api.StrictHTTPServerOptions{
			RequestErrorHandlerFunc:  unreadable,
			ResponseErrorHandlerFunc: failedRequest,
		}),
		api.StdHTTPServerOptions{
			BaseURL:          BaseURL,
			BaseRouter:       m,
			Middlewares:      []api.MiddlewareFunc{objectBody, rememberRoute, afterSave, requireSession, crossOrigin},
			ErrorHandlerFunc: badParameter,
		})
	m.HandleFunc("GET /golden", goldenChecks)
	// The dev page: previews and the laptop only, and (phase 12) only with a
	// session, like every route but health and signing in.
	m.Handle("GET /dev/views", previewsOnly(guarded(http.HandlerFunc(devViews))))
	m.Handle("POST /dev/views", previewsOnly(guarded(http.HandlerFunc(devViews))))
	// Everything else: not found, or "wrong method" when the address exists
	// with another one. "/" matches every method, so Go's own 405 never runs.
	m.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { notFound(m, w, r) })
	return m
}

// Handler serves one request.
func Handler(w http.ResponseWriter, r *http.Request) {
	securityHeaders(w.Header())
	info := &requestInfo{method: r.Method}
	r = r.WithContext(context.WithValue(r.Context(), requestInfoKey{}, info))
	if r.Body != nil {
		r.Body = http.MaxBytesReader(w, r.Body, bodyCap(r.URL.Path))
	}
	defer func() {
		if v := recover(); v != nil {
			if v == http.ErrAbortHandler { // net/http's own "stop quietly" signal: let it through
				panic(v)
			}
			writeProblem(w, serverError(r.Context(), "panic"))
		}
	}()
	mux.ServeHTTP(w, r)
}

// requestInfo is what the log needs to know about a request: its method
// and the pattern of the route it matched (never the address as typed,
// which could carry text).
type requestInfo struct {
	method, route string
}

type requestInfoKey struct{}

func infoFrom(ctx context.Context) requestInfo {
	if info, ok := ctx.Value(requestInfoKey{}).(*requestInfo); ok {
		return *info
	}
	return requestInfo{}
}

// rememberRoute runs inside each contract route, where Go's router has set
// the matched pattern ("POST /api/v1/dev/form-check").
func rememberRoute(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if info, ok := r.Context().Value(requestInfoKey{}).(*requestInfo); ok {
			info.route = r.Pattern
		}
		next.ServeHTTP(w, r)
	})
}

// errNotAnObject is a body that is JSON but not an object.
var errNotAnObject = errors.New("body.not_object")

// objectBody refuses a body that is JSON but not an object (null, a list, a
// number, a text) before the route reads it. Every body in the contract is
// an object, and Go's reader takes `null` as an empty form without a word:
// a preview answered it with 200 (phase 10, found by Schemathesis).
func objectBody(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body == nil || (r.Method != http.MethodPost && r.Method != http.MethodPatch && r.Method != http.MethodPut) {
			next.ServeHTTP(w, r)
			return
		}
		body, err := io.ReadAll(r.Body) // capped by Handler's MaxBytesReader
		if err != nil {
			unreadable(w, r, err)
			return
		}
		if t := bytes.TrimLeft(body, " \t\r\n"); len(t) > 0 && t[0] != '{' {
			unreadable(w, r, errNotAnObject)
			return
		}
		r.Body = io.NopCloser(bytes.NewReader(body))
		next.ServeHTTP(w, r)
	})
}

// onProduction says whether this is the production deployment: Vercel sets
// VERCEL_ENV to "production" there, "preview" on previews; the laptop has
// none. Tests set it.
var onProduction = func() bool { return os.Getenv("VERCEL_ENV") == "production" }

// previewsOnly closes a page on production with the plain 404 (the dev page
// shows the made-up journey, which production never has).
func previewsOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if onProduction() {
			writeNotFound(w)
			return
		}
		next.ServeHTTP(w, r)
	})
}
