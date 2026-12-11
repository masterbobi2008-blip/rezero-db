// Command serve runs the API as an ordinary program on this computer, the
// same handler Vercel runs (app.Handler), for the contract tests in CI
// (Schemathesis, phase 10) and for trying the API on the laptop.
//
//	go run ./server/cmd/serve              # http://127.0.0.1:8080
//	go run ./server/cmd/serve -addr 127.0.0.1:9000
//
// The database comes from DATABASE_URL, as on Vercel (on the laptop: load
// .env first, see docs/runbook.md); without it every route that reads data
// answers 500. It listens on this computer only, never on the network.
package main

import (
	"errors"
	"flag"
	"log"
	"net/http"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/app"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "the address to listen on (this computer only)")
	flag.Parse()
	srv := &http.Server{
		Addr:              *addr,
		Handler:           http.HandlerFunc(app.Handler),
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("Serving the API on http://%s%s (Ctrl+C stops it)", *addr, app.BaseURL)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
