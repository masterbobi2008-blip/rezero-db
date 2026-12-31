-- Works other than main volumes, side stories' own facts, and the people,
-- places and camps linked to them.

-- name: ListWorks :many
SELECT id, kind, title, pages, first_text_page, publication_id, notes
  FROM core.work
 WHERE kind <> 'main_volume' AND deleted_at IS NULL
 ORDER BY lower(title);

-- name: ListSideStories :many
SELECT work_id, status, banner_arc, banner_sort_key, story_period_id,
       placement_volume, safe_after_volume, read_after_override, read_after_none, source_type_id,
       camp_id, focus_note, rating_note, confirmed_at,
       (cover_file_id IS NOT NULL)::boolean AS has_own_cover, cover_file_id, version,
       library_story, library_pages
  FROM core.side_story
 WHERE deleted_at IS NULL
 ORDER BY banner_arc, banner_sort_key;

-- name: ListEntities :many
-- seeded marks the five camps the seeds made (migration 00010), as SeedCounts
-- counts them: they always have a shelf, the camps he typed don't (phase 58).
SELECT id, kind, name, first_volume, visibility, from_master_list,
       (kind = 'camp' AND name IN ('Emilia', 'Crusch', 'Felt', 'Priscilla', 'Anastasia'))::boolean AS seeded
  FROM core.entity
 WHERE deleted_at IS NULL
 ORDER BY kind, lower(name);

-- name: ListEntityAliases :many
SELECT entity_id, alias, position
  FROM core.entity_alias
 WHERE deleted_at IS NULL
 ORDER BY entity_id, position;

-- name: ListWorkEntities :many
SELECT work_id, entity_id, entity_kind, role, position
  FROM core.work_entity
 WHERE deleted_at IS NULL
 ORDER BY work_id, position;

-- name: ListWorkAttachments :many
SELECT work_id, file_id, position, created_at
  FROM core.work_attachment
 WHERE deleted_at IS NULL
 ORDER BY work_id, position;

-- name: ListAttachedFiles :many
-- The attached files' details for a page (the API may read these columns of
-- media.file, never the storage key: migration 00008).
SELECT f.id, f.original_name, f.content_type, f.size_bytes
  FROM media.file f
 WHERE f.deleted_at IS NULL
   AND EXISTS (SELECT 1 FROM core.work_attachment a WHERE a.file_id = f.id AND a.deleted_at IS NULL);
