"""The nightly backup (phase 73, D9 W3): every table as one zip, kept in the private store.

What a zip holds::

    DO-NOT-OPEN.txt                    it names later volumes' things
    backup.json                        what it is: counts, checksums, the stored files
    tables/<area>.<table>.jsonl        a row per line, every value as Postgres writes it

It reads with a login of its own, ``rezero_backup``, which may only read ``core``,
``media``, ``ops`` and ``sheet``, all in one read-only snapshot, so the counts belong
together. A table this file doesn't know stops the backup: nothing is left out in silence.

**A backup holds names Bobi hasn't met.** Nothing here prints, logs or answers anything
out of one: counts, a backup's own name, a checksum and codes, that is all.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import zipfile
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Protocol

import psycopg
from psycopg import sql

from rezero_jobs.api import Api, ApiError
from rezero_jobs.blob import BlobError

FORMAT = 1
AREAS = ("core", "media", "ops", "sheet")
"""The areas a backup holds. ``auth`` (the account, sessions, the services' keys) never is."""

TABLES = (
    "core.arc",
    "core.change_log",
    "core.chapter_map",
    "core.chapter_part",
    "core.entity",
    "core.entity_alias",
    "core.ex_spine",
    "core.library_chapter",
    "core.library_pdf",
    "core.library_story",
    "core.library_text",
    "core.main_volume",
    "core.processed_ops",
    "core.publication",
    "core.queue_entry",
    "core.rating",
    "core.rating_value",
    "core.reading_session",
    "core.rubric_component",
    "core.rubric_item",
    "core.rubric_version",
    "core.settings",
    "core.side_story",
    "core.source_type",
    "core.story_period",
    "core.volume_spine",
    "core.work",
    "core.work_attachment",
    "core.work_entity",
    "media.file",
    "ops.backup",
    "ops.job_run",
    "ops.log",
    "sheet.left_row",
    "sheet.link",
    "sheet.seen_rating",
    "sheet.to_link",
)
"""Every table there is, but auth's (a test compares this with the database's list)."""
GOOSE = "public.goose_db_version"
"""The migrations' own list: only its last number goes into a backup."""
NAME = re.compile(
    r"backups/(production|preview|dev)/([0-9]{8}T[0-9]{6}Z)-(daily|manual)\.zip", re.ASCII
)
STORE_LIMIT = 900 * 1000 * 1000
"""The free store holds 1 GB, covers and files included (media stops at the same)."""

WARNING = (
    "Do not open the files in this zip: they are a full copy of the app's data, "
    "with names from volumes you haven't read yet.\r\n"
)
LEFT_OUT = [
    "the area auth: the account, its sessions and the services' keys",
    "sheet.link: the spreadsheet's ID and name, and the push that was running",
    "ops.backup: a backup that was running",
]
BLANK = {
    "sheet.link": (
        "spreadsheet_id",
        "title",
        "linked_at",
        "claim",
        "claimed_no",
        "claimed_until",
    )
}
"""Columns that are written empty: what a copy may not hold, or must not carry over."""
ONLY = {"ops.backup": "status <> 'running'"}

_STATEMENT_SECONDS = 60
_CHUNK = 1000


class BackupError(Exception):
    """A short code only, and how many where that says something."""

    def __init__(self, code: str, count: int | None = None) -> None:
        super().__init__(code)
        self.count = count


class Store(Protocol):
    """Where backups are kept: the private Blob store, or on a preview the stand-in,
    which isn't ``lasting``: then nothing is said about what it holds, so the list in
    Settings stays."""

    @property
    def lasting(self) -> bool: ...
    def sizes(self) -> dict[str, int]: ...
    def put(self, pathname: str, data: bytes) -> None: ...
    def delete(self, pathname: str) -> None: ...
    def stream(self, pathname: str) -> tuple[int, Iterator[bytes]] | None: ...


@dataclass(frozen=True)
class About:
    """What a backup says of itself."""

    kind: str
    environment: str
    started: datetime
    app: str

    @property
    def name(self) -> str:
        moment = self.started.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
        return f"backups/{self.environment}/{moment}-{self.kind}.zip"


@dataclass(frozen=True)
class Made:
    """A finished zip and its counts."""

    data: bytes
    tables: int
    rows: int
    files: int

    @property
    def sha256(self) -> str:
        return hashlib.sha256(self.data).hexdigest()


@dataclass(frozen=True)
class Table:
    name: str
    columns: tuple[str, ...]
    key: tuple[str, ...]

    @property
    def quoted(self) -> sql.Identifier:
        return sql.Identifier(*self.name.split("."))


def environment(env: Mapping[str, str]) -> str:
    """Whose backups these are: it is part of every name, because ``dev`` and production
    share one store."""
    if not env.get("VERCEL"):
        return "dev"
    return {"production": "production", "preview": "preview"}.get(env.get("VERCEL_ENV", ""), "dev")


# --- Reading ----------------------------------------------------------------------------


def _catalog(conn: psycopg.Connection[Any]) -> dict[str, Table]:
    """The database's own list of tables, whatever area they are in."""
    rows = conn.execute(
        """
        SELECT n.nspname || '.' || c.relname,
               ARRAY(SELECT a.attname::text FROM pg_attribute a
                      WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
                      ORDER BY a.attnum),
               ARRAY(SELECT a.attname::text FROM pg_index i
                       CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k (num, place)
                       JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.num
                      WHERE i.indrelid = c.oid AND i.indisprimary ORDER BY k.place)
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE c.relkind IN ('r', 'p', 'f', 'm') AND n.nspname <> 'information_schema'
           AND n.nspname NOT LIKE 'pg\\_%' AND n.nspname NOT LIKE 'neon%'
        """
    ).fetchall()
    return {name: Table(name, tuple(columns), tuple(key)) for name, columns, key in rows}


def known_tables(conn: psycopg.Connection[Any]) -> list[Table]:
    """The tables to read; an unknown or a missing one is an error, never left out."""
    there = _catalog(conn)
    mine = {name for name in there if name != GOOSE and not name.startswith("auth.")}
    if mine - set(TABLES):
        raise BackupError("backup.unknown_table")
    if set(TABLES) - mine:
        raise BackupError("backup.table_missing")
    if any(not there[name].key for name in TABLES):
        raise BackupError("backup.table_without_key")
    return [there[name] for name in TABLES]


def rows_of(conn: psycopg.Connection[Any], table: Table) -> Iterator[bytes]:
    """A table's rows as lines of JSON, in the order of its key, every value as text."""
    blank = BLANK.get(table.name, ())
    if set(blank) - set(table.columns):
        raise BackupError("backup.column_missing")
    values = [
        sql.SQL("NULL::text") if one in blank else sql.SQL("{}::text").format(sql.Identifier(one))
        for one in table.columns
    ]
    query = sql.SQL("SELECT {} FROM {} WHERE {} ORDER BY {}").format(
        sql.SQL(", ").join(values),
        table.quoted,
        sql.SQL(ONLY.get(table.name, "true")),
        sql.SQL(", ").join(
            sql.SQL('{}::text COLLATE "C"').format(sql.Identifier(one)) for one in table.key
        ),
    )
    with conn.cursor(name="backup") as cur:
        cur.itersize = _CHUNK
        cur.execute(query)
        for row in cur:
            line = json.dumps(
                dict(zip(table.columns, row, strict=True)),
                ensure_ascii=False,
                separators=(",", ":"),
            )
            yield line.encode() + b"\n"


def last_migration(conn: psycopg.Connection[Any]) -> int:
    row = conn.execute(
        "SELECT max(version_id) FROM public.goose_db_version WHERE is_applied"
    ).fetchone()
    return int(row[0]) if row and row[0] is not None else 0


def counters(conn: psycopg.Connection[Any]) -> dict[str, dict[str, Any]]:
    """Where each counter stands, so a restored database goes on from there."""
    names = conn.execute(
        "SELECT schemaname::text, sequencename::text FROM pg_sequences"
        " WHERE schemaname = ANY (%s) ORDER BY 1, 2",
        (list(AREAS),),
    ).fetchall()
    found = {}
    for area, name in names:
        row = conn.execute(
            sql.SQL("SELECT last_value, is_called FROM {}").format(sql.Identifier(area, name))
        ).fetchone()
        if row is None:
            raise BackupError("backup.database")
        found[f"{area}.{name}"] = {"last": int(row[0]), "called": bool(row[1])}
    return found


def _files(conn: psycopg.Connection[Any]) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT storage_key, size_bytes, sha256 FROM media.file"
        ' WHERE deleted_at IS NULL ORDER BY storage_key COLLATE "C"'
    ).fetchall()
    return [{"key": key, "size": int(size), "sha256": sha} for key, size, sha in rows]


