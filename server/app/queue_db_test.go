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

// The Reading Queue's saves on a real database (phase 43; CI's Database job):
// each is done, repeated, refused and undone. The whole test is rolled back.

func TestTheQueuesSaves(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		rows := func() []string {
			return column(ctx, t, tx, `SELECT concat_ws(' ', id, work_id, sort_key, pages_override, heading) FROM core.queue_entry WHERE deleted_at IS NULL ORDER BY sort_key`)
		}
		count := func(sql string, args ...any) string { return column(ctx, t, tx, sql, args...)[0] }
		changes := func() string { return count(`SELECT count(*)::text FROM core.change_log`) }
		view := func() api.QueueView {
			v, a := ask[api.QueueView](t, http.MethodGet, "/views/queue", nil, 200)
			if strings.Contains(a.body, fakedata.Canary) {
				t.Fatal("the queue shows a hidden value")
			}
			return v
		}
		undo := func(n int, first string, want int) string {
			if want != 200 {
				p, _ := ask[api.Problem](t, http.MethodPost, "/queue/undo", api.QueueUndo{OpId: opID(n), First: first}, want)
				return p.Title
			}
			s, _ := ask[api.QueueSaved](t, http.MethodPost, "/queue/undo", api.QueueUndo{OpId: opID(n), First: first}, 200)
			if s.Message != "Put back" {
				t.Errorf("an undo says %q", s.Message)
			}
			return s.Message
		}
		v := view()
		start := rows()
		if v.Current == nil || len(v.Items) != 7 {
			t.Fatalf("the queue %+v", v)
		}
		last, current := v.Items[6], v.Current.Item

		// A move, sent twice, then one from the page as it was, then the undo.
		move := api.QueueMove{OpId: opID(1), After: current.Id, Version: &v.Version}
		moved, _ := ask[api.QueueSaved](t, http.MethodPut, "/queue/items/"+last.Id+"/place", move, 200)
		if moved.Message != "Moved after "+current.Name || !moved.CanUndo || moved.Queue.Items[0].Id != last.Id || moved.Queue.Items[0].Mark == nil {
			t.Fatalf("the move %+v", moved)
		}
		logged := changes()
		again, _ := ask[api.QueueSaved](t, http.MethodPut, "/queue/items/"+last.Id+"/place", move, 200)
		if again.Message != moved.Message || !again.CanUndo || changes() != logged {
			t.Error("a repeated move wrote again")
		}
		move.OpId, move.After = opID(2), v.Items[1].Id
		if p, _ := ask[api.Problem](t, http.MethodPut, "/queue/items/"+v.Items[0].Id+"/place", move, 409); p.Title != "The queue changed on another device. Try again." {
			t.Errorf("a late move: %q", p.Title)
		}
		undo(3, opID(1), 200)
		if !slices.Equal(rows(), start) {
			t.Error("the undo didn't put the move back")
		}
		undo(4, opID(1), 409)
		undo(5, opID(2), 404) // refused, so there is nothing to undo

		// Several moves of one item, undone as one (the phone's move mode).
		for i, after := range []string{v.Items[3].Id, v.Items[0].Id} {
			ask[api.QueueSaved](t, http.MethodPut, "/queue/items/"+last.Id+"/place", api.QueueMove{OpId: opID(6 + i), After: after}, 200)
		}
		end := opID(7)
		ask[api.QueueSaved](t, http.MethodPost, "/queue/undo", api.QueueUndo{OpId: opID(8), First: opID(6), Last: &end}, 200)
		if !slices.Equal(rows(), start) {
			t.Error("the undo of two moves didn't put them back")
		}

		// Removed and restored, with everything it had.
		remove := func(n int, item string, want int) {
			ask[any](t, http.MethodDelete, "/queue/items/"+item+"?opId="+opID(n), nil, want)
		}
		remove(9, last.Id, 200)
		if len(rows()) != len(start)-1 {
			t.Error("it wasn't removed")
		}
		remove(10, last.Id, 404)
		undo(11, opID(9), 200)
		if !slices.Equal(rows(), start) {
			t.Error("the undo didn't restore it")
		}

		// A volume, something typed and a library story.
		add := func(n int, a api.QueueAdd, want int) api.QueueSaved {
			a.OpId = opID(n)
			if want != 200 {
				ask[api.Problem](t, http.MethodPost, "/queue/items", a, want)
				return api.QueueSaved{}
			}
			s, _ := ask[api.QueueSaved](t, http.MethodPost, "/queue/items", a, 200)
			return s
		}
		if s := add(12, api.QueueAdd{Volume: ptr(12)}, 200); s.Item == nil || s.Queue.Items[7].Id != *s.Item || s.Queue.Items[7].Name != "Volume 12" {
			t.Errorf("Volume 12: %+v", s)
		}
		add(13, api.QueueAdd{Volume: ptr(12)}, 409)
		undo(14, opID(12), 200)
		typed := add(15, api.QueueAdd{After: &v.Items[0].Id, Typed: &api.QueueTyped{Name: "A made-up book", Pages: "120"}}, 200)
		if it := typed.Queue.Items[1]; it.Id != *typed.Item || it.Kind != api.QueueItemKindTyped || *it.Pages != "120 pages" {
			t.Errorf("something typed: %+v", it)
		}
		// Its pages, and the undo of both.
		ask[api.QueueSaved](t, http.MethodPut, "/queue/items/"+*typed.Item+"/pages", api.QueuePages{OpId: opID(16), Start: "120", Pages: "90"}, 200)
		if it := view().Items[1]; it.PagesValue != "90" {
			t.Errorf("its new pages: %+v", it)
		}
		undo(17, opID(16), 200)
		undo(18, opID(15), 200)
		if !slices.Equal(rows(), start) {
			t.Error("the queue isn't as it was after what was added")
		}

		found, _ := ask[api.QueueFound](t, http.MethodPost, "/previews/queue-search", api.QueueSearch{Text: "Lamplighter"}, 200)
		if len(found.Library) != 1 {
			t.Fatalf("the library offers %+v", found.Library)
		}
		stories := count(`SELECT count(*)::text FROM core.side_story WHERE deleted_at IS NULL`)
		s := add(19, api.QueueAdd{Library: found.Library[0].Library}, 200)
		if it := s.Queue.Items[7]; it.Name != found.Library[0].Name || it.Kind != api.QueueItemKindStory || *it.Pages != "24 pages" {
			t.Errorf("a library story: %+v", it)
		}
		undo(20, opID(19), 200)
		if !slices.Equal(rows(), start) || count(`SELECT count(*)::text FROM core.side_story WHERE deleted_at IS NULL`) != stories {
			t.Error("the library story is still there")
		}

		// A story's and a volume's page count, kept where they belong.
		story, seven := v.Items[1], v.Items[0]
		ask[api.QueueSaved](t, http.MethodPut, "/queue/items/"+story.Id+"/pages", api.QueuePages{OpId: opID(21), Start: story.PagesValue, Pages: "61"}, 200)
		if got := count(`SELECT pages::text FROM core.work WHERE id = $1`, *story.Work); got != "61" {
			t.Errorf("the story has %s pages", got)
		}
		undo(22, opID(21), 200)
		ask[api.QueueSaved](t, http.MethodPut, "/queue/items/"+seven.Id+"/pages", api.QueuePages{OpId: opID(23), Start: seven.PagesValue, Pages: "300"}, 200)
		if view().Items[0].PagesValue != "300" {
			t.Error("Volume 7's pages weren't saved")
		}
		ask[api.Problem](t, http.MethodPut, "/queue/items/"+seven.Id+"/pages", api.QueuePages{OpId: opID(24), Start: seven.PagesValue, Pages: "310"}, 409)
		undo(25, opID(23), 200)
		after := view()
		if after.Items[0].PagesValue != seven.PagesValue || after.Items[1].PagesValue != story.PagesValue || after.Title != v.Title {
			t.Error("the page counts aren't as they were")
		}

		// The pace, and back to the measured one.
		pace, _ := ask[api.QueueSaved](t, http.MethodPut, "/queue/pace", api.QueuePace{OpId: opID(26), Pace: "20"}, 200)
		if pace.CanUndo || pace.Queue.Pace.Value != "20" || pace.Queue.Items[0].Mark == nil {
			t.Errorf("the pace: %+v", pace.Queue.Pace)
		}
		ask[api.Problem](t, http.MethodPut, "/queue/pace", api.QueuePace{OpId: opID(27), Pace: "0"}, 422)
		ask[api.QueueSaved](t, http.MethodPut, "/queue/pace", api.QueuePace{OpId: opID(28), Pace: ""}, 200)
		if now := view(); now.Title != v.Title || now.Pace.Value != "" {
			t.Errorf("the measured pace: %q", now.Title)
		}

		// A label belongs to the group before the first volume, and there is none.
		ask[api.Problem](t, http.MethodPut, "/queue/items/"+current.Id+"/label", api.QueueLabel{OpId: opID(29), Label: "A made-up label"}, 409)
		if _, err := tx.Exec(ctx, `UPDATE core.queue_entry SET deleted_at = now() WHERE sort_key < (SELECT sort_key FROM core.queue_entry WHERE id = $1)`, current.Id); err != nil {
			t.Fatal(err)
		}
		was := *view().Start.Label
		ask[api.QueueSaved](t, http.MethodPut, "/queue/items/"+current.Id+"/label", api.QueueLabel{OpId: opID(30), Start: was.Value, Label: "A made-up label"}, 200)
		if got := view().Start.Title; got != "A made-up label" {
			t.Errorf("the label is %q", got)
		}
		undo(31, opID(30), 200)
		if got := *view().Start.Label; got != was {
			t.Errorf("the label after its undo %+v", got)
		}
	})
}
