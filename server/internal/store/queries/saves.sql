-- Saves (phase 9): every save locks the row it changes, compares its
-- version with the one the page started from (FRM-5), updates only what was
-- sent, and writes the change log (D6) in the same transaction.

-- name: NewSaveID :one
-- One ID groups the change-log rows of one save. Time-ordered (UUIDv7): the
-- change log is never hidden (D6).
SELECT uuidv7()::text AS save_id;

-- name: LogChange :exec
INSERT INTO core.change_log (save_id, table_name, row_id, action, field, old_value, new_value, device, actor, via)
VALUES (sqlc.arg(save_id)::uuid, sqlc.arg(table_name), sqlc.arg(row_id)::uuid, sqlc.arg(action),
        sqlc.narg(field), sqlc.narg(old_value), sqlc.narg(new_value), sqlc.narg(device), sqlc.arg(actor), sqlc.narg(via));

-- name: LockSettings :one
SELECT id, version, planning_pace, list_density, show_all_covers, english_volumes_released
  FROM core.settings
 WHERE deleted_at IS NULL
   FOR UPDATE;

-- name: UpdateSettings :one
-- The track_change trigger raises the version only when a value really
-- changes.
UPDATE core.settings
   SET planning_pace = sqlc.narg(planning_pace), list_density = sqlc.arg(list_density),
       show_all_covers = sqlc.arg(show_all_covers),
       english_volumes_released = sqlc.arg(english_volumes_released)
 WHERE id = sqlc.arg(id)::uuid
RETURNING version;

-- name: LockSideStoryNotes :one
-- A malformed ID is the caller's "not found", checked before this runs.
SELECT s.work_id, s.version, s.focus_note, s.rating_note
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF s;

-- name: UpdateSideStoryNotes :one
UPDATE core.side_story
   SET focus_note = sqlc.narg(focus_note), rating_note = sqlc.narg(rating_note)
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version;

-- Phase 25: the status automation and the repeat-safe operations (D8, D15 N1).

-- name: LockSideStoryStatus :one
SELECT s.work_id, s.version, s.status
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF s;

-- name: UpdateSideStoryStatus :one
UPDATE core.side_story
   SET status = sqlc.arg(status)
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version;

-- name: LockOperation :exec
-- Two requests with the same operation ID wait for each other, so the
-- second one finds the first one's answer.
SELECT pg_advisory_xact_lock(hashtextextended(sqlc.arg(op_id)::text, 0));

-- name: GetProcessedOp :one
SELECT result_status, result
  FROM core.processed_ops
 WHERE op_id = sqlc.arg(op_id)::uuid;

-- name: InsertProcessedOp :exec
INSERT INTO core.processed_ops (op_id, result_status, result)
VALUES (sqlc.arg(op_id)::uuid, sqlc.arg(result_status)::smallint, sqlc.arg(result)::text::jsonb);

-- Phase 34: the Story page's saves (03, "Story form rules").

-- name: LockSideStoryConfirm :one
SELECT s.work_id, s.version, (s.confirmed_at IS NOT NULL)::boolean AS confirmed
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF s;

