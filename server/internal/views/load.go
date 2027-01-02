// Package views builds the API's read views (D8 A2, phase 9): one ready-made
// answer per page, every number worked out by the rules engine and every
// name, cover and chapter title decided by the reveal package.
//
// A request loads everything once (Load), in one trip and one read-only snapshot
// of the database, and works it out for today (Build). Nothing is stored or cached
// (D7). The library is small (about 363 entries at the end), so reading it
// whole is cheaper than many small queries on a sleeping Neon branch.
//
// The rule that keeps spoilers out: a name, cover, chapter title, arc name
// or period name reaches an answer only through the World's reveal.Gate.
// Unmet names leave no trace, not even a count (phase 5, 1a). The tests
// build every view from the made-up data and fail on any CANARY# marker.
package views

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Data is every row the views read, turned into plain Go values.
type Data struct {
	Settings    Settings
	Arcs        []Arc
	Periods     map[string]Period // by ID
	SourceTypes map[string]string // ID → name
	SourceOrder []string          // their IDs, in the list's order
	Volumes     []Volume          // by number
	EXSpines    map[int]string    // an EX volume's number → its spine picture's ID
	Books       map[string]Book   // by ID
	Works       map[string]Work   // every work but main volumes, by ID
	Stories     []Story           // in banner order
	Entities    []Entity          // by kind, then name
	Links       map[string][]Link // work ID → its people and places, in order
	Files       map[string][]File // work ID → its attached files, in order
	Sessions    []Session         // in log order
	Trash       []Trashed         // deleted sessions, latest deleted first
	Queue       []QueueEntry      // in queue order
	Maps        map[string]Map    // work ID → its chapter map (parked maps left out)
	Parked      []ParkedMap       // prepared books not attached to anything (phase 47)
	Rubrics     []Rubric
	Ratings     map[string][]Rating // work ID → its ratings
	Library     []LibraryStory      // the story library, by number (phase 39.2)
}

// Settings is the settings row's part the views use.
type Settings struct {
	ID            string
	Version       int
	JourneyStart  calendar.Date
	PlanningPace  decimal.NullDecimal
	StatsFromDay  int
	ListDensity   string
	ShowAllCovers bool
	// EnglishVolumes is how many volumes are out in English (30): the Volumes page lists those.
	EnglishVolumes int
}

// Arc is an arc; Name is empty until loaded (seeds hold none, phase 7).
type Arc struct {
	Number int
	Name   string
}

// Period is a story period.
type Period struct {
	Name    string
	Kind    string // prequel, arc, interlude, if_route
	SortKey decimal.Decimal
}

// Volume is a main volume with its work's facts.
type Volume struct {
	Number, Arc   int
	Work          string
	Pages         int // 0 when unknown
	FirstTextPage int
	Book          string // its publication's ID
	SpineFile     string // its spine picture's ID; empty when none
	Notes         string
}

// Book is a publication.
type Book struct {
	ID, Name, SourceType string
	Number               int // its place among its kind (EX volume 1); 0 when none
	CameWith             int
	HasCover             bool
	CoverFile            string // its ID; empty when none
	Edition              string
}

// Work is a side story's or an "other" work's own facts.
type Work struct {
	ID, Kind, Title string
	Pages           int
	FirstTextPage   int
	Book            string
	Notes           string
}

// Story is a side story's facts.
type Story struct {
	Work                   string
	Version                int
	Status                 string // the database's value: upcoming, reading…
	BannerArc              int
	Period                 string // its ID; empty when none
	Placement, ReadAfter   int
	ReadNone               bool   // "no volume", chosen by hand (phase 45)
	SourceType             string // its ID
	Camp                   string // its entity ID
	FocusNote, RatingNote  string
	Confirmed, HasOwnCover bool
	CoverFile              string // its own cover's ID; empty when none
	Library                int    // the library story it was picked from; 0 for none
	LibraryPages           bool   // its pages are the library's, not his own number
}

// Entity is a character, place or camp, with its aliases.
type Entity struct {
	ID, Kind, Name string
	Aliases        []string
	FirstVolume    int
	Visibility     string
	FromMasterList bool
	Seeded         bool // one of the five camps that were there from the start
}

// Link is a person or place in a work.
type Link struct {
	Entity string
	Kind   string // character or location
	Role   string // main or supporting (characters only)
}

