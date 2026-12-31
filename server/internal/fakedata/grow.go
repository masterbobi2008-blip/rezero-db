package fakedata

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// The bigger journey, for measuring only: as many stories, sessions and
// pictures as Bobi's own library has. It is laid over the made-up journey
// (Fill) and holds nothing that must stay hidden.

// The sizes Grow brings the made-up journey to.
const (
	GrownStories  = 110
	GrownSessions = 130
	GrownPictures = 50

	grownVolumes = 7 // read, or next: a cover and a spine each
	grownRead    = 6 // read to the end
	grownCovers  = GrownPictures - 2*grownVolumes

	// grownPages is what a volume with no page count gets for a while: more than
	// any book has, so Shrink knows it again.
	grownPages = 9000
)

// Pictures says what the made-up picture files hold. Every cover is the same
// picture, and so is every spine: the store keeps one copy of each.
type Pictures struct{ CoverSHA256, SpineSHA256 string }

// grownID is the shape of every row Grow makes, so Shrink finds them: the
// letter says what it is, the number which one.
func grownID(kind string) string { return "5eed0f00-0078-4000-8" + kind + "-" }

// ErrBigEnough means the database holds a library of that size already: Bobi's.
var ErrBigEnough = errors.New("this database holds a big journey already: nothing is laid over it")

// Grow lays the bigger journey over a small one: the made-up one in the tests, and
// on a preview whatever little production held when it was copied. It adds rows of its
// own, and covers and page counts where there are none, and changes nothing else, so
// Shrink leaves what was there.
func Grow(ctx context.Context, db store.DBTX, p Pictures) error {
	return asSessionUser(ctx, db, func() error {
		var stories, sessions int
		if err := db.QueryRow(ctx, `SELECT (SELECT count(*) FROM core.side_story WHERE deleted_at IS NULL),
			(SELECT count(*) FROM core.reading_session WHERE deleted_at IS NULL)`).Scan(&stories, &sessions); err != nil {
			return err
		}
		if stories > GrownStories/2 {
			return ErrBigEnough
		}
		moreStories, moreSessions := max(GrownStories-stories, 0), max(GrownSessions-sessions, 0)
		picture, work, volume := grownID("001"), grownID("002"), grownID("003")
		steps := []struct {
			sql  string
			args []any
		}{
			{`INSERT INTO media.file (id, storage_key, purpose, original_name, content_type, size_bytes, sha256, width, height)
				SELECT ($1::text || lpad(n::text, 12, '0'))::uuid, 'made-up/' || n,
				       CASE WHEN n > $2 THEN 'spine' ELSE 'cover' END, 'made-up.png', 'image/png', 1,
				       CASE WHEN n > $2 THEN $4::text ELSE $3::text END, 1, 1
				  FROM generate_series(1, $5::integer) n`,
				[]any{picture, GrownPictures - grownVolumes, p.CoverSHA256, p.SpineSHA256, GrownPictures}},
			{`UPDATE core.publication b SET cover_file_id = ($1::text || lpad(v.number::text, 12, '0'))::uuid
				  FROM core.main_volume v JOIN core.work w ON w.id = v.work_id
				 WHERE b.id = w.publication_id AND v.number <= $2 AND b.cover_file_id IS NULL`, []any{picture, grownVolumes}},
			{`INSERT INTO core.volume_spine (volume_number, file_id)
				SELECT n, ($1::text || lpad((n + $2)::text, 12, '0'))::uuid FROM generate_series(1, $3::integer) n
				ON CONFLICT DO NOTHING`, []any{picture, GrownPictures - grownVolumes, grownVolumes}},
			{`INSERT INTO core.work (id, kind, title, pages, notes)
				SELECT ($1::text || lpad(n::text, 12, '0'))::uuid, 'side_story', 'Measured story ' || n, 20 + n % 60, $2::text
				  FROM generate_series(1, $3::integer) n`, []any{work, Marker, moreStories}},
			// The first ones are read and have a cover; the rest wait.
			{`INSERT INTO core.side_story (work_id, status, banner_arc, banner_sort_key, placement_volume, source_type_id, focus_note, confirmed_at, cover_file_id)
				SELECT ($1::text || lpad(n::text, 12, '0'))::uuid, CASE WHEN n <= $2 THEN 'completed' ELSE 'upcoming' END,
				       1 + n % 3, 5000 + n, 1 + n % 6, (SELECT id FROM core.source_type ORDER BY sort_key LIMIT 1),
				       'Made-up focus note', now(),
				       CASE WHEN n <= $2 THEN ($3::text || lpad((n + $4)::text, 12, '0'))::uuid END
				  FROM generate_series(1, $5::integer) n`, []any{work, grownCovers, picture, grownVolumes, moreStories}},
			{`INSERT INTO core.reading_session (session_date, work_id, page_from, page_to, note, logged_at)
				SELECT $1::date + n, ($2::text || lpad((1 + n % $3)::text, 12, '0'))::uuid, 1 + n / $3 * 5, 5 + n / $3 * 5, $4::text,
				       ($1::date + n)::timestamptz + interval '18 hours'
				  FROM generate_series(0, $5::integer - 1) n`,
				[]any{store.PgDate(JourneyStart), work, grownCovers, Marker, moreSessions}},
			// The first volumes are read, or the page of Volumes would show next to nothing.
			{`UPDATE core.work w SET pages = $1 FROM core.main_volume v
				 WHERE v.work_id = w.id AND v.number <= $2 AND w.pages IS NULL`, []any{grownPages, grownRead}},
			{`INSERT INTO core.reading_session (id, session_date, work_id, page_from, page_to, note, logged_at)
				SELECT ($1::text || lpad(v.number::text, 12, '0'))::uuid, $2::date + v.number, w.id, w.first_text_page, w.pages, $3::text,
				       ($2::date + v.number)::timestamptz + interval '12 hours'
				  FROM core.main_volume v JOIN core.work w ON w.id = v.work_id
				 WHERE v.number <= $4 AND NOT EXISTS (SELECT 1 FROM core.reading_session s
				       WHERE s.work_id = w.id AND s.deleted_at IS NULL AND s.page_to >= w.pages)`,
				[]any{volume, store.PgDate(JourneyStart), Marker, grownRead}},
			{`INSERT INTO core.rating (work_id, rubric_version_id, rated_on)
				SELECT s.work_id, v.id, $1::date FROM core.side_story s, core.rubric_version v
				 WHERE starts_with(s.work_id::text, $2) AND s.status = 'completed' AND v.code IN ('v2', 'v3')`,
				[]any{store.PgDate(JourneyStart), work}},
			{`INSERT INTO core.rating_value (rating_id, rubric_version_id, component_id, value)
				SELECT r.id, r.rubric_version_id, c.id, c.min_value + (c.max_value - c.min_value) * 0.6
				  FROM core.rating r JOIN core.rubric_component c ON c.rubric_version_id = r.rubric_version_id
				 WHERE starts_with(r.work_id::text, $1)`, []any{work}},
		}
		for i, s := range steps {
			if _, err := db.Exec(ctx, s.sql, s.args...); err != nil {
				return fmt.Errorf("grow the made-up journey, step %d: %w", i+1, plain(err))
			}
		}
		return nil
	})
}

