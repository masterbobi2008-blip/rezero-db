package app

import (
	"context"
	"errors"
	"html"
	"net/http"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The golden page's "App data" section (phase 22): Bobi's own data against
// gen 1's numbers, for a signed-in visitor only. These tests need no database:
// they stand in for the World.

func withWorld(t *testing.T, load func(context.Context) (*views.World, error)) {
	t.Helper()
	saved := appDataWorld
	appDataWorld = load
	t.Cleanup(func() { appDataWorld = saved })
}

func goldenBody(t *testing.T, signedIn bool) string {
	t.Helper()
	rec := serveAs(t, signedIn, http.MethodGet, "/golden", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d", rec.Code)
	}
	return html.UnescapeString(rec.Body.String())
}

func TestTheAppDataSectionAsksASignedOutVisitorToSignIn(t *testing.T) {
	withWorld(t, func(context.Context) (*views.World, error) {
		t.Error("the database was read for a visitor who isn't signed in")
		return nil, errors.New("not wanted")
	})
	body := goldenBody(t, false)
	if !strings.Contains(body, "Sign in to see the app-data checks.") {
		t.Error("the page doesn't ask for a sign-in")
	}
	for _, not := range []string{"Side content entries", "Characters listed", "Queue item"} {
		if strings.Contains(body, not) {
			t.Errorf("a signed-out visitor sees %q", not)
		}
	}
	if !strings.Contains(body, "487 of 487 green") {
		t.Error("the file checks changed")
	}
}

func TestTheAppDataSectionSaysSoWhenTheDataCannotBeRead(t *testing.T) {
	withWorld(t, func(context.Context) (*views.World, error) {
		return nil, errors.New("made up: the secret is CANARY#1")
	})
	body := goldenBody(t, true)
	if !strings.Contains(body, "The app data could not be read just now.") {
		t.Error("the page doesn't say the data couldn't be read")
	}
	if strings.Contains(strings.ToUpper(body), "CANARY#") {
		t.Error("an error's text reached the page")
	}
	if !strings.Contains(body, "487 of 487 green") {
		t.Error("the file checks changed")
	}
}

func TestTheAppDataSectionShowsNumbersForASignedInVisitor(t *testing.T) {
	withWorld(t, func(context.Context) (*views.World, error) {
		return views.Build(views.MadeUp(), now()), nil
	})
	body := goldenBody(t, true)
	for _, want := range []string{
		"App data", "Side content entries", "Arc 1 entries", "Entries held at 10.00",
		"Queue items", "Reading position", "Characters listed", "Places listed",
		"To hold against gen 1’s pages on the same day", "Journey day", "Queue finishes",
		"not part of the count above",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("the section doesn't show %q", want)
		}
	}
	// The made-up journey isn't Bobi's: gen 1's 106 entries are red against it, and
	// the file checks' count is unchanged by the section.
	if !strings.Contains(body, "487 of 487 green") {
		t.Error("the app-data section changed the file checks' count")
	}
	if strings.Contains(strings.ToUpper(body), "CANARY#") {
		t.Error("a hidden made-up value reached the page")
	}
}
