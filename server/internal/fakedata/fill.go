package fakedata

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/shopspring/decimal"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// ErrRealData means the database holds rows the generator didn't make
// (Bobi's real data): Fill and Reset then do nothing.
var ErrRealData = errors.New("this database holds data the generator didn't make: refusing to touch it")

// ErrAlreadyFilled means the made-up data is already there: reset first.
var ErrAlreadyFilled = errors.New("the made-up data is already in this database (reset it first)")

// Summary counts what Fill wrote.
type Summary struct {
	Stories, People, Books, Sessions, Queue, Maps, Ratings, Library, Canaries int
}

func (s Summary) String() string {
	return fmt.Sprintf("%d stories, %d people and places, %d books, %d sessions, %d queue items, %d chapter maps, %d ratings, %d library stories; %d hidden values carry %s markers",
		s.Stories, s.People, s.Books, s.Sessions, s.Queue, s.Maps, s.Ratings, s.Library, s.Canaries, Canary)
}

// guard refuses a database with real data in it.
func guard(ctx context.Context, q *store.Queries) error {
	real, err := q.CountRealRows(ctx, store.CountRealRowsParams{Marker: Marker, ParkedKey: ParkedKey})
	if err != nil {
		return fmt.Errorf("look for real data: %w", err)
	}
	if real > 0 {
		return ErrRealData
	}
	return nil
}

