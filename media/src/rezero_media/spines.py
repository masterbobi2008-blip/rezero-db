"""Puts every spine picture of the two spine folders into the app at once (phase 39.1).

Bobi runs it in his own window, because it needs keys (``docs/runbook.md``, "Real spines"):

    uv run --locked --project media python -m rezero_media.spines --check
    uv run --locked --project media python -m rezero_media.spines

``data/assets/spines/`` holds the volumes' pictures, named by number: ``01.jpg`` (or .png,
.webp) up to ``99``. ``data/assets/spines-ex/`` holds the EX volumes', ``ex1.jpg`` or
``EX Volume 1.jpg``; it may be missing. A picture gets an upload's own checks. ``--check``
looks at the files only and needs no key. Nothing in the folders is changed. Printed: volume
numbers, counts and codes, never anything from a picture or its name.

With ``--production`` it fills the live app, as a login of its own (``rezero_spines``,
migration 00024; ``SPINES_DATABASE_URL``), so no login the live app uses is touched. The words
``spines to production`` must be typed, with ``--check`` too: that one then reads the live
database and says what would happen, and writes nothing. Without the flag production is
refused (``MOVE_PRODUCTION_HOST``, as for the move).

When the file store can't be reached for one picture, the next ones still go in, and those left
over are tried again at the end (phase 45.1). Running it again carries on where it stopped.

Settings, from the environment: what the media service needs (``web.py``), ``DATABASE_URL``,
because which file belongs to which volume is the API's to write, and ``MOVE_PRODUCTION_HOST``.
For the live app only ``SPINES_DATABASE_URL``, ``BLOB_READ_WRITE_TOKEN`` and that host.
"""

from __future__ import annotations

import hashlib
import os
import re
import secrets
import sys
import time
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict

from rezero_media import checks
from rezero_media.api import ApiError
from rezero_media.blob import Blob, BlobError, UnreachableError
from rezero_media.checks import FileRefusedError
from rezero_media.db import Files
from rezero_media.service import Service
from rezero_media.web import service_from

FOLDER = Path(__file__).parents[3] / "data" / "assets" / "spines"
EX_FOLDER = FOLDER.with_name("spines-ex")
ROUNDS = (5.0, 15.0)
"""Seconds before each new round for the pictures the store couldn't be reached for."""
WORDS = "spines to production"
_ENDING = r"\.(?:jpe?g|png|webp)"


@dataclass(frozen=True, eq=False)  # two of them, told apart by identity
class Kind:
    """Whose spines they are: how a book is called, how its picture is, and its table."""

    label: str
    name: re.Pattern[str]
    table: sql.Identifier
    column: sql.Identifier
    logged: str


VOLUME = Kind(
    "Volume",
    re.compile(r"(\d{1,2})" + _ENDING, re.IGNORECASE | re.ASCII),
    sql.Identifier("core", "volume_spine"),
    sql.Identifier("volume_number"),
    "core.volume_spine",
)
EX = Kind(
    "EX",
    re.compile(r"ex[ _-]?(?:vol(?:ume)?)?[ _-]?(\d{1,2})" + _ENDING, re.IGNORECASE | re.ASCII),
    sql.Identifier("core", "ex_spine"),
    sql.Identifier("number"),
    "core.ex_spine",
)


@dataclass(frozen=True)
class Book:
    kind: Kind
    number: int

    def __str__(self) -> str:
        return f"{self.kind.label} {self.number}"


class SpinesError(Exception):
    """A short code only."""


class Links(Protocol):
    def link(self, book: Book, file_id: str) -> str: ...


class Looks(Protocol):
    def would(self, pictures: Mapping[Book, str]) -> dict[Book, str]: ...


def say(line: str) -> None:
    sys.stdout.write(line + "\n")


def pictures(folder: Path, kind: Kind = VOLUME) -> tuple[dict[Book, Path], int]:
    """The pictures by volume, and how many other files there are."""
    if not folder.is_dir():
        raise SpinesError("spines.no_folder")
    found: dict[Book, Path] = {}
    others = 0
    for path in sorted(folder.iterdir()):
        name = kind.name.fullmatch(path.name)
        if name is None or not path.is_file():
            others += 1
            continue
        book = Book(kind, int(name[1]))
        if book in found or book.number == 0:
            code = "ex" if kind is EX else "volume"
            raise SpinesError(f"spines.number_twice_or_zero {code}={book.number}")
        found[book] = path
    return found, others


def _bytes(path: Path) -> bytes:
    if path.stat().st_size > checks.LIMITS["spine"]:
        raise FileRefusedError(checks.TOO_BIG["spine"])
    return path.read_bytes()


