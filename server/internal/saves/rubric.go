package saves

import (
	"context"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The Rubric page's saves (phase 61). views works out the plan on a World read
// inside the same transaction, after LockRubric; this writes it down with its
// change-log rows. A rating's stored values never change here.

const (
	rubricTable = "core.rubric_version"
	partTable   = "core.rubric_component"
	itemTable   = "core.rubric_item"
)

// LockRubric locks every version: two saves about them wait for each other.
func LockRubric(ctx context.Context, s *Save) error {
	if _, err := s.q.LockRubric(ctx); err != nil {
		return oplog.Coded("rubric.lock", err)
	}
	return nil
}

// AddRubric adds a Draft with its parts and their items.
func AddRubric(ctx context.Context, s *Save, r views.Rubric) error {
	id, err := s.q.AddRubricVersion(ctx, store.AddRubricVersionParams{
		Code: r.Code, Name: r.Name, ScoreDecimals: int16(r.Decimals), Formula: r.Formula, Definition: r.Definition, //nolint:gosec // two decimals
	})
	if err != nil {
		return oplog.Coded("rubric.add", err)
	}
	if err := s.LogInsert(ctx, rubricTable, id); err != nil {
		return err
	}
	for i, c := range r.Components {
		part, err := s.q.AddRubricPart(ctx, store.AddRubricPartParams{
			RubricVersionID: id, Code: c.Code, Name: c.Name, MinValue: store.Numeric(c.Min), MaxValue: store.Numeric(c.Max),
			Role: c.Role, Definition: c.Definition, Note: c.Note, Position: int32(i), //nolint:gosec // twelve parts at most
		})
		if err != nil {
			return oplog.Coded("rubric.add_part", err)
		}
		if err := s.LogInsert(ctx, partTable, part); err != nil {
			return err
		}
		if err := s.rubricItems(ctx, part, c.Items); err != nil {
			return err
		}
	}
	return nil
}

// RenameRubric gives a version its new name.
func RenameRubric(ctx context.Context, s *Save, p views.RubricRename) error {
	changed := Changed(Field{Name: "name", Old: &p.Old, New: &p.New})
	if len(changed) == 0 {
		return nil
	}
	n, err := s.q.RenameRubricVersion(ctx, store.RenameRubricVersionParams{Name: p.New, ID: p.ID})
	if err := one("rubric.rename", n, err); err != nil {
		return err
	}
	return s.Log(ctx, rubricTable, p.ID, changed)
}

// SetRubricSince changes since when a version is Current (phase 68).
func SetRubricSince(ctx context.Context, s *Save, r *views.Rubric, since calendar.Date) error {
	changed := Changed(Field{Name: "introduced_on", Old: dateText(r.Introduced), New: dateText(since)})
	if len(changed) == 0 {
		return nil
	}
	n, err := s.q.SetRubricStatus(ctx, store.SetRubricStatusParams{Status: r.Status, IntroducedOn: store.PgDate(since), ID: r.ID})
	if err := one("rubric.since", n, err); err != nil {
		return err
	}
	return s.Log(ctx, rubricTable, r.ID, changed)
}

// SwitchRubric makes another version Current. The one that leaves goes first:
// the database allows one Current version at any moment.
func SwitchRubric(ctx context.Context, s *Save, p views.RubricSwitch) error {
	for _, step := range []struct {
		r      *views.Rubric
		status string
	}{{p.From, p.FromStatus}, {p.To, "current"}} {
		since := p.FromSince
		if step.r == p.To {
			since = p.ToSince
		}
		n, err := s.q.SetRubricStatus(ctx, store.SetRubricStatusParams{Status: step.status, IntroducedOn: store.PgDate(since), ID: step.r.ID})
		if err := one("rubric.status", n, err); err != nil {
			return err
		}
		was := step.r.Status
		if err := s.Log(ctx, rubricTable, step.r.ID, Changed(
			Field{Name: "status", Old: &was, New: &step.status},
			Field{Name: "introduced_on", Old: dateText(step.r.Introduced), New: dateText(since)},
		)); err != nil {
			return err
		}
	}
	return nil
}

// DeleteRubric deletes a Draft with its parts, items and ratings.
func DeleteRubric(ctx context.Context, s *Save, id string) error {
	n, err := s.q.RemoveRubricVersion(ctx, id)
	if err := one("rubric.delete", n, err); err != nil {
		return err
	}
	if err := s.q.RemoveRubricItems(ctx, id); err != nil {
		return oplog.Coded("rubric.delete_items", err)
	}
	if err := s.q.RemoveRubricParts(ctx, id); err != nil {
		return oplog.Coded("rubric.delete_parts", err)
	}
	if err := s.q.RemoveRubricValues(ctx, id); err != nil {
		return oplog.Coded("rubric.delete_values", err)
	}
	ratings, err := s.q.RemoveRubricRatings(ctx, id)
	if err != nil {
		return oplog.Coded("rubric.delete_ratings", err)
	}
	for _, rating := range ratings {
		if err := s.LogAction(ctx, "core.rating", rating, "delete"); err != nil {
			return err
		}
	}
	return s.LogAction(ctx, rubricTable, id, "delete")
}

// GivenTo is what was given to a part, the stories in the Trash included.
func GivenTo(ctx context.Context, s *Save, version, part string) (views.PartGiven, error) {
	all, err := s.q.RubricGiven(ctx, version)
	if err != nil {
		return views.PartGiven{}, oplog.Coded("rubric.given", err)
	}
	out := views.PartGiven{Version: int(all)}
	row, err := s.q.RubricPartGiven(ctx, part)
	if err != nil {
		return out, oplog.Coded("rubric.part_given", err)
	}
	if row.Given == 0 {
		return out, nil
	}
	out.Any = true
	if out.Lowest, _, err = store.Decimal(row.Lowest); err != nil {
		return out, oplog.Coded("rubric.lowest", err)
	}
	if out.Highest, _, err = store.Decimal(row.Highest); err != nil {
		return out, oplog.Coded("rubric.highest", err)
	}
	return out, nil
}

// ChangeRubricPart writes a part's new fields and items.
func ChangeRubricPart(ctx context.Context, s *Save, was, is views.Component) error {
	low, high, newLow, newHigh := was.Min.String(), was.Max.String(), is.Min.String(), is.Max.String()
	changed := Changed(
		Field{Name: "name", Old: &was.Name, New: &is.Name},
		Field{Name: "min_value", Old: &low, New: &newLow},
		Field{Name: "max_value", Old: &high, New: &newHigh},
		Field{Name: "definition", Old: &was.Definition, New: &is.Definition},
		Field{Name: "note", Old: &was.Note, New: &is.Note},
	)
	if len(changed) > 0 {
		n, err := s.q.ChangeRubricPart(ctx, store.ChangeRubricPartParams{
			Name: is.Name, MinValue: store.Numeric(is.Min), MaxValue: store.Numeric(is.Max), Definition: is.Definition, Note: is.Note, ID: was.ID,
		})
		if err := one("rubric.part", n, err); err != nil {
			return err
		}
		if err := s.Log(ctx, partTable, was.ID, changed); err != nil {
			return err
		}
	}
	return s.rubricItems(ctx, was.ID, is.Items)
}

// rubricItems makes a part's items those given, in their order.
func (s *Save) rubricItems(ctx context.Context, part string, items []views.RubricItem) error {
	rows, err := s.q.LockRubricItems(ctx, part)
	if err != nil {
		return oplog.Coded("rubric.items", err)
	}
	for i, item := range items {
		if i >= len(rows) {
			id, err := s.q.AddRubricItem(ctx, store.AddRubricItemParams{
				ComponentID: part, Name: item.Name, Worth: store.Numeric(item.Worth), Position: int32(i), //nolint:gosec // twelve items at most
			})
			if err != nil {
				return oplog.Coded("rubric.item_add", err)
			}
			if err := s.LogInsert(ctx, itemTable, id); err != nil {
				return err
			}
			continue
		}
		row := rows[i]
		had, _, err := store.Decimal(row.Worth)
		if err != nil {
			return oplog.Coded("rubric.item_worth", err)
		}
		old, now := had.String(), item.Worth.String()
		changed := Changed(Field{Name: "name", Old: &row.Name, New: &item.Name}, Field{Name: "worth", Old: &old, New: &now})
		if len(changed) == 0 {
			continue
		}
		n, err := s.q.ChangeRubricItem(ctx, store.ChangeRubricItemParams{Name: item.Name, Worth: store.Numeric(item.Worth), ID: row.ID})
		if err := one("rubric.item", n, err); err != nil {
			return err
		}
		if err := s.Log(ctx, itemTable, row.ID, changed); err != nil {
			return err
		}
	}
	for i := len(items); i < len(rows); i++ {
		n, err := s.q.RemoveRubricItem(ctx, rows[i].ID)
		if err := one("rubric.item_remove", n, err); err != nil {
			return err
		}
		if err := s.LogAction(ctx, itemTable, rows[i].ID, "delete"); err != nil {
			return err
		}
	}
	return nil
}
