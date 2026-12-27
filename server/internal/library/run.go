package library

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/reference"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// URLVariable holds rezero_library's connection string.
const URLVariable = "LIBRARY_DATABASE_URL"

// Result is what a run did, counts only.
type Result struct {
	Check                   bool
	Position                int
	Plan                    Plan
	Links                   Links
	Before                  int // library rows before
	ByName, Picked, Showing int // his stories that are library stories, and library stories that may show
}

// ReadHave reads the database's library.
func ReadHave(ctx context.Context, q *store.Queries) (Have, error) {
	h := Have{
		Stories: map[int]store.ListLibraryStoriesRow{}, Chapters: map[int][]store.CoreLibraryChapter{},
		PDFs: map[int]map[int]store.ListLibraryPDFsRow{}, Texts: map[textKey]string{},
	}
	stories, err := q.ListLibraryStories(ctx)
	if err != nil {
		return h, reference.Guarded(err)
	}
	for _, r := range stories {
		h.Stories[int(r.Number)] = r
	}
	chapters, err := q.ListLibraryChapters(ctx)
	if err != nil {
		return h, reference.Guarded(err)
	}
	for _, r := range chapters {
		h.Chapters[int(r.Story)] = append(h.Chapters[int(r.Story)], r)
	}
	pdfs, err := q.ListLibraryPDFs(ctx)
	if err != nil {
		return h, reference.Guarded(err)
	}
	for _, r := range pdfs {
		n := int(r.Story)
		if h.PDFs[n] == nil {
			h.PDFs[n] = map[int]store.ListLibraryPDFsRow{}
		}
		h.PDFs[n][small(r.StepArc)] = r
	}
	texts, err := q.ListLibraryTexts(ctx)
	if err != nil {
		return h, reference.Guarded(err)
	}
	for _, r := range texts {
		h.Texts[textKey{int(r.Story), int(r.Chapter), int(r.Position), r.Kind}] = r.Text
	}
	h.Rows = len(stories) + len(chapters) + len(pdfs) + len(texts)
	return h, nil
}

func arcOrNil(n int) *int16 {
	if n == 0 {
		return nil
	}
	v := int16(n)
	return &v
}