class Volumes:
    """The spines' tables and their change log, as the API writes them (saves/media.go)."""

    def __init__(self, url: str) -> None:
        self._url = url

    def __repr__(self) -> str:  # the connection string is a secret
        return "Volumes(...)"

    def _open(self) -> psycopg.Connection[Any]:
        return psycopg.connect(self._url, prepare_threshold=None, connect_timeout=15)

    def link(self, book: Book, file_id: str) -> str:
        """Gives the volume this spine: "added", "replaced", "same" or "no such volume"."""
        with self._open() as conn:
            return link(conn, book, file_id)

    def would(self, pictures: Mapping[Book, str]) -> dict[Book, str]:
        """What ``link`` would say for each picture, by its checksum. Only reads."""
        with self._open() as conn:
            conn.read_only = True
            return {book: would(conn, book, sha256) for book, sha256 in pictures.items()}


def _missing(conn: psycopg.Connection[Any], book: Book) -> bool:
    """A volume the app doesn't have. An EX volume's spine may wait for its book."""
    if book.kind is not VOLUME:
        return False
    there = "SELECT 1 FROM core.main_volume WHERE number = %s AND deleted_at IS NULL"
    return conn.execute(there, (book.number,)).fetchone() is None


def would(conn: psycopg.Connection[Any], book: Book, sha256: str) -> str:
    if _missing(conn, book):
        return "no such volume"
    now = conn.execute(
        sql.SQL(
            "SELECT f.sha256 FROM {} s JOIN media.file f ON f.id = s.file_id "
            "WHERE s.{} = %s AND s.deleted_at IS NULL"
        ).format(book.kind.table, book.kind.column),
        (book.number,),
    ).fetchone()
    if now is None:
        return "would be added"
    return "same" if now[0] == sha256 else "would be replaced"


def link(conn: psycopg.Connection[Any], book: Book, file_id: str) -> str:
    table, column = book.kind.table, book.kind.column
    if _missing(conn, book):
        return "no such volume"
    old = conn.execute(
        sql.SQL(
            "SELECT id, file_id::text, deleted_at IS NOT NULL FROM {} WHERE {} = %s FOR UPDATE"
        ).format(table, column),
        (book.number,),
    ).fetchone()
    log = (
        "INSERT INTO core.change_log (save_id, table_name, row_id, action, field, old_value, "
        "new_value, device, actor) VALUES (%s, %s, %s, %s, %s, %s, %s, 'Spines script', 'bobi')"
    )
    name = book.kind.logged
    if old is None:
        made = conn.execute(
            sql.SQL("INSERT INTO {} ({}, file_id) VALUES (%s, %s) RETURNING id").format(
                table, column
            ),
            (book.number, file_id),
        ).fetchone()
        assert made is not None  # noqa: S101 - RETURNING always gives the row
        conn.execute(log, (uuid.uuid4(), name, made[0], "insert", None, None, None))
        return "added"
    row, before, removed = old
    if before == file_id and not removed:
        return "same"
    conn.execute(
        sql.SQL("UPDATE {} SET file_id = %s, deleted_at = NULL WHERE id = %s").format(table),
        (file_id, row),
    )
    was = None if removed else before
    conn.execute(log, (uuid.uuid4(), name, row, "update", "file_id", was, file_id))
    return "added" if removed else "replaced"


def _place(url: str) -> tuple[object, object]:
    """The host (pooled or not) and the database a connection string opens."""
    parts = conninfo_to_dict(url)
    return str(parts.get("host", "")).replace("-pooler", ""), parts.get("dbname")


def _on_production(env: Mapping[str, str], url: str) -> bool:
    """Whether a connection string opens the live database. Fails closed."""
    theirs = env.get("MOVE_PRODUCTION_HOST", "").strip().lower().replace("-pooler", "")
    if not theirs:
        raise SpinesError("spines.no_production_host")
    try:
        host = str(_place(url)[0]).lower()
    except psycopg.ProgrammingError:
        host = ""
    if not host:
        raise SpinesError("spines.bad_address")
    return host == theirs


def live(env: Mapping[str, str], ask: Callable[[str], str] = input) -> str:
    """The live database's connection string, once the words are typed."""
    url = env.get("SPINES_DATABASE_URL", "")
    if not url:
        raise SpinesError("spines.no_database")
    if not _on_production(env, url):
        raise SpinesError("spines.not_production")
    try:
        typed = ask(f"This is PRODUCTION. Type '{WORDS}' to go on: ")
    except EOFError, OSError:  # no window to ask in: not confirmed
        typed = ""
    if typed.strip() != WORDS:
        raise SpinesError("spines.not_confirmed")
    return url


class _Nobody:
    """The script sends no file to anyone, so there is nobody to ask about."""

    def signed_in(self, _cookie: str) -> bool:
        return False

    def may_show(self, _cookie: str, _file_id: str) -> int:
        return 404


def live_setup(env: Mapping[str, str], url: str) -> tuple[Service, Volumes]:
    """The file store, which dev and production share, and the live database."""
    store = Blob(env.get("BLOB_READ_WRITE_TOKEN", "").strip().strip("\"'"))
    return Service(store, Files(url), _Nobody(), secrets.token_hex(32)), Volumes(url)


