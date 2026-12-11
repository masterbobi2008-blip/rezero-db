package app

import (
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"testing"
)

// TestStaticFilesGetTheSameHeaders: vercel.json gives the files Vercel
// serves (public/) the same security headers Go gives its answers (SEC-3);
// only the Content-Security-Policy differs (a page may load its own files),
// and Go's answers are left to Go.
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
	if len(cfg.Headers) != 1 || cfg.Headers[0].Source != "/((?!api/|golden|dev/views).*)" {
		t.Fatalf("vercel.json should have one header rule for everything but Go's routes: %+v", cfg.Headers)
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
