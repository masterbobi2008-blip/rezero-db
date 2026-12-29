-- The parts of a rubric as pictures (phase 60, Bobi's picks in
-- docs/design/rubric-picks.md): a part is drawn as one bar made of its items,
-- each as wide as it is worth, with a short note under it.
--
-- * The items get a table of their own and the note a column; a part's old
--   text (definition) stays untouched and is what a part without items shows.
-- * v3 is filled, and so is any other version made like it whose four parts
--   have exactly v3's texts. v2 gets nothing: its parts have no items.
-- * The change tracking is off while the notes are filled: the notes are the
--   app's own words, not an edit, and the move tool's lock counts tracked
--   changes to refuse a second load (tools/move, lock 3).
-- * area_core (the API's login) reads and writes the table through the default
--   privileges of migration 00008.
--
-- Only adds: the version before this one runs on the migrated database
-- unchanged, so a rollback of the deployment stays safe (phase 8).

-- +goose Up
CREATE TABLE core.rubric_item (
    id            uuid         PRIMARY KEY DEFAULT uuidv4(),
    component_id  uuid         NOT NULL REFERENCES core.rubric_component (id) ON DELETE CASCADE,
    name          text         NOT NULL CHECK (btrim(name) <> ''),
    worth         numeric(5,2) NOT NULL CHECK (worth <> 0),
    position      integer      NOT NULL CHECK (position >= 0),
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now(),
    version       integer      NOT NULL DEFAULT 1,
    deleted_at    timestamptz,
    change_seq    bigint       NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX rubric_item_position_key ON core.rubric_item (component_id, position)
    WHERE deleted_at IS NULL;
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.rubric_item
    FOR EACH ROW EXECUTE FUNCTION core.track_change();

ALTER TABLE core.rubric_component ADD COLUMN note text NOT NULL DEFAULT '';

-- The parts to fill: v3's, and those of a version whose parts are v3's word for word.
CREATE TEMPORARY TABLE filled_part ON COMMIT DROP AS
WITH v3 AS (
    SELECT c.code, c.definition
      FROM core.rubric_component c JOIN core.rubric_version v ON v.id = c.rubric_version_id
     WHERE lower(v.code) = 'v3' AND v.formula = 'v3' AND v.deleted_at IS NULL AND c.deleted_at IS NULL
       AND lower(c.code) IN ('character', 'world', 'reach', 'craft')
)
SELECT c.id, lower(c.code) AS code
  FROM core.rubric_component c JOIN core.rubric_version v ON v.id = c.rubric_version_id
 WHERE v.formula = 'v3' AND v.deleted_at IS NULL AND c.deleted_at IS NULL
   AND lower(c.code) IN ('character', 'world', 'reach', 'craft')
   AND (SELECT count(*) FROM v3) = 4
   AND (SELECT count(*) FROM core.rubric_component o
         WHERE o.rubric_version_id = v.id AND o.deleted_at IS NULL) = 4
   AND (SELECT count(*) FROM core.rubric_component o JOIN v3 ON lower(v3.code) = lower(o.code) AND v3.definition = o.definition
         WHERE o.rubric_version_id = v.id AND o.deleted_at IS NULL) = 4;

INSERT INTO core.rubric_item (component_id, name, worth, position)
SELECT p.id, i.name, i.worth, i.position
  FROM filled_part p
  JOIN (VALUES
    ('character', 'Focus',               0.50, 0),
    ('character', 'Interiority',         0.75, 1),
    ('character', 'New (canon)',         1.00, 2),
    ('character', 'Pressure',            1.25, 3),
    ('character', 'Origin',              1.50, 4),
    ('world',     'Detail',              0.50, 0),
    ('world',     'Explained',           0.75, 1),
    ('world',     'New (canon)',         1.00, 2),
    ('world',     'History',             1.25, 3),
    ('world',     'Rules',               1.50, 4),
    ('reach',     'Anchored',            0.50, 0),
    ('reach',     'Linked',              0.75, 1),
    ('reach',     'Bridges',             1.00, 2),
    ('reach',     'Reframes',            1.25, 3),
    ('reach',     'Required',            1.50, 4),
    ('craft',     'Fanservice premise', -1.00, 0),
    ('craft',     'Out of character',   -1.00, 1),
    ('craft',     'Tropes, up to',      -1.00, 2),
    ('craft',     'Amplified',           0.50, 3),
    ('craft',     'Elevated',            0.50, 4)
  ) AS i (code, name, worth, position) ON i.code = p.code;

ALTER TABLE core.rubric_component DISABLE TRIGGER track_change;
UPDATE core.rubric_component c
   SET note = CASE p.code
           WHEN 'craft' THEN 'Elevated needs Amplified. Translation quality never counts.'
           WHEN 'reach' THEN 'All but Anchored need canon. Substance adds −0.25 to +0.25, by page share.'
           ELSE 'Substance adds −0.25 to +0.25, by page share.'
       END
  FROM filled_part p
 WHERE p.id = c.id;
ALTER TABLE core.rubric_component ENABLE TRIGGER track_change;

-- +goose Down
ALTER TABLE core.rubric_component DROP COLUMN note;
DROP TABLE core.rubric_item;
