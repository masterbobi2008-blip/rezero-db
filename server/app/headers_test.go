package app

import (
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"testing"
)

// TestStaticFilesGetTheSameHeaders: vercel.json gives the files Vercel
// serves (the web app, web/dist, phase 11) the same security headers Go gives
// its answers (SEC-3); only the Content-Security-Policy differs (a page may
// load its own files), and Go's answers are left to Go. Further rules may
// only set how long the app's own files are kept (phase 20 adds the worker,
// the manifest and the icons).
func TestStaticFilesGetTheSameHeaders(t *testing.T) {
	b, err := os.ReadFile("../../vercel.json")
	if err != nil {
		t.Fatal(err)
	}
	var cfg struct {
		Headers []struct {
			Source  string
			Headers []struct{ Key, Value string }
		}
	}
	if err := json.Unmarshal(b, &cfg); err != nil {
		t.Fatal(err)
	}
	if len(cfg.Headers) == 0 || cfg.Headers[0].Source != "/((?!api/|golden|dev/views).*)" {
		t.Fatalf("vercel.json's first header rule should cover everything but Go's routes: %+v", cfg.Headers)
	}
	// The installable app (phase 20): the service worker and the manifest are
	// never kept for long (a new version must win), and the icons are kept a day.
	// None of these rules may set anything but how long a file is kept, apart
	// from the manifest's own content type.
	extra := map[string]struct {
		keys  []string
		cache string // the exact Cache-Control, or "" for the immutable /assets/ rule
	}{
		"/assets/(.*)":          {[]string{"Cache-Control"}, "public, max-age=31536000, immutable"},
		"/sw.js":                {[]string{"Cache-Control"}, "no-cache"},
		"/manifest.webmanifest": {[]string{"Cache-Control", "Content-Type"}, "no-cache"},
		"/icons/(.*)":           {[]string{"Cache-Control"}, "public, max-age=86400"},
	}
	for _, rule := range cfg.Headers[1:] {
		want, ok := extra[rule.Source]
		if !ok || len(rule.Headers) != len(want.keys) {
			t.Errorf("an extra header rule may only set how long the app's own files are kept: %+v", rule)
			continue
		}
		for i, h := range rule.Headers {
			if h.Key != want.keys[i] {
				t.Errorf("%s: header %q is not allowed here", rule.Source, h.Key)
			}
			if h.Key == "Cache-Control" && h.Value != want.cache {
				t.Errorf("%s: Cache-Control is %q, want %q", rule.Source, h.Value, want.cache)
			}
			if h.Key == "Content-Type" && h.Value != "application/manifest+json" {
				t.Errorf("%s: Content-Type is %q", rule.Source, h.Value)
			}
		}
	}
	static := http.Header{}
	for _, h := range cfg.Headers[0].Headers {
		static.Set(h.Key, h.Value)
	}
	// The app may connect to itself and, to upload a file with its one-use
	// token, to the Blob store's upload address (phase 38): nothing wider.
	if csp := static.Get("Content-Security-Policy"); !strings.Contains(csp, "; connect-src 'self' https://vercel.com/api/blob/;") {
		t.Errorf("static CSP's connect-src is not the app and the upload address: %q", csp)
	}
	goHeaders := http.Header{}
	securityHeaders(goHeaders)
	for name := range goHeaders {
		switch name {
		case "Content-Security-Policy":
			if csp := static.Get(name); !strings.Contains(csp, "frame-ancestors 'none'") || strings.Contains(csp, "unsafe-inline") {
				t.Errorf("static CSP %q", csp)
			}
		case "Cache-Control": // static files may be cached; they hold no data
		default:
			if static.Get(name) != goHeaders.Get(name) {
				t.Errorf("%s: vercel.json has %q, Go sends %q", name, static.Get(name), goHeaders.Get(name))
			}
		}
	}
}

// TestGoRoutesComeBeforeTheWebApp: Vercel's rewrites send the API and Go's
// pages to the Go function first; everything else but the app's own files
// is the web app's page (phase 11), which picks the route in the browser.
func TestGoRoutesComeBeforeTheWebApp(t *testing.T) {
	b, err := os.ReadFile("../../vercel.json")
	if err != nil {
		t.Fatal(err)
	}
	var cfg struct {
		OutputDirectory string
		Rewrites        []struct{ Source, Destination string }
	}
	if err := json.Unmarshal(b, &cfg); err != nil {
		t.Fatal(err)
	}
	want := []struct{ Source, Destination string }{
		{"/api/v1/media/(.*)", "/api/media"},
		{"/api/v1/jobs/(.*)", "/api/jobs"},
		{"/api/v1/(.*)", "/api"},
		{"/golden", "/api"},
		{"/dev/views", "/api"},
		{"/((?!api/|assets/).*)", "/index.html"},
	}
	if len(cfg.Rewrites) != len(want) {
		t.Fatalf("rewrites %+v, want %+v", cfg.Rewrites, want)
	}
	for i := range want {
		if cfg.Rewrites[i] != want[i] {
			t.Errorf("rewrite %d is %+v, want %+v", i, cfg.Rewrites[i], want[i])
		}
	}
	if cfg.OutputDirectory != "web/dist" {
		t.Errorf("outputDirectory %q, want the web app's build", cfg.OutputDirectory)
	}
}
