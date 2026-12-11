-- The one settings row, and the seeds' counts for the golden-check page.

-- name: GetSettings :one
SELECT journey_start, planning_pace, stats_from_day, list_density, date_format,
       show_all_covers, english_volumes_released, id, version
  FROM core.settings
 WHERE deleted_at IS NULL;

-- name: SeedCounts :one
-- Counts only, never a name (phase 7).
SELECT
    (SELECT count(*) FROM core.arc WHERE deleted_at IS NULL)::bigint AS arcs,
    (SELECT count(*) FROM core.story_period WHERE deleted_at IS NULL)::bigint AS story_periods,
    (SELECT count(*) FROM core.source_type WHERE deleted_at IS NULL)::bigint AS source_types,
    (SELECT count(*) FROM core.main_volume WHERE deleted_at IS NULL)::bigint AS volumes,
    (SELECT count(DISTINCT w.publication_id)
       FROM core.main_volume mv JOIN core.work w ON w.id = mv.work_id
      WHERE mv.deleted_at IS NULL AND w.publication_id IS NOT NULL)::bigint AS volume_books,
    (SELECT count(*) FROM core.rubric_version WHERE deleted_at IS NULL)::bigint AS rubric_versions,
    (SELECT count(*) FROM core.rubric_component WHERE deleted_at IS NULL)::bigint AS rubric_components,
    (SELECT count(*) FROM core.entity WHERE kind = 'camp' AND deleted_at IS NULL)::bigint AS camps,
    (SELECT count(*) FROM core.settings WHERE deleted_at IS NULL)::bigint AS settings_rows;
