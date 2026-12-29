-- The Google Sheet's link (phase 69, D9 W1 and W2): one row, in the area that
-- has waited for it since migration 00001.
--
-- * What Bobi set: the spreadsheet's ID (pasted in Settings, never in code, a
--   log line or a test), the title it had when it was linked, and whether the
--   app pushes after each save.
-- * What the app remembers: change_no goes up with every save that changes
--   something the sheet shows; pushed_no is the change the last good push
--   held. The sheet is behind while they differ, since behind_since.
-- * The claim: two pushes never run at once. A push takes it, and it runs out
--   by itself (claimed_until) if the push dies on the way.
-- * A run's result stays in ops.job_run, which gains a short code and the error
--   ID for a run that failed: codes and IDs only, never a name (D8).
--
-- area_sheet and area_ops (the API's login) reach both through the default
-- privileges of migration 00008. Only adds: the version before this one runs
-- on the migrated database unchanged.

-- +goose Up
CREATE TABLE sheet.link (
    only_one         boolean     PRIMARY KEY DEFAULT true CHECK (only_one),
    spreadsheet_id   text        CHECK (spreadsheet_id ~ '^[A-Za-z0-9_-]{20,100}$'),
    title            text,
    linked_at        timestamptz,
    push_after_save  boolean     NOT NULL DEFAULT true,
    version          integer     NOT NULL DEFAULT 1,
    change_no        bigint      NOT NULL DEFAULT 0,
    changed_at       timestamptz,
    behind_since     timestamptz,
    pushed_no        bigint      NOT NULL DEFAULT 0,
    claim            uuid,
    claimed_no       bigint,
    claimed_until    timestamptz,
    last_pull_at     timestamptz,
    CHECK (pushed_no <= change_no),
    CHECK ((spreadsheet_id IS NULL) = (linked_at IS NULL)),
    CHECK ((claim IS NULL) = (claimed_until IS NULL) AND (claim IS NULL) = (claimed_no IS NULL))
);
INSERT INTO sheet.link DEFAULT VALUES;

ALTER TABLE ops.job_run
    ADD COLUMN code     text CHECK (code ~ '^[a-z0-9_.]{1,60}$'),
    ADD COLUMN error_id text CHECK (error_id ~ '^E-[2-9A-HJKMNP-Z]{6}$');

-- +goose Down
ALTER TABLE ops.job_run DROP COLUMN error_id, DROP COLUMN code;
DROP TABLE sheet.link;
