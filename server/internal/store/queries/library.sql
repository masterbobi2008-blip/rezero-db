-- The story library (phase 39.2, migration 00018). The views read it whole
-- and decide through reveal what may be shown; the importer
-- (server/internal/library, login rezero_library) reads it and adds rows.
-- There is no UPDATE and no DELETE here, on purpose.

-- name: ListLibraryStories :many
SELECT number, id, title, arc, kind, translation, app_title
  FROM core.library_story
 ORDER BY number;

-- name: ListLibraryChapters :many
SELECT story, position, title, unlock_arc
  FROM core.library_chapter
 ORDER BY story, position;

-- name: ListLibraryPDFs :many
-- The newest row of every step: an import adds a row when a PDF changed.
SELECT DISTINCT ON (story, step_arc)
       story, step_arc, chapters, pages, estimate, starts, sha256, drive_id
  FROM core.library_pdf
 ORDER BY story, step_arc, id DESC;

-- name: ListLibraryTexts :many
SELECT story, kind, chapter, position, text
  FROM core.library_text
 ORDER BY story, kind, chapter, position;

-- name: InsertLibraryStory :exec
INSERT INTO core.library_story (number, title, arc, kind, translation, app_title)
VALUES (sqlc.arg(number), sqlc.arg(title), sqlc.narg(arc), sqlc.arg(kind), sqlc.arg(translation), sqlc.narg(app_title));

-- name: InsertLibraryChapter :exec
INSERT INTO core.library_chapter (story, position, title, unlock_arc)
VALUES (sqlc.arg(story), sqlc.arg(position), sqlc.arg(title), sqlc.narg(unlock_arc));

-- name: InsertLibraryPDF :exec
INSERT INTO core.library_pdf (story, step_arc, chapters, pages, estimate, starts, sha256, drive_id)
VALUES (sqlc.arg(story), sqlc.narg(step_arc), sqlc.arg(chapters), sqlc.arg(pages), sqlc.arg(estimate),
        sqlc.arg(starts), sqlc.narg(sha256), sqlc.narg(drive_id));

-- name: InsertLibraryText :exec
INSERT INTO core.library_text (story, kind, chapter, position, text)
VALUES (sqlc.arg(story), sqlc.arg(kind), sqlc.arg(chapter), sqlc.arg(position), sqlc.arg(text));

-- name: InsertLibraryJobRun :exec
-- The importer's one record, already finished; the report is counts only.
INSERT INTO ops.job_run (job, finished_at, status, rows_read, rows_written, report)
VALUES ('library', now(), sqlc.arg(status), sqlc.arg(rows_read), sqlc.arg(rows_written), sqlc.arg(report));
