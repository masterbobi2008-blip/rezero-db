package app

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// TestWhatsNewIsLockedAndWellFormed: signed out it is the plain 401 every
// locked route gives; the built-in file reads into the contract's types with
// real dates, known looks and the app's version on the newest phase (phase
// 13). The leak tests send the route too (everyCall).
func TestWhatsNewIsLockedAndWellFormed(t *testing.T) {
	readProblem(t, serveAs(t, false, http.MethodGet, "/api/v1/whats-new", ""), http.StatusUnauthorized)

	w, err := notes()
	if err != nil {
		t.Fatal(err)
	}
	if len(w.Phases) == 0 || w.Phases[0].Version != buildinfo.Version {
		t.Fatalf("the newest phase isn't the app's version %s: %+v", buildinfo.Version, w.Phases)
	}
	for _, p := range w.Phases {
		if p.Finished.Problem() != wire.OK || p.Finished.Value().IsZero() {
			t.Errorf("phase %s has no readable finished date", p.Number)
		}
		if len(p.Sections) == 0 || p.Sections[0].Title != "What it built" {
			t.Errorf("phase %s doesn't start with what it built", p.Number)
		}
		for _, s := range p.Sections {
			for _, it := range s.Items {
				if it.Level < 0 || it.Level > 5 || it.Number < 0 || len(it.Spans) == 0 {
					t.Errorf("phase %s, %q: a bad line %+v", p.Number, s.Title, it)
				}
				for _, sp := range it.Spans {
					switch string(sp.Style) {
					case "plain", "bold", "italic", "code":
					default:
						t.Errorf("phase %s: the look %q isn't in the contract", p.Number, sp.Style)
					}
				}
			}
		}
	}
	if _, err := json.Marshal(w); err != nil {
		t.Fatal(err)
	}
}