// File is an attached file's details (never its storage key).
type File struct {
	ID, Name, Type string
	Size           int64
	Added          calendar.Date // the Sofia day it was attached
}

// Session is a logged session.
type Session struct {
	ID              string
	Date            calendar.Date
	Work            string
	From, To        int
	Reread, Guessed bool
	Note            string
	Version         int
}

// Trashed is a deleted session waiting in the Trash (phase 28): the Trash
// lists only what was deleted within store.TrashDays, latest first. It
// counts in no sum.
type Trashed struct {
	ID        string
	Version   int
	Work      string
	From, To  int
	DeletedOn calendar.Date // the Sofia day it was deleted
}

// QueueEntry is one queue item.
type QueueEntry struct {
	ID            string
	Key           decimal.Decimal // its place (D6)
	Work          string
	Heading       string
	PagesOverride int
	Note          string
}

// Map is a work's chapter map.
type Map struct {
	ID          string // empty for one made from the library
	Track       bool
	FromLibrary bool // made from the library's chapters, not stored (phase 39.2)
	Parts       []Part
}

// Part is a stored chapter part.
type Part struct {
	ID            string
	Version       int    // rises with every change to the part
	Position      int    // its stored place, in order but not always 0, 1, 2
	Kind          string // prologue, chapter, interlude, epilogue, other
	Number, Start int
	Label, Title  string
}

// ParkedMap is a prepared book: a chapter map from the research file that
// belongs to no volume or story yet. It shows nothing, and even its name shows
// only when it is the name of a story or book in the app (phase 47).
type ParkedMap struct {
	ID, Name string
	Parts    []Part
}

// Rubric is a rubric version with its components.
type Rubric struct {
	ID, Code, Name, Status, Formula string
	Decimals                        int32
	Version                         int
	Definition                      string // its text, for a version without items
	Introduced                      calendar.Date
	Components                      []Component
}

// Component is a rubric component, a "part" on the page: its items (phase 60)
// are what its bar is made of; a part without items shows its text.
type Component struct {
	ID, Code, Name, Role string
	Min, Max             decimal.Decimal
	Version              int
	Definition, Note     string
	Items                []RubricItem
}

// RubricItem is one item of a part and what it is worth.
type RubricItem struct {
	Name  string
	Worth decimal.Decimal
}

// Rating is a work's rating on one rubric version.
type Rating struct {
	ID      string
	Rubric  string // the version's ID
	RatedOn calendar.Date
	Values  map[string]decimal.Decimal // component ID → value
	Note    string                     // about the rating
}

// ErrNoSettings means the database has no settings row: it isn't migrated.
var ErrNoSettings = errors.New("views: no settings row")