// Shrink takes out what Grow laid over the made-up journey. Give it a
// transaction, or run it again if it stopped half-way.
func Shrink(ctx context.Context, db store.DBTX) error {
	return asSessionUser(ctx, db, func() error {
		picture, work, volume := grownID("001"), grownID("002"), grownID("003")
		if _, err := db.Exec(ctx, `UPDATE core.work SET pages = NULL WHERE kind = 'main_volume' AND pages = $1`, grownPages); err != nil {
			return fmt.Errorf("shrink the made-up journey, the volumes' pages: %w", plain(err))
		}
		for i, s := range []struct{ sql, prefix string }{
			{`DELETE FROM core.reading_session WHERE starts_with(id::text, $1)`, volume},
			{`DELETE FROM core.work WHERE starts_with(id::text, $1)`, work}, // its story, sessions and ratings go with it
			{`DELETE FROM core.volume_spine WHERE starts_with(file_id::text, $1)`, picture},
			{`UPDATE core.publication SET cover_file_id = NULL WHERE starts_with(cover_file_id::text, $1)`, picture},
			{`DELETE FROM media.file WHERE starts_with(id::text, $1)`, picture},
		} {
			if _, err := db.Exec(ctx, s.sql, s.prefix); err != nil {
				return fmt.Errorf("shrink the made-up journey, step %d: %w", i+1, plain(err))
			}
		}
		return nil
	})
}

// GrownPicture is the address part (the file's ID) of one of Grow's pictures:
// the first covers are the volumes', the last ones the spines.
func GrownPicture(n int) string { return grownID("001") + fmt.Sprintf("%012d", n) }

// plain keeps a database error's code only: its text may quote a value.
func plain(err error) error {
	if e, ok := err.(*pgconn.PgError); ok { //nolint:errorlint // as the driver gives it
		return fmt.Errorf("database error %s", e.Code)
	}
	return err
}
