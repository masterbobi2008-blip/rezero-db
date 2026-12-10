-- Database logins (D6, phase 7, option A): one rights group per area, and
-- one login per part, which joins the groups of the areas that part owns.
--
-- * area_core, area_media, area_ops, area_sheet, area_auth: no login; each
--   may read and write the tables of its own area, never change their shape.
-- * rezero_api: the Go API (core, ops, sheet, auth). It may also read a
--   file's details (name, type, size, pixel size), never its storage key.
-- * rezero_media: the media service (media only). It gets a real password
--   only when the media service is built.
-- * The owner (Neon's neondb_owner, CI's postgres) runs the migrations and
--   owns every table; the apps never sign in as it.
--
-- No password is in this file. Each login starts with a random password
-- nobody knows; Neon then gives it a real one per branch (CI for previews,
-- by hand for dev and production: docs/runbook.md). Roles belong to the
-- whole Postgres server, not to one database, hence the IF NOT EXISTS
-- guards.
--
-- A foreign key from core into media.file (covers, attachments) is checked
-- with the table owner's rights, so the API needs no rights on media.file
-- to store a file's ID.

-- +goose Up
-- +goose StatementBegin
DO $$
DECLARE
    area text;
BEGIN
    FOREACH area IN ARRAY ARRAY['core', 'media', 'ops', 'sheet', 'auth'] LOOP
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'area_' || area) THEN
            EXECUTE format('CREATE ROLE %I NOLOGIN', 'area_' || area);
        END IF;
    END LOOP;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rezero_api') THEN
        EXECUTE format('CREATE ROLE rezero_api LOGIN PASSWORD %L',
                       gen_random_uuid()::text || gen_random_uuid()::text);
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rezero_media') THEN
        EXECUTE format('CREATE ROLE rezero_media LOGIN PASSWORD %L',
                       gen_random_uuid()::text || gen_random_uuid()::text);
    END IF;
END;
$$;
-- +goose StatementEnd

GRANT area_core, area_ops, area_sheet, area_auth TO rezero_api;
GRANT area_media TO rezero_media;

-- Each area's group: use the schema, read and write its rows, use its
-- sequences (track_change takes the next change counter as the caller).
-- No CREATE on any schema: only the owner changes the database's shape.
GRANT USAGE ON SCHEMA core TO area_core;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA core TO area_core;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA core TO area_core;
GRANT USAGE ON SCHEMA media TO area_media;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA media TO area_media;
GRANT USAGE ON SCHEMA ops TO area_ops;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ops TO area_ops;
GRANT USAGE ON SCHEMA sheet TO area_sheet;
GRANT USAGE ON SCHEMA auth TO area_auth;

-- Tables a later migration adds get the same rights (when the owner that
-- runs this migration also runs the later one, as it always does).
ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO area_core;
ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT USAGE, SELECT ON SEQUENCES TO area_core;
ALTER DEFAULT PRIVILEGES IN SCHEMA media GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO area_media;
ALTER DEFAULT PRIVILEGES IN SCHEMA media GRANT USAGE, SELECT ON SEQUENCES TO area_media;
ALTER DEFAULT PRIVILEGES IN SCHEMA ops GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO area_ops;
ALTER DEFAULT PRIVILEGES IN SCHEMA ops GRANT USAGE, SELECT ON SEQUENCES TO area_ops;
ALTER DEFAULT PRIVILEGES IN SCHEMA sheet GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO area_sheet;
ALTER DEFAULT PRIVILEGES IN SCHEMA sheet GRANT USAGE, SELECT ON SEQUENCES TO area_sheet;
ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO area_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT USAGE, SELECT ON SEQUENCES TO area_auth;

-- The change log is a record: added to, never edited or removed.
REVOKE UPDATE, DELETE ON core.change_log FROM area_core;

-- The API may read a file's details to list it on a page (D6 DB3), but not
-- its storage key: the bytes are the media service's to deliver.
GRANT USAGE ON SCHEMA media TO area_core;
GRANT SELECT (id, purpose, original_name, content_type, size_bytes, width, height, created_at, deleted_at)
    ON media.file TO area_core;

-- The golden-check page shows the last migration applied.
GRANT SELECT ON public.goose_db_version TO rezero_api;

-- +goose Down
REVOKE SELECT ON public.goose_db_version FROM rezero_api;
REVOKE ALL ON media.file FROM area_core;
REVOKE USAGE ON SCHEMA media FROM area_core;

ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE ALL ON SEQUENCES FROM area_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE ALL ON TABLES FROM area_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA sheet REVOKE ALL ON SEQUENCES FROM area_sheet;
ALTER DEFAULT PRIVILEGES IN SCHEMA sheet REVOKE ALL ON TABLES FROM area_sheet;
ALTER DEFAULT PRIVILEGES IN SCHEMA ops REVOKE ALL ON SEQUENCES FROM area_ops;
ALTER DEFAULT PRIVILEGES IN SCHEMA ops REVOKE ALL ON TABLES FROM area_ops;
ALTER DEFAULT PRIVILEGES IN SCHEMA media REVOKE ALL ON SEQUENCES FROM area_media;
ALTER DEFAULT PRIVILEGES IN SCHEMA media REVOKE ALL ON TABLES FROM area_media;
ALTER DEFAULT PRIVILEGES IN SCHEMA core REVOKE ALL ON SEQUENCES FROM area_core;
ALTER DEFAULT PRIVILEGES IN SCHEMA core REVOKE ALL ON TABLES FROM area_core;

REVOKE ALL ON SCHEMA auth FROM area_auth;
REVOKE ALL ON SCHEMA sheet FROM area_sheet;
REVOKE ALL ON ALL TABLES IN SCHEMA ops FROM area_ops;
REVOKE ALL ON SCHEMA ops FROM area_ops;
REVOKE ALL ON ALL TABLES IN SCHEMA media FROM area_media;
REVOKE ALL ON SCHEMA media FROM area_media;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA core FROM area_core;
REVOKE ALL ON ALL TABLES IN SCHEMA core FROM area_core;
REVOKE ALL ON SCHEMA core FROM area_core;

DROP ROLE rezero_media;
DROP ROLE rezero_api;
DROP ROLE area_auth;
DROP ROLE area_sheet;
DROP ROLE area_ops;
DROP ROLE area_media;
DROP ROLE area_core;
