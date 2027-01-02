package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

// Everything the views read, asked in one trip to the database (phase 78, Part
// 3). Asked one after the other, the same queries cost a trip each, and a trip
// from the laptop to Neon takes about 35 ms: over a second for every page.

// viewQueries are the questions, in the order views.LoadFrom reads the answers.
// A query it needs that isn't here fails with ErrNotAsked, so a test finds it.
func viewQueries(trashDays int32) *pgx.Batch {
	b := &pgx.Batch{}
	for _, sql := range []string{
		getSettings,
		listArcs, listStoryPeriods, listSourceTypes, listSpines, listExSpines, listVolumes, listPublications,
		listWorks, listSideStories,
		listEntities, listEntityAliases, listWorkEntities, listWorkAttachments, listAttachedFiles,
		listSessions,
	} {
		b.Queue(sql)
	}
	b.Queue(listTrash, trashDays)
	for _, sql := range []string{
		listQueue, listChapterMaps, listChapterParts,
		listRubricVersions, listRubricComponents, listRubricItems,
		listRatingValues, listRatings,
		listLibraryStories, listLibraryChapters, listLibraryPDFs, listLibraryTexts,
	} {
		b.Queue(sql)
	}
	return b
}

// ErrNotAsked means a query was read that viewQueries doesn't ask, or in
// another order.
var ErrNotAsked = errors.New("store: this query wasn't asked together with the others")

// ForViews asks every question of the views at once. The Queries it returns read
// the answers, in the order they were asked; call done when they are read. Where
// questions can't be asked together (no real connection behind it), they are
// asked one by one as before.
func (q *Queries) ForViews(ctx context.Context, trashDays int32) (all *Queries, done func() error) {
	db, ok := q.db.(interface {
		SendBatch(context.Context, *pgx.Batch) pgx.BatchResults
	})
	if !ok {
		return q, func() error { return nil }
	}
	b := viewQueries(trashDays)
	t := &together{DBTX: q.db, asked: b.QueuedQueries, answers: db.SendBatch(ctx, b)}
	return New(t), t.answers.Close
}

// together hands out a batch's answers to the generated functions.
type together struct {
	DBTX
	asked   []*pgx.QueuedQuery
	answers pgx.BatchResults
}

// upTo skips the answers nobody read (an empty library has no chapters to read)
// and says whether the next one is the query's.
func (t *together) upTo(sql string) bool {
	for i, q := range t.asked {
		if q.SQL != sql {
			continue
		}
		for range i {
			if rows, err := t.answers.Query(); err == nil {
				rows.Close()
			}
		}
		t.asked = t.asked[i+1:]
		return true
	}
	return false
}

func (t *together) Query(_ context.Context, sql string, _ ...any) (pgx.Rows, error) {
	if !t.upTo(sql) {
		return nil, ErrNotAsked
	}
	return t.answers.Query()
}

func (t *together) QueryRow(_ context.Context, sql string, _ ...any) pgx.Row {
	if !t.upTo(sql) {
		return notAsked{}
	}
	return t.answers.QueryRow()
}

type notAsked struct{}

func (notAsked) Scan(...any) error { return ErrNotAsked }