@dataclass
class _Zip:
    """A zip being written in memory: a few megabytes, and Vercel gives far more."""

    moment: datetime
    out: io.BytesIO = field(default_factory=io.BytesIO)

    def __post_init__(self) -> None:
        self.zip = zipfile.ZipFile(self.out, "w", zipfile.ZIP_DEFLATED)

    def _entry(self, name: str) -> zipfile.ZipInfo:
        entry = zipfile.ZipInfo(name, self.moment.astimezone(UTC).timetuple()[:6])
        entry.compress_type = zipfile.ZIP_DEFLATED
        entry.external_attr = 0o600 << 16
        return entry

    def text(self, name: str, words: str) -> None:
        self.zip.writestr(self._entry(name), words.encode())

    def lines(self, name: str, lines: Iterator[bytes]) -> tuple[int, str]:
        """How many there were, and the checksum of them all."""
        count, digest = 0, hashlib.sha256()
        with self.zip.open(self._entry(name), "w") as entry:
            for line in lines:
                entry.write(line)
                digest.update(line)
                count += 1
        return count, digest.hexdigest()

    def close(self) -> bytes:
        self.zip.close()
        return self.out.getvalue()


def settle(conn: psycopg.Connection[Any]) -> None:
    """How this transaction writes its values as text: always the same way, so a restored
    table can be held to the backup's checksum."""
    for setting, value in (
        ("TimeZone", "UTC"),
        ("DateStyle", "ISO, YMD"),
        ("IntervalStyle", "iso_8601"),
        ("extra_float_digits", "1"),
        ("bytea_output", "hex"),
        ("statement_timeout", f"{_STATEMENT_SECONDS}s"),
    ):
        conn.execute("SELECT set_config(%s, %s, true)", (setting, value))


