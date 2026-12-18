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
