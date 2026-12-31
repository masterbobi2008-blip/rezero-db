package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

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

// TestAPictureHiddenAgainOnTheDatabase: the page's address says the picture may be
// seen (a pass, phase 78, Part 3). Once the rule hides it again no answer holds an
// address, the media service gets a no when it asks, and the pass handed out before
// is one that ends within twenty minutes.
func TestAPictureHiddenAgainOnTheDatabase(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		if _, err := tx.Exec(ctx, `RESET ROLE`); err != nil {
			t.Fatal(err)
		}
		// Volume 9 isn't reached: only "Show all covers" shows its cover.
		file := column(ctx, t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
			VALUES ('test/later', 'cover', 'made-up', 'image/png', 1, repeat('c', 64)) RETURNING id::text`)[0]
		if _, err := tx.Exec(ctx, `UPDATE core.publication b SET cover_file_id = $1::uuid FROM core.main_volume v JOIN core.work w ON w.id = v.work_id
			WHERE b.id = w.publication_id AND v.number = 9`, file); err != nil {
			t.Fatal(err)
		}
		sum := sha256.Sum256([]byte(testMediaKey))
		if err := store.New(tx).PutServiceKey(ctx, store.PutServiceKeyParams{Part: "media", KeySha256: hex.EncodeToString(sum[:])}); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `SET LOCAL ROLE `+database.APILogin); err != nil {
			t.Fatal(err)
		}
		showAll := func(on string) {
			t.Helper()
			if _, err := tx.Exec(ctx, `UPDATE core.settings SET show_all_covers = `+on); err != nil {
				t.Fatal(err)
			}
		}
		address := regexp.MustCompile(`/media/files/` + file + `/thumb\?until=(\d+)&pass=[0-9a-f]{64}`)
		pages := func() string {
			all := ""
			for _, path := range []string{"/views/home", "/views/volumes", "/views/volumes/9", "/views/queue", "/views/rankings", "/views/side-content", "/views/log"} {
				all += send(call{method: http.MethodGet, path: BaseURL + path}).body
			}
			return strings.ReplaceAll(all, `\u0026`, "&")
		}
		showAll("false")
		if strings.Contains(pages(), file) || askAccess(file, testMediaKey) != 404 {
			t.Error("a cover not reached is on a page, or served")
		}
		showAll("true")
		found := address.FindStringSubmatch(pages())
		if found == nil || askAccess(file, testMediaKey) != 204 {
			t.Fatal("with every cover shown its address has no pass, or it isn't served")
		}
		until, err := strconv.ParseInt(found[1], 10, 64)
		if left := time.Unix(until, 0).Sub(leakNow); err != nil || left <= 0 || left > 20*time.Minute {
			t.Errorf("the pass is good for %v", left)
		}
		showAll("false")
		if strings.Contains(pages(), file) || askAccess(file, testMediaKey) != 404 {
			t.Error("hidden again, the cover is still on a page, or served")
		}
	})
}

// TestAVolumesCoverOnTheDatabase: set, changed, removed and undone, each on the
// page at once, in the change log, and served only while it is the cover (phase 76).
func TestAVolumesCoverOnTheDatabase(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		if _, err := tx.Exec(ctx, `RESET ROLE`); err != nil {
			t.Fatal(err)
		}
		newFile := func(purpose, key string) string {
			return column(ctx, t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
				VALUES ($1, $2, 'made-up', 'image/png', 1, repeat('b', 64)) RETURNING id::text`, key, purpose)[0]
		}
		one, two, paper := newFile("cover", "test/one"), newFile("cover", "test/two"), newFile("attachment", "test/paper-2")
		sum := sha256.Sum256([]byte(testMediaKey))
		if err := store.New(tx).PutServiceKey(ctx, store.PutServiceKeyParams{Part: "media", KeySha256: hex.EncodeToString(sum[:])}); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `SET LOCAL ROLE `+database.APILogin); err != nil {
			t.Fatal(err)
		}
		changes := func() int { return len(column(ctx, t, tx, `SELECT id::text FROM core.change_log`)) }
		put := func(n string, op int, file *string, want int) api.VolumeSaved {
			t.Helper()
			v, _ := ask[api.VolumeSaved](t, http.MethodPut, "/volumes/"+n+"/cover", api.VolumeCoverChange{OpId: opID(op), File: file}, want)
			return v
		}
		// on says which of the two files is on Volume 6's page, and served.
		on := func(v api.VolumeView, file string) {
			t.Helper()
			shown := ""
			if v.Cover.Image != nil {
				shown = *v.Cover.Image
			}
			for _, f := range []string{one, two} {
				want := 404
				if f == file {
					want = 204
				}
				if strings.Contains(shown, f) != (f == file) || askAccess(f, testMediaKey) != want {
					t.Errorf("the page shows %q; want file %q", shown, file)
				}
			}
		}

		start := put("6", 1, nil, 200) // whatever the made-up journey has, off
		on(start.Volume, "")
		if again := put("6", 2, nil, 200); again.CoverBefore != nil {
			t.Error("removing nothing offers an Undo")
		}
		count := changes()
		set := put("6", 3, &one, 200)
		on(set.Volume, one)
		if set.Message != "Cover set" || set.CoverBefore == nil || set.CoverBefore.File != nil || changes() != count+1 {
			t.Errorf("set: %+v, %d changes", set, changes()-count)
		}
		if again := put("6", 3, &one, 200); again.CoverBefore == nil || changes() != count+1 {
			t.Error("a repeated save wrote again, or lost its Undo")
		}
		changed := put("6", 4, &two, 200)
		on(changed.Volume, two)
		if changed.Message != "Cover changed" || changed.CoverBefore == nil || changed.CoverBefore.File == nil || *changed.CoverBefore.File != one {
			t.Errorf("changed: %+v", changed)
		}
		on(put("6", 5, changed.CoverBefore.File, 200).Volume, one) // Undo
		removed := put("6", 6, nil, 200)
		on(removed.Volume, "")
		if removed.Message != "Cover removed" {
			t.Errorf("removed: %q", removed.Message)
		}
		put("6", 7, &paper, 404)
		put("12", 8, &one, 422) // not reached: refused, and nothing said about it
	})
}
