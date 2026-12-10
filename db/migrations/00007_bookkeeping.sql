-- Bookkeeping (D6, D15): the settings row, the change log, the outbox's
-- processed operations, and job runs. The change log, processed operations
-- and job runs are append-only records, never hidden, so their IDs are
-- UUIDv7 (time-ordered, D6) and they carry no version or change counter.

-- +goose Up
-- Exactly one row: the "single" column can only be true, and it's unique.
CREATE TABLE core.settings (
    id                        uuid         PRIMARY KEY DEFAULT uuidv4(),
    single                    boolean      NOT NULL DEFAULT true UNIQUE CHECK (single),
    journey_start             date         NOT NULL,
    planning_pace             numeric(4,1) CHECK (planning_pace BETWEEN 0.1 AND 999.9), -- empty = measured
    stats_from_day            integer      NOT NULL CHECK (stats_from_day >= 1),
    list_density              text         NOT NULL CHECK (list_density IN ('comfortable', 'compact')),
    date_format               text         NOT NULL CHECK (btrim(date_format) <> ''),
    show_all_covers           boolean      NOT NULL DEFAULT false,
    english_volumes_released  smallint     NOT NULL CHECK (english_volumes_released BETWEEN 1 AND 46),
    created_at                timestamptz  NOT NULL DEFAULT now(),
    updated_at                timestamptz  NOT NULL DEFAULT now(),
    version                   integer      NOT NULL DEFAULT 1,
    deleted_at                timestamptz,
    change_seq                bigint       NOT NULL DEFAULT 0
);
CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON core.settings
    FOR EACH ROW EXECUTE FUNCTION core.track_change();

-- Every change, field by field (DATA-3 reads it later). save_id groups the
-- fields of one save.
CREATE TABLE core.change_log (
    id          uuid        PRIMARY KEY DEFAULT uuidv7(),
    save_id     uuid        NOT NULL,
    changed_at  timestamptz NOT NULL DEFAULT now(),
    table_name  text        NOT NULL CHECK (btrim(table_name) <> ''),
    row_id      uuid        NOT NULL,
    action      text        NOT NULL CHECK (action IN ('insert', 'update', 'delete', 'restore')),
    field       text,
    old_value   text,
    new_value   text,
    device      text,
    actor       text        NOT NULL CHECK (actor IN ('bobi', 'job', 'move')),
    CHECK (action <> 'update' OR field IS NOT NULL)
);
CREATE INDEX change_log_row ON core.change_log (table_name, row_id, changed_at);

-- The offline outbox's memory (D15, N1): each save carries its own operation
-- ID, so a retry is answered from here instead of counting twice.
CREATE TABLE core.processed_ops (
    op_id          uuid        PRIMARY KEY, -- made on the device (UUIDv7)
    received_at    timestamptz NOT NULL DEFAULT now(),
    result_status  smallint    NOT NULL CHECK (result_status BETWEEN 100 AND 599),
    result         jsonb
);

-- Every job run (D9): backups, imports, sheet pushes and pulls…
CREATE TABLE ops.job_run (
    id            uuid        PRIMARY KEY DEFAULT uuidv7(),
    job           text        NOT NULL CHECK (btrim(job) <> ''),
    started_at    timestamptz NOT NULL DEFAULT now(),
    finished_at   timestamptz,
    status        text        NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'failed')),
    rows_read     integer     CHECK (rows_read >= 0),
    rows_written  integer     CHECK (rows_written >= 0),
    report        text        NOT NULL DEFAULT '',
    CHECK (finished_at IS NULL OR finished_at >= started_at),
    CHECK ((status = 'running') = (finished_at IS NULL))
);
CREATE INDEX job_run_recent ON ops.job_run (job, started_at DESC);

-- +goose Down
DROP TABLE ops.job_run;
DROP TABLE core.processed_ops;
DROP TABLE core.change_log;
DROP TABLE core.settings;
