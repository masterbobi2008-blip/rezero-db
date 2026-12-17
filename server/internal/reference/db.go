package reference

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// Guarded reduces any error to an *Error that holds no text from the
// database or the files: a database error keeps only its SQLSTATE and the
// constraint's name (its message quotes the row). Everything the loader
// prints or records about a failure goes through here.
func Guarded(err error) error {
	if err == nil {
		return nil
	}
	var known *Error
	if errors.As(err, &known) {
		return known
	}
	var pg *pgconn.PgError
	if errors.As(err, &pg) {
		return &Error{Code: "db." + pg.Code, Constraint: pg.ConstraintName}
	}
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return &Error{Code: "db.timeout"}
	}
	return &Error{Code: "db.failed"}
}

// Source is everything read from the files.
type Source struct {
	Master   []MasterRow    // the two master lists
	Research []MasterRow    // the research file's character and location sections
	Maps     []ResearchMap  // the research file's chapter maps
	Notes    MapNotes       // what the maps reader left out, for the report
	Kinds    map[string]int // the file's parts by kind, for the report
}

// Listed is how many people and places reveal lists (the App data section's
// two numbers).
type Listed struct{ Characters, Places int }

// Result is what a run did, counts only.
type Result struct {
	Check              bool
	Position           int // the last finished volume
	Before             Listed
	After              Listed
	Plan               Plan
	Notes              MapNotes
	FileKinds, DBKinds map[string]int // parts by kind (structural words), file and database
	Rows               int            // rows read from the files
}

// ReadState reads what the plan is made against.
func ReadState(ctx context.Context, q *store.Queries) (State, error) {
	st := State{VolumeWork: map[int]string{}, MappedWorks: map[string]bool{}}
	ents, err := q.RefListEntities(ctx)
	if err != nil {
		return st, Guarded(err)
	}
	aliases, err := q.RefListAliases(ctx)
	if err != nil {
		return st, Guarded(err)
	}
	byEntity := map[string][]string{}
	for _, a := range aliases {
		byEntity[a.EntityID] = append(byEntity[a.EntityID], a.Alias)
	}
	for _, e := range ents {
		h := HaveEntity{ID: e.ID, Kind: e.Kind, Name: e.Name, Aliases: byEntity[e.ID]}
		if e.FirstVolume != nil {
			h.FirstVolume = int(*e.FirstVolume)
		}
		st.Entities = append(st.Entities, h)
	}
	maps, err := q.RefListMaps(ctx)
	if err != nil {
		return st, Guarded(err)
	}
	for _, m := range maps {
		st.Maps = append(st.Maps, HaveMap{Key: m.ResearchKey, PartCount: int(m.PartCount)})
	}
	mapped, err := q.RefListMappedWorks(ctx)
	if err != nil {
		return st, Guarded(err)
	}
	for _, w := range mapped {
		if w != nil {
			st.MappedWorks[*w] = true
		}
	}
	vols, err := q.RefListVolumeWorks(ctx)
	if err != nil {
		return st, Guarded(err)
	}
	for _, v := range vols {
		st.VolumeWork[int(v.Number)] = v.WorkID
	}
	return st, nil
}

// Write inserts a plan's rows: names with their aliases, then maps with their
// parts. It only inserts (the login can do nothing else, migration 00015).
func Write(ctx context.Context, q *store.Queries, p Plan) error {
	for _, e := range p.Entities {
		var volume *int16
		if e.FirstVolume > 0 {
			v := int16(e.FirstVolume)
			volume = &v
		}
		id, err := q.RefInsertEntity(ctx, store.RefInsertEntityParams{Kind: e.Kind, Name: e.Name, FirstVolume: volume})
		if err != nil {
			return Guarded(err)
		}
		for i, a := range e.Aliases {
			if err := q.RefInsertAlias(ctx, store.RefInsertAliasParams{EntityID: id, Alias: a, Position: int32(i)}); err != nil {
				return Guarded(err)
			}
		}
	}
	for _, m := range p.Maps {
		var work *string
		if m.WorkID != "" {
			work = &m.WorkID
		}
		id, err := q.RefInsertChapterMap(ctx, store.RefInsertChapterMapParams{
			WorkID: work, TrackChapters: m.WorkID != "", ResearchKey: m.Key, ResearchName: textOrNil(m.Name),
		})
		if err != nil {
			return Guarded(err)
		}
		for i, part := range m.Parts {
			var number *int32
			if part.Number != nil {
				n := int32(*part.Number)
				number = &n
			}
			err := q.RefInsertChapterPart(ctx, store.RefInsertChapterPartParams{
				ChapterMapID: id, Position: int32(i), Kind: part.Kind,
				Number: number, Label: textOrNil(part.Label), Title: textOrNil(part.Title),
			})
			if err != nil {
				return Guarded(err)
			}
		}
	}
	return nil
}

