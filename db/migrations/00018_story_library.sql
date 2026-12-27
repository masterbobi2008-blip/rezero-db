-- The story library (phase 39.2, D18 L1 to L6): every side story of Bobi's
-- library, waiting to be picked. It has tables of its own, so it counts
-- nowhere: no list, stat, ranking or golden check reads them. A story of his
-- becomes a library story's only through core.side_story.library_story, or
-- through app_title for the ones that were in the app before the library.
--
-- * The number is the tool's own (it never changes and never goes to the
--   web app: numbers with gaps would say how many are hidden). The API uses
--   the random id.
-- * Rows are only added. An import never changes one: a story's new PDF is a
--   new row of library_pdf, and the newest row of a step is the one that
--   counts, so a corrected page count or a Drive link needs no UPDATE.
-- * No device holds these rows, so they have no version or change counter.
-- * The API reads them and can't write them. rezero_library, the importer's
--   login (server/cmd/library), reads what the views read and adds rows here
--   and in ops.job_run, nothing else; it starts with a random password nobody
--   knows, like the other logins (docs/runbook.md, "The story library").
--
-- Only adds: the version before this one runs on the migrated database
-- unchanged, so a rollback of the deployment stays safe (phase 8).

-- +goose Up
CREATE TABLE core.library_story (
    number       integer     PRIMARY KEY CHECK (number > 0),
    id           uuid        NOT NULL UNIQUE DEFAULT uuidv4(),
    title        text        NOT NULL CHECK (btrim(title) <> ''),
    arc          smallint    CHECK (arc > 0),            -- empty: hidden
    kind         text        NOT NULL CHECK (kind IN ('short', 'chapters')),
    translation  text        NOT NULL CHECK (translation IN ('human', 'edited', 'machine')),
    app_title    text        CHECK (btrim(app_title) <> ''), -- his story it is, when that was in the app first
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE core.library_chapter (
    story        integer     NOT NULL REFERENCES core.library_story (number),
    position     integer     NOT NULL CHECK (position > 0),
    title        text        NOT NULL CHECK (btrim(title) <> ''),
    unlock_arc   smallint    CHECK (unlock_arc > 0),
    PRIMARY KEY (story, position)
);

-- One row per PDF made: a story that unlocks in steps has one per step, each
-- holding every chapter up to it.
CREATE TABLE core.library_pdf (
    id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    story        integer     NOT NULL REFERENCES core.library_story (number),
    step_arc     smallint    CHECK (step_arc > 0),
    chapters     integer     NOT NULL CHECK (chapters >= 0),  -- how many it holds; 0 for a short story
    pages        integer     NOT NULL CHECK (pages > 0),
    estimate     boolean     NOT NULL,
    starts       integer[]   NOT NULL DEFAULT '{}',           -- each chapter's first page
    sha256       text        CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    drive_id     text,
    added_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX library_pdf_story ON core.library_pdf (story, step_arc, id);

-- The translator's notes and credits, by the chapter they belong to (from 1).
CREATE TABLE core.library_text (
    story        integer     NOT NULL REFERENCES core.library_story (number),
    kind         text        NOT NULL CHECK (kind IN ('note', 'credit')),
    chapter      integer     NOT NULL CHECK (chapter > 0),
    position     integer     NOT NULL CHECK (position > 0),
    text         text        NOT NULL CHECK (btrim(text) <> ''),
    PRIMARY KEY (story, kind, chapter, position)
);

-- What a story picked from the library keeps: which one it is, and whether
-- its pages are still the library's (they then grow when the next chapters
-- unlock) or his own number.
ALTER TABLE core.side_story ADD COLUMN library_story integer REFERENCES core.library_story (number);
ALTER TABLE core.side_story ADD COLUMN library_pages boolean NOT NULL DEFAULT false;

-- The API reads the library and never writes it.
REVOKE INSERT, UPDATE, DELETE
    ON core.library_story, core.library_chapter, core.library_pdf, core.library_text
    FROM area_core;

-- +goose StatementBegin
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rezero_library') THEN
        EXECUTE format('CREATE ROLE rezero_library LOGIN PASSWORD %L',
                       gen_random_uuid()::text || gen_random_uuid()::text);
    END IF;
END;
$$;
-- +goose StatementEnd

-- Read: what the views read, so the importer can prove it changed none.
GRANT USAGE ON SCHEMA core TO rezero_library;
GRANT SELECT ON ALL TABLES IN SCHEMA core TO rezero_library;
ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT SELECT ON TABLES TO rezero_library;
GRANT USAGE ON SCHEMA media TO rezero_library;
GRANT SELECT (id, purpose, original_name, content_type, size_bytes, width, height, created_at, deleted_at)
    ON media.file TO rezero_library;

-- Add: the library's rows and its own job-run record.
GRANT INSERT ON core.library_story, core.library_chapter, core.library_pdf, core.library_text TO rezero_library;
GRANT USAGE ON SCHEMA ops TO rezero_library;
GRANT SELECT, INSERT ON ops.job_run TO rezero_library;

-- +goose Down
REVOKE ALL ON ops.job_run FROM rezero_library;
REVOKE ALL ON SCHEMA ops FROM rezero_library;
REVOKE ALL ON media.file FROM rezero_library;
REVOKE ALL ON SCHEMA media FROM rezero_library;
ALTER DEFAULT PRIVILEGES IN SCHEMA core REVOKE ALL ON TABLES FROM rezero_library;
REVOKE ALL ON ALL TABLES IN SCHEMA core FROM rezero_library;
REVOKE ALL ON SCHEMA core FROM rezero_library;
DROP ROLE rezero_library;
ALTER TABLE core.side_story DROP COLUMN library_pages;
ALTER TABLE core.side_story DROP COLUMN library_story;
DROP TABLE core.library_text;
DROP TABLE core.library_pdf;
DROP TABLE core.library_chapter;
DROP TABLE core.library_story;
