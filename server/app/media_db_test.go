package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// Covers and files on a real database (phase 38; CI's Database job). The
// files are rows only: no picture exists.

const testMediaKey = "a-made-up-media-key-for-this-test-0123456789"

// askAccess is the media service's question, with its key.
func askAccess(file, key string) int {
	r := httptest.NewRequest(http.MethodGet, BaseURL+"/media-access/"+file, nil)
	r.AddCookie(&http.Cookie{Name: auth.CookieName, Value: sessionToken})
	r.Header.Set("X-Media-Key", key)
	rec := httptest.NewRecorder()
	Handler(rec, r)
	return rec.Code
}

// change sends one link or unlink and checks the status.
func change(t *testing.T, method, path, body string, want int) {
	t.Helper()
	if a := send(call{method: method, path: BaseURL + path, body: body}); a.status != want {
		t.Fatalf("%s %s answered %d, want %d", method, path, a.status, want)
	}
}

func TestCoversAndFilesOnTheDatabase(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()

		// As the owner: the two files the media service would write, and its key.
		if _, err := tx.Exec(ctx, `RESET ROLE`); err != nil {
			t.Fatal(err)
		}
		newFile := func(purpose, key string) string {
			return column(ctx, t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
				VALUES ($1, $2, 'made-up', 'image/png', 1, repeat('a', 64)) RETURNING id::text`, key, purpose)[0]
		}
		cover, paper := newFile("cover", "test/cover"), newFile("attachment", "test/paper")
		sum := sha256.Sum256([]byte(testMediaKey))
		if err := store.New(tx).PutServiceKey(ctx, store.PutServiceKeyParams{Part: "media", KeySha256: hex.EncodeToString(sum[:])}); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `SET LOCAL ROLE `+database.APILogin); err != nil {
			t.Fatal(err)
		}

		story := x.stories[0]
		body := func(file string) string { return `{"file":"` + file + `"}` }

		// A file nothing uses yet may not be shown; a file of the wrong kind is refused.
		if got := askAccess(cover, testMediaKey); got != 404 {
			t.Fatalf("an unused file answered %d", got)
		}
		change(t, http.MethodPut, "/side-stories/"+story+"/cover", body(paper), 404)
		change(t, http.MethodPost, "/side-stories/"+story+"/files", body(cover), 404)

		change(t, http.MethodPost, "/side-stories/"+story+"/files", body(paper), 204)
		change(t, http.MethodPost, "/side-stories/"+story+"/files", body(paper), 204)
		page, _ := ask[api.StoryView](t, http.MethodGet, "/views/stories/"+story, nil, 200)
		if len(page.Page.Files) != 1 || page.Page.Files[0].Href == nil || !strings.HasSuffix(*page.Page.Files[0].Href, paper) {
			t.Fatal("the attached file is not on the page once")
		}
		if got := askAccess(paper, testMediaKey); got != 204 {
			t.Fatalf("an attached file answered %d", got)
		}
		if got := askAccess(paper, "another-key"); got != 404 {
			t.Fatalf("a wrong key answered %d", got)
		}
		change(t, http.MethodDelete, "/side-stories/"+story+"/files/"+paper, "", 204)
		if got := askAccess(paper, testMediaKey); got != 404 {
			t.Fatalf("a removed file answered %d", got)
		}

		// A cover is shown, or not, by the cover rule; either way the save works.
		change(t, http.MethodPut, "/side-stories/"+story+"/cover", body(cover), 204)
		d, err := views.LoadFrom(ctx, store.New(tx))
		if err != nil {
			t.Fatal(err)
		}
		want := 404
		if views.Build(d, leakNow).FileVisible(cover) {
			want = 204
		}
		if got := askAccess(cover, testMediaKey); got != want {
			t.Errorf("the cover answered %d, want %d", got, want)
		}
		change(t, http.MethodDelete, "/side-stories/"+story+"/cover", "", 204)
		if got := askAccess(cover, testMediaKey); got != 404 {
			t.Fatalf("a removed cover answered %d", got)
		}
		change(t, http.MethodDelete, "/side-stories/"+story+"/cover", "", 204)
	})
}
