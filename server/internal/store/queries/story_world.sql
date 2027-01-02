-- The story world: arcs, story periods, source types, volumes and books.
-- Every read leaves out rows in the Trash (deleted_at set).

-- name: ListArcs :many
SELECT number, name
  FROM core.arc
 WHERE deleted_at IS NULL
 ORDER BY number;

-- name: ListStoryPeriods :many
SELECT id, name, sort_key, kind
  FROM core.story_period
 WHERE deleted_at IS NULL
 ORDER BY sort_key;

-- name: ListSourceTypes :many
SELECT id, name, sort_key
  FROM core.source_type
 WHERE deleted_at IS NULL
 ORDER BY sort_key;

-- name: ListVolumes :many
SELECT mv.number, mv.arc_number, w.id AS work_id, w.pages, w.first_text_page,
       w.publication_id, w.notes
  FROM core.main_volume mv
  JOIN core.work w ON w.id = mv.work_id
 WHERE mv.deleted_at IS NULL AND w.deleted_at IS NULL
 ORDER BY mv.number;

-- name: ListSpines :many
SELECT volume_number, file_id
  FROM core.volume_spine
 WHERE deleted_at IS NULL
 ORDER BY volume_number;

-- name: ListExSpines :many
-- The EX volumes' spines, by their own number (00024).
SELECT number, file_id
  FROM core.ex_spine
 WHERE deleted_at IS NULL
 ORDER BY number;

-- name: ListPublications :many
-- has_cover is all the cover rule needs; the file itself is the media
-- service's to deliver.
SELECT id, name, source_type_id, number, came_with_volume, release_date, edition,
       (cover_file_id IS NOT NULL)::boolean AS has_cover, cover_file_id
  FROM core.publication
 WHERE deleted_at IS NULL
 ORDER BY lower(name);
