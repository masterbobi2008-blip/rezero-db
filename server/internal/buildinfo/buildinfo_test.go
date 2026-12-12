package buildinfo

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

// webVersion is npm's form of the app's version: three numbers, so "0.13"
// is "0.13.0" and "0.14.2" stays as it is.
func webVersion() string {
	if strings.Count(Version, ".") == 1 {
		return Version + ".0"
	}
	return Version
}

// TestTheWebAppsVersionMatches: the version lives here and is copied into
// the contract (a test in internal/api checks it) and into the web app's
// package.json and lockfile (phase 13). A phase that bumps one must bump all.
func TestTheWebAppsVersionMatches(t *testing.T) {
	read := func(file string, into any) {
		t.Helper()
		b, err := os.ReadFile("../../../web/" + file)
		if err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(b, into); err != nil {
			t.Fatalf("web/%s: %v", file, err)
		}
	}
	var pkg struct{ Version string }
	read("package.json", &pkg)
	var lock struct {
		Version  string
		Packages map[string]struct{ Version string }
	}
	read("package-lock.json", &lock)

	for what, got := range map[string]string{
		"web/package.json":                      pkg.Version,
		"web/package-lock.json (top)":           lock.Version,
		"web/package-lock.json (packages \"\")": lock.Packages[""].Version,
	} {
		if got != webVersion() {
			t.Errorf("%s says %q, want %q (the app's version %s): bump it with the others", what, got, webVersion(), Version)
		}
	}
}