-- name: ConfirmSideStory :one
UPDATE core.side_story
   SET confirmed_at = now()
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version, to_char(confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')::text AS confirmed_at;

-- name: CountStoryBlockers :one
-- What stops a story being deleted: its live sessions, its places in the
-- queue (history included) and its attached files.
SELECT (SELECT count(*) FROM core.reading_session r WHERE r.work_id = sqlc.arg(work_id)::uuid AND r.deleted_at IS NULL)::int AS sessions,
       (SELECT count(*) FROM core.queue_entry q WHERE q.work_id = sqlc.arg(work_id)::uuid AND q.deleted_at IS NULL)::int AS queued,
       (SELECT count(*) FROM core.work_attachment a WHERE a.work_id = sqlc.arg(work_id)::uuid AND a.deleted_at IS NULL)::int AS files;

-- A delete marks the story and its children with one time (now() is the
-- transaction's), so Undo brings back exactly what that delete took.

-- name: SoftDeleteStoryChildren :exec
WITH links AS (
    UPDATE core.work_entity SET deleted_at = now()
     WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL
), vals AS (
    UPDATE core.rating_value SET deleted_at = now()
     WHERE deleted_at IS NULL
       AND rating_id IN (SELECT id FROM core.rating WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL)
), ratings AS (
    UPDATE core.rating SET deleted_at = now()
     WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL
), parts AS (
    UPDATE core.chapter_part SET deleted_at = now()
     WHERE deleted_at IS NULL
       AND chapter_map_id IN (SELECT id FROM core.chapter_map WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL)
)
UPDATE core.chapter_map SET deleted_at = now()
 WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL;

-- name: SoftDeleteSideStory :one
UPDATE core.side_story
   SET deleted_at = now()
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version;

-- name: SoftDeleteWork :exec
UPDATE core.work
   SET deleted_at = now()
 WHERE id = sqlc.arg(work_id)::uuid;

-- name: LockDeletedSideStory :one
SELECT s.work_id, s.version
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NOT NULL AND w.deleted_at IS NOT NULL
   FOR UPDATE OF s, w;

-- name: RestoreStoryChildren :exec
WITH gone AS (
    SELECT deleted_at FROM core.work WHERE id = sqlc.arg(work_id)::uuid
), links AS (
    UPDATE core.work_entity SET deleted_at = NULL
     WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at = (SELECT deleted_at FROM gone)
), vals AS (
    UPDATE core.rating_value SET deleted_at = NULL
     WHERE deleted_at = (SELECT deleted_at FROM gone)
       AND rating_id IN (SELECT id FROM core.rating WHERE work_id = sqlc.arg(work_id)::uuid)
), ratings AS (
    UPDATE core.rating SET deleted_at = NULL
     WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at = (SELECT deleted_at FROM gone)
), parts AS (
    UPDATE core.chapter_part SET deleted_at = NULL
     WHERE deleted_at = (SELECT deleted_at FROM gone)
       AND chapter_map_id IN (SELECT id FROM core.chapter_map WHERE work_id = sqlc.arg(work_id)::uuid)
)
UPDATE core.chapter_map SET deleted_at = NULL
 WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at = (SELECT deleted_at FROM gone);

-- name: RestoreSideStory :one
UPDATE core.side_story
   SET deleted_at = NULL
 WHERE work_id = sqlc.arg(work_id)::uuid
RETURNING version;

-- name: RestoreWork :exec
UPDATE core.work
   SET deleted_at = NULL
 WHERE id = sqlc.arg(work_id)::uuid;

-- Phase 36: Add entry and Edit story (03, "Story form rules"). The rating note
-- and the ratings are never written here.

-- name: GetStoryFormRow :one
SELECT s.status, s.banner_arc, s.story_period_id, s.placement_volume, s.source_type_id,
       s.camp_id, s.focus_note, s.rating_note, s.banner_sort_key::text AS banner_sort_key,
       s.library_story, s.library_pages, w.title, w.pages, w.publication_id, w.notes
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid;

-- name: NextBannerSortKey :one
-- A new story, or one moved to another arc, goes to the end of that arc.
SELECT (floor(coalesce(max(banner_sort_key), 0)) + 1)::text AS sort_key
  FROM core.side_story
 WHERE banner_arc = sqlc.arg(banner_arc) AND deleted_at IS NULL;

-- name: InsertStoryWork :one
INSERT INTO core.work (kind, title, pages, publication_id, notes)
VALUES ('side_story', sqlc.arg(title), sqlc.narg(pages), sqlc.narg(publication_id), sqlc.narg(notes))
RETURNING id;

-- name: InsertStory :exec
-- Entries added in the app start confirmed (03); one from the sheet doesn't (phase 72).
INSERT INTO core.side_story (work_id, status, banner_arc, banner_sort_key, story_period_id,
                             placement_volume, source_type_id, camp_id, focus_note,
                             rating_note, library_story, library_pages, confirmed_at)
VALUES (sqlc.arg(work_id)::uuid, sqlc.arg(status), sqlc.arg(banner_arc), sqlc.arg(banner_sort_key)::text::numeric,
        sqlc.narg(story_period_id), sqlc.narg(placement_volume), sqlc.narg(source_type_id),
        sqlc.narg(camp_id), sqlc.narg(focus_note), sqlc.narg(rating_note),
        sqlc.narg(library_story), sqlc.arg(library_pages),
        CASE WHEN NOT sqlc.arg(to_confirm)::boolean THEN now() END);

-- name: UpdateStoryForm :exec
UPDATE core.side_story
   SET status = sqlc.arg(status), banner_arc = sqlc.arg(banner_arc),
       banner_sort_key = sqlc.arg(banner_sort_key)::text::numeric,
       story_period_id = sqlc.narg(story_period_id), placement_volume = sqlc.narg(placement_volume),
       source_type_id = sqlc.narg(source_type_id), camp_id = sqlc.narg(camp_id),
       focus_note = sqlc.narg(focus_note), rating_note = sqlc.narg(rating_note),
       library_story = sqlc.narg(library_story), library_pages = sqlc.arg(library_pages)
 WHERE work_id = sqlc.arg(work_id)::uuid;

-- name: UpdateStoryWork :exec
UPDATE core.work
   SET title = sqlc.arg(title), pages = sqlc.narg(pages), publication_id = sqlc.narg(publication_id),
       notes = sqlc.narg(notes)
 WHERE id = sqlc.arg(work_id)::uuid;

-- name: InsertStoryBook :one
INSERT INTO core.publication (name, source_type_id)
VALUES (sqlc.arg(name), sqlc.arg(source_type_id)::uuid)
RETURNING id;

-- name: InsertTypedName :one
-- A name typed on a form is met (03).
INSERT INTO core.entity (kind, name, visibility)
VALUES (sqlc.arg(kind), sqlc.arg(name), 'met')
RETURNING id;

-- name: LockEntity :one
SELECT name, visibility FROM core.entity WHERE id = sqlc.arg(id)::uuid FOR UPDATE;

-- name: MeetEntity :exec
UPDATE core.entity SET name = sqlc.arg(name), visibility = 'met' WHERE id = sqlc.arg(id)::uuid;

-- name: ListStoryLinks :many
SELECT id, entity_id, entity_kind, role, position
  FROM core.work_entity
 WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL
 ORDER BY position, id
   FOR UPDATE;

-- name: InsertStoryLink :one
INSERT INTO core.work_entity (work_id, entity_id, entity_kind, role, position)
VALUES (sqlc.arg(work_id)::uuid, sqlc.arg(entity_id)::uuid, sqlc.arg(entity_kind), sqlc.narg(role), sqlc.arg(position))
RETURNING id;

-- name: UpdateStoryLink :exec
UPDATE core.work_entity SET role = sqlc.narg(role), position = sqlc.arg(position) WHERE id = sqlc.arg(id)::uuid;

-- name: DeleteStoryLink :exec
UPDATE core.work_entity SET deleted_at = now() WHERE id = sqlc.arg(id)::uuid;

-- Phase 37: the form's rating. A story has at most one live rating per rubric version, and a
-- rating at most one live value per component.

-- name: LockFormRating :one
SELECT id, rated_on, note
  FROM core.rating
 WHERE work_id = sqlc.arg(work_id)::uuid AND rubric_version_id = sqlc.arg(rubric_version_id)::uuid
   AND deleted_at IS NULL
   FOR UPDATE;

-- name: InsertFormRating :one
INSERT INTO core.rating (work_id, rubric_version_id, rated_on, note)
VALUES (sqlc.arg(work_id)::uuid, sqlc.arg(rubric_version_id)::uuid, sqlc.narg(rated_on), sqlc.narg(note))
RETURNING id;

-- name: UpdateFormRating :exec
UPDATE core.rating SET rated_on = sqlc.narg(rated_on), note = sqlc.narg(note)
 WHERE id = sqlc.arg(id)::uuid;

-- name: DeleteFormRating :exec
UPDATE core.rating SET deleted_at = now() WHERE id = sqlc.arg(id)::uuid;

-- name: ListFormRatingValues :many
SELECT id, component_id, value
  FROM core.rating_value
 WHERE rating_id = sqlc.arg(rating_id)::uuid AND deleted_at IS NULL;

-- name: InsertFormRatingValue :one
INSERT INTO core.rating_value (rating_id, rubric_version_id, component_id, value)
VALUES (sqlc.arg(rating_id)::uuid, sqlc.arg(rubric_version_id)::uuid, sqlc.arg(component_id)::uuid, sqlc.arg(value))
RETURNING id;

-- name: UpdateFormRatingValue :exec
UPDATE core.rating_value SET value = sqlc.arg(value) WHERE id = sqlc.arg(id)::uuid;

-- name: DeleteFormRatingValue :exec
UPDATE core.rating_value SET deleted_at = now() WHERE id = sqlc.arg(id)::uuid;

-- Covers and files (phase 38). The API reads a file's purpose, never its
-- storage key.

-- name: LockStoryForMedia :one
SELECT s.work_id, w.publication_id
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF s;

-- name: GetFilePurpose :one
SELECT purpose
  FROM media.file
 WHERE id = sqlc.arg(file_id)::uuid AND deleted_at IS NULL;

-- name: SetPublicationCover :execrows
UPDATE core.publication
   SET cover_file_id = sqlc.narg(file_id)::uuid
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL
   AND cover_file_id IS DISTINCT FROM sqlc.narg(file_id)::uuid;

-- name: SetStoryOwnCover :execrows
UPDATE core.side_story
   SET cover_file_id = sqlc.narg(file_id)::uuid
 WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL
   AND cover_file_id IS DISTINCT FROM sqlc.narg(file_id)::uuid;

-- name: AttachFile :one
INSERT INTO core.work_attachment (work_id, file_id, position)
SELECT sqlc.arg(work_id)::uuid, sqlc.arg(file_id)::uuid,
       coalesce(max(position) + 1, 0)
  FROM core.work_attachment
 WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL
HAVING count(*) FILTER (WHERE file_id = sqlc.arg(file_id)::uuid) = 0
RETURNING id;

-- name: DetachFile :one
UPDATE core.work_attachment
   SET deleted_at = now()
 WHERE work_id = sqlc.arg(work_id)::uuid AND file_id = sqlc.arg(file_id)::uuid
   AND deleted_at IS NULL
RETURNING id;

-- name: LockVolume :one
SELECT number
  FROM core.main_volume
 WHERE number = sqlc.arg(number)::smallint AND deleted_at IS NULL
   FOR UPDATE;

-- name: GetSpine :one
-- The volume's spine row, a removed one too (then removed is true).
SELECT id, file_id, (deleted_at IS NOT NULL)::boolean AS removed
  FROM core.volume_spine
 WHERE volume_number = sqlc.arg(volume_number)::smallint;

-- name: AddSpine :one
INSERT INTO core.volume_spine (volume_number, file_id)
VALUES (sqlc.arg(volume_number)::smallint, sqlc.arg(file_id)::uuid)
RETURNING id;

-- name: SetSpineFile :exec
UPDATE core.volume_spine
   SET file_id = sqlc.arg(file_id)::uuid, deleted_at = NULL
 WHERE id = sqlc.arg(id)::uuid;

-- name: RemoveSpine :exec
UPDATE core.volume_spine
   SET deleted_at = now()
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: GetServiceKey :one
SELECT key_sha256
  FROM auth.service_key
 WHERE part = sqlc.arg(part);

-- name: PutServiceKey :exec
INSERT INTO auth.service_key (part, key_sha256)
VALUES (sqlc.arg(part), sqlc.arg(key_sha256))
ON CONFLICT (part) DO UPDATE SET key_sha256 = excluded.key_sha256, created_at = now();

-- Phase 45: the volumes' saves (docs/design/volumes-picks.md).

-- name: LockQueue :exec
-- Every save that moves, adds or removes a queue item waits here for the one
-- before it, so two never work out the same place.
SELECT pg_advisory_xact_lock(hashtextextended('core.queue_entry', 0));

-- name: LockStoryPlace :one
SELECT s.work_id, s.read_after_override, s.read_after_none
  FROM core.side_story s
  JOIN core.work w ON w.id = s.work_id
 WHERE s.work_id = sqlc.arg(work_id)::uuid AND s.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF s;

-- name: SetStoryPlace :exec
UPDATE core.side_story
   SET read_after_override = sqlc.narg(volume), read_after_none = sqlc.arg(none)
 WHERE work_id = sqlc.arg(work_id)::uuid;

-- name: AddQueueEntry :one
INSERT INTO core.queue_entry (id, work_id, sort_key, pages_override)
VALUES (coalesce(sqlc.narg(id)::uuid, uuidv4()), sqlc.arg(work_id)::uuid, sqlc.arg(sort_key), sqlc.narg(pages))
RETURNING id;

-- name: MoveQueueEntry :execrows
UPDATE core.queue_entry
   SET sort_key = sqlc.arg(sort_key)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: RemoveQueueEntry :execrows
UPDATE core.queue_entry
   SET deleted_at = now()
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: LockVolumeFacts :one
SELECT w.id AS work_id, w.pages, w.first_text_page, w.notes, w.publication_id
  FROM core.main_volume mv
  JOIN core.work w ON w.id = mv.work_id
 WHERE mv.number = sqlc.arg(number) AND mv.deleted_at IS NULL AND w.deleted_at IS NULL
   FOR UPDATE OF w;


-- name: UpdateVolumeWork :exec
UPDATE core.work
   SET pages = sqlc.narg(pages), first_text_page = sqlc.arg(first_text_page), notes = sqlc.narg(notes)
 WHERE id = sqlc.arg(id)::uuid;

-- name: SetEdition :exec
UPDATE core.publication
   SET edition = sqlc.narg(edition)
 WHERE id = sqlc.arg(id)::uuid;

-- Phase 43: the Reading Queue's saves (docs/design/reading-queue-picks.md).

-- name: RestoreQueueEntry :execrows
UPDATE core.queue_entry
   SET deleted_at = NULL
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NOT NULL;

-- name: SetQueueEntryPages :execrows
UPDATE core.queue_entry
   SET pages_override = sqlc.narg(pages)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: SetQueueEntryHeading :execrows
UPDATE core.queue_entry
   SET heading = sqlc.narg(heading)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: SetWorkPages :execrows
UPDATE core.work
   SET pages = sqlc.narg(pages)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: SetLibraryPages :execrows
UPDATE core.side_story
   SET library_pages = sqlc.arg(library_pages)
 WHERE work_id = sqlc.arg(work_id)::uuid AND deleted_at IS NULL;

-- name: GetOperationAnswer :one
-- An earlier save's stored answer, for its Undo.
SELECT result
  FROM core.processed_ops
 WHERE op_id = sqlc.arg(op_id)::uuid;

-- Phase 47: the chapter editor. Every one runs in a save's transaction, after
-- the volume's or story's own row is locked.

-- name: AddChapterMap :one
-- A map he made himself: its key can't be one of the research file's.
INSERT INTO core.chapter_map (work_id, track_chapters, research_key)
VALUES (sqlc.arg(work_id)::uuid, sqlc.arg(track_chapters), 'own-' || sqlc.arg(work_id)::uuid)
RETURNING id;

-- name: SetTrackChapters :execrows
UPDATE core.chapter_map SET track_chapters = sqlc.arg(track_chapters)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: StepPartsAside :exec
-- Two parts never stand in one place, not even while their order changes.
UPDATE core.chapter_part SET position = position + sqlc.arg(by)::integer
 WHERE chapter_map_id = sqlc.arg(chapter_map_id)::uuid AND deleted_at IS NULL;

-- name: RemoveChapterPart :execrows
UPDATE core.chapter_part SET deleted_at = now()
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: AddChapterPart :one
INSERT INTO core.chapter_part (chapter_map_id, position, kind, number, label, title, start_page)
VALUES (sqlc.arg(chapter_map_id)::uuid, sqlc.arg(position), sqlc.arg(kind), sqlc.narg(number), sqlc.narg(label),
        sqlc.narg(title), sqlc.narg(start_page))
RETURNING id;

-- name: ChangeChapterPart :execrows
UPDATE core.chapter_part
   SET position = sqlc.arg(position), kind = sqlc.arg(kind), number = sqlc.narg(number), label = sqlc.narg(label),
       title = sqlc.narg(title), start_page = sqlc.narg(start_page)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;
