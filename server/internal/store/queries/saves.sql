-- Saves (phase 9): every save locks the row it changes, compares its
-- version with the one the page started from (FRM-5), updates only what was
-- sent, and writes the change log (D6) in the same transaction.

-- name: NewSaveID :one
-- One ID groups the change-log rows of one save. Time-ordered (UUIDv7): the
-- change log is never hidden (D6).
SELECT uuidv7()::text AS save_id;

-- name: LogChange :exec
INSERT INTO core.change_log (save_id, table_name, row_id, action, field, old_value, new_value, device, actor)
VALUES (sqlc.arg(save_id)::uuid, sqlc.arg(table_name), sqlc.arg(row_id)::uuid, sqlc.arg(action),
        sqlc.narg(field), sqlc.narg(old_value), sqlc.narg(new_value), sqlc.narg(device), sqlc.arg(actor));

-- name: LockSettings :one
SELECT id, version, planning_pace, list_density
  FROM core.settings
 WHERE deleted_at IS NULL
   FOR UPDATE;

-- name: UpdateSettings :one
-- The track_change trigger raises the version only when a value really
-- changes.
UPDATE core.settings
   SET planning_pace = sqlc.narg(planning_pace), list_density = sqlc.arg(list_density)
 WHERE id = sqlc.arg(id)::uuid
RETURNING version;

-- name: LockSideStoryNotes :one
-- A malformed ID is the caller's "not found", checked before this runs.
SELECT s.work_id, s.version, s.focus_note, s.rating_note
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF s;

-- name: UpdateSideStoryNotes :one
UPDATE core.side_story
   SET focus_note = sqlc.narg(focus_note), rating_note = sqlc.narg(rating_note)
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version;

-- Phase 25: the status automation and the repeat-safe operations (D8, D15 N1).

-- name: LockSideStoryStatus :one
SELECT s.work_id, s.version, s.status
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF s;

-- name: UpdateSideStoryStatus :one
UPDATE core.side_story
   SET status = sqlc.arg(status)
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version;

-- name: LockOperation :exec
-- Two requests with the same operation ID wait for each other, so the
-- second one finds the first one's answer.
SELECT pg_advisory_xact_lock(hashtextextended(sqlc.arg(op_id)::text, 0));

-- name: GetProcessedOp :one
SELECT result_status, result
  FROM core.processed_ops
 WHERE op_id = sqlc.arg(op_id)::uuid;

-- name: InsertProcessedOp :exec
INSERT INTO core.processed_ops (op_id, result_status, result)
VALUES (sqlc.arg(op_id)::uuid, sqlc.arg(result_status)::smallint, sqlc.arg(result)::text::jsonb);

-- Phase 34: the Story page's saves (03, "Story form rules").

-- name: LockSideStoryConfirm :one
SELECT s.work_id, s.version, (s.confirmed_at IS NOT NULL)::boolean AS confirmed
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF s;

-- name: ConfirmSideStory :one
UPDATE core.side_story
   SET confirmed_at = now()
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version, to_char(confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')::text AS confirmed_at;

-- name: CountStoryBlockers :one
-- What stops a story being deleted: its live sessions, its places in the
-- queue (history included) and its attached files.
SELECT (SELECT count(*) FROM core.reading_session r WHERE r.work_id = sqlc.arg(work_id)::uuid AND r.deleted_at IS NULL)::int AS sessions,
       (SELECT count(*) FROM core.queue_entry q WHERE q.work_id = sqlc.arg(work_id)::uuid AND q.deleted_at IS NULL)::int AS queued,
       (SELECT count(*) FROM core.work_attachment a WHERE a.work_id = sqlc.arg(work_id)::uuid AND a.deleted_at IS NULL)::int AS files;

-- A delete marks the story and its children with one time (now() is the
-- transaction's), so Undo brings back exactly what that delete took.

-- name: SoftDeleteStoryChildren :exec
WITH links AS (
    UPDATE core.work_entity SET deleted_at = now()
     WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL
), vals AS (
    UPDATE core.rating_value SET deleted_at = now()
     WHERE deleted_at IS NULL
       AND rating_id IN (SELECT id FROM core.rating WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL)
), ratings AS (
    UPDATE core.rating SET deleted_at = now()
     WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL
), parts AS (
    UPDATE core.chapter_part SET deleted_at = now()
     WHERE deleted_at IS NULL
       AND chapter_map_id IN (SELECT id FROM core.chapter_map WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL)
)
UPDATE core.chapter_map SET deleted_at = now()
 WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL;

-- name: SoftDeleteSideStory :one
UPDATE core.side_story
   SET deleted_at = now()
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version;

-- name: SoftDeleteWork :exec
UPDATE core.work
   SET deleted_at = now()
 WHERE id = sqlc.arg(work_id)::uuid;

-- name: LockDeletedSideStory :one
SELECT s.work_id, s.version
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NOT NULL AND w.deleted_at IS NOT NULL
   FOR UPDATE OF s, w;

-- name: RestoreStoryChildren :exec
WITH gone AS (
    SELECT deleted_at FROM core.work WHERE id = sqlc.arg(work_id)::uuid
), links AS (
    UPDATE core.work_entity SET deleted_at = NULL
     WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at = (SELECT deleted_at FROM gone)
), vals AS (
    UPDATE core.rating_value SET deleted_at = NULL
     WHERE deleted_at = (SELECT deleted_at FROM gone)
       AND rating_id IN (SELECT id FROM core.rating WHERE work_id = sqlc.arg(work_id)::uuid)
), ratings AS (
    UPDATE core.rating SET deleted_at = NULL
     WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at = (SELECT deleted_at FROM gone)
), parts AS (
    UPDATE core.chapter_part SET deleted_at = NULL
     WHERE deleted_at = (SELECT deleted_at FROM gone)
       AND chapter_map_id IN (SELECT id FROM core.chapter_map WHERE work_id = sqlc.arg(work_id)::uuid)
)
UPDATE core.chapter_map SET deleted_at = NULL
 WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at = (SELECT deleted_at FROM gone);

-- name: RestoreSideStory :one
UPDATE core.side_story
   SET deleted_at = NULL
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version;

-- name: RestoreWork :exec
UPDATE core.work
   SET deleted_at = NULL
 WHERE id = sqlc.arg(work_id)::uuid;
