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
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Characters page's saves on a real database (phase 54; CI's Database job).
// Each part runs in its own savepoint, where one call sees what the last wrote.

func theCharacters(t *testing.T) api.NamesView {
	t.Helper()
	v, a := ask[api.NamesView](t, http.MethodGet, "/views/characters", nil, 200)
	if strings.Contains(a.body, fakedata.Canary) {
		t.Fatal("the page shows a hidden value")
	}
	return v
}

func cardNamed(t *testing.T, v api.NamesView, name string) api.NameCard {
	t.Helper()
	i := slices.IndexFunc(v.Names, func(c api.NameCard) bool { return c.Name == name })
	if i < 0 {
		t.Fatalf("%s isn't on the page", name)
	}
	return v.Names[i]
}

func TestTheNameSaves(t *testing.T) {
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, _ ids) {
		inSavepoint := func(name string, fn func(t *testing.T, tx pgx.Tx)) {
			t.Run(name, func(t *testing.T) {
				sp, err := tx.Begin(ctx)
				if err != nil {
					t.Fatal(err)
				}
				defer func() { _ = sp.Rollback(ctx) }()
				restore := database.Override(database.InTx{Tx: sp})
				defer restore()
				fn(t, sp)
			})
		}
		d, err := views.LoadFrom(ctx, store.New(tx))
		if err != nil {
			t.Fatal(err)
		}
		w := views.Build(d, leakNow)
		add := func(n int, name, also, first string) api.NameAdd {
			return api.NameAdd{OpId: opID(n), Kind: api.NameKindCharacter, Name: name, Also: also, First: first}
		}

		inSavepoint("Add", func(t *testing.T, tx pgx.Tx) {
			made, first := ask[api.NameSaved](t, http.MethodPost, "/names", add(1, " A Made-up  Newcomer", "Newt, The New One", "6"), 200)
			_, again := ask[api.NameSaved](t, http.MethodPost, "/names", add(1, " A Made-up  Newcomer", "Newt, The New One", "6"), 200)
			if first.body != again.body {
				t.Error("a repeated add answers differently")
			}
			c := cardNamed(t, theCharacters(t), "A Made-up Newcomer")
			if c.Id != made.Id || c.Stamp != made.Stamp || c.Met == nil || c.Met.Short != "Vol. 6" || !slices.Equal(c.Also, []string{"Newt", "The New One"}) {
				t.Error("the new name isn't as typed")
			}
			refused, _ := ask[api.NameRefused](t, http.MethodPost, "/names", add(2, "newt", "", ""), 409)
			if refused.Reason == nil || *refused.Reason != api.NameRefusedReasonTaken || refused.Other.Id != made.Id {
				t.Error("an other name isn't taken")
			}
			ask[api.NameRefused](t, http.MethodPost, "/names", add(1, "Somebody Else", "", ""), 409)
		})

		// Every name he hasn't met, added and renamed to: the answer is a new
		// name's, and what the page shows then holds nothing but the name and
		// its stories.
		plain := ""
		inSavepoint("New", func(t *testing.T, _ pgx.Tx) {
			made, a := ask[api.NameSaved](t, http.MethodPost, "/names", add(3, "NAME", "", "6"), 200)
			plain = strings.ReplaceAll(strings.ReplaceAll(a.body, made.Id, "ID"), made.Stamp, "STAMP")
		})
		for _, e := range d.Entities {
			if e.Kind != "character" || !strings.Contains(e.Name, fakedata.Canary) {
				continue
			}
			inSavepoint("Unmet", func(t *testing.T, tx pgx.Tx) {
				made, a := ask[api.NameSaved](t, http.MethodPost, "/names", add(3, e.Name, "", "6"), 200)
				body := strings.ReplaceAll(strings.ReplaceAll(a.body, made.Id, "ID"), made.Stamp, "STAMP")
				if strings.ReplaceAll(body, e.Name, "NAME") != plain || made.Id == e.ID {
					t.Error("adding an unmet name answers differently")
				}
				v, _ := ask[api.NamesView](t, http.MethodGet, "/views/characters", nil, 200)
				c := cardNamed(t, v, e.Name)
				if len(c.Also) != 0 || c.Met == nil || c.Met.Short != "Vol. 6" || c.Stamp != made.Stamp {
					t.Error("the page shows more than was typed")
				}
				links := 0
				for _, list := range d.Links {
					if slices.ContainsFunc(list, func(l views.Link) bool { return l.Entity == e.ID }) {
						links++
					}
				}
				if (c.Opened == nil) != (links == 0) || (c.Opened != nil && len(c.Opened.Stories) != links) {
					t.Error("its stories didn't come along")
				}
				if got := column(ctx, t, tx, `SELECT count(*)::text FROM core.entity WHERE kind = 'character' AND lower(name) = lower($1) AND deleted_at IS NULL`, e.Name); got[0] != "1" {
					t.Errorf("%s people with the name", got[0])
				}
			})
			inSavepoint("RenameToUnmet", func(t *testing.T, _ pgx.Tx) {
				me := w.Characters().Names[0]
				saved, _ := ask[api.NameSaved](t, http.MethodPut, "/names/"+me.Id+"/name", api.NameRename{OpId: opID(4), Stamp: me.Stamp, Name: e.Name}, 200)
				if saved.Id != me.Id || saved.Message != "Name saved" {
					t.Error("renaming to an unmet name answers differently")
				}
				v, _ := ask[api.NamesView](t, http.MethodGet, "/views/characters", nil, 200)
				if c := cardNamed(t, v, e.Name); c.Id != me.Id || c.Stamp != saved.Stamp || !slices.Equal(c.Also, append(slices.Clone(me.Also), me.Name)) {
					t.Error("the renamed one shows something else")
				}
			})
		}

		inSavepoint("HideAndUndo", func(t *testing.T, _ pgx.Tx) {
			before := theCharacters(t)
			me := before.Names[0]
			hidden, _ := ask[api.NameSaved](t, http.MethodPut, "/names/"+me.Id+"/hidden", api.NameHide{OpId: opID(5), Stamp: me.Stamp, Hidden: true}, 200)
			v := theCharacters(t)
			if len(v.Names) != len(before.Names)-1 || len(v.Hidden) != len(before.Hidden)+1 {
				t.Error("the hidden one still counts, or isn't in the list")
			}
			if _, a := ask[api.SideContentView](t, http.MethodGet, "/views/side-content", nil, 200); strings.Contains(a.body, me.Name) {
				t.Error("Side content still shows the hidden one")
			}
			ask[api.NameRefused](t, http.MethodPut, "/names/"+me.Id+"/hidden", api.NameHide{OpId: opID(6), Stamp: me.Stamp, Hidden: false}, 409)
			ask[api.NameSaved](t, http.MethodPut, "/names/"+me.Id+"/hidden", api.NameHide{OpId: opID(7), Stamp: hidden.Stamp, Hidden: false}, 200)
			if after := theCharacters(t); len(after.Names) != len(before.Names) || after.Names[0].Stamp != me.Stamp {
				t.Error("the undo didn't bring everything back")
			}
		})

		inSavepoint("OtherNames", func(t *testing.T, _ pgx.Tx) {
			me := theCharacters(t).Names[0]
			path := "/names/" + me.Id + "/other-names"
			one, _ := ask[api.NameSaved](t, http.MethodPut, path, api.NameOthers{OpId: opID(8), Stamp: me.Stamp, Also: "First, Second"}, 200)
			two, _ := ask[api.NameSaved](t, http.MethodPut, path, api.NameOthers{OpId: opID(9), Stamp: one.Stamp, Also: "second, Third, First"}, 200)
			if c := cardNamed(t, theCharacters(t), me.Name); !slices.Equal(c.Also, []string{"second", "Third", "First"}) || c.Stamp != two.Stamp {
				t.Errorf("the other names are %q", c.Also)
			}
		})

		// Places (phase 56): the merge has no roles, and the page stays right.
		inSavepoint("MergePlaces", func(t *testing.T, tx pgx.Tx) {
			the := func() api.NamesView {
				v, a := ask[api.NamesView](t, http.MethodGet, "/views/locations", nil, 200)
				if strings.Contains(a.body, fakedata.Canary) {
					t.Fatal("the page shows a hidden value")
				}
				return v
			}
			before := the()
			from, into := before.Names[1], before.Names[0]
			picture, _ := ask[api.NameMerge](t, http.MethodPost, "/previews/name-merge", api.NameMergeAsk{From: from.Id, Into: into.Id}, 200)
			saved, _ := ask[api.NameSaved](t, http.MethodPost, "/names/"+from.Id+"/merge", api.NameMergeInto{OpId: opID(11), Stamp: from.Stamp, Into: into.Id, IntoStamp: into.Stamp}, 200)
			after := the()
			c := cardNamed(t, after, into.Name)
			if len(after.Names) != len(before.Names)-1 || c.Words != picture.Words || c.Stamp != saved.Stamp || !slices.Contains(c.Also, from.Name) {
				t.Error("the merge isn't the one in the picture")
			}
			if got := column(ctx, t, tx, `SELECT count(*)::text FROM core.work_entity WHERE entity_id = $1 AND role IS NOT NULL`, into.Id); got[0] != "0" {
				t.Error("a place has a role after the merge")
			}
			made, _ := ask[api.NameSaved](t, http.MethodPost, "/names", api.NameAdd{OpId: opID(12), Kind: api.NameKindLocation, Name: "A Made-up Corner", First: ""}, 200)
			if c := cardNamed(t, the(), "A Made-up Corner"); c.Id != made.Id || c.Met != nil || c.Words != "no side story" {
				t.Error("the new place isn't as typed")
			}
			ask[api.NameRefused](t, http.MethodPost, "/names", api.NameAdd{OpId: opID(13), Kind: api.NameKindLocation, Name: from.Name, First: ""}, 409)
		})

		inSavepoint("Merge", func(t *testing.T, tx pgx.Tx) {
			// Two who share a story: supporting there for the one that stays, main
			// for the one that goes. Another shared one is in the Trash.
			v := theCharacters(t)
			from, into := v.Names[1], v.Names[0]
			works := column(ctx, t, tx, `SELECT work_id::text FROM core.side_story ORDER BY banner_sort_key DESC LIMIT 2`)
			for _, work := range works {
				if _, err := tx.Exec(ctx, `DELETE FROM core.work_entity WHERE work_id = $1 AND entity_id = ANY($2::uuid[])`, work, []string{from.Id, into.Id}); err != nil {
					t.Fatal(err)
				}
				if _, err := tx.Exec(ctx, `INSERT INTO core.work_entity (work_id, entity_id, entity_kind, role, position)
					VALUES ($1, $2, 'character', 'main', 50), ($1, $3, 'character', 'supporting', 51)`, work, from.Id, into.Id); err != nil {
					t.Fatal(err)
				}
			}
			if _, err := tx.Exec(ctx, `UPDATE core.work_entity SET deleted_at = '2026-12-01' WHERE work_id = $1 AND entity_id = $2`, works[1], from.Id); err != nil {
				t.Fatal(err)
			}
			if _, err := tx.Exec(ctx, `DELETE FROM core.work_entity WHERE work_id = $1 AND entity_id = $2`, works[1], into.Id); err != nil {
				t.Fatal(err)
			}
			picture, _ := ask[api.NameMerge](t, http.MethodPost, "/previews/name-merge", api.NameMergeAsk{From: from.Id, Into: into.Id}, 200)
			merge := api.NameMergeInto{OpId: opID(10), Stamp: from.Stamp, Into: into.Id, IntoStamp: into.Stamp}
			saved, first := ask[api.NameSaved](t, http.MethodPost, "/names/"+from.Id+"/merge", merge, 200)
			_, again := ask[api.NameSaved](t, http.MethodPost, "/names/"+from.Id+"/merge", merge, 200)
			if first.body != again.body || saved.Id != into.Id || saved.Message != "Merged into "+into.Name {
				t.Error("the merge answers with something else, or twice differently")
			}
			v = theCharacters(t)
			c := cardNamed(t, v, into.Name)
			if c.Words != picture.Words || !slices.Equal(c.Also, picture.Also) || !slices.Contains(c.Also, from.Name) || c.Stamp != saved.Stamp {
				t.Error("the merge isn't the one in the picture")
			}
			if slices.ContainsFunc(v.Names, func(c api.NameCard) bool { return c.Id == from.Id }) || slices.ContainsFunc(v.Hidden, func(h api.NameHidden) bool { return h.Id == from.Id }) {
				t.Error("the one merged away is still there")
			}
			if got := column(ctx, t, tx, `SELECT role FROM core.work_entity WHERE work_id = $1 AND entity_id = $2 AND deleted_at IS NULL`, works[0], into.Id); !slices.Equal(got, []string{"main"}) {
				t.Errorf("the shared story has the roles %v", got)
			}
			if got := column(ctx, t, tx, `SELECT entity_id::text FROM core.work_entity WHERE work_id = $1 AND deleted_at = '2026-12-01'`, works[1]); !slices.Equal(got, []string{into.Id}) {
				t.Error("a link in the Trash still points at the one merged away")
			}
			if a := send(call{method: http.MethodPost, path: BaseURL + "/previews/name-merge", body: `{"from":"` + from.Id + `","into":"` + into.Id + `"}`}); a.status != 404 {
				t.Errorf("the one merged away answers %d", a.status)
			}
			// The names merged away stay in the database, where the reference
			// loader looks before it adds one.
			if got := column(ctx, t, tx, `SELECT name FROM core.entity WHERE id = $1 AND deleted_at IS NOT NULL`, from.Id); !slices.Equal(got, []string{from.Name}) {
				t.Error("the row merged away is gone for good")
			}
		})
	})
}
