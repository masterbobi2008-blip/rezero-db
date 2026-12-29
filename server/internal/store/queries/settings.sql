-- The one settings row, and the seeds' counts for the golden-check page.

-- name: GetSettings :one
SELECT journey_start, planning_pace, stats_from_day, list_density, date_format,
       show_all_covers, english_volumes_released, id, version
  FROM core.settings
 WHERE deleted_at IS NULL;

-- name: SeedCounts :one
-- Counts only, never a name (phase 7); only the seeded rows (phase 10).
SELECT
    (SELECT count(*) FROM core.arc WHERE deleted_at IS NULL)::bigint AS arcs,
    -- Camps and story periods are gated vocabularies (D8): count only the
    -- rows the seeds made (migrations 00009 and 00010), so a camp or a
    -- period added later never changes a number on the public /golden page
    -- (phase 10, pick 5a: no count that includes what's hidden).
    (SELECT count(*) FROM core.story_period
      WHERE deleted_at IS NULL
        AND sort_key IN (0, 1, 1.5, 2, 2.5, 3, 4, 4.5, 5, 6, 7, 8, 9, 10, 99))::bigint AS story_periods,
    (SELECT count(*) FROM core.source_type WHERE deleted_at IS NULL)::bigint AS source_types,
    (SELECT count(*) FROM core.main_volume WHERE deleted_at IS NULL)::bigint AS volumes,
    (SELECT count(DISTINCT w.publication_id)
       FROM core.main_volume mv JOIN core.work w ON w.id = mv.work_id
      WHERE mv.deleted_at IS NULL AND w.publication_id IS NOT NULL)::bigint AS volume_books,
    -- The two seeded versions only: a Draft added later (phase 61) is no seed.
    (SELECT count(*) FROM core.rubric_version WHERE deleted_at IS NULL AND code IN ('v2', 'v3'))::bigint AS rubric_versions,
    (SELECT count(*) FROM core.rubric_component c JOIN core.rubric_version v ON v.id = c.rubric_version_id
      WHERE c.deleted_at IS NULL AND v.deleted_at IS NULL AND v.code IN ('v2', 'v3'))::bigint AS rubric_components,
    (SELECT count(*) FROM core.entity
      WHERE kind = 'camp' AND deleted_at IS NULL
        AND name IN ('Emilia', 'Crusch', 'Felt', 'Priscilla', 'Anastasia'))::bigint AS camps,
    (SELECT count(*) FROM core.settings WHERE deleted_at IS NULL)::bigint AS settings_rows;
