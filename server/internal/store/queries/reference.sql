-- The reference loader's queries (phase 23, server/internal/reference). It
-- signs in as rezero_ref (migration 00015): it may read core and insert only
-- the rows below, so there is no UPDATE and no DELETE here, on purpose.

-- name: RefListEntities :many
-- Every name of the two kinds the master lists hold, deleted rows too: a
-- name Bobi deleted is never brought back.
SELECT id, kind, name, first_volume
  FROM core.entity
 WHERE kind IN ('character', 'location')
 ORDER BY kind, lower(name), id;

-- name: RefListAliases :many
SELECT a.entity_id, a.alias
  FROM core.entity_alias a
  JOIN core.entity e ON e.id = a.entity_id
 WHERE e.kind IN ('character', 'location')
 ORDER BY a.entity_id, a.position, a.id;

-- name: RefListMaps :many
-- Every chapter map, deleted ones too (a research key is never made twice),
-- with how many parts it has now.
SELECT m.research_key,
       (SELECT count(*) FROM core.chapter_part p
         WHERE p.chapter_map_id = m.id AND p.deleted_at IS NULL)::integer AS part_count
  FROM core.chapter_map m
 ORDER BY lower(m.research_key);

-- name: RefListMappedWorks :many
-- The works that already have a map (one map per work).
SELECT work_id
  FROM core.chapter_map
 WHERE work_id IS NOT NULL AND deleted_at IS NULL;

-- name: RefListVolumeWorks :many
SELECT number, work_id
  FROM core.main_volume
 WHERE deleted_at IS NULL
 ORDER BY number;

-- name: RefInsertEntity :one
INSERT INTO core.entity (kind, name, first_volume, visibility, from_master_list)
VALUES (sqlc.arg(kind), sqlc.arg(name), sqlc.narg(first_volume), 'auto', true)
RETURNING id;

-- name: RefInsertAlias :exec
INSERT INTO core.entity_alias (entity_id, alias, position)
VALUES (sqlc.arg(entity_id), sqlc.arg(alias), sqlc.arg(position));

-- name: RefInsertChapterMap :one
INSERT INTO core.chapter_map (work_id, track_chapters, research_key, research_name)
VALUES (sqlc.narg(work_id), sqlc.arg(track_chapters), sqlc.arg(research_key), sqlc.narg(research_name))
RETURNING id;

-- name: RefInsertChapterPart :exec
INSERT INTO core.chapter_part (chapter_map_id, position, kind, number, label, title)
VALUES (sqlc.arg(chapter_map_id), sqlc.arg(position), sqlc.arg(kind), sqlc.narg(number), sqlc.narg(label), sqlc.narg(title));

-- name: RefInsertJobRun :exec
-- The loader's one record, written once and already finished (no UPDATE
-- right needed). The report is counts only: ops.job_run is not filtered by
-- reveal.
-- Both times come from the database's clock (the transaction's start), so a
-- laptop clock that runs fast can't break "finished after started".
INSERT INTO ops.job_run (job, finished_at, status, rows_read, rows_written, report)
VALUES ('reference', now(), sqlc.arg(status), sqlc.arg(rows_read), sqlc.arg(rows_written), sqlc.arg(report));

-- name: RefListMapNames :many
-- Every chapter map's research name and where it is attached, for the guard's
-- names file: a parked map's name stays hidden until it is attached.
SELECT id, work_id, research_name
  FROM core.chapter_map
 WHERE deleted_at IS NULL
 ORDER BY lower(research_key);

-- name: RefListPartTitles :many
-- Every part's title and Other label, deleted maps' too; which are shown is
-- reveal's call.
SELECT chapter_map_id, title, label
  FROM core.chapter_part
 WHERE (title IS NOT NULL AND btrim(title) <> '') OR (label IS NOT NULL AND btrim(label) <> '')
 ORDER BY chapter_map_id, position;

-- name: RefCountPartKinds :many
-- How many parts of each kind the database holds (counts only), so the
-- report can set them beside the research file's.
SELECT kind, count(*)::integer AS parts
  FROM core.chapter_part
 WHERE deleted_at IS NULL
 GROUP BY kind
 ORDER BY kind;
