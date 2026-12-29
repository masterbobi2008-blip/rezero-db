-- The Google Sheet's link (phase 69, D9 W1 and W2) and its runs.

-- name: GetSheetLink :one
SELECT spreadsheet_id, title, linked_at, push_after_save, version, change_no, changed_at,
       behind_since, pushed_no, claimed_until, last_pull_at
  FROM sheet.link;

-- name: ClaimSheet :one
-- One push at a time: the claim is free, or the push that held it died.
UPDATE sheet.link
   SET claim = uuidv4(), claimed_no = change_no, claimed_until = sqlc.arg(until)
 WHERE spreadsheet_id IS NOT NULL AND (claimed_until IS NULL OR claimed_until <= sqlc.arg(now))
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
RETURNING (change_no > pushed_no)::boolean AS behind;

-- name: AddJobRun :one
INSERT INTO ops.job_run (job, started_at, finished_at, status, rows_written, report, code, error_id)
VALUES (sqlc.arg(job), sqlc.arg(started_at), sqlc.arg(finished_at), sqlc.arg(status), sqlc.arg(rows_written),
        sqlc.arg(report), sqlc.narg(code), sqlc.narg(error_id))
RETURNING id;
