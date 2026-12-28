package saves

import (
	"context"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The saves of the Characters page (phase 54): add, rename, other names, hide,
// show again and merge. views works out the plan on a World read inside the
// same transaction, after LockNames; this writes it down with its change log.

// LockNames locks the rows a save is about. ErrNotFound when one isn't there.
func LockNames(ctx context.Context, s *Save, ids ...string) error {
	rows, err := s.q.LockNames(ctx, ids)
	if err != nil {
		return oplog.Coded("names.lock", err)
	}
	if len(rows) != len(ids) {
		return ErrNotFound
	}
	return nil
}

// SaveName writes a plan and returns the row that stays.
func SaveName(ctx context.Context, s *Save, p views.NamePlan) (string, error) {
	// The row that goes makes room for its name first.
	if p.Absorb != "" {
		if err := LockNames(ctx, s, p.Absorb); err != nil {
			return "", err
		}
		if err := s.otherNames(ctx, p.Absorb, nil); err != nil {
			return "", err
		}
		n, err := s.q.RemoveName(ctx, p.Absorb)
		if err := one("names.remove", n, err); err != nil {
			return "", err
		}
		if err := s.LogAction(ctx, "core.entity", p.Absorb, "delete"); err != nil {
			return "", err
		}
	}
	id := p.ID
	if id == "" {
		var err error
		if id, err = s.q.AddName(ctx, store.AddNameParams{Kind: p.Kind, Name: p.New.Name, FirstVolume: smallOrNil(p.New.First)}); err != nil {
			return "", nameError("names.add", err)
		}
		if err := s.LogInsert(ctx, "core.entity", id); err != nil {
			return "", err
		}
	} else if err := s.changeName(ctx, id, p.Old, p.New); err != nil {
		return "", err
	}
	if err := s.otherNames(ctx, id, p.New.Aliases); err != nil {
		return "", err
	}
	if p.Absorb == "" {
		return id, nil
	}
	return id, s.moveLinks(ctx, p.Absorb, id)
}

func (s *Save) changeName(ctx context.Context, id string, was, is views.NameState) error {
	changed := Changed(
		Field{Name: "name", Old: &was.Name, New: &is.Name},
		Field{Name: "first_volume", Old: smallText(smallOrNil(was.First)), New: smallText(smallOrNil(is.First))},
		Field{Name: "visibility", Old: &was.Visibility, New: &is.Visibility},
		Field{Name: "from_master_list", Old: yesNo(was.FromMaster), New: yesNo(is.FromMaster)},
	)
	if len(changed) == 0 {
		return nil
	}
	n, err := s.q.ChangeName(ctx, store.ChangeNameParams{
		Name: is.Name, FirstVolume: smallOrNil(is.First), Visibility: is.Visibility, FromMasterList: is.FromMaster, ID: id,
	})
	if err != nil {
		return nameError("names.change", err)
	}
	if err := one("names.change", n, nil); err != nil {
		return err
	}
	return s.Log(ctx, "core.entity", id, changed)
}

// otherNames makes a row's other names those of the list, in its order.
func (s *Save) otherNames(ctx context.Context, id string, wanted []string) error {
	rows, err := s.q.ListOtherNames(ctx, id)
	if err != nil {
		return oplog.Coded("names.other_list", err)
	}
	have := map[string]store.ListOtherNamesRow{}
	for _, r := range rows {
		have[strings.ToLower(r.Alias)] = r
	}
	keep := map[string]bool{}
	for _, alias := range wanted {
		if r, ok := have[strings.ToLower(alias)]; ok {
			keep[r.ID] = true
		}
	}
	for _, r := range rows {
		if keep[r.ID] {
			continue
		}
		n, err := s.q.RemoveOtherName(ctx, r.ID)
		if err := one("names.other_remove", n, err); err != nil {
			return err
		}
		if err := s.LogAction(ctx, "core.entity_alias", r.ID, "delete"); err != nil {
			return err
		}
	}
	for i, alias := range wanted {
		position := int32(i)
		r, ok := have[strings.ToLower(alias)]
		if !ok {
			row, err := s.q.AddOtherName(ctx, store.AddOtherNameParams{EntityID: id, Alias: alias, Position: position})
			if err != nil {
				return oplog.Coded("names.other_add", err)
			}
			if err := s.LogInsert(ctx, "core.entity_alias", row); err != nil {
				return err
			}
			continue
		}
		changed := Changed(
			Field{Name: "alias", Old: &r.Alias, New: &alias},
			Field{Name: "position", Old: ptr(strconv.Itoa(int(r.Position))), New: ptr(strconv.Itoa(i))},
		)
		if len(changed) == 0 {
			continue
		}
		n, err := s.q.ChangeOtherName(ctx, store.ChangeOtherNameParams{Alias: alias, Position: position, ID: r.ID})
		if err := one("names.other_change", n, err); err != nil {
			return err
		}
		if err := s.Log(ctx, "core.entity_alias", r.ID, changed); err != nil {
			return err
		}
	}
	return nil
}

// moveLinks gives every story of one name to another. A story of both keeps
// one link, and Main wins (03). The links of stories in the Trash move too, so
// a story that comes back still has them.
func (s *Save) moveLinks(ctx context.Context, from, into string) error {
	type place struct {
		work    string
		deleted bool
	}
	kept, err := s.q.ListNameLinks(ctx, into)
	if err != nil {
		return oplog.Coded("names.links", err)
	}
	have := map[place]store.ListNameLinksRow{}
	for _, l := range kept {
		have[place{l.WorkID, l.Deleted}] = l
	}
	moving, err := s.q.ListNameLinks(ctx, from)
	if err != nil {
		return oplog.Coded("names.links", err)
	}
	for _, l := range moving {
		at := place{l.WorkID, l.Deleted}
		both, ok := have[at]
		if !ok {
			n, err := s.q.MoveNameLink(ctx, store.MoveNameLinkParams{EntityID: into, ID: l.ID})
			if err := one("names.link_move", n, err); err != nil {
				return err
			}
			if err := s.Log(ctx, "core.work_entity", l.ID, []Field{{Name: "entity_id", Old: &from, New: &into}}); err != nil {
				return err
			}
			have[at] = l
			continue
		}
		if main := "main"; l.Role != nil && *l.Role == main && both.Role != nil && *both.Role != main {
			n, err := s.q.SetNameLinkRole(ctx, store.SetNameLinkRoleParams{Role: &main, ID: both.ID})
			if err := one("names.link_role", n, err); err != nil {
				return err
			}
			if err := s.Log(ctx, "core.work_entity", both.ID, []Field{{Name: "role", Old: both.Role, New: &main}}); err != nil {
				return err
			}
			both.Role = &main
			have[at] = both
		}
		if l.Deleted {
			continue
		}
		if err := s.q.DeleteStoryLink(ctx, l.ID); err != nil {
			return oplog.Coded("names.link_remove", err)
		}
		if err := s.LogAction(ctx, "core.work_entity", l.ID, "delete"); err != nil {
			return err
		}
	}
	return nil
}
