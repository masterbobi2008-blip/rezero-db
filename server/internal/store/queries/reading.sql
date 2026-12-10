-- The reading log, the queue and chapter maps.

-- name: ListSessions :many
-- In log order (by date, then the order they were logged, ties by ID): the
-- order the rules read them in (phase 6, fix 7).
SELECT id, session_date, work_id, page_from, page_to, is_reread, is_estimated, note, logged_at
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
