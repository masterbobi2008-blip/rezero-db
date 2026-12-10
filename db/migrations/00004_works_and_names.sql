-- What Bobi reads, the books they come in, and the people, places and camps
-- in them (D6).
--
-- * Each entry is its own work. A main volume and a side story add their own
--   facts in a table of their own, keyed by the work. The (work_id,
--   work_kind) foreign keys make the database refuse a side story's facts on
--   a main volume's work, and the other way round.
-- * Volumes and arcs are referred to by their number, their permanent
--   identity, which is also what the rules work with.
-- * Camps and places are rows of data, never values in a check (D8): the
--   kind column holds only "character", "location" or "camp".
-- * Soft delete (D15): deleting a story marks its links deleted in the same
--   save (the API's job). The ON DELETE CASCADE rules only act when the Trash
--   is emptied for good (phase 6 fix 9).

-- +goose Up
CREATE TABLE core.work (
    id               uuid        PRIMARY KEY DEFAULT uuidv4(),
    kind             text        NOT NULL CHECK (kind IN ('main_volume', 'side_story', 'other')),
    -- A main volume has no title of its own: it shows as "Volume N" (fix 4).
    title            text        CHECK (btrim(title) <> ''),
    pages            integer     CHECK (pages > 0),
    first_text_page  integer     NOT NULL DEFAULT 1 CHECK (first_text_page >= 1),
    publication_id   uuid,       -- foreign key added below, once publication exists
    notes            text,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    version          integer     NOT NULL DEFAULT 1,
    deleted_at       timestamptz,
    change_seq       bigint      NOT NULL DEFAULT 0,
    UNIQUE (id, kind),
    CHECK (title IS NOT NULL OR kind = 'main_volume'),
    CHECK (pages IS NULL OR first_text_page <= pages)
);
CREATE UNIQUE INDEX work_title_key ON core.work (kind, lower(title))
    WHERE deleted_at IS NULL AND title IS NOT NULL;

CREATE TABLE core.main_volume (
    work_id     uuid        PRIMARY KEY,
    work_kind   text        NOT NULL DEFAULT 'main_volume' CHECK (work_kind = 'main_volume'),
    number      smallint    NOT NULL UNIQUE CHECK (number BETWEEN 1 AND 46),
    arc_number  smallint    NOT NULL REFERENCES core.arc (number),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    version     integer     NOT NULL DEFAULT 1,
    deleted_at  timestamptz,
    change_seq  bigint      NOT NULL DEFAULT 0,
    FOREIGN KEY (work_id, work_kind) REFERENCES core.work (id, kind) ON DELETE CASCADE
);

-- A book or product: holds the cover, edition and release date for the works
-- inside it. Never logged, rated or queued (D6). Its name is spoiler-free.
CREATE TABLE core.publication (
    id                uuid        PRIMARY KEY DEFAULT uuidv4(),
    name              text        NOT NULL CHECK (btrim(name) <> ''),
    source_type_id    uuid        NOT NULL REFERENCES core.source_type (id),
    number            integer     CHECK (number > 0),
    came_with_volume  smallint    REFERENCES core.main_volume (number),
    release_date      date,
    edition           text,
    cover_file_id     uuid        REFERENCES media.file (id),
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    version           integer     NOT NULL DEFAULT 1,
    deleted_at        timestamptz,
    change_seq        bigint      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX publication_name_key ON core.publication (lower(name))
    WHERE deleted_at IS NULL;

ALTER TABLE core.work ADD CONSTRAINT work_publication_id_fkey
    FOREIGN KEY (publication_id) REFERENCES core.publication (id);

-- Characters, locations and camps (D6). Visibility "auto" follows the met
-- rule (reveal); "met" and "hidden" are Bobi's own choices.
CREATE TABLE core.entity (
    id                uuid        PRIMARY KEY DEFAULT uuidv4(),
    kind              text        NOT NULL CHECK (kind IN ('character', 'location', 'camp')),
    name              text        NOT NULL CHECK (btrim(name) <> ''),
    first_volume      smallint    REFERENCES core.main_volume (number),
    visibility        text        NOT NULL DEFAULT 'auto' CHECK (visibility IN ('auto', 'met', 'hidden')),
    from_master_list  boolean     NOT NULL DEFAULT false,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    version           integer     NOT NULL DEFAULT 1,
    deleted_at        timestamptz,
    change_seq        bigint      NOT NULL DEFAULT 0,
    UNIQUE (id, kind)
);
-- Unique per kind: a character and a place may share a name (fix 6).
CREATE UNIQUE INDEX entity_name_key ON core.entity (kind, lower(name))
    WHERE deleted_at IS NULL;

-- One row per alias (gen 1 kept them as comma-separated text).
CREATE TABLE core.entity_alias (
    id          uuid        PRIMARY KEY DEFAULT uuidv4(),
    entity_id   uuid        NOT NULL REFERENCES core.entity (id) ON DELETE CASCADE,
    alias       text        NOT NULL CHECK (btrim(alias) <> ''),
    position    integer     NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    version     integer     NOT NULL DEFAULT 1,
    deleted_at  timestamptz,
    change_seq  bigint      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX entity_alias_key ON core.entity_alias (entity_id, lower(alias))
    WHERE deleted_at IS NULL;

-- A side story's own facts (D6). Its status values are the rules' (03), not
-- names. Its source type lives here because a story with no book (a web
-- novel) still has one (fix 2).
CREATE TABLE core.side_story (
    work_id              uuid        PRIMARY KEY,
    work_kind            text        NOT NULL DEFAULT 'side_story' CHECK (work_kind = 'side_story'),
    status               text        NOT NULL DEFAULT 'upcoming'
                                     CHECK (status IN ('upcoming', 'reading', 'completed', 'bypassed', 'dropped')),
    banner_arc           smallint    NOT NULL REFERENCES core.arc (number),
    banner_sort_key      numeric     NOT NULL,
    story_period_id      uuid        REFERENCES core.story_period (id),
    placement_volume     smallint    REFERENCES core.main_volume (number), -- "after Volume N"
    safe_after_volume    smallint    REFERENCES core.main_volume (number),
    read_after_override  smallint    REFERENCES core.main_volume (number), -- empty = follow the log
    source_type_id       uuid        REFERENCES core.source_type (id),
    camp_id              uuid,
    camp_kind            text        NOT NULL DEFAULT 'camp' CHECK (camp_kind = 'camp'),
    focus_note           text,
    rating_note          text,
    confirmed_at         timestamptz, -- empty = an imported draft still to confirm
    cover_file_id        uuid        REFERENCES media.file (id), -- only when its book has none
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    version              integer     NOT NULL DEFAULT 1,
    deleted_at           timestamptz,
    change_seq           bigint      NOT NULL DEFAULT 0,
    FOREIGN KEY (work_id, work_kind) REFERENCES core.work (id, kind) ON DELETE CASCADE,
    -- the camp must be an entity of kind "camp"
    FOREIGN KEY (camp_id, camp_kind) REFERENCES core.entity (id, kind)
);

-- Who and what appears in a work. Characters have a role (main or
-- supporting); places don't. Camps are linked through side_story, not here.
CREATE TABLE core.work_entity (
    id           uuid        PRIMARY KEY DEFAULT uuidv4(),
    work_id      uuid        NOT NULL REFERENCES core.work (id) ON DELETE CASCADE,
    entity_id    uuid        NOT NULL,
    entity_kind  text        NOT NULL CHECK (entity_kind IN ('character', 'location')),
    role         text        CHECK (role IN ('main', 'supporting')),
    position     integer     NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    version      integer     NOT NULL DEFAULT 1,
    deleted_at   timestamptz,
    change_seq   bigint      NOT NULL DEFAULT 0,
    FOREIGN KEY (entity_id, entity_kind) REFERENCES core.entity (id, kind) ON DELETE CASCADE,
    CHECK ((entity_kind = 'character') = (role IS NOT NULL))
);
CREATE UNIQUE INDEX work_entity_key ON core.work_entity (work_id, entity_id)
    WHERE deleted_at IS NULL;

-- Which files belong to which work (any work, not only side stories).
CREATE TABLE core.work_attachment (
    id          uuid        PRIMARY KEY DEFAULT uuidv4(),
    work_id     uuid        NOT NULL REFERENCES core.work (id) ON DELETE CASCADE,
    file_id     uuid        NOT NULL REFERENCES media.file (id),
    position    integer     NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    version     integer     NOT NULL DEFAULT 1,
    deleted_at  timestamptz,
    change_seq  bigint      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX work_attachment_key ON core.work_attachment (work_id, file_id)
    WHERE deleted_at IS NULL;

CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.work
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.main_volume
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.publication
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.entity
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.entity_alias
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.side_story
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.work_entity
    FOR EACH ROW EXECUTE FUNCTION core.track_change();
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.work_attachment
    FOR EACH ROW EXECUTE FUNCTION core.track_change();

-- +goose Down
DROP TABLE core.work_attachment;
DROP TABLE core.work_entity;
DROP TABLE core.side_story;
DROP TABLE core.entity_alias;
DROP TABLE core.entity;
ALTER TABLE core.work DROP CONSTRAINT work_publication_id_fkey;
DROP TABLE core.publication;
DROP TABLE core.main_volume;
DROP TABLE core.work;
