-- The Google Sheet's link (phase 69, D9 W1 and W2) and its runs.

-- name: GetSheetLink :one
SELECT spreadsheet_id, title, linked_at, push_after_save, version, change_no, changed_at,
       behind_since, pushed_no, claimed_until, last_pull_at
  FROM sheet.link;

-- name: ClaimSheet :one
-- One push at a time: the claim is free, or the push that held it died. What the
-- app starts by itself (own) needs "Push after each save"; a push after a save
-- leaves a newer save to that one's own push, for 30 seconds at most.
UPDATE sheet.link
   SET claim = uuidv4(), claimed_no = change_no, claimed_until = sqlc.arg(until)
 WHERE spreadsheet_id IS NOT NULL AND (claimed_until IS NULL OR claimed_until <= sqlc.arg(now))
   AND (push_after_save OR NOT sqlc.arg(own)::boolean)
   AND (sqlc.narg(change)::bigint IS NULL
        OR (change_no > pushed_no
            AND (change_no <= sqlc.narg(change)::bigint OR behind_since <= sqlc.arg(now)::timestamptz - interval '30 seconds')))
RETURNING claim::uuid AS claim;

-- name: SheetClaimedUntil :one
SELECT claimed_until FROM sheet.link WHERE claim = sqlc.arg(claim) FOR UPDATE;

-- name: ReleaseSheet :one
-- The push is over. After a good one the sheet holds what was there when it was
-- claimed; a save made meanwhile leaves it behind, since that save.
UPDATE sheet.link
   SET pushed_no = CASE WHEN sqlc.arg(good)::boolean THEN claimed_no ELSE pushed_no END,
       behind_since = CASE
           WHEN NOT sqlc.arg(good)::boolean THEN behind_since
           WHEN change_no > claimed_no THEN changed_at
       END,
       claim = NULL, claimed_no = NULL, claimed_until = NULL
 WHERE claim = sqlc.arg(claim)
RETURNING (change_no > pushed_no)::boolean AS behind, change_no;

-- name: MarkSheet :one
-- A save changed something the sheet shows (in the save's own transaction).
UPDATE sheet.link
   SET change_no = change_no + 1, changed_at = now(), behind_since = COALESCE(behind_since, now())
RETURNING change_no, (spreadsheet_id IS NOT NULL AND push_after_save)::boolean AS push;

-- name: LinkSheet :exec
-- Another sheet starts anew: nothing is written yet and nothing waits, and a push
-- into the old one is over. The same sheet only gets its name again.
UPDATE sheet.link
   SET version = version + 1,
       title = sqlc.arg(title),
       linked_at    = CASE WHEN spreadsheet_id = sqlc.arg(spreadsheet) THEN linked_at ELSE sqlc.arg(now) END,
       pushed_no    = CASE WHEN spreadsheet_id = sqlc.arg(spreadsheet) THEN pushed_no ELSE change_no END,
       behind_since = CASE WHEN spreadsheet_id = sqlc.arg(spreadsheet) THEN behind_since END,
       claim        = CASE WHEN spreadsheet_id = sqlc.arg(spreadsheet) THEN claim END,
       claimed_no   = CASE WHEN spreadsheet_id = sqlc.arg(spreadsheet) THEN claimed_no END,
       claimed_until = CASE WHEN spreadsheet_id = sqlc.arg(spreadsheet) THEN claimed_until END,
       last_pull_at = CASE WHEN spreadsheet_id = sqlc.arg(spreadsheet) THEN last_pull_at END,
       spreadsheet_id = sqlc.arg(spreadsheet);

-- name: SetSheetPush :exec
UPDATE sheet.link SET push_after_save = sqlc.arg(push), version = version + 1
 WHERE push_after_save <> sqlc.arg(push);

-- name: LastSheetRuns :many
-- A job's last run that went well and its last that didn't, since the sheet was linked.
-- Of two that ended at the same moment the later ID counts (they go up with time).
SELECT DISTINCT ON (status) status, finished_at, code, error_id, rows_written
  FROM ops.job_run
 WHERE job = sqlc.arg(job) AND finished_at >= sqlc.arg(since) AND status IN ('succeeded', 'failed')
 ORDER BY status, finished_at DESC, id DESC;

-- name: AddJobRun :one
INSERT INTO ops.job_run (job, started_at, finished_at, status, rows_written, report, code, error_id)
VALUES (sqlc.arg(job), sqlc.arg(started_at), sqlc.arg(finished_at), sqlc.arg(status), sqlc.arg(rows_written),
        sqlc.arg(report), sqlc.narg(code), sqlc.narg(error_id))
RETURNING id;

-- Pull (phase 72): what it remembers of the linked sheet.

-- name: ListSeenRatings :many
SELECT work_id, parts FROM sheet.seen_rating WHERE rubric_version_id = sqlc.arg(rubric)::uuid;

-- name: SeeRating :exec
INSERT INTO sheet.seen_rating (work_id, rubric_version_id, parts)
VALUES (sqlc.arg(work)::uuid, sqlc.arg(rubric)::uuid, sqlc.arg(parts))
ON CONFLICT (work_id, rubric_version_id) DO UPDATE SET parts = EXCLUDED.parts, seen_at = now()
 WHERE seen_rating.parts <> EXCLUDED.parts;

-- name: ListLeftRows :many
SELECT name, row_key FROM sheet.left_row;

-- name: LeaveRow :exec
INSERT INTO sheet.left_row (name, row_key) VALUES (sqlc.arg(name), sqlc.arg(row_key))
ON CONFLICT (name) DO UPDATE SET row_key = EXCLUDED.row_key, seen_at = now();

-- name: ListToLink :many
SELECT work_id FROM sheet.to_link ORDER BY added_at, work_id;

-- name: AddToLink :exec
INSERT INTO sheet.to_link (work_id) VALUES (sqlc.arg(work)::uuid) ON CONFLICT DO NOTHING;

-- name: Linked :exec
-- Their App Ids stand in the sheet now.
DELETE FROM sheet.to_link WHERE work_id = ANY (sqlc.arg(works)::uuid[]);

-- name: SetLastPull :exec
UPDATE sheet.link SET last_pull_at = sqlc.arg(at);

-- name: ForgetPull :exec
-- Another spreadsheet: what was seen in the old one says nothing about it.
WITH ratings AS (DELETE FROM sheet.seen_rating), rows AS (DELETE FROM sheet.left_row)
DELETE FROM sheet.to_link;
