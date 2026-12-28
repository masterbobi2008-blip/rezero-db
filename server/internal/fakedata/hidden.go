package fakedata

import (
	"context"
	"fmt"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// HiddenTables are the tables RemoveHidden and RewriteHidden change. The
// differential test switches their triggers off around the change (as
// their owner, inside its own transaction), so a row it touches keeps its
// version: the "without" world is then the same rows, as if what's hidden
// had never been stored (phase 10).
var HiddenTables = []string{
	"core.work_entity", "core.side_story", "core.entity_alias", "core.entity",
	"core.chapter_map", "core.chapter_part", "core.arc", "core.story_period",
	"core.library_story", "core.library_chapter", "core.library_pdf", "core.library_text",
}

// RemoveHidden takes away everything the reveal rules hide at the made-up
// position: people, places and camps met later or hidden by hand (with
// their aliases, their links to stories and any story's camp), chapter
// titles not reached, prepared books he can't know about, arc and story-period names past the position, and the
// library's stories, chapters, PDFs and notes not unlocked (phase 39.2).
// What's shown stays as it was. The made-up data marks each of those with a
// canary, so the canary is what tells them apart (D8, phase 10: the
// differential test). Run it inside a transaction.
func RemoveHidden(ctx context.Context, db store.DBTX) error {
	q := store.New(db)
	steps := []func(context.Context, string) error{
		q.DeleteHiddenLinks,
		q.ClearHiddenCamps,
		q.DeleteHiddenAliases,
		q.DeleteHiddenEntities,
		q.DeleteHiddenPreparedBooks,
		q.ClearHiddenTitles,
		q.ClearHiddenArcNames,
		q.ClearHiddenPeriodNames,
		q.DeleteHiddenLibraryTexts,
		q.DeleteHiddenLibraryPDFs,
		q.DeleteHiddenLibraryChapters,
		q.DeleteHiddenLibraryStories,
	}
	for _, step := range steps {
		if err := step(ctx, Canary); err != nil {
			return fmt.Errorf("remove the hidden rows: %w", err)
		}
	}
	return nil
}

// RewriteHidden gives every hidden value a different text, longer and
// sorting before the shown names, still carrying its canary. An answer that
// depends on a hidden value's length, order or hash then changes (phase
// 10). Run it inside a transaction.
func RewriteHidden(ctx context.Context, db store.DBTX) error {
	q := store.New(db)
	steps := []func(context.Context, string) error{
		q.RewriteHiddenNames,
		q.RewriteHiddenAliases,
		q.RewriteHiddenPreparedBooks,
		q.RewriteHiddenTitles,
		q.RewriteHiddenArcNames,
		q.RewriteHiddenPeriodNames,
		q.RewriteHiddenLibraryTexts,
		q.RewriteHiddenLibraryPDFs,
		q.RewriteHiddenLibraryChapters,
		q.RewriteHiddenLibraryStories,
	}
	for _, step := range steps {
		if err := step(ctx, Canary); err != nil {
			return fmt.Errorf("rewrite the hidden values: %w", err)
		}
	}
	return nil
}
