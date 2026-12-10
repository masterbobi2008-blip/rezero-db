package app

import (
	"encoding/json"
	"html"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHealthAnswersOK(t *testing.T) {
	rec := httptest.NewRecorder()
	Handler(rec, httptest.NewRequest(http.MethodGet, "/api/v1/health", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d", rec.Code)
	}
	var got map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got["status"] != "ok" || got["version"] == "" || got["region"] == "" {
		t.Fatalf("unexpected answer %v", got)
	}
}

func TestGoldenPageIsAllGreen(t *testing.T) {
	// No database here: the page must say so, not fail (phase 6). Database
	// checks live in internal/database.
	t.Setenv("DATABASE_URL", "")
	rec := httptest.NewRecorder()
	Handler(rec, httptest.NewRequest(http.MethodGet, "/golden", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "text/html") {
		t.Fatalf("content type %q", ct)
	}
	body := html.UnescapeString(rec.Body.String()) // as the browser shows it
	if !strings.Contains(body, "487 of 487 green") {
		t.Fatal("the page doesn't say 487 of 487 green")
	}
	if strings.Contains(body, `class="bad"`) {
		t.Fatal("the page shows a red row")
	}
	// The reveal checks plant made-up hidden names marked CANARY#; none may
	// reach the page (phase 5).
	if strings.Contains(strings.ToUpper(body), "CANARY#") {
		t.Fatal("a canary marker reached the page")
	}
	for _, want := range []string{
		// scoring (phase 2)
		"5.075 → 5.08", "+0.28", "−0.28", "−1.5 → 0.0",
		// the journey (phase 3)
		"Today in Sofia: ", " · journey day ", "65 pages on 10 Aug 2026", "272 of 272 text pages",
		"64, 67, 74, 79–80, 82, 86, 91, 95–96, 109, 116, 119–121, 125, 130–131, 135–136, 142–150",
		// reveal (phase 5)
		"Vol. 8 · Vol. 46", "names: Arcs 1–3 · plain labels: Arcs 4–10", "0 of 11",
		// the database (phase 6)
		"No database connected on this deploy.",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("the page doesn't show %q", want)
		}
	}
}

func TestUnknownRouteIsNotFound(t *testing.T) {
	rec := httptest.NewRecorder()
	Handler(rec, httptest.NewRequest(http.MethodGet, "/api/v1/nothing-here", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status %d", rec.Code)
	}
}
