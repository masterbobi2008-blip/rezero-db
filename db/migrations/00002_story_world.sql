-- The story world (D6): arcs, story periods and source types. Structure only;
-- the rows are seeds (phase 7). Names past Bobi's reading position are never
-- seeded, so arc and period names are optional (phase 7, phase 6 fix 3).
--
-- Every synced table carries the same bookkeeping columns (D6, D15):
-- created_at, updated_at, version, deleted_at (a soft delete) and change_seq,
-- all kept by core.track_change(). Names are unique ignoring case, only among
-- rows that aren't deleted (phase 6 fix 6).

-- +goose Up
CREATE TABLE core.arc (
    id          uuid        PRIMARY KEY DEFAULT uuidv4(),
    number      smallint    NOT NULL UNIQUE CHECK (number BETWEEN 1 AND 10),
    name        text        CHECK (btrim(name) <> ''),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    version     integer     NOT NULL DEFAULT 1,
    deleted_at  timestamptz,
    change_seq  bigint      NOT NULL DEFAULT 0
);

CREATE TABLE core.story_period (
    id          uuid        PRIMARY KEY DEFAULT uuidv4(),
    name        text        CHECK (btrim(name) <> ''),
    sort_key    numeric     NOT NULL,
    kind        text        NOT NULL CHECK (kind IN ('prequel', 'arc', 'interlude', 'if_route')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    version     integer     NOT NULL DEFAULT 1,
    deleted_at  timestamptz,
    change_seq  bigint      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX story_period_name_key ON core.story_period (lower(name))
    WHERE deleted_at IS NULL AND name IS NOT NULL;
CREATE UNIQUE INDEX story_period_sort_key_key ON core.story_period (sort_key)
    WHERE deleted_at IS NULL;

-- One list for works and publications (D6).
CREATE TABLE core.source_type (
    id          uuid        PRIMARY KEY DEFAULT uuidv4(),
    name        text        NOT NULL CHECK (btrim(name) <> ''),
    sort_key    integer     NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    version     integer     NOT NULL DEFAULT 1,
    deleted_at  timestamptz,
    change_seq  bigint      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX source_type_name_key ON core.source_type (lower(name))
    WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX source_type_sort_key_key ON core.source_type (sort_key)
    WHERE deleted_at IS NULL;

CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.arc
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.story_period
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.source_type
    FOR EACH ROW EXECUTE FUNCTION core.track_change();

-- +goose Down
DROP TABLE core.source_type;
DROP TABLE core.story_period;
DROP TABLE core.arc;
