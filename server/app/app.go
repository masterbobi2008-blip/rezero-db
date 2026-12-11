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

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// BaseURL is where the contract's routes live (D8: /api/v1/...).
const BaseURL = "/api/v1"

// maxBody caps a request's body. No route takes more than a small form yet;
// files never pass through the API (D5, S3).
const maxBody = 64 << 10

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
			Middlewares:      []api.MiddlewareFunc{objectBody, rememberRoute, closedOnProduction},
			ErrorHandlerFunc: badParameter,
		})
	m.HandleFunc("GET /golden", goldenChecks)
	m.HandleFunc("GET /dev/views", whereOpen(devViews))
	m.HandleFunc("POST /dev/views", whereOpen(devViews))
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
		r.Body = http.MaxBytesReader(w, r.Body, maxBody)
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

// openForGood are the routes open on production before sign-in (phase 12
// locks every route but health and the golden page). Every other route,
// phase 9's views, previews and saves and any route added later, answers
// "not found" on production until sign-in guards it (phase 9, pick 3a):
// closed unless listed.
var openForGood = map[string]bool{
	"GET " + BaseURL + "/health":          true,
	"POST " + BaseURL + "/dev/form-check": true,
}

// onProduction says whether this is the production deployment: Vercel sets
// VERCEL_ENV to "production" there, "preview" on previews; the laptop has
// none. Tests set it.
var onProduction = func() bool { return os.Getenv("VERCEL_ENV") == "production" }

// closedOnProduction runs inside each contract route (after rememberRoute,
// so the matched pattern is known).
func closedOnProduction(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if onProduction() && !openForGood[r.Pattern] {
			writeNotFound(w)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// whereOpen closes a page on production the same way.
func whereOpen(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if onProduction() {
			writeNotFound(w)
			return
		}
		h(w, r)
	}
}
