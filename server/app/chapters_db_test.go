package app

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

// The chapter editor's saves on a real database (phase 47; CI's Database job):
// filled in, repeated, reordered, refused and changed elsewhere, and what the
// other pages say afterwards. The whole test is rolled back.

func typedParts(parts []api.ChapterEditorPart) []api.ChapterTyped {
	out := make([]api.ChapterTyped, len(parts))
	for i, p := range parts {
		out[i] = api.ChapterTyped(p)
	}
	return out
}

func TestTheChapterSaves(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		read := func(path string) api.ChapterEditor {
			t.Helper()
			v, a := ask[api.ChapterEditor](t, http.MethodGet, path, nil, 200)
			if strings.Contains(a.body, fakedata.Canary) {
				t.Fatal("the editor shows a hidden value")
			}
			return v
		}
		rows := func(volume string) []string {
			return column(ctx, t, tx, `SELECT concat_ws('|', p.position, p.kind, p.number, p.title, p.start_page)
				FROM core.chapter_part p JOIN core.chapter_map m ON m.id = p.chapter_map_id
				JOIN core.main_volume v ON v.work_id = m.work_id
				WHERE v.number = `+volume+` AND p.deleted_at IS NULL ORDER BY p.position`)
		}
		changes := func() string { return column(ctx, t, tx, `SELECT count(*)::text FROM core.change_log`)[0] }

		// Volume 5's start pages, sent twice.
		five := read("/views/volumes/5/chapters")
		save := api.VolumeChaptersSave{OpId: opID(1), Version: five.Version, Parts: typedParts(five.Parts)}
		for i, start := range []string{five.FirstTextPage, "40", "90", "", "200"} {
			save.Parts[i].Start = start
		}
		if s, _ := ask[api.ChaptersSaved](t, http.MethodPut, "/volumes/5/chapters", save, 200); s.Message != "Pages saved" {
			t.Errorf("the save says %q", s.Message)
		}
		logged := changes()
		ask[api.ChaptersSaved](t, http.MethodPut, "/volumes/5/chapters", save, 200)
		if changes() != logged {
			t.Error("a repeated save wrote again")
		}
		want := []string{"0|prologue|Lamps at the Gate|" + five.FirstTextPage, "1|chapter|1|The Long Table|40", "2|chapter|2|A Coat of Snow|90",
			"3|chapter|3|The Bell Ringer", "4|chapter|4|Before the Thaw|200"}
		if got := rows("5"); !slices.Equal(got, want) {
			t.Errorf("stored %q", got)
		}
		// The volume's own page has them at once.
		if v, _ := ask[api.VolumeView](t, http.MethodGet, "/views/volumes/5", nil, 200); !v.Chapters.EditPages || v.Chapters.State != api.VolumeChaptersStatePagesToFill || v.Chapters.Parts[1].Pages == nil {
			t.Errorf("the volume's chapters %+v", v.Chapters)
		}

		// From the page as it was first: refused, with what differs.
		late := api.VolumeChaptersSave{OpId: opID(2), Version: five.Version, Parts: typedParts(five.Parts)}
		late.Parts[1].Start = "41"
		refused, _ := ask[api.ChaptersRefused](t, http.MethodPut, "/volumes/5/chapters", late, 409)
		if refused.Rows == nil || len(*refused.Rows) != 4 || (*refused.Rows)[1] != (api.ChapterDifference{Part: "Chapter 1", Yours: "Page 41", Other: "Page 40"}) || refused.Version == nil {
			t.Errorf("the refusal %+v", refused)
		}
		// A problem: refused with its sentence, nothing written.
		now := read("/views/volumes/5/chapters")
		bad := api.VolumeChaptersSave{OpId: opID(3), Version: now.Version, Parts: typedParts(now.Parts)}
		bad.Parts[2].Start = "30"
		if p, _ := ask[api.Problem](t, http.MethodPut, "/volumes/5/chapters", bad, 422); p.Errors == nil || (*p.Errors)[0].Message != "Chapter 2 starts on page 30, but Chapter 1 starts on page 40. Change one of them." {
			t.Errorf("the refusal %+v", p)
		}
		// Moved, removed and added in one save: no two parts ever share a place.
		next := api.VolumeChaptersSave{OpId: opID(4), Version: now.Version, Parts: typedParts(now.Parts)}
		p := next.Parts
		p[2].Start, p[1].Start = p[1].Start, p[2].Start
		number := "5"
		next.Parts = []api.ChapterTyped{p[0], p[2], p[1], p[4], {Kind: api.ChapterKindChapter, Number: &number, Start: "250"}}
		ask[api.ChaptersSaved](t, http.MethodPut, "/volumes/5/chapters", next, 200)
		want = []string{want[0], "1|chapter|2|A Coat of Snow|40", "2|chapter|1|The Long Table|90", "3|chapter|4|Before the Thaw|200", "4|chapter|5|250"}
		if got := rows("5"); !slices.Equal(got, want) {
			t.Errorf("after the move %q", got)
		}
		// Nothing changed: nothing written.
		now = read("/views/volumes/5/chapters")
		logged = changes()
		ask[api.ChaptersSaved](t, http.MethodPut, "/volumes/5/chapters", api.VolumeChaptersSave{OpId: opID(5), Version: now.Version, Parts: typedParts(now.Parts)}, 200)
		if changes() != logged || read("/views/volumes/5/chapters").Version != now.Version {
			t.Error("a save of the same parts wrote something")
		}

		// A story with a prepared book: its titles come along, unseen.
		story := column(ctx, t, tx, `SELECT id::text FROM core.work WHERE title = 'The Ferryman''s Wager'`)[0]
		path := "/views/stories/" + story + "/chapters"
		page := read(path)
		if len(page.Parts) != 4 || page.Story == nil || page.Story.Track {
			t.Fatalf("the story's editor %+v", page)
		}
		mine := api.StoryChaptersSave{OpId: opID(6), Version: page.Version, Parts: typedParts(page.Parts), Track: true}
		mine.Parts[0].Start = page.FirstTextPage
		ask[api.ChaptersSaved](t, http.MethodPut, "/side-stories/"+story+"/chapters", mine, 200)
		if n := column(ctx, t, tx, `SELECT count(*)::text FROM core.chapter_part p JOIN core.chapter_map m ON m.id = p.chapter_map_id
			WHERE m.work_id = $1::uuid AND p.title = ANY($2)`, story, fakedata.PreparedTitles())[0]; n != "4" {
			t.Errorf("%s titles came along, want 4", n)
		}
		// Off again: the parts and their pages stay.
		page = func() api.ChapterEditor {
			v, _ := ask[api.ChapterEditor](t, http.MethodGet, path, nil, 200) // a read story: its titles show now
			return v
		}()
		off := api.StoryChaptersSave{OpId: opID(7), Version: page.Version, Parts: typedParts(page.Parts), Track: false}
		ask[api.ChaptersSaved](t, http.MethodPut, "/side-stories/"+story+"/chapters", off, 200)
		if v, _ := ask[api.StoryView](t, http.MethodGet, "/views/stories/"+story, nil, 200); v.Page.Chapters != nil || v.Page.Reading.TracksChapters {
			t.Error("a story with tracking off shows its chapters")
		}
		if v, _ := ask[api.ChapterEditor](t, http.MethodGet, path, nil, 200); len(v.Parts) != 4 || v.Parts[0].Start != page.FirstTextPage || v.Story.Track {
			t.Errorf("the parts didn't stay: %+v", v.Parts)
		}
		// Every part out.
		empty := read("/views/volumes/5/chapters")
		ask[api.ChaptersSaved](t, http.MethodPut, "/volumes/5/chapters", api.VolumeChaptersSave{OpId: opID(8), Version: empty.Version, Parts: []api.ChapterTyped{}}, 200)
		if len(rows("5")) != 0 {
			t.Error("the parts weren't removed")
		}
	})
}