def setup(env: Mapping[str, str]) -> tuple[Service, Volumes]:
    core = env.get("DATABASE_URL", "")
    service = service_from(env, "")
    try:
        same = bool(core) and _place(core) == _place(env["MEDIA_DATABASE_URL"])
    except psycopg.ProgrammingError:
        raise SpinesError("spines.bad_address") from None
    if not same:  # a file kept in one database and linked in another would be lost
        raise SpinesError("spines.two_databases")
    if _on_production(env, core):
        raise SpinesError("spines.production_needs_flag")
    return service, Volumes(core)


def _import(
    good: Mapping[Book, bytes], service: Service, volumes: Links, pause: Callable[[float], None]
) -> tuple[dict[str, int], list[Book]]:
    """Keeps and links each picture; what was done, and the volumes the store wasn't reached for."""
    counts: dict[str, int] = {}
    # One name in the store per picture for the whole run, so no round can store it twice.
    tokens = {book: secrets.token_hex(16) for book in good}
    left = list(good)
    for wait in (0.0, *ROUNDS):
        if not left:
            break
        if wait:
            say(f"Trying {len(left)} again in {wait:.0f} seconds.")
            pause(wait)
        missed: list[Book] = []
        for book in left:
            try:
                file_id = service.keep("spine", "", good[book], tokens[book])
            except UnreachableError:
                say(f"{book}: the file store couldn't be reached.")
                missed.append(book)
                continue
            done = volumes.link(book, file_id)
            say(f"{book}: {done}.")
            counts[done] = counts.get(done, 0) + 1
        left = missed
    return counts, left


def _look(good: Mapping[Book, bytes], volumes: Looks) -> dict[str, int]:
    """What the import would do, one line per picture."""
    counts: dict[str, int] = {}
    sums = {book: hashlib.sha256(data).hexdigest() for book, data in good.items()}
    for book, what in volumes.would(sums).items():
        say(f"{book}: {what}.")
        counts[what] = counts.get(what, 0) + 1
    return counts


def _told(counts: Mapping[str, int]) -> str:
    return ", ".join(f"{count} {what}" for what, count in sorted(counts.items())) + "."


def run(
    folder: Path,
    connect: Callable[[], tuple[Service, Links]] | None,
    pause: Callable[[float], None] = time.sleep,
    ex: Path | None = None,
    look: Callable[[], Looks] | None = None,
) -> int:
    """Checks every picture; with connect, keeps and links each. 0 when all went well.

    ``look`` is the check against a database: it says what would happen and changes nothing.
    """
    found, others = pictures(folder)
    if ex is not None and ex.is_dir():
        more, other = pictures(ex, EX)
        found |= more
        others += other
    counts: dict[str, int] = {}
    # All of them are checked before the first one is kept.
    good: dict[Book, bytes] = {}
    for book, path in found.items():
        try:
            data = _bytes(path)
            checks.check("spine", data)
        except FileRefusedError as exc:
            say(f"{book}: refused. {exc.words}")
            counts["refused"] = counts.get("refused", 0) + 1
        else:
            good[book] = data
            say(f"{book}: the file is fine.")
    of_ex = sum(book.kind is EX for book in found)
    say(f"Pictures: {len(found)}, {of_ex} of them EX volumes'. Fine: {len(good)}.")
    say(f"Refused: {len(found) - len(good)}. Other files in the folders, left alone: {others}.")
    if look is not None and good:
        counts |= _look(good, look())
        say("Only looked: " + _told(counts) + " Nothing was written.")
    elif connect is not None and good:
        service, volumes = connect()
        done, left = _import(good, service, volumes, pause)
        counts |= done
        say("Done: " + _told(counts))
        if left:
            say(f"Not in yet: {len(left)}. Run it again: it carries on with those.")
            return 1
    return 1 if counts.keys() & {"refused", "no such volume"} else 0


def _start(check: bool, production: bool) -> int:
    if not production:
        connect = None if check else lambda: setup(os.environ)
        return run(FOLDER, connect, ex=EX_FOLDER)
    url = live(os.environ, input)
    if check:
        return run(FOLDER, None, ex=EX_FOLDER, look=lambda: Volumes(url))
    return run(FOLDER, lambda: live_setup(os.environ, url), ex=EX_FOLDER)


def main(arguments: list[str]) -> int:
    flags = set(arguments)
    if len(flags) != len(arguments) or not flags <= {"--check", "--production"}:
        say("Use it with --check, with --production, with both, or with nothing.")
        return 2
    try:
        return _start("--check" in flags, "--production" in flags)
    except (SpinesError, ApiError, BlobError) as exc:
        say(f"Stopped: {exc}")
    except FileRefusedError as exc:
        say(f"Stopped: {exc.words}")
    except Exception as exc:  # noqa: BLE001 - its own text can quote a value
        say(f"Stopped: spines.{type(exc).__name__}")
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
