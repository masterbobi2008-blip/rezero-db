-- Rubric versions, their components, ratings and their values.

-- name: ListRubricVersions :many
SELECT id, code, name, status, score_decimals, formula, definition, introduced_on
  FROM core.rubric_version
 WHERE deleted_at IS NULL
 ORDER BY lower(code);

-- name: ListRubricComponents :many
SELECT id, rubric_version_id, code, name, min_value, max_value, role, definition, position
  FROM core.rubric_component
 WHERE deleted_at IS NULL
 ORDER BY rubric_version_id, position;

-- name: ListRatings :many
SELECT id, work_id, rubric_version_id, rated_on, note
  FROM core.rating
 WHERE deleted_at IS NULL;

-- name: ListRatingValues :many
SELECT rating_id, component_id, value
  FROM core.rating_value
 WHERE deleted_at IS NULL;
