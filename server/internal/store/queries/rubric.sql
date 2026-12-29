-- Phase 61: the saves of the Rubric page. A version, its parts, their items and
-- its ratings are marked deleted together, never removed.

-- name: LockRubric :many
-- Every version, in the order of their IDs: which one is Current is about all of them.
SELECT id FROM core.rubric_version
 WHERE deleted_at IS NULL
 ORDER BY id
   FOR UPDATE;

-- name: AddRubricVersion :one
INSERT INTO core.rubric_version (code, name, status, score_decimals, formula, definition)
VALUES (sqlc.arg(code), sqlc.arg(name), 'draft', sqlc.arg(score_decimals), sqlc.arg(formula), sqlc.arg(definition))
RETURNING id;

-- name: AddRubricPart :one
INSERT INTO core.rubric_component (rubric_version_id, code, name, min_value, max_value, role, definition, note, position)
VALUES (sqlc.arg(rubric_version_id)::uuid, sqlc.arg(code), sqlc.arg(name), sqlc.arg(min_value), sqlc.arg(max_value),
        sqlc.arg(role), sqlc.arg(definition), sqlc.arg(note), sqlc.arg(position))
RETURNING id;

-- name: RenameRubricVersion :execrows
UPDATE core.rubric_version SET name = sqlc.arg(name)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: SetRubricStatus :execrows
UPDATE core.rubric_version SET status = sqlc.arg(status), introduced_on = sqlc.narg(introduced_on)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: ChangeRubricPart :execrows
UPDATE core.rubric_component
   SET name = sqlc.arg(name), min_value = sqlc.arg(min_value), max_value = sqlc.arg(max_value),
       definition = sqlc.arg(definition), note = sqlc.arg(note)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: RubricPartGiven :one
-- What was given to a part, with the ratings of a story in the Trash: it may
-- come back, and every rating's values lie inside their ranges (03).
SELECT count(*) AS given, min(v.value)::numeric AS lowest, max(v.value)::numeric AS highest
  FROM core.rating_value v
  JOIN core.rating r ON r.id = v.rating_id
  JOIN core.work w ON w.id = r.work_id
 WHERE v.component_id = sqlc.arg(component_id)::uuid
   AND (v.deleted_at IS NULL OR v.deleted_at = w.deleted_at);

-- name: RubricGiven :one
-- How many values were given with a version, those of the Trash included.
SELECT count(*)
  FROM core.rating_value v
  JOIN core.rating r ON r.id = v.rating_id
  JOIN core.work w ON w.id = r.work_id
 WHERE v.rubric_version_id = sqlc.arg(rubric_version_id)::uuid
   AND (v.deleted_at IS NULL OR v.deleted_at = w.deleted_at);

-- name: LockRubricItems :many
SELECT id, name, worth
  FROM core.rubric_item
 WHERE component_id = sqlc.arg(component_id)::uuid AND deleted_at IS NULL
 ORDER BY position
   FOR UPDATE;

-- name: AddRubricItem :one
INSERT INTO core.rubric_item (component_id, name, worth, position)
VALUES (sqlc.arg(component_id)::uuid, sqlc.arg(name), sqlc.arg(worth), sqlc.arg(position))
RETURNING id;

-- name: ChangeRubricItem :execrows
UPDATE core.rubric_item SET name = sqlc.arg(name), worth = sqlc.arg(worth)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: RemoveRubricItem :execrows
UPDATE core.rubric_item SET deleted_at = now()
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: RemoveRubricVersion :execrows
UPDATE core.rubric_version SET deleted_at = now()
 WHERE id = sqlc.arg(id)::uuid AND status = 'draft' AND deleted_at IS NULL;

-- name: RemoveRubricParts :exec
UPDATE core.rubric_component SET deleted_at = now()
 WHERE rubric_version_id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: RemoveRubricItems :exec
UPDATE core.rubric_item i SET deleted_at = now()
  FROM core.rubric_component c
 WHERE c.id = i.component_id AND c.rubric_version_id = sqlc.arg(id)::uuid AND i.deleted_at IS NULL;

-- name: RemoveRubricRatings :many
-- Those of a story in the Trash get this moment too, so its restore (which
-- brings back what was deleted with it) leaves them deleted.
UPDATE core.rating SET deleted_at = now()
 WHERE rubric_version_id = sqlc.arg(id)::uuid
RETURNING id;

-- name: RemoveRubricValues :exec
UPDATE core.rating_value SET deleted_at = now()
 WHERE rubric_version_id = sqlc.arg(id)::uuid;
