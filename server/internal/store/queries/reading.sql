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
SELECT id, chapter_map_id, position, kind, number, label, title, start_page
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
VALUES ('other', sqlc.arg(title)::text, sqlc.arg(pages)::integer)
ON CONFLICT (kind, lower(title)) WHERE deleted_at IS NULL AND title IS NOT NULL DO NOTHING
RETURNING id;
