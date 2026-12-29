package saves

import (
	"context"
	"errors"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// Pull's save (phase 72): what he ticked goes through the form's own saves, all or
// none, and every change-log row says it came by Pull. What the memory keeps isn't
// in the sheet, so it doesn't mark the sheet as behind; an App Id still to write does.

// PullMemory reads what Pull remembers for the Current version.
func PullMemory(ctx context.Context, q *store.Queries, rubric string) (views.PullMemory, error) {
	m := views.PullMemory{Seen: map[string]string{}, Left: map[string]string{}, ToLink: map[string]bool{}}
	if rubric != "" {
		seen, err := q.ListSeenRatings(ctx, rubric)
		if err != nil {
			return m, oplog.Coded("pull.seen", err)
		}
		for _, r := range seen {
			m.Seen[r.WorkID] = r.Parts
		}
	}
	left, err := q.ListLeftRows(ctx)
	if err != nil {
		return m, oplog.Coded("pull.left", err)
	}
	for _, r := range left {
		m.Left[r.Name] = r.RowKey
	}
	toLink, err := q.ListToLink(ctx)
	if err != nil {
		return m, oplog.Coded("pull.to_link", err)
	}
	for _, id := range toLink {
		m.ToLink[id] = true
	}
	return m, nil
}

// LockTaken locks the stories whose ratings are about to be taken, so the offers
// can be worked out once more against rows nobody else changes.
func LockTaken(ctx context.Context, s *Save, p views.Pull, take map[string]bool) error {
	for _, o := range p.Offers {
		if o.Work == "" || !take[o.Stamp] {
			continue
		}
		// One deleted a moment ago is no offer any more the second time.
		if err := LockStory(ctx, s, o.Work); err != nil && !errors.Is(err, ErrNotFound) {
			return err
		}
	}
	return nil
}

// Taken is what a Pull did.
type Taken struct {
	Counts      views.PullCounts
	Left, Again int
}

// TakePull writes the ticked offers and remembers the rest.
func TakePull(ctx context.Context, s *Save, w *views.World, p views.Pull, take, leave map[string]bool) (Taken, error) {
	via := "pull"
	s.via = &via
	done := Taken{Again: len(take)}
	rubric := w.CurrentRubric()
	see := func(work, parts string) error {
		if err := s.q.SeeRating(ctx, store.SeeRatingParams{Work: work, Rubric: rubric, Parts: parts}); err != nil {
			return oplog.Coded("pull.see", err)
		}
		return nil
	}
	toLink := func(work string) error {
		s.sheet = true // the next push writes its App Id
		if err := s.q.AddToLink(ctx, work); err != nil {
			return oplog.Coded("pull.add_to_link", err)
		}
		return nil
	}
	for _, o := range p.Offers {
		if !take[o.Stamp] {
			if !leave[o.Stamp] {
				continue // new since the page was opened: offered next time
			}
			done.Left++
			if o.Parts != "" {
				if err := see(o.Work, o.Parts); err != nil {
					return done, err
				}
			} else if err := s.q.LeaveRow(ctx, store.LeaveRowParams{Name: o.Name, RowKey: o.Row}); err != nil {
				return done, oplog.Coded("pull.leave", err)
			}
			continue
		}
		done.Counts.Count(o)
		done.Again--
		switch {
		case o.Parts != "":
			if err := SaveStory(ctx, s, o.Work, w.RatingPlan(o), w.Listed); err != nil {
				return done, err
			}
			if err := see(o.Work, o.Parts); err != nil {
				return done, err
			}
		case o.Work != "":
			if err := toLink(o.Work); err != nil {
				return done, err
			}
		default:
			plan := w.FormPlan("", o.Values, nil)
			plan.ToConfirm = true
			work, err := AddStory(ctx, s, plan, w.Listed)
			if err != nil {
				return done, err
			}
			if err := toLink(work); err != nil {
				return done, err
			}
			if parts := w.PartsOf(o.Values); parts != "" {
				if err := see(work, parts); err != nil {
					return done, err
				}
			}
		}
	}
	for work, parts := range p.Same {
		if err := see(work, parts); err != nil {
			return done, err
		}
	}
	if err := s.q.Linked(ctx, append([]string{}, p.Linked...)); err != nil {
		return done, oplog.Coded("pull.linked", err)
	}
	return done, nil
}
