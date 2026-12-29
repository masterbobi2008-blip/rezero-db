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

-- name: LastSheetPushes :many
-- The last push that went well and the last that didn't, since the sheet was linked.
SELECT DISTINCT ON (status) status, finished_at, code, error_id
  FROM ops.job_run
 WHERE job = 'sheet_push' AND finished_at >= sqlc.arg(since) AND status IN ('succeeded', 'failed')
 ORDER BY status, finished_at DESC;

-- name: AddJobRun :one
INSERT INTO ops.job_run (job, started_at, finished_at, status, rows_written, report, code, error_id)
VALUES (sqlc.arg(job), sqlc.arg(started_at), sqlc.arg(finished_at), sqlc.arg(status), sqlc.arg(rows_written),
        sqlc.arg(report), sqlc.narg(code), sqlc.narg(error_id))
RETURNING id;