// Load reads every row the views need in one read-only snapshot, so the
// answer is consistent even while a save runs.
func Load(ctx context.Context, pool database.DB) (*Data, error) {
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, oplog.Coded("views.begin", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	d, err := LoadFrom(ctx, store.New(tx))
	if err != nil {
		return nil, err
	}
	return d, tx.Commit(ctx)
}

// LoadFrom reads every row through q (a test passes its own transaction). Its
// queries are asked together, in one trip: a new one goes into store's
// viewQueries too, at its place in the order.
func LoadFrom(ctx context.Context, q *store.Queries) (*Data, error) {
	q, done := q.ForViews(ctx, store.TrashDays)
	d, err := loadAll(ctx, q)
	if err != nil {
		_ = done() // the error is the same one, and err says where it was read
		return nil, err
	}
	if err := done(); err != nil {
		return nil, oplog.Coded("views.read", err)
	}
	return d, nil
}

func loadAll(ctx context.Context, q *store.Queries) (*Data, error) {
	d := &Data{
		Periods: map[string]Period{}, SourceTypes: map[string]string{}, EXSpines: map[int]string{}, Books: map[string]Book{},
		Works: map[string]Work{}, Links: map[string][]Link{}, Files: map[string][]File{},
		Maps: map[string]Map{}, Ratings: map[string][]Rating{},
	}
	steps := []struct {
		code string
		run  func() error
	}{
		{"views.settings", func() error { return d.loadSettings(ctx, q) }},
		{"views.story_world", func() error { return d.loadStoryWorld(ctx, q) }},
		{"views.works", func() error { return d.loadWorks(ctx, q) }},
		{"views.names", func() error { return d.loadNames(ctx, q) }},
		{"views.reading", func() error { return d.loadReading(ctx, q) }},
		{"views.rubrics", func() (err error) { d.Rubrics, err = RubricsFrom(ctx, q); return err }},
		{"views.ratings", func() error { return d.loadRatings(ctx, q) }},
		{"views.library", func() (err error) { d.Library, err = LibraryFrom(ctx, q); return err }},
	}
	for _, s := range steps {
		if err := s.run(); err != nil {
			return nil, oplog.Coded(s.code, err)
		}
	}
	return d, nil
}

func (d *Data) loadSettings(ctx context.Context, q *store.Queries) error {
	s, err := q.GetSettings(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNoSettings
	}
	if err != nil {
		return err
	}
	pace, ok, err := store.Decimal(s.PlanningPace)
	if err != nil {
		return err
	}
	d.Settings = Settings{
		ID: s.ID, Version: int(s.Version), JourneyStart: store.Date(s.JourneyStart),
		PlanningPace: decimal.NullDecimal{Decimal: pace, Valid: ok}, StatsFromDay: int(s.StatsFromDay),
		ListDensity: s.ListDensity, ShowAllCovers: s.ShowAllCovers,
		EnglishVolumes: int(s.EnglishVolumesReleased),
	}
	return nil
}

func (d *Data) loadStoryWorld(ctx context.Context, q *store.Queries) error {
	arcs, err := q.ListArcs(ctx)
	if err != nil {
		return err
	}
	for _, a := range arcs {
		d.Arcs = append(d.Arcs, Arc{Number: int(a.Number), Name: text(a.Name)})
	}
	periods, err := q.ListStoryPeriods(ctx)
	if err != nil {
		return err
	}
	for _, p := range periods {
		key, _, err := store.Decimal(p.SortKey)
		if err != nil {
			return err
		}
		d.Periods[p.ID] = Period{Name: text(p.Name), Kind: p.Kind, SortKey: key}
	}
	types, err := q.ListSourceTypes(ctx)
	if err != nil {
		return err
	}
	for _, t := range types {
		d.SourceTypes[t.ID] = t.Name
		d.SourceOrder = append(d.SourceOrder, t.ID)
	}
	spines, err := q.ListSpines(ctx)
	if err != nil {
		return err
	}
	spineOf := map[int16]string{}
	for _, s := range spines {
		spineOf[s.VolumeNumber] = s.FileID
	}
	exSpines, err := q.ListExSpines(ctx)
	if err != nil {
		return err
	}
	for _, s := range exSpines {
		d.EXSpines[int(s.Number)] = s.FileID
	}
	vols, err := q.ListVolumes(ctx)
	if err != nil {
		return err
	}
	for _, v := range vols {
		d.Volumes = append(d.Volumes, Volume{
			Number: int(v.Number), Arc: int(v.ArcNumber), Work: v.WorkID,
			Pages: num32(v.Pages), FirstTextPage: int(v.FirstTextPage), Book: text(v.PublicationID),
			SpineFile: spineOf[v.Number], Notes: text(v.Notes),
		})
	}
	books, err := q.ListPublications(ctx)
	if err != nil {
		return err
	}
	for _, b := range books {
		d.Books[b.ID] = Book{ID: b.ID, Name: b.Name, SourceType: b.SourceTypeID, Number: num32(b.Number), CameWith: num16(b.CameWithVolume), HasCover: b.HasCover, CoverFile: text(b.CoverFileID), Edition: text(b.Edition)}
	}
	return nil
}

func (d *Data) loadWorks(ctx context.Context, q *store.Queries) error {
	works, err := q.ListWorks(ctx)
	if err != nil {
		return err
	}
	for _, w := range works {
		d.Works[w.ID] = Work{
			ID: w.ID, Kind: w.Kind, Title: text(w.Title), Pages: num32(w.Pages),
			FirstTextPage: int(w.FirstTextPage), Book: text(w.PublicationID), Notes: text(w.Notes),
		}
	}
	stories, err := q.ListSideStories(ctx)
	if err != nil {
		return err
	}
	for _, s := range stories {
		if _, ok := d.Works[s.WorkID]; !ok {
			continue // its work is in the Trash
		}
		d.Stories = append(d.Stories, Story{
			Work: s.WorkID, Version: int(s.Version), Status: s.Status, BannerArc: int(s.BannerArc),
			Period: text(s.StoryPeriodID), Placement: num16(s.PlacementVolume), ReadAfter: num16(s.ReadAfterOverride), ReadNone: s.ReadAfterNone,
			SourceType: text(s.SourceTypeID), Camp: text(s.CampID),
			FocusNote: text(s.FocusNote), RatingNote: text(s.RatingNote),
			Confirmed: s.ConfirmedAt.Valid, HasOwnCover: s.HasOwnCover, CoverFile: text(s.CoverFileID),
			Library: num32(s.LibraryStory), LibraryPages: s.LibraryPages,
		})
	}
	return nil
}

func (d *Data) loadNames(ctx context.Context, q *store.Queries) error {
	entities, err := q.ListEntities(ctx)
	if err != nil {
		return err
	}
	aliases, err := q.ListEntityAliases(ctx)
	if err != nil {
		return err
	}
	byEntity := map[string][]string{}
	for _, a := range aliases {
		byEntity[a.EntityID] = append(byEntity[a.EntityID], a.Alias)
	}
	for _, e := range entities {
		d.Entities = append(d.Entities, Entity{
			ID: e.ID, Kind: e.Kind, Name: e.Name, Aliases: byEntity[e.ID],
			FirstVolume: num16(e.FirstVolume), Visibility: e.Visibility, FromMasterList: e.FromMasterList, Seeded: e.Seeded,
		})
	}
	links, err := q.ListWorkEntities(ctx)
	if err != nil {
		return err
	}
	for _, l := range links {
		d.Links[l.WorkID] = append(d.Links[l.WorkID], Link{Entity: l.EntityID, Kind: l.EntityKind, Role: text(l.Role)})
	}
	attached, err := q.ListWorkAttachments(ctx)
	if err != nil || len(attached) == 0 {
		return err
	}
	files, err := q.ListAttachedFiles(ctx)
	if err != nil {
		return err
	}
	byID := map[string]File{}
	for _, f := range files {
		byID[f.ID] = File{ID: f.ID, Name: f.OriginalName, Type: f.ContentType, Size: f.SizeBytes}
	}
	for _, a := range attached {
		if f, ok := byID[a.FileID]; ok {
			f.Added = calendar.InSofia(a.CreatedAt.Time)
			d.Files[a.WorkID] = append(d.Files[a.WorkID], f)
		}
	}
	return nil
}

func (d *Data) loadReading(ctx context.Context, q *store.Queries) error {
	sessions, err := q.ListSessions(ctx)
	if err != nil {
		return err
	}
	for _, s := range sessions {
		d.Sessions = append(d.Sessions, Session{
			ID: s.ID, Date: store.Date(s.SessionDate), Work: s.WorkID, From: int(s.PageFrom), To: int(s.PageTo),
			Reread: s.IsReread, Guessed: s.IsEstimated, Note: text(s.Note), Version: int(s.Version),
		})
	}
	trash, err := q.ListTrash(ctx, store.TrashDays)
	if err != nil {
		return err
	}
	for _, t := range trash {
		d.Trash = append(d.Trash, Trashed{
			ID: t.ID, Version: int(t.Version), Work: t.WorkID, From: int(t.PageFrom), To: int(t.PageTo),
			DeletedOn: calendar.InSofia(t.DeletedAt.Time),
		})
	}
	queue, err := q.ListQueue(ctx)
	if err != nil {
		return err
	}
	for _, e := range queue {
		key, _, err := store.Decimal(e.SortKey)
		if err != nil {
			return err
		}
		d.Queue = append(d.Queue, QueueEntry{ID: e.ID, Key: key, Work: e.WorkID, Heading: text(e.Heading), PagesOverride: num32(e.PagesOverride), Note: text(e.Note)})
	}
	maps, err := q.ListChapterMaps(ctx)
	if err != nil {
		return err
	}
	byMap, parked := map[string]string{}, map[string]int{} // map ID → work ID, or its place in Parked
	for _, m := range maps {
		if m.WorkID == nil { // a parked map shows nothing until attached (phase 5)
			parked[m.ID] = len(d.Parked)
			d.Parked = append(d.Parked, ParkedMap{ID: m.ID, Name: text(m.ResearchName)})
			continue
		}
		byMap[m.ID] = *m.WorkID
		d.Maps[*m.WorkID] = Map{ID: m.ID, Track: m.TrackChapters}
	}
	parts, err := q.ListChapterParts(ctx)
	if err != nil {
		return err
	}
	for _, p := range parts {
		part := Part{
			ID: p.ID, Version: int(p.Version), Position: int(p.Position),
			Kind: p.Kind, Number: num32(p.Number), Start: num32(p.StartPage), Label: text(p.Label), Title: text(p.Title),
		}
		if at, ok := parked[p.ChapterMapID]; ok {
			d.Parked[at].Parts = append(d.Parked[at].Parts, part)
			continue
		}
		work, ok := byMap[p.ChapterMapID]
		if !ok {
			continue
		}
		m := d.Maps[work]
		m.Parts = append(m.Parts, part)
		d.Maps[work] = m
	}
	return nil
}

// RubricsFrom reads the rubric versions and their components, nothing
// else: the score preview needs only these.
func RubricsFrom(ctx context.Context, q *store.Queries) ([]Rubric, error) {
	versions, err := q.ListRubricVersions(ctx)
	if err != nil {
		return nil, err
	}
	components, err := q.ListRubricComponents(ctx)
	if err != nil {
		return nil, err
	}
	items, err := q.ListRubricItems(ctx)
	if err != nil {
		return nil, err
	}
	byComponent := map[string][]RubricItem{}
	for _, i := range items {
		worth, _, err := store.Decimal(i.Worth)
		if err != nil {
			return nil, err
		}
		byComponent[i.ComponentID] = append(byComponent[i.ComponentID], RubricItem{Name: i.Name, Worth: worth})
	}
	byVersion := map[string][]Component{}
	for _, c := range components {
		lo, _, err := store.Decimal(c.MinValue)
		if err != nil {
			return nil, err
		}
		hi, _, err := store.Decimal(c.MaxValue)
		if err != nil {
			return nil, err
		}
		byVersion[c.RubricVersionID] = append(byVersion[c.RubricVersionID],
			Component{ID: c.ID, Code: c.Code, Name: c.Name, Role: c.Role, Min: lo, Max: hi,
				Version: int(c.Version), Definition: c.Definition, Note: c.Note, Items: byComponent[c.ID]})
	}
	rubrics := make([]Rubric, 0, len(versions))
	for _, v := range versions {
		rubrics = append(rubrics, Rubric{
			ID: v.ID, Code: v.Code, Name: v.Name, Status: v.Status, Formula: v.Formula,
			Decimals: int32(v.ScoreDecimals), Components: byVersion[v.ID],
			Version: int(v.Version), Definition: v.Definition, Introduced: store.Date(v.IntroducedOn),
		})
	}
	return rubrics, nil
}

// loadRatings reads every rating with its values.
func (d *Data) loadRatings(ctx context.Context, q *store.Queries) error {
	values, err := q.ListRatingValues(ctx)
	if err != nil {
		return err
	}
	byRating := map[string]map[string]decimal.Decimal{}
	for _, v := range values {
		x, _, err := store.Decimal(v.Value)
		if err != nil {
			return err
		}
		if byRating[v.RatingID] == nil {
			byRating[v.RatingID] = map[string]decimal.Decimal{}
		}
		byRating[v.RatingID][v.ComponentID] = x
	}
	ratings, err := q.ListRatings(ctx)
	if err != nil {
		return err
	}
	for _, r := range ratings {
		d.Ratings[r.WorkID] = append(d.Ratings[r.WorkID],
			Rating{ID: r.ID, Rubric: r.RubricVersionID, RatedOn: store.Date(r.RatedOn), Values: byRating[r.ID], Note: text(r.Note)})
	}
	return nil
}

func text(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func num16(n *int16) int {
	if n == nil {
		return 0
	}
	return int(*n)
}

func num32(n *int32) int {
	if n == nil {
		return 0
	}
	return int(*n)
}

// String is a short summary for the log and tests: counts only, never a
// name (D8).
func (d *Data) String() string {
	return fmt.Sprintf("%d stories, %d sessions, %d queue items", len(d.Stories), len(d.Sessions), len(d.Queue))
}