def make(url: str, about: About) -> Made:
    """Reads everything and makes the zip. Nothing is written anywhere."""
    try:
        with psycopg.connect(
            url, connect_timeout=20, prepare_threshold=None, application_name="rezero-backup"
        ) as conn:
            conn.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
            conn.read_only = True
            settle(conn)
            return _read(conn, about)
    except psycopg.Error:
        raise BackupError("backup.database") from None  # its text can quote a value


def _read(conn: psycopg.Connection[Any], about: About) -> Made:
    tables = known_tables(conn)
    files = _files(conn)
    out = _Zip(about.started)
    out.text("DO-NOT-OPEN.txt", WARNING)
    listed = []
    for table in tables:
        rows, sha = out.lines(f"tables/{table.name}.jsonl", rows_of(conn, table))
        listed.append(
            {"name": table.name, "rows": rows, "sha256": sha, "columns": list(table.columns)}
        )
    head = {
        "format": FORMAT,
        "kind": about.kind,
        "environment": about.environment,
        "startedAt": about.started.astimezone(UTC).isoformat(),
        "app": about.app,
        "migration": last_migration(conn),
        "tables": listed,
        "counters": counters(conn),
        "files": files,
        "leftOut": LEFT_OUT,
    }
    out.text("backup.json", json.dumps(head, ensure_ascii=False, indent=1))
    rows = sum(int(str(one["rows"])) for one in listed)
    return Made(out.close(), len(listed), rows, len(files))


def stored_key(url: str, sha256: str) -> str | None:
    """Where the store holds the file with this checksum."""
    try:
        with psycopg.connect(
            url, autocommit=True, connect_timeout=20, prepare_threshold=None
        ) as conn:
            row = conn.execute(
                "SELECT storage_key FROM media.file"
                " WHERE sha256 = %s AND deleted_at IS NULL ORDER BY created_at LIMIT 1",
                (sha256,),
            ).fetchone()
    except psycopg.Error:
        raise BackupError("backup.database") from None
    return None if row is None else str(row[0])


# --- Keeping ----------------------------------------------------------------------------


def code_of(exc: Exception) -> str:
    """The code of what went wrong; a kind nobody thought of keeps its text to itself."""
    if isinstance(exc, (BackupError, BlobError, ApiError)):
        return str(exc)
    return "backup.unexpected"


def back_up(
    go: Api,
    store: Store,
    make_it: Callable[[About], Made],
    claim: Mapping[str, Any],
    kind: str,
    env: str,
) -> str | None:
    """One backup from its claim to its end; its code when it failed."""
    try:
        about = About(kind, env, datetime.fromisoformat(str(claim["startedAt"])), str(claim["app"]))
        made = make_it(about)
        before = store.sizes()
        if sum(before.values()) + len(made.data) > STORE_LIMIT:
            raise BackupError("backup.store_full")
        store.put(about.name, made.data)
        result: dict[str, Any] = {
            "claim": claim["claim"],
            "name": about.name,
            "size": len(made.data),
            "sha256": made.sha256,
            "tables": made.tables,
            "rows": made.rows,
            "files": made.files,
        }
        mine = sorted({*(one for one in before if _of(one, env)), about.name})
        if store.lasting and len(mine) <= 1000:
            result["stored"] = mine
    except Exception as exc:  # noqa: BLE001 - only its code is told
        code = code_of(exc)
        go.finish_backup({"claim": claim["claim"], "code": code})
        return code
    ended = go.finish_backup(result)
    _let_go(store, ended.get("remove") or [], mine, about.name, env)
    return None


def _of(name: str, env: str) -> bool:
    found = NAME.fullmatch(name)
    return found is not None and found[1] == env


def _let_go(store: Store, remove: list[Any], stored: list[str], newest: str, env: str) -> None:
    """Deletes what the keep rule let go, and only a daily one of this environment that
    the store just listed, whatever it was told. The one just made always stays."""
    for name in remove:
        found = NAME.fullmatch(str(name))
        if found and found[1] == env and found[3] == "daily" and name in stored and name != newest:
            store.delete(name)
