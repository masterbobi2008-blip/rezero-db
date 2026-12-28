package saves

import (
	"context"
	"strconv"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The chapter editor's save (phase 47). views works out what to write on a
// World read inside the same transaction, after the volume's or story's own
// row is locked: two devices saving the same parts wait for each other.

func number32(n int) *int32 {
	if n == 0 {
		return nil
	}
	return ptr(int32(n))
}

// SaveChapters writes the plan with its change-log rows. A plan that changes
// nothing writes nothing.
func SaveChapters(ctx context.Context, s *Save, p views.ChapterPlan) error {
	if !p.Writes() {
		return nil
	}
	id := p.Map
	if id == "" {
		var err error
		if id, err = s.q.AddChapterMap(ctx, store.AddChapterMapParams{WorkID: p.Work, TrackChapters: p.Track}); err != nil {
			return oplog.Coded("chapters.map", err)
		}
		if err := s.LogInsert(ctx, "core.chapter_map", id); err != nil {
			return err
		}
	} else if p.Track != p.OldTrack {
		n, err := s.q.SetTrackChapters(ctx, store.SetTrackChaptersParams{TrackChapters: p.Track, ID: id})
		if err := one("chapters.track", n, err); err != nil {
			return err
		}
		field := Field{Name: "track_chapters", Old: ptr(strconv.FormatBool(p.OldTrack)), New: ptr(strconv.FormatBool(p.Track))}
		if err := s.Log(ctx, "core.chapter_map", id, []Field{field}); err != nil {
			return err
		}
	}
	for _, part := range p.Removed {
		n, err := s.q.RemoveChapterPart(ctx, part)
		if err := one("chapters.remove", n, err); err != nil {
			return err
		}
		if err := s.LogAction(ctx, "core.chapter_part", part, "delete"); err != nil {
			return err
		}
	}
	aside := p.Aside()
	if aside > 0 {
		if err := s.q.StepPartsAside(ctx, store.StepPartsAsideParams{By: int32(aside), ChapterMapID: id}); err != nil {
			return oplog.Coded("chapters.order", err)
		}
	}
	for _, x := range p.Parts {
		if x.ID != "" {
			if err := changePart(ctx, s, x, aside > 0); err != nil {
				return err
			}
		}
	}
	for _, x := range p.Parts {
		if x.ID != "" {
			continue
		}
		part, err := s.q.AddChapterPart(ctx, store.AddChapterPartParams{
			ChapterMapID: id, Position: int32(x.New.Position), Kind: x.New.Kind, Number: number32(x.New.Number),
			Label: filled(x.New.Label), Title: filled(x.New.Title), StartPage: number32(x.New.Start),
		})
		if err != nil {
			return oplog.Coded("chapters.add", err)
		}
		if err := s.LogInsert(ctx, "core.chapter_part", part); err != nil {
			return err
		}
	}
	return nil
}

// changePart writes a stored part; moved is true when the parts have stepped
// aside, so each has to be put in its place again.
func changePart(ctx context.Context, s *Save, x views.PlannedPart, moved bool) error {
	if x.Old == x.New && !moved {
		return nil
	}
	n, err := s.q.ChangeChapterPart(ctx, store.ChangeChapterPartParams{
		Position: int32(x.New.Position), Kind: x.New.Kind, Number: number32(x.New.Number), Label: filled(x.New.Label),
		Title: filled(x.New.Title), StartPage: number32(x.New.Start), ID: x.ID,
	})
	if err := one("chapters.change", n, err); err != nil {
		return err
	}
	fields := Changed(
		Field{Name: "position", Old: ptr(strconv.Itoa(x.Old.Position)), New: ptr(strconv.Itoa(x.New.Position))},
		Field{Name: "kind", Old: ptr(x.Old.Kind), New: ptr(x.New.Kind)},
		Field{Name: "number", Old: numberText(x.Old.Number), New: numberText(x.New.Number)},
		Field{Name: "label", Old: filled(x.Old.Label), New: filled(x.New.Label)},
		Field{Name: "title", Old: filled(x.Old.Title), New: filled(x.New.Title)},
		Field{Name: "start_page", Old: numberText(x.Old.Start), New: numberText(x.New.Start)},
	)
	if len(fields) == 0 {
		return nil
	}
	return s.Log(ctx, "core.chapter_part", x.ID, fields)
}