func textOrNil(s string) *string {
	if len(s) == 0 {
		return nil
	}
	return &s
}

// world loads everything the views read and works it out for now.
func world(ctx context.Context, q *store.Queries, now time.Time) (*views.World, error) {
	d, err := views.LoadFrom(ctx, q)
	if err != nil {
		return nil, Guarded(err)
	}
	return views.Build(d, now), nil
}

// Run reads the files' rows against the database, adds what is missing in
// one transaction, checks its own work, and commits (or, for a check, rolls
// back). Before it commits it proves three things, and any failure undoes
// everything:
//  1. a second plan against the new state adds nothing;
//  2. the database holds exactly the old rows plus the planned ones;
//  3. reveal lists exactly the new names whose first volume is already
//     finished, so nothing hidden became visible.
func Run(ctx context.Context, db database.DB, src Source, check bool, now time.Time) (Result, error) {
	res := Result{Check: check, Notes: src.Notes, FileKinds: src.Kinds, Rows: len(src.Master) + len(src.Research) + len(src.Maps)}
	tx, err := db.Begin(ctx)
	if err != nil {
		return res, Guarded(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)

	before, err := ReadState(ctx, q)
	if err != nil {
		return res, err
	}
	w0, err := world(ctx, q, now)
	if err != nil {
		return res, err
	}
	facts0 := w0.AppFacts()
	res.Position = w0.Position()
	res.Before = Listed{facts0.ListedCharacters, facts0.ListedPlaces}
	before.Position, before.Listed = res.Position, w0.ListedIDs()
	kinds, err := q.RefCountPartKinds(ctx)
	if err != nil {
		return res, Guarded(err)
	}
	res.DBKinds = map[string]int{}
	for _, k := range kinds {
		res.DBKinds[k.Kind] = int(k.Parts)
	}

	plan, err := Compute(before, src.Master, src.Research, src.Maps)
	if err != nil {
		return res, err
	}
	res.Plan = plan
	if err := Write(ctx, q, plan); err != nil {
		return res, err
	}

	// 1 and 2: read it back.
	after, err := ReadState(ctx, q)
	if err != nil {
		return res, err
	}
	after.Position, after.Listed = res.Position, before.Listed
	again, err := Compute(after, src.Master, src.Research, src.Maps)
	if err != nil {
		return res, err
	}
	if again.Added() != 0 || len(after.Entities) != len(before.Entities)+len(plan.Entities) ||
		len(after.Maps) != len(before.Maps)+len(plan.Maps) {
		return res, fail("verify.not_stable", "", 0, "")
	}

	// 3: only names whose volume is finished may have become listed.
	w1, err := world(ctx, q, now)
	if err != nil {
		return res, err
	}
	facts1 := w1.AppFacts()
	res.After = Listed{facts1.ListedCharacters, facts1.ListedPlaces}
	want := res.Before
	for _, e := range plan.Entities {
		if e.FirstVolume > 0 && e.FirstVolume <= res.Position {
			if e.Kind == KindCharacter {
				want.Characters++
			} else {
				want.Places++
			}
		}
	}
	if res.After != want {
		return res, fail("verify.listed_changed", "", 0, "")
	}

	if check {
		return res, nil // the deferred rollback undoes it all
	}
	rows, written := int32(res.Rows), int32(plan.Added())
	err = q.RefInsertJobRun(ctx, store.RefInsertJobRunParams{
		Status: "succeeded", RowsRead: &rows, RowsWritten: &written, Report: res.Report(),
	})
	if err != nil {
		return res, Guarded(err)
	}
	return res, Guarded(tx.Commit(ctx))
}

// RecordFailure writes a failed run's one line to ops.job_run in a
// transaction of its own (the run's was rolled back). The report holds the
// error's code and where, never a value.
func RecordFailure(ctx context.Context, db database.DB, cause error) error {
	tx, err := db.Begin(ctx)
	if err != nil {
		return Guarded(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	zero := int32(0)
	err = store.New(tx).RefInsertJobRun(ctx, store.RefInsertJobRunParams{
		Status: "failed", RowsRead: &zero, RowsWritten: &zero, Report: "failed: " + Guarded(cause).Error(),
	})
	if err != nil {
		return Guarded(err)
	}
	return Guarded(tx.Commit(ctx))
}
