"""Writing the plan to Postgres (phase 21).

The one place this tool talks to the database, with psycopg and plain SQL (D6
DB2). Everything is one transaction: empty gen 2's moved data (the seeds
stay), fill in the seeded rows, insert the rest, count what the database now
holds, and commit only if every count is what the plan said. ``--check`` does
all of it and rolls back.

An error from Postgres is reduced to its SQLSTATE, the table and the
constraint's name (``db.23505 table=work constraint=work_title_key``), never
its message or detail, which quote the row's values.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from decimal import Decimal
from typing import Any, LiteralString

import psycopg
from psycopg import sql

from rezero_move.guard import end_of_last_move
from rezero_move.plan import FILES_TABLE, INSERT_ORDER, Plan, Update
from rezero_move.report import Check
from rezero_move.safe import MoveError
from rezero_move.seeds import (
    SEEDED_CAMPS,
    SEEDED_PERIOD_KEYS,
    VOLUME_COUNT,
    SeedComponent,
    SeedPeriod,
    Seeds,
    SeedVersion,
    SeedVolume,
)

Conn = psycopg.Connection[tuple[Any, ...]]
Cur = psycopg.Cursor[tuple[Any, ...]]

SEEDED_FIRST_TEXT_PAGE = {2: 13, 3: 14}
"""Volume 2's text starts on page 13 and Volume 3's on page 14 (migration 00009)."""

# Every synced core table the foreign-rows lock looks at (those with change_seq).
_SYNCED = (
    "arc",
    "story_period",
    "source_type",
    "work",
    "main_volume",
    "publication",
    "entity",
    "entity_alias",
    "side_story",
    "work_entity",
    "work_attachment",
    "rubric_version",
    "rubric_component",
    "rating",
    "rating_value",
    "reading_session",
    "queue_entry",
    "chapter_map",
    "chapter_part",
    "settings",
)

# Files the move wrote are named under the prefix gen1/ in media.file (and in Blob).
_MOVED_FILES: LiteralString = "starts_with(storage_key, 'gen1/')"

# Rows a database with no earlier move may hold (the seeds), per table. A
# row outside this is foreign. (Seeded rows that the move fills in are not.)
_NOT_SEEDS: dict[str, LiteralString] = {
    "core.work": "kind <> 'main_volume'",
    "core.side_story": "true",
    "core.work_attachment": "true",
    "core.entity": "NOT (kind = 'camp' AND lower(name) = ANY(%(camps)s))",
    "core.entity_alias": "true",
    "core.publication": "name !~ '^Re:Zero Volume [0-9]+$'",
    "core.work_entity": "true",
    "core.rubric_version": "lower(code) NOT IN ('v2', 'v3')",
    "core.rating": "true",
    "core.rating_value": "true",
    "core.reading_session": "true",
    "core.queue_entry": "true",
    "core.chapter_map": "true",
    "core.chapter_part": "true",
}


@contextmanager
def guarded(table: str | None = None) -> Iterator[None]:
    """Turns a Postgres error into a ``MoveError`` that holds no value."""
    try:
        yield
    except psycopg.Error as exc:
        diag = exc.diag
        raise MoveError(
            f"db.{exc.sqlstate or 'error'}",
            table or diag.table_name,
            None,
            None,
            diag.constraint_name,
        ) from None


def connect(url: str) -> Conn:
    """Opens the connection (autocommit: the reload opens its own transaction)."""
    try:
        return psycopg.connect(url, autocommit=True)
    except psycopg.Error as exc:
        raise MoveError(f"db.connect_failed.{exc.sqlstate or 'none'}") from None


def _ident(name: str) -> sql.Identifier:
    return sql.Identifier(*name.split("."))


# ---- what the database already holds ------------------------------------------------------


def read_seeds(conn: Conn) -> Seeds:
    """The seeded rows (migrations 00009 and 00010) as they are in this database."""
    with guarded(), conn.cursor() as cur:
        cur.execute("SELECT number, id FROM core.arc WHERE deleted_at IS NULL")
        arcs = {int(n): i for n, i in cur.fetchall()}
        cur.execute(
            "SELECT sort_key, id, kind FROM core.story_period "
            "WHERE deleted_at IS NULL AND sort_key = ANY(%s)",
            (list(SEEDED_PERIOD_KEYS),),
        )
        periods = {Decimal(k): SeedPeriod(i, kind) for k, i, kind in cur.fetchall()}
        cur.execute("SELECT lower(name), id FROM core.source_type WHERE deleted_at IS NULL")
        source_types = {str(n): i for n, i in cur.fetchall()}
        cur.execute(
            "SELECT mv.number, w.id, w.publication_id, mv.arc_number "
            "FROM core.main_volume mv JOIN core.work w ON w.id = mv.work_id "
            "WHERE mv.deleted_at IS NULL AND w.publication_id IS NOT NULL"
        )
        volumes = {
            int(n): SeedVolume(int(n), w, p, int(a), SEEDED_FIRST_TEXT_PAGE.get(int(n), 1))
            for n, w, p, a in cur.fetchall()
        }
        cur.execute(
            "SELECT lower(code), id FROM core.rubric_version "
            "WHERE deleted_at IS NULL AND lower(code) IN ('v2', 'v3')"
        )
        versions = {str(c): SeedVersion(i, str(c)) for c, i in cur.fetchall()}
        cur.execute(
            "SELECT lower(v.code), lower(c.code), c.id FROM core.rubric_component c "
            "JOIN core.rubric_version v ON v.id = c.rubric_version_id "
            "WHERE c.deleted_at IS NULL AND v.deleted_at IS NULL AND lower(v.code) IN ('v2', 'v3')"
        )
        components = {
            (str(v), str(c)): SeedComponent(i, str(v), str(c)) for v, c, i in cur.fetchall()
        }
        cur.execute(
            "SELECT lower(name), id FROM core.entity "
            "WHERE kind = 'camp' AND deleted_at IS NULL AND lower(name) = ANY(%s)",
            ([c.lower() for c in SEEDED_CAMPS],),
        )
        camps = {str(n): i for n, i in cur.fetchall()}
        cur.execute("SELECT id FROM core.settings WHERE deleted_at IS NULL")
        settings = cur.fetchall()
    complete = (
        len(arcs) == 10
        and len(periods) == len(SEEDED_PERIOD_KEYS)
        and len(source_types) == 13
        and len(volumes) == VOLUME_COUNT
        and len(versions) == 2
        and len(components) == 7
        and len(camps) == len(SEEDED_CAMPS)
        and len(settings) == 1
    )
    if not complete:
        raise MoveError("seed.database_incomplete")
    return Seeds(
        arcs=arcs,
        periods=periods,
        source_types=source_types,
        volumes=volumes,
        versions=versions,
        components=components,
        camps=camps,
        settings_id=settings[0][0],
    )


def _scalar(cur: Cur) -> int:
    """The one number a count query returned."""
    row = cur.fetchone()
    return int(row[0]) if row else 0


def foreign_rows(conn: Conn) -> dict[str, int]:
    """Rows in this database that the last successful move didn't write (lock 3).

    After a move: any synced row whose change counter is past the move's end.
    With no move yet: any row that isn't a seed. Counts per table, never rows.
    """
    found: dict[str, int] = {}
    with guarded(), conn.cursor() as cur:
        cur.execute(
            "SELECT report FROM ops.job_run WHERE job = 'move' AND status = 'succeeded' "
            "ORDER BY started_at DESC LIMIT 1"
        )
        last = cur.fetchone()
        end = end_of_last_move(str(last[0])) if last else None
        if end is None:
            for table, not_seed in _NOT_SEEDS.items():
                cur.execute(
                    sql.SQL("SELECT count(*) FROM {} WHERE {}").format(
                        _ident(table), sql.SQL(not_seed)
                    ),
                    {"camps": [c.lower() for c in SEEDED_CAMPS]},
                )
                count = _scalar(cur)
                if count:
                    found[table] = count
        else:
            for table in _SYNCED:
                cur.execute(
                    sql.SQL("SELECT count(*) FROM {} WHERE change_seq > %s").format(
                        _ident(f"core.{table}")
                    ),
                    (end,),
                )
                count = _scalar(cur)
                if count:
                    found[f"core.{table}"] = count
        # A file the move didn't write (a cover or attachment added in gen 2). Spines
        # (phase 39.1) aren't counted: gen 1 has none, and a reload leaves them alone.
        cur.execute(
            "SELECT count(*) FROM media.file "
            "WHERE NOT starts_with(storage_key, 'gen1/') AND purpose <> 'spine'"
        )
        count = _scalar(cur)
        if count:
            found["media.file"] = count
    return found


# ---- the job-run record -----------------------------------------------------------------------


def start_job(conn: Conn) -> uuid.UUID:
    """Records that a move is running (its own small transaction, committed at once)."""
    with guarded("ops.job_run"), conn.cursor() as cur:
        cur.execute(
            "UPDATE ops.job_run SET status = 'failed', finished_at = clock_timestamp(), "
            "report = 'Closed by the next move: it never finished.' "
            "WHERE job = 'move' AND status = 'running'"
        )
        cur.execute("INSERT INTO ops.job_run (job) VALUES ('move') RETURNING id")
        row = cur.fetchone()
    if row is None:
        raise MoveError("db.job_run_not_made")
    return uuid.UUID(str(row[0]))


def fail_job(conn: Conn, job: uuid.UUID, report: str) -> None:
    """Marks the run failed, with the report text (counts and codes only)."""
    with guarded("ops.job_run"), conn.cursor() as cur:
        cur.execute(
            "UPDATE ops.job_run SET status = 'failed', finished_at = clock_timestamp(), "
            "report = %s WHERE id = %s",
            (report, job),
        )


# ---- empty and reload -------------------------------------------------------------------------

_EMPTY: tuple[LiteralString, ...] = (
    "DELETE FROM core.work_attachment",
    "DELETE FROM core.rating_value",
    "DELETE FROM core.rating",
    "DELETE FROM core.chapter_part",
    "DELETE FROM core.chapter_map",
    "DELETE FROM core.queue_entry",
    "DELETE FROM core.reading_session",
    "DELETE FROM core.work_entity",
    "DELETE FROM core.entity_alias",
    "DELETE FROM core.side_story",
    "DELETE FROM core.work WHERE kind <> 'main_volume'",
)


def _empty(cur: Cur, seeds: Seeds) -> None:
    """Takes out everything the move wrote. The seeded rows stay."""
    for statement in _EMPTY:
        cur.execute(statement)
    cur.execute(
        "DELETE FROM core.entity WHERE NOT (kind = 'camp' AND lower(name) = ANY(%s))",
        ([c.lower() for c in SEEDED_CAMPS],),
    )
    cur.execute(
        "DELETE FROM core.publication WHERE id <> ALL(%s)",
        ([v.publication_id for v in seeds.volumes.values()],),
    )
    # The seeded books stay, so their covers are let go before the files are.
    cur.execute("UPDATE core.publication SET cover_file_id = NULL WHERE cover_file_id IS NOT NULL")
    cur.execute("DELETE FROM media.file WHERE starts_with(storage_key, 'gen1/')")
    cur.execute(
        "DELETE FROM core.rubric_component WHERE id <> ALL(%s)",
        ([c.id for c in seeds.components.values()],),
    )
    cur.execute(
        "DELETE FROM core.rubric_version WHERE id <> ALL(%s)",
        ([v.id for v in seeds.versions.values()],),
    )
    cur.execute("DELETE FROM ops.job_run WHERE job LIKE 'gen1.sheet.%'")


def _count(cur: Cur, table: str) -> int:
    query = sql.SQL("SELECT count(*) FROM {}").format(_ident(table))
    if table == "ops.job_run":
        query += sql.SQL(" WHERE job LIKE 'gen1.sheet.%'")
    elif table == FILES_TABLE:
        query += sql.SQL(" WHERE ") + sql.SQL(_MOVED_FILES)
    cur.execute(query)
    row = cur.fetchone()
    return int(row[0]) if row else 0


def _apply(cur: Cur, update: Update) -> None:
    columns = list(update.values)
    query = sql.SQL("UPDATE {} SET {} WHERE {} = %s").format(
        _ident(update.table),
        sql.SQL(", ").join(sql.SQL("{} = %s").format(sql.Identifier(c)) for c in columns),
        sql.Identifier(update.key_column),
    )
    with guarded(update.table):
        cur.execute(query, [*update.values.values(), update.key])
    if cur.rowcount != 1:
        raise MoveError("seed.not_found", update.table)


def _insert(cur: Cur, table: str, rows: list[dict[str, object]]) -> None:
    """Inserts rows; rows with the same columns go in together."""
    groups: dict[tuple[str, ...], list[dict[str, object]]] = {}
    for row in rows:
        groups.setdefault(tuple(row), []).append(row)
    for columns, group in groups.items():
        query = sql.SQL("INSERT INTO {} ({}) VALUES ({})").format(
            _ident(table),
            sql.SQL(", ").join(sql.Identifier(c) for c in columns),
            sql.SQL(", ").join(sql.Placeholder() for _ in columns),
        )
        with guarded(table):
            cur.executemany(query, [[row[c] for c in columns] for row in group])


def reload(
    conn: Conn,
    plan: Plan,
    seeds: Seeds,
    *,
    check: bool,
    job: uuid.UUID | None,
    rows_read: int,
    finish: Callable[[list[Check], int], str],
) -> tuple[list[Check], int]:
    """Empties, fills in and inserts in one transaction; commits only if every
    count is right (and never in a rehearsal).

    ``finish`` makes the report text from the counts and the change counter's
    end, which goes into this move's job-run row in the same transaction.
    Returns the checks and the counter's end.
    """
    checks: list[Check] = []
    end = 0
    with guarded(), conn.transaction(), conn.cursor() as cur:
        _empty(cur, seeds)
        before = {table: _count(cur, table) for table in INSERT_ORDER}
        # The files go in first: a seeded book's cover (filled in next) points at one.
        if plan.inserts[FILES_TABLE]:
            _insert(cur, FILES_TABLE, plan.inserts[FILES_TABLE])
        # A Current rubric version goes last: only one may be current at a time.
        updates = sorted(
            plan.updates,
            key=lambda u: u.table == "core.rubric_version" and u.values.get("status") == "current",
        )
        for update in updates:
            _apply(cur, update)
        for table in INSERT_ORDER:
            if table != FILES_TABLE and plan.inserts[table]:
                _insert(cur, table, plan.inserts[table])
        checks = [
            Check(table, before[table] + len(plan.inserts[table]), _count(cur, table))
            for table in INSERT_ORDER
        ]
        cur.execute("SELECT last_value FROM core.change_seq")
        end = _scalar(cur)
        if check or not all(c.ok for c in checks):
            raise psycopg.Rollback  # the transaction's own: it rolls back and carries on
        if job is not None:
            cur.execute(
                "UPDATE ops.job_run SET status = 'succeeded', finished_at = clock_timestamp(), "
                "rows_read = %s, rows_written = %s, report = %s WHERE id = %s",
                (rows_read, sum(len(r) for r in plan.inserts.values()), finish(checks, end), job),
            )
    return checks, end
