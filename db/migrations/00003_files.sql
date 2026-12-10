-- Files (D6, DB3): covers and attachments, owned by the media service. The
-- bytes live in the private Vercel Blob store; this row says what they are.
-- A file row is written once and never edited (a new cover is a new file), so
-- it has no version or change counter: the row that points at it (a book, a
-- story, an attachment) carries those.

-- +goose Up
CREATE TABLE media.file (
    id             uuid        PRIMARY KEY DEFAULT uuidv4(),
    storage_key    text        NOT NULL UNIQUE CHECK (btrim(storage_key) <> ''),
    purpose        text        NOT NULL CHECK (purpose IN ('cover', 'attachment')),
    original_name  text        NOT NULL CHECK (btrim(original_name) <> ''),
    content_type   text        NOT NULL CHECK (btrim(content_type) <> ''),
    size_bytes     bigint      NOT NULL CHECK (size_bytes > 0),
    sha256         text        NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    -- pixel size, for images only
    width          integer     CHECK (width > 0),
    height         integer     CHECK (height > 0),
    created_at     timestamptz NOT NULL DEFAULT now(),
    deleted_at     timestamptz,
    CHECK ((width IS NULL) = (height IS NULL))
);

-- +goose Down
DROP TABLE media.file;
