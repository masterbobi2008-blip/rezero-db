// Package handler is Vercel's entry point for the Go API. Vercel turns every
// Go file in api/ into its own function, so this folder holds only this file;
// the API itself lives in server/. vercel.json sends every /api/v1/... request
// here.
package handler

import (
	"net/http"

	"github.com/masterbobi2008-blip/rezero-db/server/app"
)

// Handler is called by Vercel for every request.
func Handler(w http.ResponseWriter, r *http.Request) {
	app.Handler(w, r)
}
