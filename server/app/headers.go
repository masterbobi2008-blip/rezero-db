package app

import "net/http"

// securityHeaders go on every answer the Go function sends (SEC-3, D5's
// "security headers"). The static files (the web app's build, web/dist,
// served by Vercel, not Go) get theirs from vercel.json. Vercel itself adds Strict-Transport-Security
// (two years, subdomains, preload) to every answer on vercel.app, so it
// isn't repeated here; CI's health check confirms it is there.
func securityHeaders(h http.Header) {
	// The API sends data, never a page: nothing may load, run or frame it.
	// The golden page loosens this for its own inline styles.
	h.Set("Content-Security-Policy", "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Permissions-Policy", permissionsPolicy)
	h.Set("X-Frame-Options", "DENY")
	h.Set("Cross-Origin-Opener-Policy", "same-origin")
	h.Set("Cross-Origin-Resource-Policy", "same-origin")
	// Answers may carry data filtered to Bobi's reading position: never
	// stored by a browser or a shared cache (D8). "private" keeps a cache
	// that ignores no-store from sharing it; no ETag or Last-Modified is ever
	// sent, so nothing about an answer can be revalidated or compared (phase
	// 10).
	h.Set("Cache-Control", "private, no-store")
	h.Set("X-Robots-Tag", "noindex")
}

// permissionsPolicy switches off the device features the app never uses.
const permissionsPolicy = "accelerometer=(), browsing-topics=(), camera=(), geolocation=(), gyroscope=(), " +
	"magnetometer=(), microphone=(), payment=(), usb=()"
