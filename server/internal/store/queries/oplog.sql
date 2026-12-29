-- The log (D13 O2, phase 8): IDs and codes only, never a name (D8).

-- name: WriteLog :one
-- Writes one line and, in the same statement, deletes the lines older than
-- 30 days (phase 8, pick 4a: no job runner yet). Postgres always runs a
-- data-changing WITH part, even when nothing reads it. An error ID already
-- in the log writes nothing and returns no row: the caller picks a new ID.
WITH expired AS (
    DELETE FROM ops.log WHERE logged_at < now() - interval '30 days'
)
INSERT INTO ops.log (level, event, error_id, method, route, status, subject_id,
                     cause, fields, version, git_commit, region)
VALUES (@level, @event, sqlc.narg(error_id), sqlc.narg(method), sqlc.narg(route),
        sqlc.narg(status), sqlc.narg(subject_id), sqlc.narg(cause), @fields,
        @version, @git_commit, @region)
ON CONFLICT (error_id) DO NOTHING
RETURNING id;

-- name: FindLog :one
-- One line by its error ID (tests; Bobi uses Neon's SQL Editor until the log
-- page exists).
SELECT id, logged_at, level, event, error_id, method, route, status, subject_id,
       cause, fields, version, git_commit, region
  FROM ops.log
 WHERE error_id = @error_id;

-- name: RecentLog :many
-- The last 30 days for the log page (phase 68), newest first. The lines older
-- than that wait for the next write to be deleted, so they are left out here.
SELECT id, logged_at, level, event, error_id, method, route, cause
  FROM ops.log
 WHERE logged_at >= now() - interval '30 days'
   AND (NOT sqlc.arg(problems)::boolean OR level <> 'info')
 ORDER BY logged_at DESC, id DESC
 LIMIT sqlc.arg(most);
