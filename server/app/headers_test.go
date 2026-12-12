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
// load its own files), and Go's answers are left to Go. A second rule may
// only set how long the app's hashed files are cached.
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
	for _, rule := range cfg.Headers[1:] {
		if rule.Source != "/assets/(.*)" || len(rule.Headers) != 1 || rule.Headers[0].Key != "Cache-Control" {
			t.Errorf("an extra header rule may only cache /assets/: %+v", rule)
		}
	}
	static := http.Header{}
	for _, h := range cfg.Headers[0].Headers {
		static.Set(h.Key, h.Value)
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
