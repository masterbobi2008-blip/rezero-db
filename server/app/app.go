// Package app is the Go API: it routes every /api/v1/... request, and the
// golden-check page at /golden. Vercel's single function (api/index.go) hands
// each request to Handler.
package app

import (
	"encoding/json"
	"net/http"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
)

var mux = newMux()

func newMux() *http.ServeMux {
	m := http.NewServeMux()
	m.HandleFunc("GET /api/v1/health", health)
	m.HandleFunc("GET /golden", goldenChecks)
	m.HandleFunc("/", notFound)
	return m
}

// Handler serves one request.
func Handler(w http.ResponseWriter, r *http.Request) {
	mux.ServeHTTP(w, r)
}

type healthAnswer struct {
	Status string `json:"status"`
	buildinfo.Info
}

// health answers "ok" with the version, commit and region. Phase 8 adds the
// database check.
func health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, healthAnswer{"ok", buildinfo.Current()})
}

func notFound(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusNotFound, map[string]string{"status": "not found"})
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}
