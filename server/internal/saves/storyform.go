package saves

import (
	"context"
	"errors"
	"strconv"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The story form's two saves (phase 36, 03 "Story form rules"): adding a story
// and saving the edit form. views.FormCheck has passed the form and
// views.World.FormPlan has said what it stands for; this writes it. Ratings on
// Archived versions, "safe after" and "read after" are never touched, and links
// to people and places the form couldn't see stay as they are.

// LockStory locks a live story for a form's save. ErrNotFound when it isn't
// there.
func LockStory(ctx context.Context, s *Save, work string) error {
	_, err := s.q.LockSideStoryConfirm(ctx, work)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return oplog.Coded("story.lock", err)
	}
	return nil
}

func strOrNil(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

func smallOrNil(n int) *int16 {
	if n == 0 {
		return nil
	}
	x := int16(n)
	return &x
}

func pagesOrNil(n int) *int32 {
	if n == 0 {
		return nil
	}
	x := int32(n)
	return &x
}

func smallText(n *int16) *string {
	if n == nil {
		return nil
	}
	v := strconv.Itoa(int(*n))
	return &v
}

func pagesText(n *int32) *string {
	if n == nil {
		return nil
	}
	v := strconv.Itoa(int(*n))
	return &v
}

func yesNo(b bool) *string {
	v := strconv.FormatBool(b)
	return &v
}

// entity returns the planned name's ID: a new entity is made, one that wasn't
// listed is marked met and takes the typed spelling.
func (s *Save) entity(ctx context.Context, kind string, p views.PlanName) (string, error) {
	if p.ID == "" {
		id, err := s.q.InsertTypedName(ctx, store.InsertTypedNameParams{Kind: kind, Name: p.Name})
		if err != nil {
			return "", nameError("entity.insert", err)
		}
		return id, s.LogInsert(ctx, "core.entity", id)
	}
	if !p.Meet {
		return p.ID, nil
	}
	row, err := s.q.LockEntity(ctx, p.ID)
	if err != nil {
		return "", oplog.Coded("entity.lock", err)
	}
	met := "met"
	changed := Changed(
		Field{Name: "name", Old: &row.Name, New: &p.Name},
		Field{Name: "visibility", Old: &row.Visibility, New: &met},
	)
	if len(changed) == 0 {
		return p.ID, nil
	}
	if err := s.q.MeetEntity(ctx, store.MeetEntityParams{Name: p.Name, ID: p.ID}); err != nil {
		return "", nameError("entity.meet", err)
	}
	if err := s.Log(ctx, "core.entity", p.ID, changed); err != nil {
		return "", err
	}
	if p.Unmet {
		// Its other names are names he hasn't met either (phase 54).
		return p.ID, s.otherNames(ctx, p.ID, nil)
	}
	return p.ID, nil
}

// links makes a story's people or places those of the plan. A link the form
// couldn't see (listed says no) is left alone, unless its name was typed.
func (s *Save) links(ctx context.Context, work, kind string, planned []views.PlanName, listed func(string) bool) error {
	current, err := s.q.ListStoryLinks(ctx, work)
	if err != nil {
		return oplog.Coded("links.list", err)
	}
	next := int32(0)
	have := map[string]store.ListStoryLinksRow{}
	for _, l := range current {
		next = max(next, l.Position+1)
		if l.EntityKind == kind {
			have[l.EntityID] = l
		}
	}
	wanted := map[string]bool{}
	for _, p := range planned {
		id, err := s.entity(ctx, kind, p)
		if err != nil {
			return err
		}
		wanted[id] = true
		role := strOrNil(p.Role)
		old, linked := have[id]
		if !linked {
			row, err := s.q.InsertStoryLink(ctx, store.InsertStoryLinkParams{
				WorkID: work, EntityID: id, EntityKind: kind, Role: role, Position: next,
			})
			if err != nil {
				return oplog.Coded("links.insert", err)
			}
			next++
			if err := s.LogInsert(ctx, "core.work_entity", row); err != nil {
				return err
			}
			continue
		}
		// A link to a name that wasn't listed goes to the end, where a new
		// name would be, so the two can't be told apart.
		position := old.Position
		if p.Meet {
			position = next
			next++
		}
		changed := Changed(
			Field{Name: "role", Old: old.Role, New: role},
			Field{Name: "position", Old: pagesText(&old.Position), New: pagesText(&position)},
		)
		if len(changed) == 0 {
			continue
		}
		if err := s.q.UpdateStoryLink(ctx, store.UpdateStoryLinkParams{Role: role, Position: position, ID: old.ID}); err != nil {
			return oplog.Coded("links.update", err)
		}
		if err := s.Log(ctx, "core.work_entity", old.ID, changed); err != nil {
			return err
		}
	}
	for id, l := range have {
		if wanted[id] || !listed(id) {
			continue
		}
		if err := s.q.DeleteStoryLink(ctx, l.ID); err != nil {
			return oplog.Coded("links.delete", err)
		}
		if err := s.LogAction(ctx, "core.work_entity", l.ID, "delete"); err != nil {
			return err
		}
	}
	return nil
}

// book returns the planned book's ID, making a new book.
func (s *Save) book(ctx context.Context, b *views.PlanBook) (*string, error) {
	switch {
	case b == nil:
		return nil, nil
	case b.ID != "":
		return &b.ID, nil
	}
	id, err := s.q.InsertStoryBook(ctx, store.InsertStoryBookParams{Name: b.NewName, SourceTypeID: b.NewSource})
	if err != nil {
		return nil, nameError("book.insert", err)
	}
	return &id, s.LogInsert(ctx, "core.publication", id)
}

// nameError turns a unique violation (another save took the name meanwhile)
// into ErrNameTaken.
func nameError(code string, err error) error { return restoreError(code, err) }

// AddStory makes a story from the plan and returns its work ID. It goes to the
// end of its arc and starts confirmed, unless the plan says otherwise (Pull).
func AddStory(ctx context.Context, s *Save, p views.FormPlan, listed func(string) bool) (string, error) {
	book, err := s.book(ctx, p.Book)
	if err != nil {
		return "", err
	}
	var camp *string
	if p.Camp != nil {
		id, err := s.entity(ctx, "camp", *p.Camp)
		if err != nil {
			return "", err
		}
		camp = &id
	}
	work, err := s.q.InsertStoryWork(ctx, store.InsertStoryWorkParams{
		Title: &p.Name, Pages: pagesOrNil(p.Pages), PublicationID: book, Notes: strOrNil(p.Notes),
	})
	if err != nil {
		return "", nameError("story.insert_work", err)
	}
	end, err := s.q.NextBannerSortKey(ctx, int16(p.Arc))
	if err != nil {
		return "", oplog.Coded("story.sort_key", err)
	}
	if err := s.q.InsertStory(ctx, store.InsertStoryParams{
		WorkID: work, Status: p.Status, BannerArc: int16(p.Arc), BannerSortKey: end,
		StoryPeriodID: strOrNil(p.Period), PlacementVolume: smallOrNil(p.Placement),
		SourceTypeID: strOrNil(p.Source), CampID: camp, FocusNote: strOrNil(p.FocusNote),
		RatingNote: strOrNil(p.NoteUnscored), LibraryStory: pagesOrNil(p.Library), LibraryPages: p.LibraryPages,
		ToConfirm: p.ToConfirm,
	}); err != nil {
		return "", oplog.Coded("story.insert", err)
	}
	if err := s.LogInsert(ctx, "core.side_story", work); err != nil {
		return "", err
	}
	if err := s.links(ctx, work, "character", p.People, listed); err != nil {
		return "", err
	}
	if err := s.links(ctx, work, "location", p.Places, listed); err != nil {
		return "", err
	}
	return work, s.ratings(ctx, work, p.Ratings)
}

// SaveStory writes the plan's changed fields to a locked story.
func SaveStory(ctx context.Context, s *Save, work string, p views.FormPlan, listed func(string) bool) error {
	row, err := s.q.GetStoryFormRow(ctx, work)
	if err != nil {
		return oplog.Coded("story.read", err)
	}
	c := p.Changed

	title, pages, publication, notes := row.Title, row.Pages, row.PublicationID, row.Notes
	if c["name"] {
		title = &p.Name
	}
	if c["pages"] {
		pages = pagesOrNil(p.Pages)
	}
	if c["book"] {
		if publication, err = s.book(ctx, p.Book); err != nil {
			return err
		}
	}
	if c["notes"] {
		notes = strOrNil(p.Notes)
	}
	workFields := Changed(
		Field{Name: "title", Old: row.Title, New: title},
		Field{Name: "pages", Old: pagesText(row.Pages), New: pagesText(pages)},
		Field{Name: "publication_id", Old: row.PublicationID, New: publication},
		Field{Name: "notes", Old: row.Notes, New: notes},
	)
	if len(workFields) > 0 {
		if err := s.q.UpdateStoryWork(ctx, store.UpdateStoryWorkParams{
			Title: title, Pages: pages, PublicationID: publication, Notes: notes, WorkID: work,
		}); err != nil {
			return nameError("story.update_work", err)
		}
		if err := s.Log(ctx, "core.work", work, workFields); err != nil {
			return err
		}
	}

	status, arc, sortKey := row.Status, row.BannerArc, row.BannerSortKey
	period, placement, source := row.StoryPeriodID, row.PlacementVolume, row.SourceTypeID
	camp, focus := row.CampID, row.FocusNote
	unscored := row.RatingNote
	if c["status"] {
		status = p.Status
	}
	if c["arc"] && int(arc) != p.Arc {
		arc = int16(p.Arc)
		if sortKey, err = s.q.NextBannerSortKey(ctx, arc); err != nil {
			return oplog.Coded("story.sort_key", err)
		}
	}
	if c["period"] {
		period = strOrNil(p.Period)
	}
	if c["placement"] {
		placement = smallOrNil(p.Placement)
	}
	if c["source"] {
		source = strOrNil(p.Source)
	}
	if c["camp"] {
		camp = nil
		if p.Camp != nil {
			id, err := s.entity(ctx, "camp", *p.Camp)
			if err != nil {
				return err
			}
			camp = &id
		}
	}
	if c["focusNote"] {
		focus = strOrNil(p.FocusNote)
	}
	if c["noteUnscored"] {
		unscored = strOrNil(p.NoteUnscored)
	}
	// The library (phase 39.2): a story that is one by its name alone keeps the
	// link under a new name, and a number typed here is his own from now on.
	library, libraryPages := row.LibraryStory, row.LibraryPages
	if c["name"] && library == nil {
		library = pagesOrNil(p.Library)
	}
	if c["pages"] {
		libraryPages = false
	}
	storyFields := Changed(
		Field{Name: "status", Old: &row.Status, New: &status},
		Field{Name: "banner_arc", Old: smallText(&row.BannerArc), New: smallText(&arc)},
		Field{Name: "banner_sort_key", Old: &row.BannerSortKey, New: &sortKey},
		Field{Name: "story_period_id", Old: row.StoryPeriodID, New: period},
		Field{Name: "placement_volume", Old: smallText(row.PlacementVolume), New: smallText(placement)},
		Field{Name: "source_type_id", Old: row.SourceTypeID, New: source},
		Field{Name: "camp_id", Old: row.CampID, New: camp},
		Field{Name: "focus_note", Old: row.FocusNote, New: focus},
		Field{Name: "rating_note", Old: row.RatingNote, New: unscored},
		Field{Name: "library_story", Old: pagesText(row.LibraryStory), New: pagesText(library)},
		Field{Name: "library_pages", Old: yesNo(row.LibraryPages), New: yesNo(libraryPages)},
	)
	if len(storyFields) > 0 {
		if err := s.q.UpdateStoryForm(ctx, store.UpdateStoryFormParams{
			Status: status, BannerArc: arc, BannerSortKey: sortKey, StoryPeriodID: period,
			PlacementVolume: placement, SourceTypeID: source, CampID: camp, FocusNote: focus,
			RatingNote: unscored, LibraryStory: library, LibraryPages: libraryPages, WorkID: work,
		}); err != nil {
			return oplog.Coded("story.update", err)
		}
		if err := s.Log(ctx, "core.side_story", work, storyFields); err != nil {
			return err
		}
	}

	if c["people"] {
		if err := s.links(ctx, work, "character", p.People, listed); err != nil {
			return err
		}
	}
	if c["places"] {
		if err := s.links(ctx, work, "location", p.Places, listed); err != nil {
			return err
		}
	}
	return s.ratings(ctx, work, p.Ratings)
}

// ConfirmLocked confirms a story that is locked already, if it isn't yet: the
// "and confirm" of a form's save, in the same transaction.
func ConfirmLocked(ctx context.Context, s *Save, work string) error {
	row, err := s.q.LockSideStoryConfirm(ctx, work)
	if err != nil {
		return oplog.Coded("story.lock", err)
	}
	if row.Confirmed {
		return nil
	}
	done, err := s.q.ConfirmSideStory(ctx, work)
	if err != nil {
		return oplog.Coded("story.confirm", err)
	}
	return s.Log(ctx, "core.side_story", work, []Field{{Name: "confirmed_at", New: &done.ConfirmedAt}})
}
