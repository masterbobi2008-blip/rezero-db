package saves

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The ratings a story form's save writes (phase 37). Only a value that differs
// from the stored one is written, so a value left alone stays exactly as it was.
// A rating with no values and no note is removed; one with only a note is kept
// without a date.

func (s *Save) ratings(ctx context.Context, work string, planned []views.PlanRating) error {
	for _, p := range planned {
		if err := s.rating(ctx, work, p); err != nil {
			return err
		}
	}
	return nil
}

func dateText(d calendar.Date) *string {
	if d.IsZero() {
		return nil
	}
	v := d.String()
	return &v
}

func (s *Save) rating(ctx context.Context, work string, p views.PlanRating) error {
	row, err := s.q.LockFormRating(ctx, store.LockFormRatingParams{WorkID: work, RubricVersionID: p.Rubric})
	missing := errors.Is(err, pgx.ErrNoRows)
	if err != nil && !missing {
		return oplog.Coded("rating.lock", err)
	}
	empty := len(p.Values) == 0 && p.Note == ""
	on := p.RatedOn
	if len(p.Values) == 0 {
		on = calendar.Date{}
	}
	if missing {
		if empty {
			return nil
		}
		id, err := s.q.InsertFormRating(ctx, store.InsertFormRatingParams{
			WorkID: work, RubricVersionID: p.Rubric, RatedOn: store.PgDate(on), Note: strOrNil(p.Note),
		})
		if err != nil {
			return oplog.Coded("rating.insert", err)
		}
		if err := s.LogInsert(ctx, "core.rating", id); err != nil {
			return err
		}
		return s.ratingValues(ctx, id, p.Rubric, p.Values)
	}
	if err := s.ratingValues(ctx, row.ID, p.Rubric, p.Values); err != nil {
		return err
	}
	if empty {
		if err := s.q.DeleteFormRating(ctx, row.ID); err != nil {
			return oplog.Coded("rating.delete", err)
		}
		return s.LogAction(ctx, "core.rating", row.ID, "delete")
	}
	changed := Changed(
		Field{Name: "rated_on", Old: dateText(store.Date(row.RatedOn)), New: dateText(on)},
		Field{Name: "note", Old: row.Note, New: strOrNil(p.Note)},
	)
	if len(changed) == 0 {
		return nil
	}
	if err := s.q.UpdateFormRating(ctx, store.UpdateFormRatingParams{
		RatedOn: store.PgDate(on), Note: strOrNil(p.Note), ID: row.ID,
	}); err != nil {
		return oplog.Coded("rating.update", err)
	}
	return s.Log(ctx, "core.rating", row.ID, changed)
}

// ratingValues makes a rating's values those given.
func (s *Save) ratingValues(ctx context.Context, rating, rubric string, values map[string]decimal.Decimal) error {
	rows, err := s.q.ListFormRatingValues(ctx, rating)
	if err != nil {
		return oplog.Coded("rating.values", err)
	}
	have := map[string]bool{}
	for _, row := range rows {
		old, _, err := store.Decimal(row.Value)
		if err != nil {
			return oplog.Coded("rating.value", err)
		}
		have[row.ComponentID] = true
		now, kept := values[row.ComponentID]
		switch {
		case !kept:
			if err := s.q.DeleteFormRatingValue(ctx, row.ID); err != nil {
				return oplog.Coded("rating.value_delete", err)
			}
			if err := s.LogAction(ctx, "core.rating_value", row.ID, "delete"); err != nil {
				return err
			}
		case !now.Equal(old):
			if err := s.q.UpdateFormRatingValue(ctx, store.UpdateFormRatingValueParams{Value: store.Numeric(now), ID: row.ID}); err != nil {
				return oplog.Coded("rating.value_update", err)
			}
			was, is := old.String(), now.String()
			if err := s.Log(ctx, "core.rating_value", row.ID, []Field{{Name: "value", Old: &was, New: &is}}); err != nil {
				return err
			}
		}
	}
	for component, v := range values {
		if have[component] {
			continue
		}
		id, err := s.q.InsertFormRatingValue(ctx, store.InsertFormRatingValueParams{
			RatingID: rating, RubricVersionID: rubric, ComponentID: component, Value: store.Numeric(v),
		})
		if err != nil {
			return oplog.Coded("rating.value_insert", err)
		}
		if err := s.LogInsert(ctx, "core.rating_value", id); err != nil {
			return err
		}
	}
	return nil
}