// Fill writes the made-up journey into a seeded database. Run it inside a
// transaction (db is a pgx.Tx), so a failure leaves nothing behind.
func Fill(ctx context.Context, db store.DBTX, d Data) (Summary, error) {
	q := store.New(db)
	var sum Summary
	if err := guard(ctx, q); err != nil {
		return sum, err
	}
	made, err := q.CountMadeUpRows(ctx, Marker)
	if err != nil {
		return sum, fmt.Errorf("look for made-up data: %w", err)
	}
	if made > 0 {
		return sum, ErrAlreadyFilled
	}
	w, err := loadSeeds(ctx, q)
	if err != nil {
		return sum, err
	}
	marker := ptr(Marker)

	// Volumes' pages and arc names (only arcs with no name yet).
	for n, pages := range d.VolumePages {
		if err := q.SetVolumePages(ctx, store.SetVolumePagesParams{Number: int16(n), Pages: ptr(int32(pages))}); err != nil {
			return sum, fmt.Errorf("set a volume's pages: %w", err)
		}
	}
	for n, name := range d.ArcNames {
		if w.arcNamed[n] {
			continue
		}
		if err := q.SetArcName(ctx, store.SetArcNameParams{Number: int16(n), Name: ptr(name)}); err != nil {
			return sum, fmt.Errorf("name an arc: %w", err)
		}
	}
	for key, name := range d.PeriodNames {
		id, ok := w.periods[key]
		if !ok {
			return sum, fmt.Errorf("no seeded story period with sort key %s", key)
		}
		if w.periodNamed[key] {
			continue
		}
		if err := q.SetPeriodName(ctx, store.SetPeriodNameParams{ID: id, Name: ptr(name)}); err != nil {
			return sum, fmt.Errorf("name a story period: %w", err)
		}
	}

	books := make([]string, len(d.Books))
	for i, b := range d.Books {
		st, err := w.sourceType(b.Source)
		if err != nil {
			return sum, err
		}
		books[i], err = q.InsertPublication(ctx, store.InsertPublicationParams{
			Name: b.Name, SourceTypeID: st, Number: optional(int32(b.Number)), CameWithVolume: optional(int16(b.CameWith)), Edition: marker,
		})
		if err != nil {
			return sum, fmt.Errorf("add a book: %w", err)
		}
	}
	sum.Books = len(books)

	people := make([]string, len(d.People))
	for i, p := range d.People {
		people[i], err = q.InsertEntity(ctx, store.InsertEntityParams{
			Kind: p.Kind, Name: p.Name, FirstVolume: optional(int16(p.FirstVolume)), Visibility: p.Visibility,
			FromMasterList: p.FromMasterList,
		})
		if err != nil {
			return sum, fmt.Errorf("add a person or place: %w", err)
		}
		for j, a := range p.Aliases {
			if err := q.InsertEntityAlias(ctx, store.InsertEntityAliasParams{EntityID: people[i], Alias: a, Position: int32(j)}); err != nil {
				return sum, fmt.Errorf("add an alias: %w", err)
			}
		}
	}
	sum.People = len(people)

	works := make([]string, len(d.Stories))
	for i, s := range d.Stories {
		var book *string
		if s.Book >= 0 {
			book = &books[s.Book]
		}
		works[i], err = q.InsertWork(ctx, store.InsertWorkParams{
			Kind: "side_story", Title: ptr(s.Title), Pages: ptr(int32(s.Pages)), PublicationID: book, Notes: marker,
		})
		if err != nil {
			return sum, fmt.Errorf("add a story's work: %w", err)
		}
		st, err := w.sourceType(s.Source)
		if err != nil {
			return sum, err
		}
		period, ok := w.periods[s.Period]
		if !ok {
			return sum, fmt.Errorf("no seeded story period with sort key %s", s.Period)
		}
		var camp *string
		if s.Camp >= 0 {
			if s.Camp >= len(w.camps) {
				return sum, errors.New("not enough seeded camps")
			}
			camp = &w.camps[s.Camp]
		}
		if s.OwnCamp >= 0 {
			camp = &people[s.OwnCamp]
		}
		err = q.InsertSideStory(ctx, store.InsertSideStoryParams{
			WorkID: works[i], Status: s.Status, BannerArc: int16(s.BannerArc), BannerSortKey: store.Numeric(decimal.NewFromInt(int64(s.SortKey))),
			StoryPeriodID: &period, PlacementVolume: optional(int16(s.Placement)), SourceTypeID: &st, CampID: camp,
			FocusNote: ptr("Made-up focus note"), ConfirmedAt: pgtype.Timestamptz{Time: time.Date(2026, 7, 1, 12, 0, 0, 0, time.UTC), Valid: true},
			RatingNote: optionalText(s.Reason),
		})
		if err != nil {
			return sum, fmt.Errorf("add a story: %w", err)
		}
		for j, l := range s.Cast {
			p := d.People[l.Person]
			var role *string
			if p.Kind == "character" {
				role = ptr("supporting")
				if l.Main {
					role = ptr("main")
				}
			}
			err := q.InsertWorkEntity(ctx, store.InsertWorkEntityParams{
				WorkID: works[i], EntityID: people[l.Person], EntityKind: p.Kind, Role: role, Position: int32(j),
			})
			if err != nil {
				return sum, fmt.Errorf("link a person to a story: %w", err)
			}
		}
	}
	sum.Stories = len(works)

	workOf := func(volume, story int) (string, error) {
		if volume > 0 {
			id, ok := w.volumes[volume]
			if !ok {
				return "", fmt.Errorf("no seeded Volume %d", volume)
			}
			return id, nil
		}
		return works[story], nil
	}

	lastDay := map[int]int{}
	for i, s := range d.Sessions {
		work, err := workOf(s.Volume, s.Story)
		if err != nil {
			return sum, err
		}
		date := JourneyStart.AddDays(s.Day)
		err = q.InsertSession(ctx, store.InsertSessionParams{
			SessionDate: store.PgDate(date), WorkID: work, PageFrom: int32(s.From), PageTo: int32(s.To), Note: marker,
			LoggedAt: pgtype.Timestamptz{Time: loggedAt(date, i), Valid: true},
		})
		if err != nil {
			return sum, fmt.Errorf("add a session: %w", err)
		}
		if s.Story >= 0 {
			lastDay[s.Story] = s.Day
		}
	}
	sum.Sessions = len(d.Sessions)

	rate := func(i int, version string, components, typed []string) error {
		if typed == nil {
			return nil
		}
		rating, err := q.InsertRating(ctx, store.InsertRatingParams{
			WorkID: works[i], RubricVersionID: version, RatedOn: store.PgDate(JourneyStart.AddDays(lastDay[i])),
		})
		if err != nil {
			return fmt.Errorf("add a rating: %w", err)
		}
		for j, v := range typed {
			value, err := decimal.NewFromString(v)
			if err != nil {
				return fmt.Errorf("a made-up rating value: %w", err)
			}
			err = q.InsertRatingValue(ctx, store.InsertRatingValueParams{
				RatingID: rating, RubricVersionID: version, ComponentID: components[j], Value: store.Numeric(value),
			})
			if err != nil {
				return fmt.Errorf("add a rating value: %w", err)
			}
		}
		sum.Ratings++
		return nil
	}
	for i, s := range d.Stories {
		if err := rate(i, w.v3, w.v3Components, s.Rating); err != nil {
			return sum, err
		}
		if err := rate(i, w.v2, w.v2Components, s.RatingV2); err != nil {
			return sum, err
		}
	}

	for i, it := range d.Queue {
		work, err := workOf(it.Volume, it.Story)
		if err != nil {
			return sum, err
		}
		var heading *string
		if it.Heading != "" {
			heading = &it.Heading
		}
		err = q.InsertQueueEntry(ctx, store.InsertQueueEntryParams{
			WorkID: work, SortKey: store.Numeric(decimal.NewFromInt(int64(1000 * (i + 1)))), Heading: heading, Note: marker,
		})
		if err != nil {
			return sum, fmt.Errorf("add a queue item: %w", err)
		}
	}
	sum.Queue = len(d.Queue)

	for _, m := range d.Maps {
		row := store.InsertChapterMapParams{TrackChapters: m.Track, ResearchKey: m.Key, ResearchName: marker}
		if m.Name != "" {
			row.ResearchName = &m.Name
		} else {
			work, err := workOf(m.Volume, m.Story)
			if err != nil {
				return sum, err
			}
			row.WorkID = &work
		}
		id, err := q.InsertChapterMap(ctx, row)
		if err != nil {
			return sum, fmt.Errorf("add a chapter map: %w", err)
		}
		for j, p := range m.Parts {
			var number *int32
			if p.Kind == "chapter" {
				number = ptr(int32(p.Number))
			}
			err := q.InsertChapterPart(ctx, store.InsertChapterPartParams{
				ChapterMapID: id, Position: int32(j), Kind: p.Kind, Number: number, Title: ptr(p.Title), StartPage: optional(int32(p.Start)),
			})
			if err != nil {
				return sum, fmt.Errorf("add a chapter part: %w", err)
			}
		}
	}
	sum.Maps = len(d.Maps)

	err = asSessionUser(ctx, db, func() error {
		for _, l := range d.Library {
			if err := fillLibrary(ctx, q, l); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return sum, fmt.Errorf("add a library story: %w", err)
	}
	sum.Library = len(d.Library)
	sum.Canaries = len(d.Canaries())
	return sum, nil
}

// asSessionUser runs fn as the login that connected. The tests take the API's
// role inside their transaction, and that login can't write the library
// (migration 00018); the role is taken again afterwards.
func asSessionUser(ctx context.Context, db store.DBTX, fn func() error) error {
	var role, session string
	if err := db.QueryRow(ctx, `SELECT current_user::text, session_user::text`).Scan(&role, &session); err != nil {
		return err
	}
	if role == session {
		return fn()
	}
	if _, err := db.Exec(ctx, `RESET ROLE`); err != nil {
		return err
	}
	if err := fn(); err != nil {
		return err
	}
	_, err := db.Exec(ctx, `SET LOCAL ROLE `+pgx.Identifier{role}.Sanitize())
	return err
}

// fillLibrary writes one story of the made-up library.
func fillLibrary(ctx context.Context, q *store.Queries, l LibraryStory) error {
	n := int32(l.Number)
	kind := "short"
	if len(l.Chapters) > 0 {
		kind = "chapters"
	}
	var app *string
	if l.AppTitle != "" {
		app = &l.AppTitle
	}
	if err := q.InsertLibraryStory(ctx, store.InsertLibraryStoryParams{
		Number: n, Title: l.Title, Arc: optional(int16(l.Arc)), Kind: kind, Translation: l.Translation, AppTitle: app,
	}); err != nil {
		return err
	}
	for i, c := range l.Chapters {
		if err := q.InsertLibraryChapter(ctx, store.InsertLibraryChapterParams{
			Story: n, Position: int32(i + 1), Title: c.Title, UnlockArc: optional(int16(c.Arc)),
		}); err != nil {
			return err
		}
	}
	for _, p := range l.PDFs {
		starts := []int32{}
		for _, s := range p.Starts {
			starts = append(starts, int32(s))
		}
		if err := q.InsertLibraryPDF(ctx, store.InsertLibraryPDFParams{
			Story: n, StepArc: optional(int16(p.Arc)), Chapters: int32(p.Chapters), Pages: int32(p.Pages),
			Estimate: p.Estimate, Starts: starts, DriveID: optionalText(p.Drive),
		}); err != nil {
			return err
		}
	}
	at := map[string]int32{}
	for _, t := range l.Texts {
		key := fmt.Sprintf("%s %d", t.Kind, t.Chapter)
		at[key]++
		if err := q.InsertLibraryText(ctx, store.InsertLibraryTextParams{
			Story: n, Kind: t.Kind, Chapter: int32(t.Chapter), Position: at[key], Text: t.Text,
		}); err != nil {
			return err
		}
	}
	return nil
}

func optionalText(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// Reset takes the made-up data out again, leaving the seeds as they were.
// Run it inside a transaction.
func Reset(ctx context.Context, db store.DBTX) error {
	q := store.New(db)
	if err := guard(ctx, q); err != nil {
		return err
	}
	steps := []func(context.Context) error{
		func(ctx context.Context) error { return q.DeleteMadeUpQueue(ctx, Marker) },
		func(ctx context.Context) error { return q.DeleteMadeUpSessions(ctx, Marker) },
		func(ctx context.Context) error {
			return q.DeleteMadeUpChapterMaps(ctx, store.DeleteMadeUpChapterMapsParams{Marker: Marker, ParkedKey: ParkedKey})
		},
		func(ctx context.Context) error { return q.DeleteMadeUpWorks(ctx, Marker) },
		func(ctx context.Context) error {
			return asSessionUser(ctx, db, func() error {
				for _, step := range []func(context.Context) error{
					q.DeleteMadeUpLibraryTexts, q.DeleteMadeUpLibraryPDFs, q.DeleteMadeUpLibraryChapters, q.DeleteMadeUpLibraryStories,
				} {
					if err := step(ctx); err != nil {
						return err
					}
				}
				return nil
			})
		},
		q.DeleteUnlinkedEntities,
		func(ctx context.Context) error { return q.DeleteMadeUpCamps(ctx, ArcSuffix) },
		func(ctx context.Context) error { return q.DeleteMadeUpPublications(ctx, Marker) },
		// The guard found no real data, so any volume pages are the
		// generator's.
		q.ClearVolumePages,
		func(ctx context.Context) error { return q.ClearMadeUpArcNames(ctx, ArcSuffix) },
		func(ctx context.Context) error { return q.ClearMadeUpPeriodNames(ctx, ArcSuffix) },
	}
	for _, step := range steps {
		if err := step(ctx); err != nil {
			return fmt.Errorf("reset the made-up data: %w", err)
		}
	}
	return nil
}

// seeds is what Fill needs from the seeded rows.
type seeds struct {
	volumes      map[int]string    // volume number → work ID
	sourceTypes  map[string]string // name → ID
	periods      map[string]string // sort key → ID
	periodNamed  map[string]bool   // sort key → has a name
	camps        []string          // camp IDs, sorted by name
	arcNamed     map[int]bool
	v2, v3       string
	v2Components []string // Psychology, Lore, Delivery
	v3Components []string // Character, World, Reach, Craft
}

func (s seeds) sourceType(name string) (string, error) {
	id, ok := s.sourceTypes[name]
	if !ok {
		return "", fmt.Errorf("no seeded source type %q", name)
	}
	return id, nil
}

func loadSeeds(ctx context.Context, q *store.Queries) (seeds, error) {
	s := seeds{
		volumes: map[int]string{}, sourceTypes: map[string]string{}, periods: map[string]string{},
		periodNamed: map[string]bool{}, arcNamed: map[int]bool{},
	}
	vols, err := q.ListVolumes(ctx)
	if err != nil {
		return s, fmt.Errorf("read the volumes: %w", err)
	}
	for _, v := range vols {
		s.volumes[int(v.Number)] = v.WorkID
	}
	types, err := q.ListSourceTypes(ctx)
	if err != nil {
		return s, fmt.Errorf("read the source types: %w", err)
	}
	for _, t := range types {
		s.sourceTypes[t.Name] = t.ID
	}
	periods, err := q.ListStoryPeriods(ctx)
	if err != nil {
		return s, fmt.Errorf("read the story periods: %w", err)
	}
	for _, p := range periods {
		key, _, err := store.Decimal(p.SortKey)
		if err != nil {
			return s, err
		}
		s.periods[key.String()] = p.ID
		s.periodNamed[key.String()] = p.Name != nil
	}
	entities, err := q.ListEntities(ctx) // sorted by kind, then name
	if err != nil {
		return s, fmt.Errorf("read the camps: %w", err)
	}
	for _, e := range entities {
		if e.Kind == "camp" && !strings.HasSuffix(e.Name, ArcSuffix) { // the seeded camps only
			s.camps = append(s.camps, e.ID)
		}
	}
	arcs, err := q.ListArcs(ctx)
	if err != nil {
		return s, fmt.Errorf("read the arcs: %w", err)
	}
	for _, a := range arcs {
		s.arcNamed[int(a.Number)] = a.Name != nil
	}
	versions, err := q.ListRubricVersions(ctx)
	if err != nil {
		return s, fmt.Errorf("read the rubric versions: %w", err)
	}
	for _, v := range versions {
		switch v.Code {
		case "v3":
			s.v3 = v.ID
		case "v2":
			s.v2 = v.ID
		}
	}
	if s.v3 == "" || s.v2 == "" {
		return s, errors.New("rubric v3 or v2 isn't seeded")
	}
	components, err := q.ListRubricComponents(ctx) // in their order
	if err != nil {
		return s, fmt.Errorf("read the rubric components: %w", err)
	}
	for _, c := range components {
		if c.RubricVersionID == s.v3 {
			s.v3Components = append(s.v3Components, c.ID)
		}
		if c.RubricVersionID == s.v2 {
			s.v2Components = append(s.v2Components, c.ID)
		}
	}
	if len(s.v3Components) != 4 || len(s.v2Components) != 3 {
		return s, errors.New("rubric v3 doesn't have its four components, or v2 its three")
	}
	return s, nil
}

// loggedAt is when a made-up session was logged: that evening in Sofia, in
// the order the sessions were made.
func loggedAt(date calendar.Date, i int) time.Time {
	return time.Date(date.Year(), date.Month(), date.Day(), 17, 0, 0, 0, time.UTC).Add(time.Duration(i) * time.Second)
}

func ptr[T any](v T) *T { return &v }

// optional is nil for zero (no value).
func optional[T int16 | int32](v T) *T {
	if v == 0 {
		return nil
	}
	return &v
}
