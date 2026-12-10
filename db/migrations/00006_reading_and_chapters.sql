-- Reading sessions, the queue and chapter maps (D6).

-- +goose Up
-- Mainline or side content comes from the work (gen 1 stored a "kind").
-- logged_at is when the session was logged (on the device, for the offline
-- outbox): within a day the rules read sessions in that order (read-around),
-- and random IDs have no order of their own (fix 7). Ties go by id.
CREATE TABLE core.reading_session (
    id            uuid        PRIMARY KEY DEFAULT uuidv4(),
    session_date  date        NOT NULL, -- the Sofia date when logged (D15)
    work_id       uuid        NOT NULL REFERENCES core.work (id) ON DELETE CASCADE,
    page_from     integer     NOT NULL CHECK (page_from >= 0),
    page_to       integer     NOT NULL,
    is_reread     boolean     NOT NULL DEFAULT false,
    is_estimated  boolean     NOT NULL DEFAULT false,
    note          text,
    logged_at     timestamptz NOT NULL DEFAULT now(),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    version       integer     NOT NULL DEFAULT 1,
    deleted_at    timestamptz,
    change_seq    bigint      NOT NULL DEFAULT 0,
    CHECK (page_to >= page_from)
);
CREATE INDEX reading_session_log_order ON core.reading_session (session_date, logged_at, id);

-- The queue: a sort key with gaps, so moving an item changes one row (D6).
-- Finished items stay as history; the log says which are finished.
CREATE TABLE core.queue_entry (
    id              uuid        PRIMARY KEY DEFAULT uuidv4(),
    work_id         uuid        NOT NULL REFERENCES core.work (id) ON DELETE CASCADE,
    sort_key        numeric     NOT NULL,
    heading         text        CHECK (btrim(heading) <> ''), -- gen 1's "bridge label"
    pages_override  integer     CHECK (pages_override > 0),
    note            text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    version         integer     NOT NULL DEFAULT 1,
    deleted_at      timestamptz,
    change_seq      bigint      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX queue_entry_sort_key_key ON core.queue_entry (sort_key)
    WHERE deleted_at IS NULL;

-- One map per work; a "parked" map has no work yet (a researched book not
-- in the database).
CREATE TABLE core.chapter_map (
    id              uuid        PRIMARY KEY DEFAULT uuidv4(),
    work_id         uuid        REFERENCES core.work (id) ON DELETE CASCADE,
    track_chapters  boolean     NOT NULL DEFAULT false, -- a story's switch; volumes always show
    research_key    text        NOT NULL CHECK (btrim(research_key) <> ''),
    research_name   text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    version         integer     NOT NULL DEFAULT 1,
    deleted_at      timestamptz,
    change_seq      bigint      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX chapter_map_work_key ON core.chapter_map (work_id)
    WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX chapter_map_research_key_key ON core.chapter_map (lower(research_key))
    WHERE deleted_at IS NULL;

-- Only start pages are stored; ends are calculated (03). A number belongs
-- only to a chapter, a label only to an "other" part.
CREATE TABLE core.chapter_part (
    id              uuid        PRIMARY KEY DEFAULT uuidv4(),
    chapter_map_id  uuid        NOT NULL REFERENCES core.chapter_map (id) ON DELETE CASCADE,
    position        integer     NOT NULL CHECK (position >= 0),
    kind            text        NOT NULL CHECK (kind IN ('prologue', 'chapter', 'interlude', 'epilogue', 'other')),
    number          integer     CHECK (number >= 0),
    label           text        CHECK (btrim(label) <> ''),
    title           text,
    start_page      integer     CHECK (start_page >= 1),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    version         integer     NOT NULL DEFAULT 1,
    deleted_at      timestamptz,
    change_seq      bigint      NOT NULL DEFAULT 0,
    CHECK (number IS NULL OR kind = 'chapter'),
    CHECK (label IS NULL OR kind = 'other')
);
CREATE UNIQUE INDEX chapter_part_position_key ON core.chapter_part (chapter_map_id, position)
    WHERE deleted_at IS NULL;

CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.reading_session
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.queue_entry
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.chapter_map
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.chapter_part
    FOR EACH ROW EXECUTE FUNCTION core.track_change();

-- +goose Down
DROP TABLE core.chapter_part;
DROP TABLE core.chapter_map;
DROP TABLE core.queue_entry;
DROP TABLE core.reading_session;
