-- Real spines (phase 39.1, D18 V1): a picture of a volume's spine for the
-- shelf. The file is an ordinary media.file row with its own purpose; this
-- table says which volume it belongs to.
--
-- * A table of its own, not a column of core.main_volume: the volumes are
--   seeded rows, and a change to one would look like a change of the reading
--   data (the move tool's lock 3 counts those).
-- * One row per volume, kept when the spine is removed (deleted_at), so
--   setting one again brings the same row back.
-- * area_core (the API's login) reads and writes it through the default
--   privileges of migration 00008.
--
-- Only adds: the version before this one runs on the migrated database
-- unchanged, so a rollback of the deployment stays safe (phase 8).

-- +goose Up
ALTER TABLE media.file DROP CONSTRAINT file_purpose_check;
ALTER TABLE media.file ADD CONSTRAINT file_purpose_check
    CHECK (purpose IN ('cover', 'attachment', 'spine'));

CREATE TABLE core.volume_spine (
    id             uuid        PRIMARY KEY DEFAULT uuidv4(),
    volume_number  smallint    NOT NULL UNIQUE REFERENCES core.main_volume (number),
    file_id        uuid        NOT NULL REFERENCES media.file (id),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    version        integer     NOT NULL DEFAULT 1,
    deleted_at     timestamptz,
    change_seq     bigint      NOT NULL DEFAULT 0
);
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.volume_spine
    FOR EACH ROW EXECUTE FUNCTION core.track_change();

-- +goose Down
DROP TABLE core.volume_spine;
ALTER TABLE media.file DROP CONSTRAINT file_purpose_check;
-- NOT VALID: spine rows written meanwhile stay, new ones are refused.
ALTER TABLE media.file ADD CONSTRAINT file_purpose_check
    CHECK (purpose IN ('cover', 'attachment')) NOT VALID;
