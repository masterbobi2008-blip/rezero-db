-- Writes for the made-up data generator (internal/fakedata). Every row it
-- makes carries its marker (sqlc.arg(marker)) where the table has a free text
-- field, so it can tell its own rows from real ones and remove them again.
-- The API's own saves come with the API (phase 9 onwards).

-- name: InsertWork :one
INSERT INTO core.work (kind, title, pages, publication_id, notes)
VALUES ($1, $2, $3, $4, $5)
RETURNING id;

-- name: InsertSideStory :exec
INSERT INTO core.side_story (work_id, status, banner_arc, banner_sort_key, story_period_id,
                             placement_volume, source_type_id, camp_id, focus_note, confirmed_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);

-- name: InsertPublication :one
INSERT INTO core.publication (name, source_type_id, number, came_with_volume, edition)
VALUES ($1, $2, $3, $4, $5)
RETURNING id;

-- name: InsertEntity :one
INSERT INTO core.entity (kind, name, first_volume, visibility, from_master_list)
VALUES ($1, $2, $3, $4, $5)
RETURNING id;

-- name: InsertEntityAlias :exec
INSERT INTO core.entity_alias (entity_id, alias, position) VALUES ($1, $2, $3);

-- name: InsertWorkEntity :exec
INSERT INTO core.work_entity (work_id, entity_id, entity_kind, role, position)
VALUES ($1, $2, $3, $4, $5);

-- name: InsertRating :one
INSERT INTO core.rating (work_id, rubric_version_id, rated_on, note)
VALUES ($1, $2, $3, $4)
RETURNING id;

-- name: InsertRatingValue :exec
INSERT INTO core.rating_value (rating_id, rubric_version_id, component_id, value)
VALUES ($1, $2, $3, $4);

-- name: InsertSession :exec
INSERT INTO core.reading_session (session_date, work_id, page_from, page_to, note, logged_at)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: InsertQueueEntry :exec
INSERT INTO core.queue_entry (work_id, sort_key, heading, note) VALUES ($1, $2, $3, $4);

-- name: InsertChapterMap :one
INSERT INTO core.chapter_map (work_id, track_chapters, research_key, research_name)
VALUES ($1, $2, $3, $4)
RETURNING id;

-- name: InsertChapterPart :exec
INSERT INTO core.chapter_part (chapter_map_id, position, kind, number, title, start_page)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: SetVolumePages :exec
UPDATE core.work w SET pages = sqlc.arg(pages)
  FROM core.main_volume mv
 WHERE mv.work_id = w.id AND mv.number = sqlc.arg(number);

-- name: SetArcName :exec
UPDATE core.arc SET name = sqlc.arg(name) WHERE number = sqlc.arg(number);

-- name: CountRealRows :one
-- Rows the generator didn't make: works, sessions, books, queue entries and
-- chapter maps without its marker, and characters or places linked to no
-- marked work. Seeds don't count. The generator writes and resets only when
-- this is 0, so it can never touch Bobi's real data.
SELECT (
    (SELECT count(*) FROM core.work w
      WHERE w.kind <> 'main_volume' AND w.notes IS DISTINCT FROM sqlc.arg(marker)::text)
  + (SELECT count(*) FROM core.reading_session s WHERE s.note IS DISTINCT FROM sqlc.arg(marker)::text)
  + (SELECT count(*) FROM core.publication p
      WHERE p.edition IS DISTINCT FROM sqlc.arg(marker)::text
        AND NOT EXISTS (SELECT FROM core.work w WHERE w.publication_id = p.id AND w.kind = 'main_volume'))
  + (SELECT count(*) FROM core.queue_entry q WHERE q.note IS DISTINCT FROM sqlc.arg(marker)::text)
  + (SELECT count(*) FROM core.chapter_map m WHERE m.research_name IS DISTINCT FROM sqlc.arg(marker)::text)
  + (SELECT count(*) FROM core.entity e
      WHERE e.kind <> 'camp'
        AND NOT EXISTS (SELECT FROM core.work_entity we JOIN core.work w ON w.id = we.work_id
                         WHERE we.entity_id = e.id AND w.notes = sqlc.arg(marker)::text))
)::bigint AS real_rows;

-- name: CountMadeUpRows :one
SELECT (
    (SELECT count(*) FROM core.work w WHERE w.kind <> 'main_volume' AND w.notes = sqlc.arg(marker)::text)
  + (SELECT count(*) FROM core.reading_session s WHERE s.note = sqlc.arg(marker)::text)
)::bigint AS made_up_rows;

-- The reset, in order: the made-up works (their sessions, ratings, links and
-- chapter maps go with them), then what's left of the generator's rows.
-- name: DeleteMadeUpQueue :exec
DELETE FROM core.queue_entry WHERE note = sqlc.arg(marker)::text;

-- name: DeleteMadeUpSessions :exec
DELETE FROM core.reading_session WHERE note = sqlc.arg(marker)::text;

-- name: DeleteMadeUpChapterMaps :exec
DELETE FROM core.chapter_map WHERE research_name = sqlc.arg(marker)::text;

-- name: DeleteMadeUpWorks :exec
DELETE FROM core.work WHERE kind <> 'main_volume' AND notes = sqlc.arg(marker)::text;

-- name: DeleteUnlinkedEntities :exec
DELETE FROM core.entity e
 WHERE e.kind <> 'camp'
   AND NOT EXISTS (SELECT FROM core.work_entity we WHERE we.entity_id = e.id);

-- name: DeleteMadeUpPublications :exec
DELETE FROM core.publication WHERE edition = sqlc.arg(marker)::text;

-- name: ClearVolumePages :exec
UPDATE core.work SET pages = NULL WHERE kind = 'main_volume' AND pages IS NOT NULL;

-- name: ClearMadeUpArcNames :exec
UPDATE core.arc SET name = NULL WHERE name LIKE '%' || sqlc.arg(suffix)::text;
