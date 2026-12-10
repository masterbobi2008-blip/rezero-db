-- The log (D13 O2, phase 8): warnings, errors with their error IDs, and key
-- events (sign-ins, job runs and pushes, as their phases arrive). A line
-- records IDs and codes, never a name, a title, a typed value or an error's
-- raw text (D8): a database error can quote the value that broke it.
--
-- Kept 30 days: every write deletes the lines older than that in the same
-- statement (store.WriteLog), so no job is needed (phase 8, pick 4a).
--
-- Only adds a table: the previous version of the app runs on it unchanged,
-- so a rollback of the deployment stays safe (phase 8).

-- +goose Up
CREATE TABLE ops.log (
    id          uuid        PRIMARY KEY DEFAULT uuidv7(),
    logged_at   timestamptz NOT NULL DEFAULT now(),
    level       text        NOT NULL CHECK (level IN ('info', 'warning', 'error')),
    -- A fixed code from the code, such as "request.invalid".
    event       text        NOT NULL CHECK (event ~ '^[a-z][a-z_]*(\.[a-z][a-z_]*)*$'),
    -- Gen 1's error ID: E- and six characters without 0, O, 1, I or L. The
    -- same ID is in the answer the caller got.
    error_id    text        UNIQUE CHECK (error_id ~ '^E-[2-9A-HJKMNP-Z]{6}$'),
    method      text        CHECK (method ~ '^[A-Z]+$'),
    -- The route's pattern ("POST /api/v1/dev/form-check"), never the
    -- address as typed (it could carry text).
    route       text        CHECK (btrim(route) <> ''),
    status      smallint    CHECK (status BETWEEN 100 AND 599),
    -- The row the line is about, if any: an ID, never its name.
    subject_id  uuid,
    -- Safe parts only: one of our own codes, or Postgres's error code and
    -- the constraint's name ("db 23505 entity_name_unique").
    cause       text        CHECK (btrim(cause) <> ''),
    -- The form fields that failed, by their names in the contract.
    fields      text[]      NOT NULL DEFAULT '{}',
    version     text        NOT NULL,
    git_commit  text        NOT NULL,
    region      text        NOT NULL,
    CHECK (level <> 'error' OR error_id IS NOT NULL)
);
CREATE INDEX log_recent ON ops.log (logged_at);

-- +goose Down
DROP TABLE ops.log;
