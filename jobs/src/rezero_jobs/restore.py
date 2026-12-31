"""Puts a backup back (phase 74, D9 W3): from a zip on the laptop into **an empty, migrated
database**, all in one transaction (docs/runbook.md, "Put a backup back").

Before anything is written the zip is read whole. Then every table is filled, and read
back the way a backup reads it: only when each one has the zip's own count and checksum
is it kept. So a restored database is the same to the last character, or nothing happened.

Three locks, as the move tool has them (``tools/move``, ``guard.py``), all failing closed:

1. The address is one of its own, ``RESTORE_DATABASE_URL``, set only for this.
2. Its host is compared with production's (``MOVE_PRODUCTION_HOST``): production needs
   ``--production`` and the typed words, and without a host to compare it refuses.
3. The database must be of the backup's own last migration and hold nothing but what the
   migrations put there, also with the words typed. There is no way to write over data.

It prints counts and codes only, never a value, an address or a host.
"""

from __future__ import annotations

import hashlib
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

import psycopg
from psycopg import sql

from rezero_jobs.backup import (
    TABLES,
    BackupError,
    Table,
    counters,
    known_tables,
    last_migration,
    rows_of,
    settle,
)
from rezero_jobs.unpack import Backup

CONFIRMATION = "restore to production"

SEEDS = {
    "core.arc": 10,
    "core.entity": 5,
    "core.main_volume": 46,
    "core.publication": 46,
    "core.rubric_component": 7,
    "core.rubric_item": 20,
    "core.rubric_version": 2,
    "core.settings": 1,
    "core.source_type": 13,
    "core.story_period": 15,
    "core.work": 46,
    "sheet.link": 1,
}
"""The rows the migrations put into a new database (a test counts them); every other table
starts empty. A save is also a row of ``core.change_log``, so nothing done later is
mistaken for a seed."""


# --- Where to ---------------------------------------------------------------------------


def _host(url: str) -> str:
    """A connection string's host without Neon's ``-pooler``: both are one database."""
    try:
        host = urlsplit(url).hostname
    except ValueError:
        host = None
    if not host:
        raise BackupError("restore.bad_address")
    return host.lower().replace("-pooler", "")


def target_from(env: Mapping[str, str], production: bool, ask: Callable[[str], str] = input) -> str:
    """The address to write to, once locks 1 and 2 let it. ``ask`` reads the typed words."""
    url = env.get("RESTORE_DATABASE_URL", "")
    if not url:
        raise BackupError("restore.no_address")
    live = env.get("MOVE_PRODUCTION_HOST", "").strip().lower().replace("-pooler", "")
    if not live:
        raise BackupError("restore.no_production_host")
    if _host(url) != live:
        if production:
            raise BackupError("restore.not_production")
        return url
    if not production:
        raise BackupError("restore.production_needs_flag")
    try:
        typed = ask(f"This is PRODUCTION. Type '{CONFIRMATION}' to go on: ")
    except EOFError, OSError:  # no window to ask in: not confirmed
        typed = ""
    if typed.strip() != CONFIRMATION:
        raise BackupError("restore.not_confirmed")
    return url


# --- Putting it back --------------------------------------------------------------------


@dataclass(frozen=True)
class Restored:
    tables: int
    rows: int


@dataclass(frozen=True)
class _Rule:
    """A foreign key, and how strict it is."""

    table: str
    name: str
    how: str


def _rules(conn: psycopg.Connection[Any]) -> list[_Rule]:
    rows = conn.execute(
        """
        SELECT n.nspname || '.' || c.relname, k.conname::text,
               CASE WHEN NOT k.condeferrable THEN 'NOT DEFERRABLE'
                    WHEN k.condeferred THEN 'DEFERRABLE INITIALLY DEFERRED'
                    ELSE 'DEFERRABLE INITIALLY IMMEDIATE' END
          FROM pg_constraint k
          JOIN pg_class c ON c.oid = k.conrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE k.contype = 'f' AND k.conparentid = 0
           AND n.nspname || '.' || c.relname = ANY (%s)
         ORDER BY 1, 2
        """,
        (list(TABLES),),
    ).fetchall()
    return [_Rule(*row) for row in rows]


def _triggers(conn: psycopg.Connection[Any]) -> list[tuple[Any, ...]]:
    return conn.execute(
        """
        SELECT n.nspname || '.' || c.relname, t.tgname::text, t.tgenabled::text
          FROM pg_trigger t
          JOIN pg_class c ON c.oid = t.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE NOT t.tgisinternal AND n.nspname || '.' || c.relname = ANY (%s)
         ORDER BY 1, 2
        """,
        (list(TABLES),),
    ).fetchall()