func textOrNil(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// Write adds a plan's rows. The login can do nothing else (migration 00018).
func Write(ctx context.Context, q *store.Queries, p Plan) error {
	for _, s := range p.Stories {
		kind := "short"
		if len(s.Chapters) > 0 {
			kind = "chapters"
		}
		if err := q.InsertLibraryStory(ctx, store.InsertLibraryStoryParams{
			Number: int32(s.Number), Title: s.Title, Arc: arcOrNil(s.Arc), Kind: kind,
			Translation: s.Translation, AppTitle: textOrNil(s.AppTitle),
		}); err != nil {
			return reference.Guarded(err)
		}
	}
	for _, c := range p.Chapters {
		if err := q.InsertLibraryChapter(ctx, store.InsertLibraryChapterParams{
			Story: int32(c.Story), Position: int32(c.Position), Title: c.Title, UnlockArc: arcOrNil(c.Arc),
		}); err != nil {
			return reference.Guarded(err)
		}
	}
	for _, x := range p.PDFs {
		starts := make([]int32, len(x.Starts))
		for i, n := range x.Starts {
			starts[i] = int32(n)
		}
		if err := q.InsertLibraryPDF(ctx, store.InsertLibraryPDFParams{
			Story: int32(x.Story), StepArc: arcOrNil(x.Arc), Chapters: int32(x.Chapters), Pages: int32(x.Pages),
			Estimate: x.Estimate, Starts: starts, Sha256: textOrNil(x.SHA256), DriveID: textOrNil(x.DriveID),
		}); err != nil {
			return reference.Guarded(err)
		}
	}
	for _, t := range p.Texts {
		if err := q.InsertLibraryText(ctx, store.InsertLibraryTextParams{
			Story: int32(t.Story), Kind: t.Kind, Chapter: int32(t.Chapter), Position: int32(t.Position), Text: t.Text.Text,
		}); err != nil {
			return reference.Guarded(err)
		}
	}
	return nil
}

// Snapshot is what an import must not change: every answer the app gives when
// the library is left out, the golden checks' numbers with it, and the side
// content list with it (unless a picked story's pages may grow).
type Snapshot struct {
	bare  []views.ViewAnswer
	facts views.AppFacts
	list  []byte
	grows bool
	world *views.World
}

func snapshot(ctx context.Context, q *store.Queries, now time.Time) (Snapshot, error) {
	d, err := views.LoadFrom(ctx, q)
	if err != nil {
		return Snapshot{}, reference.Guarded(err)
	}
	var s Snapshot
	for _, story := range d.Stories {
		s.grows = s.grows || story.LibraryPages
	}
	s.world = views.Build(d, now)
	s.facts = s.world.AppFacts()
	if s.list, err = json.Marshal(s.world.SideContent()); err != nil {
		return Snapshot{}, fail("verify.failed", "", 0)
	}
	bare := *d
	bare.Library = nil
	if s.bare, err = views.Build(&bare, now).EveryView(); err != nil {
		return Snapshot{}, fail("verify.failed", "", 0)
	}
	return s, nil
}

func (s Snapshot) same(o Snapshot) bool {
	if len(s.bare) != len(o.bare) || !reflect.DeepEqual(s.facts, o.facts) || (!s.grows && !bytes.Equal(s.list, o.list)) {
		return false
	}
	for i, a := range s.bare {
		if a.Route != o.bare[i].Route || !bytes.Equal(a.JSON, o.bare[i].JSON) {
			return false
		}
	}
	return true
}

// Run adds what is missing in one transaction, checks its own work, and
// commits (or, for a check, rolls back). Before it commits it proves two
// things, and any failure undoes everything:
//  1. a second plan against the new state adds nothing;
//  2. everything of his is as it was: every answer without the library's
//     additions, the golden checks' numbers and the side content list.
func Run(ctx context.Context, db database.DB, src Source, check bool, now time.Time) (Result, error) {
	res := Result{Check: check, Links: src.Links}
	res.Links.IDs = nil
	tx, err := db.Begin(ctx)
	if err != nil {
		return res, reference.Guarded(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)

	have, err := ReadHave(ctx, q)
	if err != nil {
		return res, err
	}
	res.Before = have.Rows
	before, err := snapshot(ctx, q, now)
	if err != nil {
		return res, err
	}
	res.Plan = Compute(have, src)
	if err := Write(ctx, q, res.Plan); err != nil {
		return res, err
	}

	after, err := ReadHave(ctx, q)
	if err != nil {
		return res, err
	}
	if again := Compute(after, src); again.Added() != 0 {
		return res, fail("verify.not_stable", "", 0)
	}
	now2, err := snapshot(ctx, q, now)
	if err != nil {
		return res, err
	}
	if !before.same(now2) {
		return res, fail("verify.his_stories_changed", "", 0)
	}
	res.Position = now2.world.Position()
	res.ByName, res.Picked, res.Showing = now2.world.LibraryCounts()

	if check {
		return res, nil // the deferred rollback undoes it all
	}
	rows, written := int32(len(src.Stories)), int32(res.Plan.Added())
	err = q.InsertLibraryJobRun(ctx, store.InsertLibraryJobRunParams{
		Status: "succeeded", RowsRead: &rows, RowsWritten: &written, Report: strings.Join(res.Lines(), "\n"),
	})
	if err != nil {
		return res, reference.Guarded(err)
	}
	return res, reference.Guarded(tx.Commit(ctx))
}

// RecordFailure writes a failed run's one line, a code only.
func RecordFailure(ctx context.Context, db database.DB, cause error) error {
	tx, err := db.Begin(ctx)
	if err != nil {
		return reference.Guarded(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	zero := int32(0)
	err = store.New(tx).InsertLibraryJobRun(ctx, store.InsertLibraryJobRunParams{
		Status: "failed", RowsRead: &zero, RowsWritten: &zero, Report: "failed: " + reference.Guarded(cause).Error(),
	})
	if err != nil {
		return reference.Guarded(err)
	}
	return reference.Guarded(tx.Commit(ctx))
}

// Lines is the report: counts only. It is printed, saved and kept in
// ops.job_run, which reveal doesn't filter.
func (r Result) Lines() []string {
	c := r.Plan.Counts
	mode := "import"
	if r.Check {
		mode = "check (rolled back, nothing written)"
	}
	links := fmt.Sprintf("Drive links: %d PDFs in drive-links.csv, %d names listed twice (left out); %d of %d PDFs have a link now.",
		r.Links.Rows, r.Links.Twice, c.Linked, c.PDFs)
	if r.Links.Missing {
		links = fmt.Sprintf("Drive links: there is no drive-links.csv; %d of %d PDFs have a link.", c.Linked, c.PDFs)
	}
	out := []string{
		fmt.Sprintf("Story library: %s, reading position Volume %d finished.", mode, r.Position),
		fmt.Sprintf("In the files: %d stories, %d chapters, %d PDFs (%d estimates), %d notes, %d credits.",
			c.Stories, c.Chapters, c.PDFs, c.Estimates, c.Notes, c.Credits),
		fmt.Sprintf("In the database before: %d rows; %d of the stories were there.", r.Before, c.Known),
		fmt.Sprintf("Added: %d stories, %d chapters, %d PDF rows (%d of them a new version of one that was there), %d notes and credits.",
			len(r.Plan.Stories), len(r.Plan.Chapters), len(r.Plan.PDFs), c.Pages, len(r.Plan.Texts)),
		fmt.Sprintf("Different in the files and left as they are: %d stories' title, translation or name in the app; %d notes; %d stories whose arc or old chapters changed (nothing of those was added).",
			c.Renamed, c.Reworded, c.Moved),
		links,
		fmt.Sprintf("Your stories that are library stories: %d of the %d the list says were in the app, %d picked from the library.", r.ByName, c.InApp, r.Picked),
		fmt.Sprintf("Library stories that may show at this position: %d.", r.Showing),
	}
	if r.Check {
		return append(out, "CHECK DONE: nothing was written.")
	}
	return append(out, "PASS: committed; a second import adds 0, and your stories, lists, stats and golden checks are as they were.")
}
