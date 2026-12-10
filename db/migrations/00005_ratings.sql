-- Ratings (D6): rubric versions and their components, one rating per work and
-- version, one exact value per rating and component. Values are numeric(5,2),
-- never floats. A value inside its component's range needs another row, so
-- the Go API checks that (D6); the database checks the rest.

-- +goose Up
CREATE TABLE core.rubric_version (
    id              uuid        PRIMARY KEY DEFAULT uuidv4(),
    code            text        NOT NULL CHECK (btrim(code) <> ''),
    name            text        NOT NULL CHECK (btrim(name) <> ''),
    status          text        NOT NULL CHECK (status IN ('draft', 'current', 'archived')),
    score_decimals  smallint    NOT NULL CHECK (score_decimals BETWEEN 0 AND 4),
    formula         text        NOT NULL CHECK (formula IN ('v2', 'v3', 'sum')), -- the calculator (03)
    definition      text        NOT NULL DEFAULT '',
    introduced_on   date,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    version         integer     NOT NULL DEFAULT 1,
    deleted_at      timestamptz,
    change_seq      bigint      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX rubric_version_code_key ON core.rubric_version (lower(code))
    WHERE deleted_at IS NULL;
-- At most one Current version, at any moment...
CREATE UNIQUE INDEX rubric_version_one_current ON core.rubric_version (status)
    WHERE status = 'current' AND deleted_at IS NULL;

-- ...and at least one when a save finishes, once any version exists (fix 5).
-- Checked at commit, so one save may archive the old version and make a new
-- one current in either order.
-- +goose StatementBegin
CREATE FUNCTION core.check_one_current_rubric() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    live bigint;
    current_count bigint;
BEGIN
    SELECT count(*), count(*) FILTER (WHERE status = 'current')
      INTO live, current_count
      FROM core.rubric_version
     WHERE deleted_at IS NULL;
    IF live > 0 AND current_count <> 1 THEN
        RAISE EXCEPTION 'exactly one rubric version must be current, found %', current_count
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
CREATE CONSTRAINT TRIGGER one_current_rubric
    AFTER INSERT OR UPDATE OR DELETE ON core.rubric_version
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION core.check_one_current_rubric();

CREATE TABLE core.rubric_component (
    id                 uuid         PRIMARY KEY DEFAULT uuidv4(),
    rubric_version_id  uuid         NOT NULL REFERENCES core.rubric_version (id) ON DELETE CASCADE,
    code               text         NOT NULL CHECK (btrim(code) <> ''),
    name               text         NOT NULL CHECK (btrim(name) <> ''),
    min_value          numeric(5,2) NOT NULL,
    max_value          numeric(5,2) NOT NULL,
    role               text         NOT NULL CHECK (role IN ('yield', 'modifier', 'additive')),
    definition         text         NOT NULL DEFAULT '',
    position           integer      NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    version            integer      NOT NULL DEFAULT 1,
    deleted_at         timestamptz,
    change_seq         bigint       NOT NULL DEFAULT 0,
    UNIQUE (id, rubric_version_id),
    CHECK (min_value < max_value)
);
CREATE UNIQUE INDEX rubric_component_code_key ON core.rubric_component (rubric_version_id, lower(code))
    WHERE deleted_at IS NULL;

CREATE TABLE core.rating (
    id                 uuid        PRIMARY KEY DEFAULT uuidv4(),
    work_id            uuid        NOT NULL REFERENCES core.work (id) ON DELETE CASCADE,
    rubric_version_id  uuid        NOT NULL REFERENCES core.rubric_version (id),
    rated_on           date,       -- imported ratings have none
    note               text,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    version            integer     NOT NULL DEFAULT 1,
    deleted_at         timestamptz,
    change_seq         bigint      NOT NULL DEFAULT 0,
    UNIQUE (id, rubric_version_id)
);
CREATE UNIQUE INDEX rating_key ON core.rating (work_id, rubric_version_id)
    WHERE deleted_at IS NULL;

-- The two (…, rubric_version_id) foreign keys make the database refuse a
-- value for a component of another rubric version.
CREATE TABLE core.rating_value (
    id                 uuid         PRIMARY KEY DEFAULT uuidv4(),
    rating_id          uuid         NOT NULL,
    rubric_version_id  uuid         NOT NULL,
    component_id       uuid         NOT NULL,
    value              numeric(5,2) NOT NULL,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    version            integer      NOT NULL DEFAULT 1,
    deleted_at         timestamptz,
    change_seq         bigint       NOT NULL DEFAULT 0,
    FOREIGN KEY (rating_id, rubric_version_id)
        REFERENCES core.rating (id, rubric_version_id) ON DELETE CASCADE,
    FOREIGN KEY (component_id, rubric_version_id)
        REFERENCES core.rubric_component (id, rubric_version_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX rating_value_key ON core.rating_value (rating_id, component_id)
    WHERE deleted_at IS NULL;

CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.rubric_version
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.rubric_component
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.rating
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.rating_value
    FOR EACH ROW EXECUTE FUNCTION core.track_change();

-- +goose Down
DROP TABLE core.rating_value;
DROP TABLE core.rating;
DROP TABLE core.rubric_component;
DROP TABLE core.rubric_version;
DROP FUNCTION core.check_one_current_rubric();
