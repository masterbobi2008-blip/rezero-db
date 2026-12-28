-- The reading log, the queue and chapter maps.

-- name: ListSessions :many
-- In log order (by date, then the order they were logged, ties by ID): the
-- order the rules read them in (phase 6, fix 7).
SELECT id, session_date, work_id, page_from, page_to, is_reread, is_estimated, note, logged_at, version
  FROM core.reading_session
 WHERE deleted_at IS NULL
 ORDER BY session_date, logged_at, id;

-- name: ListQueue :many
SELECT id, work_id, sort_key, heading, pages_override, note
  FROM core.queue_entry
 WHERE deleted_at IS NULL
 ORDER BY sort_key;

-- name: ListChapterMaps :many
SELECT id, work_id, track_chapters, research_key, research_name
  FROM core.chapter_map
 WHERE deleted_at IS NULL
 ORDER BY lower(research_key);

-- name: ListChapterParts :many
SELECT id, chapter_map_id, position, kind, number, label, title, start_page, version
  FROM core.chapter_part
 WHERE deleted_at IS NULL
 ORDER BY chapter_map_id, position;

-- Phase 25: logging and editing a session (D8). Every one runs inside a
-- save's transaction (internal/saves).

-- name: AddSession :one
INSERT INTO core.reading_session (session_date, work_id, page_from, page_to, is_reread, is_estimated, note, logged_at)
VALUES (sqlc.arg(session_date), sqlc.arg(work_id)::uuid, sqlc.arg(page_from), sqlc.arg(page_to),
        sqlc.arg(is_reread), sqlc.arg(is_estimated), sqlc.narg(note),
        COALESCE(sqlc.narg(logged_at)::text::timestamptz, now()))
RETURNING id, version;

-- name: LockSession :one
-- A malformed ID is the caller's "not found", checked before this runs.
SELECT id, version, session_date, work_id, page_from, page_to, is_reread, is_estimated, note
  FROM core.reading_session
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL
   FOR UPDATE;

-- name: UpdateSession :one
-- The track_change trigger raises the version only when a value really
-- changes.
UPDATE core.reading_session
   SET session_date = sqlc.arg(session_date), work_id = sqlc.arg(work_id)::uuid,
       page_from = sqlc.arg(page_from), page_to = sqlc.arg(page_to),
       is_reread = sqlc.arg(is_reread), is_estimated = sqlc.arg(is_estimated), note = sqlc.narg(note)
 WHERE id = sqlc.arg(id)::uuid
RETURNING version;

-- name: FindOtherWork :one
-- "Something else": one work per typed title, ignoring case (the unique
-- index work_title_key); the title is stored without its outer spaces.
SELECT id
  FROM core.work
 WHERE kind = 'other' AND lower(title) = lower(sqlc.arg(title)::text) AND deleted_at IS NULL;

-- name: InsertOtherWork :one
-- Nothing comes back when the title was taken a moment ago: the caller
-- looks it up again.
INSERT INTO core.work (kind, title, pages)
VALUES ('other', sqlc.arg(title)::text, sqlc.narg(pages)::integer)
ON CONFLICT (kind, lower(title)) WHERE deleted_at IS NULL AND title IS NOT NULL DO NOTHING
RETURNING id;

-- Phase 28: deleting a session, the Trash and Restore (D10). A deleted
-- session keeps its row with deleted_at set; it is gone for good only when
-- the Trash is emptied on a later write (PurgeTrash). trash_days is the
-- 30 days, one constant in Go (saves.TrashDays).

-- name: SoftDeleteSession :one
-- The track_change trigger raises the version, which is what Undo sends.
UPDATE core.reading_session
   SET deleted_at = now()
 WHERE id = sqlc.arg(id)::uuid
RETURNING version;

-- name: LockTrashedSession :one
-- A session in the Trash for less than trash_days whose item still exists.
-- A malformed ID is the caller's "not found", checked before this runs.
SELECT s.id, s.version, s.session_date, s.work_id, s.page_from, s.page_to,
       (SELECT w.kind FROM core.work w WHERE w.id = s.work_id) AS work_kind
  FROM core.reading_session s
 WHERE s.id = sqlc.arg(id)::uuid
   AND s.deleted_at IS NOT NULL
   AND s.deleted_at > now() - make_interval(days => sqlc.arg(trash_days)::int)
   AND EXISTS (SELECT 1 FROM core.work w WHERE w.id = s.work_id AND w.deleted_at IS NULL)
   FOR UPDATE OF s;

-- name: RestoreSession :one
UPDATE core.reading_session
   SET deleted_at = NULL
 WHERE id = sqlc.arg(id)::uuid
RETURNING version;

-- name: FirstOverlappingSession :one
-- A live session of the same item on the same day that shares a page with
-- the range (phase 25's overlap rule), the earliest logged first.
SELECT page_from, page_to
  FROM core.reading_session
 WHERE work_id = sqlc.arg(work_id)::uuid
   AND session_date = sqlc.arg(session_date)
   AND deleted_at IS NULL
   AND id <> sqlc.arg(id)::uuid
   AND page_from <= sqlc.arg(page_to)::int
   AND page_to >= sqlc.arg(page_from)::int
 ORDER BY logged_at, id
 LIMIT 1;

-- name: PurgeTrash :execrows
-- Empties the Trash on write: sessions deleted trash_days ago or more are
-- removed for good. Nothing else points at a session.
DELETE FROM core.reading_session
 WHERE deleted_at IS NOT NULL
   AND deleted_at <= now() - make_interval(days => sqlc.arg(trash_days)::int);

-- name: ListTrash :many
-- What the Trash shows: deleted within trash_days, the item still there,
-- the latest deleted first.
SELECT s.id, s.version, s.work_id, s.page_from, s.page_to, s.deleted_at
  FROM core.reading_session s
 WHERE s.deleted_at IS NOT NULL
   AND s.deleted_at > now() - make_interval(days => sqlc.arg(trash_days)::int)
   AND EXISTS (SELECT 1 FROM core.work w WHERE w.id = s.work_id AND w.deleted_at IS NULL)
 ORDER BY s.deleted_at DESC, s.id;
