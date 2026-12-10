-- The database's areas (D6): one schema per part, so each part's login can
-- later be limited to its own area (phase 7). Plus the bookkeeping every
-- synced table shares (D6, D15): one global change counter and the trigger
-- that keeps version numbers and change counters honest.

-- +goose Up
CREATE SCHEMA core;  -- the Go API
CREATE SCHEMA media; -- the media service
CREATE SCHEMA ops;   -- job runs (and from phase 8 the log)
CREATE SCHEMA sheet; -- the Google Sheet link (tables in phase 69)
CREATE SCHEMA auth;  -- sign-in (tables in phase 12)

-- One counter for every synced table (D15): "what changed since N" is one
-- number per device. It only grows.
CREATE SEQUENCE core.change_seq AS bigint;

-- track_change runs before every insert and update on a synced table.
-- * The bookkeeping columns are the database's, never the caller's: on an
--   insert the version starts at 1; on an update created_at, version and
--   updated_at keep their old values unless something else changed.
-- * A real change (any other column) raises the version by one and sets
--   updated_at. The API's edit-conflict check (FRM-5) compares versions.
-- * Every write takes a new change counter. A "reveal bump" (D15: rows that
--   become visible when a page is logged) is an update that changes nothing
--   else, so it moves the counter without touching the version: it can never
--   cause a false "changed elsewhere".
-- +goose StatementBegin
CREATE FUNCTION core.track_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.version := 1;
        NEW.change_seq := nextval('core.change_seq');
        RETURN NEW;
    END IF;
    NEW.created_at := OLD.created_at;
    NEW.version := OLD.version;
    NEW.updated_at := OLD.updated_at;
    NEW.change_seq := OLD.change_seq;
    IF NEW IS DISTINCT FROM OLD THEN
        NEW.version := OLD.version + 1;
        NEW.updated_at := now();
    END IF;
    NEW.change_seq := nextval('core.change_seq');
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

-- +goose Down
DROP FUNCTION core.track_change();
DROP SEQUENCE core.change_seq;
DROP SCHEMA auth;
DROP SCHEMA sheet;
DROP SCHEMA ops;
DROP SCHEMA media;
DROP SCHEMA core;
