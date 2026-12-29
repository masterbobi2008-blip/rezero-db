-- Pull from the Google Sheet (phase 72, D9 W1): what Pull remembers.
--
-- * seen_rating: the parts of a story's rating as they stood in the sheet when
--   Pull last took them, left them or found them the same. What stands there
--   unchanged isn't offered again, also when the app's own rating moves on.
-- * left_row: a row without an App Id that he left unticked, by its name as it is
--   compared (no capitals, single spaces). It is offered again once the row says
--   something else (row_key is a fingerprint of the whole row, no words).
-- * to_link: stories whose App Id a push writes into the sheet, beside their name.
-- * change_log.via: a change Pull made. The actor stays Bobi: he ticked it.
--
-- All three belong to the linked spreadsheet and are emptied when another one is
-- linked. area_sheet (the API's login) reaches them through the default
-- privileges of migration 00008. Only adds: the version before this one runs on
-- the migrated database unchanged.

-- +goose Up
CREATE TABLE sheet.seen_rating (
    work_id            uuid        NOT NULL REFERENCES core.work (id) ON DELETE CASCADE,
    rubric_version_id  uuid        NOT NULL REFERENCES core.rubric_version (id) ON DELETE CASCADE,
    parts              text        NOT NULL CHECK (length(parts) <= 2000),
    seen_at            timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (work_id, rubric_version_id)
);

CREATE TABLE sheet.left_row (
    name     text        PRIMARY KEY CHECK (btrim(name) <> '' AND length(name) <= 2000),
    row_key  text        NOT NULL CHECK (row_key ~ '^[0-9a-f]{16}$'),
    seen_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sheet.to_link (
    work_id   uuid        PRIMARY KEY REFERENCES core.work (id) ON DELETE CASCADE,
    added_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE core.change_log ADD COLUMN via text CHECK (via IN ('pull'));

-- +goose Down
ALTER TABLE core.change_log DROP COLUMN via;
DROP TABLE sheet.to_link;
DROP TABLE sheet.left_row;
DROP TABLE sheet.seen_rating;
