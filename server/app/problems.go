package app

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"reflect"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// Every error answer is a problem (RFC 9457) with gen 1's error ID, the same
// ID as in the log (D8). Not-found and wrong-method answers carry no ID and
// write no log line (phase 8, pick 3a): anyone can probe addresses, and a
// hidden item's "not found" must be byte-identical to a missing one's
// (phase 10).

// The problem types: URNs, because they name a kind of problem and aren't
// pages anyone can open.
const (
	typeNotFound      = "urn:rezero-db:problem:not-found"
	typeWrongMethod   = "urn:rezero-db:problem:method-not-allowed"
	typeInvalidFields = "urn:rezero-db:problem:invalid-fields"
	typeUnreadable    = "urn:rezero-db:problem:unreadable"
	typeTooLarge      = "urn:rezero-db:problem:too-large"
	typeServerError   = "urn:rezero-db:problem:server-error"
)

// writeProblem sends a problem as application/problem+json.
func writeProblem(w http.ResponseWriter, p api.Problem) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(p.Status)
	_ = json.NewEncoder(w).Encode(p)
}

// logged records the problem's log line and puts its error ID in the
// answer.
func logged(ctx context.Context, p api.Problem, level oplog.Level, event, cause string, fields []string) api.Problem {
	info := infoFrom(ctx)
	id := oplog.Record(ctx, oplog.Line{
		Level: level, Event: event, Method: info.method, Route: info.route,
		Status: p.Status, Cause: cause, Fields: fields,
	})
	p.ErrorId = &id
	return p
}

// serverError is a 500: something on our side broke. Gen 1's wording.
func serverError(ctx context.Context, cause string) api.Problem {
	return logged(ctx, api.Problem{
		Type: typeServerError, Title: "Something went wrong. Your data is safe.", Status: http.StatusInternalServerError,
	}, oplog.Error, "request.failed", cause, nil)
}

// failedRequest handles an error a route returned (the strict server's
// ResponseErrorHandlerFunc).
// A route's ErrNotFound (views or saves) is the plain "not found": no ID, no log
// line, the same bytes as an address that doesn't exist (D8).
func failedRequest(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, views.ErrNotFound) || errors.Is(err, saves.ErrNotFound) {
		writeNotFound(w)
		return
	}
	writeProblem(w, serverError(r.Context(), oplog.Cause(err)))
}

// fieldProblems is a 422 naming every field to fix.
func fieldProblems(ctx context.Context, errs []api.FieldError) api.Problem {
	names := make([]string, len(errs))
	for i, e := range errs {
		names[i] = e.Field
	}
	return logged(ctx, api.Problem{
		Type: typeInvalidFields, Title: "Some fields need fixing.", Status: http.StatusUnprocessableEntity,
		Errors: &errs,
	}, oplog.Warning, "request.invalid", "", names)
}

// unreadable handles a body that couldn't be read into the route's form
// (the strict server's RequestErrorHandlerFunc): too large, not JSON, or a
// field of the wrong kind that Go's reader stopped at.
func unreadable(w http.ResponseWriter, r *http.Request, err error) {
	ctx := r.Context()
	var (
		tooLarge  *http.MaxBytesError
		wrongType *json.UnmarshalTypeError
	)
	switch {
	case errors.As(err, &tooLarge):
		writeProblem(w, logged(ctx, api.Problem{
			Type: typeTooLarge, Title: "The request is too large.", Status: http.StatusRequestEntityTooLarge,
		}, oplog.Warning, "request.too_large", "", nil))
	case errors.Is(err, errNotAnObject):
		writeProblem(w, logged(ctx, api.Problem{
			Type: typeUnreadable, Title: "The request's body must be a JSON object.", Status: http.StatusBadRequest,
		}, oplog.Warning, "request.unreadable", errNotAnObject.Error(), nil))
	case errors.As(err, &wrongType) && wrongType.Field != "":
		writeProblem(w, fieldProblems(ctx, []api.FieldError{{
			Field: wrongType.Field, Code: "wrong_type", Message: wrongKindMessage(wrongType.Type),
		}}))
	default:
		cause := "body.not_json"
		if errors.Is(err, io.EOF) {
			cause = "body.empty"
		}
		writeProblem(w, logged(ctx, api.Problem{
			Type: typeUnreadable, Title: "The request's body isn't readable JSON.", Status: http.StatusBadRequest,
		}, oplog.Warning, "request.unreadable", cause, nil))
	}
}

// badParameter handles an address parameter that doesn't fit the contract
// (the router's ErrorHandlerFunc). The generated wrapper binds the
// parameters before the middlewares run, so the answer passes through the
// same ones here (cross-site, session, route noted for the log): a visitor
// with no session gets the plain 401 whatever was wrong with the address
// (phase 28, the first required query parameters).
func badParameter(w http.ResponseWriter, r *http.Request, _ error) {
	crossOrigin(requireSession(rememberRoute(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeProblem(w, logged(r.Context(), api.Problem{
			Type: typeUnreadable, Title: "A value in the address doesn't fit.", Status: http.StatusBadRequest,
		}, oplog.Warning, "request.unreadable", "parameter", nil))
	})))).ServeHTTP(w, r)
}

// wrongKindMessage says what a field should have been.
func wrongKindMessage(t reflect.Type) string {
	if t == nil {
		return "Send the right kind of value."
	}
	switch t.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64,
		reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return "Send a whole number, without quotes."
	case reflect.String:
		return "Send text, in quotes."
	case reflect.Bool:
		return "Send true or false."
	case reflect.Slice, reflect.Array:
		return "Send a list."
	default:
		return "Send the right kind of value."
	}
}

// notFound answers an address no route matches: 404, or 405 with Allow
// when the address exists for other methods. Neither gets an ID or a log
// line (pick 3a), so every not-found answer is the same.
func notFound(m *http.ServeMux, w http.ResponseWriter, r *http.Request) {
	var allowed []string
	for _, method := range []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete} {
		if method == r.Method {
			continue
		}
		probe := &http.Request{Method: method, URL: r.URL, Host: r.Host}
		if _, pattern := m.Handler(probe); pattern != "" && pattern != "/" {
			allowed = append(allowed, method)
		}
	}
	if len(allowed) > 0 {
		w.Header().Set("Allow", strings.Join(allowed, ", "))
		writeProblem(w, api.Problem{
			Type: typeWrongMethod, Title: "This address doesn't take that method.", Status: http.StatusMethodNotAllowed,
		})
		return
	}
	writeNotFound(w)
}

// writeNotFound is every "not found" answer: an address no route matches,
// a hidden, missing, deleted or malformed item, and a route closed on this
// deployment all look the same.
func writeNotFound(w http.ResponseWriter) {
	writeProblem(w, api.Problem{Type: typeNotFound, Title: "There's nothing here.", Status: http.StatusNotFound})
}
