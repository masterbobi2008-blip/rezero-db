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

// The Volumes page's saves on a real database (phase 45; CI's Database job):
// each is done, repeated, refused and undone. The whole test is rolled back.

func TestTheVolumesSaves(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		rows := func() []string {
			return column(ctx, t, tx, `SELECT concat_ws(' ', work_id, sort_key) FROM core.queue_entry WHERE deleted_at IS NULL ORDER BY sort_key`)
		}
		changes := func() string { return column(ctx, t, tx, `SELECT count(*)::text FROM core.change_log`)[0] }
		page := func(n string) api.VolumeView {
			v, a := ask[api.VolumeView](t, http.MethodGet, "/views/volumes/"+n, nil, 200)
			if strings.Contains(a.body, fakedata.Canary) {
				t.Fatal("a volume's page shows a hidden value")
			}
			return v
		}
		names := func(v api.VolumeView) []string {
			var out []string
			for _, it := range v.Stories.Items {
				out = append(out, it.Title)
			}
			return out
		}

		six := page("6")
		if six.State != api.VolumeStateFinished || len(six.Stories.Items) == 0 {
			t.Fatalf("Volume 6 %+v", six)
		}
		story := six.Stories.Items[0]
		queue := rows()

		// A finished story to Volume 5: only its place changes.
		move := api.StoryMove{OpId: opID(1), Story: story.Id, From: ptr(6), To: ptr(5)}
		moved, _ := ask[api.VolumeSaved](t, http.MethodPost, "/volumes/6/stories", move, 200)
		if moved.Message != "Moved after Volume 5" || moved.Undo == nil || slices.Contains(names(moved.Volume), story.Title) || !slices.Contains(names(page("5")), story.Title) {
			t.Fatalf("the move: %+v", moved)
		}
		logged := changes()
		again, _ := ask[api.VolumeSaved](t, http.MethodPost, "/volumes/6/stories", move, 200)
		if again.Message != moved.Message || again.Undo == nil || changes() != logged {
			t.Error("a repeated move wrote again")
		}
		// From the page as it was before: refused, and it says where the story is.
		move.OpId, move.To = opID(2), nil
		if p, _ := ask[api.Problem](t, http.MethodPost, "/volumes/6/stories", move, 409); p.Title != story.Title+" was moved to Volume 5 on another device." {
			t.Errorf("a late move: %q", p.Title)
		}
		// To no volume, although the log says Volume 6; then both undone.
		move.OpId, move.From = opID(3), ptr(5)
		none, _ := ask[api.VolumeSaved](t, http.MethodPost, "/volumes/5/stories", move, 200)
		if none.Message != "Moved to no volume" || slices.Contains(names(page("6")), story.Title) || slices.Contains(names(page("5")), story.Title) {
			t.Error("it still stands after a volume")
		}
		ask[api.Problem](t, http.MethodPost, "/volumes/6/stories/undo", api.StoryPutBack{OpId: opID(4), Undo: *moved.Undo}, 409)
		ask[api.VolumeSaved](t, http.MethodPost, "/volumes/5/stories/undo", api.StoryPutBack{OpId: opID(5), Undo: *none.Undo}, 200)
		back, _ := ask[api.VolumeSaved](t, http.MethodPost, "/volumes/6/stories/undo", api.StoryPutBack{OpId: opID(6), Undo: *moved.Undo}, 200)
		if back.Message != "Put back" || !slices.Equal(names(back.Volume), names(six)) || !slices.Equal(rows(), queue) {
			t.Error("the undo didn't put everything back")
		}

		// An unread story moves within the queue, and back to exactly its place.
		seven := page("7")
		unread := seven.Stories.Items[0]
		if unread.Kind != api.VolumeAfterItemKindQueued || unread.CanMoveToNone {
			t.Fatalf("Volume 7's first story %+v", unread)
		}
		move = api.StoryMove{OpId: opID(7), Story: unread.Id, From: ptr(7), To: ptr(9)}
		later, _ := ask[api.VolumeSaved](t, http.MethodPost, "/volumes/7/stories", move, 200)
		// Volume 9 isn't reached, so its page says nothing of it: the queue does.
		if page("9").Stories != nil {
			t.Error("Volume 9 says what comes after it")
		}
		order := column(ctx, t, tx, `SELECT coalesce(mv.number::text, q.work_id::text) FROM core.queue_entry q
			LEFT JOIN core.main_volume mv ON mv.work_id = q.work_id WHERE q.deleted_at IS NULL ORDER BY q.sort_key`)
		last := ""
		for _, item := range order[:slices.Index(order, unread.Id)] {
			if len(item) < 4 { // a volume's number, not an ID
				last = item
			}
		}
		if last != "9" {
			t.Errorf("in the queue it stands after Volume %q", last)
		}
		ask[api.VolumeSaved](t, http.MethodPost, "/volumes/7/stories/undo", api.StoryPutBack{OpId: opID(8), Undo: *later.Undo}, 200)
		if !slices.Equal(rows(), queue) {
			t.Error("the queue isn't as it was")
		}
		move = api.StoryMove{OpId: opID(9), Story: unread.Id, From: ptr(7)}
		ask[api.Problem](t, http.MethodPost, "/volumes/7/stories", move, 422)

		// A volume into the queue and out again.
		in, _ := ask[api.VolumeSaved](t, http.MethodPut, "/volumes/12/queue", api.VolumeQueued{OpId: opID(10), Queued: true}, 200)
		if in.Volume.Queue == nil || len(rows()) != len(queue)+1 {
			t.Error("Volume 12 isn't in the queue")
		}
		ask[api.VolumeSaved](t, http.MethodPut, "/volumes/12/queue", api.VolumeQueued{OpId: opID(11), Queued: false}, 200)
		if !slices.Equal(rows(), queue) {
			t.Error("the queue isn't as it was after taking Volume 12 out")
		}

		// A volume's own values: work and book, one change-log row each.
		start := seven.Edit
		count := changes()
		saved, _ := ask[api.VolumeSaved](t, http.MethodPatch, "/volumes/7", api.VolumeChange{
			OpId:   opID(12),
			Start:  api.VolumeFields{Pages: &start.Pages, Edition: &start.Edition, Notes: &start.Notes},
			Values: api.VolumeFields{Pages: ptr("300"), Edition: ptr("A made-up edition"), Notes: ptr("A made-up note")},
		}, 200)
		if e := saved.Volume.Edit; e.Pages != "300" || e.Edition != "A made-up edition" || e.Notes != "A made-up note" || changes() == count {
			t.Errorf("Volume 7 after its save %+v", e)
		}
		ask[api.Problem](t, http.MethodPatch, "/volumes/7", api.VolumeChange{
			OpId: opID(13), Start: api.VolumeFields{Pages: &start.Pages}, Values: api.VolumeFields{Pages: ptr("310")},
		}, 409)
		p, _ := ask[api.Problem](t, http.MethodPatch, "/volumes/6", api.VolumeChange{
			OpId: opID(14), Start: api.VolumeFields{Pages: &six.Edit.Pages}, Values: api.VolumeFields{Pages: ptr("999")},
		}, 422)
		if p.Errors == nil || (*p.Errors)[0].Field != "pages" || page("6").Edit.Pages != six.Edit.Pages {
			t.Errorf("a page count that undoes Volume 6: %+v", p)
		}
	})
}
