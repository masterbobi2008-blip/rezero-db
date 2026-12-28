-- Phase 54: the saves of the Characters page (and, from phase 56, of
-- Locations). A name is never removed for good: a row that is merged away is
-- marked deleted, so the reference loader still finds it.

-- name: LockNames :many
-- In the order of their IDs, so two saves of the same two rows wait for each other.
SELECT id FROM core.entity
 WHERE id = ANY(sqlc.arg(ids)::uuid[]) AND deleted_at IS NULL
 ORDER BY id
   FOR UPDATE;

-- name: AddName :one
INSERT INTO core.entity (kind, name, first_volume, visibility)
VALUES (sqlc.arg(kind), sqlc.arg(name), sqlc.narg(first_volume), 'met')
RETURNING id;

-- name: ChangeName :execrows
UPDATE core.entity
   SET name = sqlc.arg(name), first_volume = sqlc.narg(first_volume), visibility = sqlc.arg(visibility),
       from_master_list = sqlc.arg(from_master_list)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: RemoveName :execrows
UPDATE core.entity SET deleted_at = now()
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: ListOtherNames :many
SELECT id, alias, position
  FROM core.entity_alias
 WHERE entity_id = sqlc.arg(entity_id)::uuid AND deleted_at IS NULL
 ORDER BY position, id
   FOR UPDATE;

-- name: AddOtherName :one
INSERT INTO core.entity_alias (entity_id, alias, position)
VALUES (sqlc.arg(entity_id)::uuid, sqlc.arg(alias), sqlc.arg(position))
RETURNING id;

-- name: ChangeOtherName :execrows
UPDATE core.entity_alias SET alias = sqlc.arg(alias), position = sqlc.arg(position)
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: RemoveOtherName :execrows
UPDATE core.entity_alias SET deleted_at = now()
 WHERE id = sqlc.arg(id)::uuid AND deleted_at IS NULL;

-- name: ListNameLinks :many
-- The links of a story in the Trash too: they come back with it.
SELECT id, work_id, role, (deleted_at IS NOT NULL)::boolean AS deleted
  FROM core.work_entity
 WHERE entity_id = sqlc.arg(entity_id)::uuid
 ORDER BY work_id, id
   FOR UPDATE;

-- name: MoveNameLink :execrows
UPDATE core.work_entity SET entity_id = sqlc.arg(entity_id)::uuid WHERE id = sqlc.arg(id)::uuid;

-- name: SetNameLinkRole :execrows
UPDATE core.work_entity SET role = sqlc.arg(role) WHERE id = sqlc.arg(id)::uuid;
