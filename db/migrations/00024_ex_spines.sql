-- Real spines for the EX volumes, and a login that brings spines to the live
-- app (after the switch, 2 Jan 2027).
--
-- * core.ex_spine: the spine picture of an EX volume, by its number (EX 1 is
--   1). The file is an ordinary media.file row with the purpose 'spine'. By
--   number and not by book, because the books that came from gen 1 have no
--   number of their own: the views read it from the book's name, as they do for
--   the words on the drawn spine. Otherwise the same as core.volume_spine
--   (00017): one row per EX volume, kept when the spine is removed.
-- * rezero_spines: the login of Bobi's import script (media/, spines.py) for the
--   live app, so no login the live app itself uses ever needs a new password
--   for it. It may read which volumes, spines and files there are, add a file's
--   row, and say which picture is whose spine, with the line in the change log.
--   It can't delete anything, change a file's row, or see a story, a name, a
--   session or the sign-in. Like the other logins it starts with a random
--   password nobody knows (docs/runbook.md, "Real spines").
--
-- Only adds: the version before this one runs on the migrated database
-- unchanged, so a rollback of the deployment stays safe (phase 8).

-- +goose Up
CREATE TABLE core.ex_spine (
    id             uuid        PRIMARY KEY DEFAULT uuidv4(),
    number         smallint    NOT NULL UNIQUE CHECK (number BETWEEN 1 AND 99),
    file_id        uuid        NOT NULL REFERENCES media.file (id),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    version        integer     NOT NULL DEFAULT 1,
    deleted_at     timestamptz,
    change_seq     bigint      NOT NULL DEFAULT 0
);
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.ex_spine
    FOR EACH ROW EXECUTE FUNCTION core.track_change();

-- +goose StatementBegin
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rezero_spines') THEN
        EXECUTE format('CREATE ROLE rezero_spines LOGIN PASSWORD %L',
                       gen_random_uuid()::text || gen_random_uuid()::text);
    END IF;
END;
$$;
-- +goose StatementEnd
GRANT USAGE ON SCHEMA core, media TO rezero_spines;
GRANT SELECT (number, deleted_at) ON core.main_volume TO rezero_spines;
GRANT SELECT, INSERT, UPDATE (file_id, deleted_at) ON core.volume_spine, core.ex_spine TO rezero_spines;
GRANT INSERT ON core.change_log TO rezero_spines;
GRANT USAGE ON SEQUENCE core.change_seq TO rezero_spines;
GRANT SELECT, INSERT ON media.file TO rezero_spines;

-- +goose Down
REVOKE ALL ON media.file FROM rezero_spines;
REVOKE ALL ON SEQUENCE core.change_seq FROM rezero_spines;
REVOKE ALL ON core.change_log, core.volume_spine, core.ex_spine, core.main_volume FROM rezero_spines;
REVOKE ALL (number, deleted_at) ON core.main_volume FROM rezero_spines;
REVOKE ALL (file_id, deleted_at) ON core.volume_spine, core.ex_spine FROM rezero_spines;
REVOKE ALL ON SCHEMA core, media FROM rezero_spines;
DROP ROLE rezero_spines;
DROP TABLE core.ex_spine;
