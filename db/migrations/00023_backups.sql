-- Backups (phase 73, D9 W3): the login that reads for them, and the list of them.
--
-- * rezero_backup: the backup job's own login (jobs/, Python). It may READ every
--   table of core, media, ops and sheet, today's and later ones, and the
--   counters, and it can change nothing anywhere. It has no right on auth, so an
--   account, a session or a key's hash can't get into a backup. Like the other
--   logins it starts with a random password nobody knows (docs/runbook.md,
--   "Backups"). So the Go API never needs a route that sends unfiltered rows.
-- * ops.backup: one row per backup. The row is also the claim: only one can be
--   running, and one that died is written off by the next (the API does that).
--   It holds counts, times, codes, a checksum and the backup's own name, never
--   anything out of a table.
-- * auth.service_key gets a third part, 'backup': the key the laptop's command
--   sends. It opens the list of finished backups, fetching one, and saying that
--   it arrived.
--
-- Only adds: the version before this one runs on the migrated database unchanged.

-- +goose Up
CREATE TABLE ops.backup (
    id           uuid        PRIMARY KEY DEFAULT uuidv7(),
    kind         text        NOT NULL CHECK (kind IN ('daily', 'manual')),
    status       text        NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'failed')),
    started_at   timestamptz NOT NULL DEFAULT now(),
    finished_at  timestamptz,
    name         text        UNIQUE CHECK (name ~ '^backups/(production|preview|dev)/[0-9]{8}T[0-9]{6}Z-(daily|manual)\.zip$'),
    size_bytes   bigint      CHECK (size_bytes > 0),
    sha256       text        CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    code         text        CHECK (code ~ '^[a-z0-9_.]{1,60}$'),
    error_id     text        CHECK (error_id ~ '^E-[2-9A-HJKMNP-Z]{6}$'),
    laptop_at    timestamptz,  -- the laptop has a copy, checked, since then
    gone_at      timestamptz,  -- the store doesn't hold it any more (the keep rule)
    checking_since timestamptz, -- "Check this backup" (phase 74)
    checked_at   timestamptz,
    check_code   text        CHECK (check_code ~ '^[a-z0-9_.]{1,60}$'), -- empty: all right
    check_count  integer     CHECK (check_count >= 0),
    CHECK ((status = 'running') = (finished_at IS NULL)),
    CHECK ((status = 'succeeded') = (name IS NOT NULL AND size_bytes IS NOT NULL AND sha256 IS NOT NULL)),
    CHECK ((status = 'failed') = (code IS NOT NULL AND error_id IS NOT NULL)),
    CHECK (status = 'succeeded' OR (laptop_at IS NULL AND gone_at IS NULL AND checking_since IS NULL AND checked_at IS NULL)),
    CHECK (checked_at IS NOT NULL OR (check_code IS NULL AND check_count IS NULL))
);
CREATE UNIQUE INDEX backup_one_at_a_time ON ops.backup ((true)) WHERE status = 'running';
CREATE INDEX backup_newest ON ops.backup (status, finished_at DESC);

ALTER TABLE auth.service_key DROP CONSTRAINT service_key_part_check;
ALTER TABLE auth.service_key ADD CONSTRAINT service_key_part_check CHECK (part IN ('media', 'jobs', 'backup'));

-- +goose StatementBegin
DO $$
DECLARE
    area text;
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rezero_backup') THEN
        EXECUTE format('CREATE ROLE rezero_backup LOGIN PASSWORD %L',
                       gen_random_uuid()::text || gen_random_uuid()::text);
    END IF;
    FOREACH area IN ARRAY ARRAY['core', 'media', 'ops', 'sheet'] LOOP
        EXECUTE format('GRANT USAGE ON SCHEMA %I TO rezero_backup', area);
        EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO rezero_backup', area);
        EXECUTE format('GRANT SELECT ON ALL SEQUENCES IN SCHEMA %I TO rezero_backup', area);
        EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT ON TABLES TO rezero_backup', area);
        EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT ON SEQUENCES TO rezero_backup', area);
    END LOOP;
END;
$$;
-- +goose StatementEnd
-- The number of the last migration stands in every backup.
GRANT SELECT ON public.goose_db_version TO rezero_backup;

-- +goose Down
REVOKE SELECT ON public.goose_db_version FROM rezero_backup;
-- +goose StatementBegin
DO $$
DECLARE
    area text;
BEGIN
    FOREACH area IN ARRAY ARRAY['core', 'media', 'ops', 'sheet'] LOOP
        EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM rezero_backup', area);
        EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON TABLES FROM rezero_backup', area);
        EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM rezero_backup', area);
        EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM rezero_backup', area);
        EXECUTE format('REVOKE ALL ON SCHEMA %I FROM rezero_backup', area);
    END LOOP;
    DROP ROLE rezero_backup;
END;
$$;
-- +goose StatementEnd
DELETE FROM auth.service_key WHERE part = 'backup';
ALTER TABLE auth.service_key DROP CONSTRAINT service_key_part_check;
ALTER TABLE auth.service_key ADD CONSTRAINT service_key_part_check CHECK (part IN ('media', 'jobs'));
DROP TABLE ops.backup;
