-- Backups (phase 73, D9 W3): one row each, never anything out of a table.

-- name: ListBackups :many
-- What Settings shows: the ones the store holds, one that runs, and the last that failed.
SELECT id, kind, status, started_at, name, size_bytes, code, error_id, laptop_at,
       checking_since, checked_at, check_code, check_count
  FROM ops.backup b
 WHERE status = 'running' OR (status = 'succeeded' AND gone_at IS NULL)
    OR id = (SELECT f.id FROM ops.backup f WHERE f.status = 'failed' ORDER BY f.started_at DESC, f.id DESC LIMIT 1)
 ORDER BY started_at DESC, id DESC;

-- name: WriteOffBackup :many
-- One that has run for longer than it can: the jobs service was stopped on the way.
UPDATE ops.backup
   SET status = 'failed', finished_at = sqlc.arg(now)::timestamptz, code = 'backup.died', error_id = sqlc.arg(error_id)
 WHERE status = 'running' AND started_at <= sqlc.arg(begun_before)::timestamptz
RETURNING kind, started_at;

-- name: BeginBackup :one
-- The row is the claim: only one can be running, and one night makes one daily.
INSERT INTO ops.backup (kind, started_at)
SELECT sqlc.arg(kind), sqlc.arg(now)::timestamptz
 WHERE sqlc.arg(kind) = 'manual' OR NOT EXISTS (
       SELECT FROM ops.backup
        WHERE kind = 'daily' AND status = 'succeeded' AND started_at > sqlc.arg(now)::timestamptz - interval '20 hours')
ON CONFLICT DO NOTHING
RETURNING id;

-- name: BackupMade :one
UPDATE ops.backup
   SET status = 'succeeded', finished_at = sqlc.arg(now)::timestamptz, name = sqlc.arg(name),
       size_bytes = sqlc.arg(size)::bigint, sha256 = sqlc.arg(sha256)
 WHERE id = sqlc.arg(id) AND status = 'running'
RETURNING kind, started_at;

-- name: BackupFailed :one
UPDATE ops.backup
   SET status = 'failed', finished_at = sqlc.arg(now)::timestamptz, code = sqlc.arg(code), error_id = sqlc.arg(error_id)
 WHERE id = sqlc.arg(id) AND status = 'running'
RETURNING kind, started_at;

-- name: BackupsGone :exec
-- The store holds only these any more.
UPDATE ops.backup SET gone_at = sqlc.arg(now)::timestamptz
 WHERE status = 'succeeded' AND gone_at IS NULL AND NOT (name = ANY (sqlc.arg(held)::text[]));

-- name: ListStoredBackups :many
SELECT id, name, size_bytes, sha256, laptop_at
  FROM ops.backup
 WHERE status = 'succeeded' AND gone_at IS NULL
 ORDER BY started_at DESC, id DESC;

-- name: BackupArrived :one
UPDATE ops.backup SET laptop_at = COALESCE(laptop_at, sqlc.arg(now)::timestamptz)
 WHERE id = sqlc.arg(id) AND status = 'succeeded'
RETURNING id;

-- name: BeginBackupCheck :one
-- No row: there is no such backup, or a check of it runs already.
UPDATE ops.backup SET checking_since = sqlc.arg(now)::timestamptz
 WHERE id = sqlc.arg(id) AND status = 'succeeded' AND gone_at IS NULL
   AND (checking_since IS NULL OR checking_since <= sqlc.arg(begun_before)::timestamptz)
RETURNING name, sha256;

-- name: EndBackupCheck :one
UPDATE ops.backup
   SET checking_since = NULL, checked_at = sqlc.arg(now)::timestamptz,
       check_code = sqlc.arg(code), check_count = sqlc.arg(count)
 WHERE id = sqlc.arg(id) AND checking_since IS NOT NULL
RETURNING id;