def _alter(conn: psycopg.Connection[Any], rule: _Rule, how: str) -> None:
    conn.execute(
        sql.SQL("ALTER TABLE {} ALTER CONSTRAINT {} {}").format(
            sql.Identifier(*rule.table.split(".")),
            sql.Identifier(rule.name),
            sql.SQL(how),  # the text of one of _rules' three
        )
    )


def _count(conn: psycopg.Connection[Any], table: Table) -> int:
    row = conn.execute(sql.SQL("SELECT count(*) FROM {}").format(table.quoted)).fetchone()
    return int(row[0]) if row else 0


def _fits(conn: psycopg.Connection[Any], backup: Backup) -> list[Table]:
    """Lock 3: the same shape as the backup's database, and nothing in it."""
    head = backup.head
    if conn.execute("SELECT to_regclass('public.goose_db_version')").fetchone() == (None,):
        raise BackupError("restore.not_migrated")
    if last_migration(conn) != head.migration:
        raise BackupError("restore.other_migration")
    tables = known_tables(conn)
    if {one.name: one.columns for one in tables} != {
        name: listed.columns for name, listed in head.tables.items()
    } or set(counters(conn)) != set(head.counters):
        raise BackupError("restore.other_shape")
    conn.execute(
        sql.SQL("LOCK TABLE {} IN ACCESS EXCLUSIVE MODE").format(
            sql.SQL(", ").join(one.quoted for one in tables)
        )
    )
    filled = sum(_count(conn, one) != SEEDS.get(one.name, 0) for one in tables)
    if filled:
        raise BackupError("restore.not_empty", filled)
    return tables


def _fill(conn: psycopg.Connection[Any], backup: Backup, table: Table) -> None:
    columns = sql.SQL(", ").join(map(sql.Identifier, table.columns))
    into = sql.SQL("COPY {} ({}) FROM STDIN").format(table.quoted, columns)
    with conn.cursor() as cur, cur.copy(into) as copy:
        for row in backup.rows(table.name):
            copy.write_row(row)


def _same(conn: psycopg.Connection[Any], backup: Backup, table: Table) -> bool:
    count, digest = 0, hashlib.sha256()
    for line in rows_of(conn, table):
        digest.update(line)
        count += 1
    listed = backup.head.tables[table.name]
    return (count, digest.hexdigest()) == (listed.rows, listed.sha256)


def _put_back(conn: psycopg.Connection[Any], backup: Backup, dry: bool) -> Restored:
    settle(conn)
    tables = _fits(conn, backup)
    rules, triggers = _rules(conn), _triggers(conn)
    # Books, volumes and works point at each other in a circle, so the references are
    # looked at when everything is there. They are never switched off.
    for rule in rules:
        _alter(conn, rule, "DEFERRABLE INITIALLY DEFERRED")
    # The app's own triggers would give each row a new version and a new change number.
    for table in tables:
        conn.execute(sql.SQL("ALTER TABLE {} DISABLE TRIGGER USER").format(table.quoted))
    conn.execute(sql.SQL("TRUNCATE {}").format(sql.SQL(", ").join(one.quoted for one in tables)))
    for table in tables:
        _fill(conn, backup, table)
    conn.execute("SET CONSTRAINTS ALL IMMEDIATE")
    for table in tables:
        conn.execute(sql.SQL("ALTER TABLE {} ENABLE TRIGGER USER").format(table.quoted))
    for rule in rules:
        _alter(conn, rule, rule.how)
    if (_rules(conn), _triggers(conn)) != (rules, triggers):
        raise BackupError("restore.rules_changed")
    differ = sum(not _same(conn, backup, one) for one in tables)
    if differ:
        raise BackupError("restore.not_the_same", differ)
    if not dry:  # a counter doesn't go back with the transaction, so it comes last
        for name, (last, called) in backup.head.counters.items():
            conn.execute(
                "SELECT setval(%s::regclass, %s, %s)",
                (sql.Identifier(*name.split(".")).as_string(conn), last, called),
            )
        now = {name: (one["last"], one["called"]) for name, one in counters(conn).items()}
        if now != backup.head.counters:
            raise BackupError("restore.counters")
    return Restored(len(tables), backup.head.rows)


def restore(url: str, backup: Backup, *, dry: bool = False) -> Restored:
    """Reads the zip whole, fills the database, holds it to the zip and keeps it; with
    ``dry`` it does all of that and takes it back."""
    backup.verify()
    try:
        with psycopg.connect(
            url, connect_timeout=20, prepare_threshold=None, application_name="rezero-restore"
        ) as conn:
            done = _put_back(conn, backup, dry)
            if dry:
                conn.rollback()
            return done
    except psycopg.Error as exc:  # its text can quote a value; its number can't
        state = (exc.sqlstate or "").lower()
        raise BackupError("restore.database" + (f"_{state}" if state else "")) from None
