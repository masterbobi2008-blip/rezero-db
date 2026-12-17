-- The reference loader's own login (phase 23, D6 "each part its own login").
--
-- * rezero_ref: the reference loader (server/cmd/reference) that adds the
--   master lists' and research files' missing names and chapter maps. It is
--   built to never overwrite and never delete, so the database enforces it:
--     - it may READ every core table (the loader matches names and keys, and
--       the guard-names and leakcheck commands build the app's views from
--       the rows) and a file's details, as the API does, never a storage key;
--     - it may INSERT only the rows it adds: core.entity, core.entity_alias,
--       core.chapter_map, core.chapter_part, and its one record in
--       ops.job_run (written once, already finished: no UPDATE needed);
--     - it has no UPDATE and no DELETE anywhere, and no right on auth, sheet
--       or the change log.
--   track_change takes the next change counter as the caller, so it also
--   needs the sequence.
-- * It starts with a random password nobody knows, like the other logins
--   (00008, 00013), on every branch: it can't sign in anywhere until Bobi sets
--   a password on that branch on purpose (docs/runbook.md, "The reference
--   loader"). Production's stays unknown until he decides.
-- * No password is in this file.
--
-- Only adds a role: the previous version of the app runs on the migrated
-- database unchanged, so a rollback of the deployment stays safe (phase 8).

-- +goose Up
-- +goose StatementBegin
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rezero_ref') THEN
        EXECUTE format('CREATE ROLE rezero_ref LOGIN PASSWORD %L',
                       gen_random_uuid()::text || gen_random_uuid()::text);
    END IF;
END;
$$;
-- +goose StatementEnd

-- Read.
GRANT USAGE ON SCHEMA core TO rezero_ref;
GRANT SELECT ON ALL TABLES IN SCHEMA core TO rezero_ref;
ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT SELECT ON TABLES TO rezero_ref;
GRANT USAGE ON SCHEMA media TO rezero_ref;
GRANT SELECT (id, purpose, original_name, content_type, size_bytes, width, height, created_at, deleted_at)
    ON media.file TO rezero_ref;

-- Add: only the rows the loader makes, and its own job-run record.
GRANT INSERT ON core.entity, core.entity_alias, core.chapter_map, core.chapter_part TO rezero_ref;
GRANT USAGE ON SCHEMA ops TO rezero_ref;
GRANT SELECT, INSERT ON ops.job_run TO rezero_ref;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA core TO rezero_ref;

-- +goose Down
REVOKE ALL ON ALL SEQUENCES IN SCHEMA core FROM rezero_ref;
REVOKE ALL ON ops.job_run FROM rezero_ref;
REVOKE ALL ON SCHEMA ops FROM rezero_ref;
REVOKE ALL ON core.entity, core.entity_alias, core.chapter_map, core.chapter_part FROM rezero_ref;
REVOKE ALL ON media.file FROM rezero_ref;
REVOKE ALL ON SCHEMA media FROM rezero_ref;
ALTER DEFAULT PRIVILEGES IN SCHEMA core REVOKE ALL ON TABLES FROM rezero_ref;
REVOKE ALL ON ALL TABLES IN SCHEMA core FROM rezero_ref;
REVOKE ALL ON SCHEMA core FROM rezero_ref;
DROP ROLE rezero_ref;
