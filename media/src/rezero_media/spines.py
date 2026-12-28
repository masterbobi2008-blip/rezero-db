"""Puts every spine picture of ``data/assets/spines/`` into the app at once (phase 39.1).

Bobi runs it in his own window, because it needs keys (``docs/runbook.md``, "Real spines"):

    uv run --locked --project media python -m rezero_media.spines --check
    uv run --locked --project media python -m rezero_media.spines

A picture is named by its volume: ``01.jpg`` (or .png, .webp) up to ``99``. It gets an
upload's own checks. ``--check`` looks at the files only and needs no key. Nothing in the
folder is changed. Printed: volume numbers, counts and codes, never anything from a picture.

When the file store can't be reached for one picture, the next ones still go in, and those left
over are tried again at the end (phase 45.1). Running it again carries on where it stopped.

Settings, from the environment: what the media service needs (``web.py``), and
``DATABASE_URL``, because which file belongs to which volume is the API's to write.
"""

from __future__ import annotations

import os
import re
import secrets
import sys
import time
import uuid
from collections.abc import Callable, Mapping
from pathlib import Path
from typing import Any, Protocol

import psycopg
from psycopg.conninfo import conninfo_to_dict

from rezero_media import checks
from rezero_media.api import ApiError
from rezero_media.blob import BlobError, UnreachableError
from rezero_media.checks import FileRefusedError
from rezero_media.service import Service
from rezero_media.web import service_from

FOLDER = Path(__file__).parents[3] / "data" / "assets" / "spines"
ROUNDS = (5.0, 15.0)
"""Seconds before each new round for the pictures the store couldn't be reached for."""
_NAME = re.compile(r"(\d{1,2})\.(jpe?g|png|webp)", re.IGNORECASE)


class SpinesError(Exception):
    """A short code only."""


class Links(Protocol):
    def link(self, volume: int, file_id: str) -> str: ...


def say(line: str) -> None:
    sys.stdout.write(line + "\n")


def pictures(folder: Path) -> tuple[dict[int, Path], int]:
    """The pictures by volume number, and how many other files there are."""
    if not folder.is_dir():
        raise SpinesError("spines.no_folder")
    found: dict[int, Path] = {}
    others = 0
    for path in sorted(folder.iterdir()):
        name = _NAME.fullmatch(path.name)
        if name is None or not path.is_file():
            others += 1
            continue
        number = int(name[1])
        if number in found or number == 0:
            raise SpinesError(f"spines.number_twice_or_zero volume={number}")
        found[number] = path
    return found, others


def _bytes(path: Path) -> bytes:
    if path.stat().st_size > checks.LIMITS["spine"]:
        raise FileRefusedError(checks.TOO_BIG["spine"])
    return path.read_bytes()


class Volumes:
    """core.volume_spine and its change log, as the API writes them (saves/media.go)."""

    def __init__(self, url: str) -> None:
        self._url = url

    def __repr__(self) -> str:  # the connection string is a secret
        return "Volumes(...)"

    def link(self, volume: int, file_id: str) -> str:
        """Gives the volume this spine: "added", "replaced", "same" or "no such volume"."""
        with psycopg.connect(self._url, prepare_threshold=None, connect_timeout=15) as conn:
            return link(conn, volume, file_id)


def link(conn: psycopg.Connection[Any], volume: int, file_id: str) -> str:
    there = conn.execute(
        "SELECT 1 FROM core.main_volume WHERE number = %s AND deleted_at IS NULL FOR UPDATE",
        (volume,),
    ).fetchone()
    if there is None:
        return "no such volume"
    old = conn.execute(
        "SELECT id, file_id::text, deleted_at IS NOT NULL FROM core.volume_spine "
        "WHERE volume_number = %s",
        (volume,),
    ).fetchone()
    log = (
        "INSERT INTO core.change_log (save_id, table_name, row_id, action, field, old_value, "
        "new_value, device, actor) VALUES (%s, 'core.volume_spine', %s, %s, %s, %s, %s, "
        "'Spines script', 'bobi')"
    )
    if old is None:
        made = conn.execute(
            "INSERT INTO core.volume_spine (volume_number, file_id) VALUES (%s, %s) RETURNING id",
            (volume, file_id),
        ).fetchone()
        assert made is not None  # noqa: S101 - RETURNING always gives the row
        conn.execute(log, (uuid.uuid4(), made[0], "insert", None, None, None))
        return "added"
    row, before, removed = old
    if before == file_id and not removed:
        return "same"
    conn.execute(
        "UPDATE core.volume_spine SET file_id = %s, deleted_at = NULL WHERE id = %s",
        (file_id, row),
    )
    was = None if removed else before
    conn.execute(log, (uuid.uuid4(), row, "update", "file_id", was, file_id))
    return "added" if removed else "replaced"


def _place(url: str) -> tuple[object, object]:
    """The host (pooled or not) and the database a connection string opens."""
    parts = conninfo_to_dict(url)
    return str(parts.get("host", "")).replace("-pooler", ""), parts.get("dbname")


def setup(env: Mapping[str, str]) -> tuple[Service, Volumes]:
    core = env.get("DATABASE_URL", "")
    service = service_from(env, "")
    try:
        same = bool(core) and _place(core) == _place(env["MEDIA_DATABASE_URL"])
    except psycopg.ProgrammingError:
        raise SpinesError("spines.bad_address") from None
    if not same:  # a file kept in one database and linked in another would be lost
        raise SpinesError("spines.two_databases")
    return service, Volumes(core)


def _import(
    good: Mapping[int, bytes], service: Service, volumes: Links, pause: Callable[[float], None]
) -> tuple[dict[str, int], list[int]]:
    """Keeps and links each picture; what was done, and the volumes the store wasn't reached for."""
    counts: dict[str, int] = {}
    # One name in the store per picture for the whole run, so no round can store it twice.
    tokens = {number: secrets.token_hex(16) for number in good}
    left = list(good)
    for wait in (0.0, *ROUNDS):
        if not left:
            break
        if wait:
            say(f"Trying {len(left)} again in {wait:.0f} seconds.")
            pause(wait)
        missed: list[int] = []
        for number in left:
            try:
                file_id = service.keep("spine", "", good[number], tokens[number])
            except UnreachableError:
                say(f"Volume {number}: the file store couldn't be reached.")
                missed.append(number)
                continue
            done = volumes.link(number, file_id)
            say(f"Volume {number}: {done}.")
            counts[done] = counts.get(done, 0) + 1
        left = missed
    return counts, left


def run(
    folder: Path,
    connect: Callable[[], tuple[Service, Links]] | None,
    pause: Callable[[float], None] = time.sleep,
) -> int:
    """Checks every picture; with connect, keeps and links each. 0 when all went well."""
    found, others = pictures(folder)
    counts: dict[str, int] = {}
    # All of them are checked before the first one is kept.
    good: dict[int, bytes] = {}
    for number, path in found.items():
        try:
            data = _bytes(path)
            checks.check("spine", data)
        except FileRefusedError as exc:
            say(f"Volume {number}: refused. {exc.words}")
            counts["refused"] = counts.get("refused", 0) + 1
        else:
            good[number] = data
            say(f"Volume {number}: the file is fine.")
    say(f"Pictures: {len(found)}. Fine: {len(good)}. Refused: {len(found) - len(good)}.")
    say(f"Other files in the folder, left alone: {others}.")
    if connect is None or not good:
        return 1 if counts else 0
    service, volumes = connect()
    done, left = _import(good, service, volumes, pause)
    counts |= done
    say("Done: " + ", ".join(f"{count} {what}" for what, count in sorted(counts.items())) + ".")
    if left:
        say(f"Not in yet: {len(left)}. Run it again: it carries on with those.")
        return 1
    return 1 if counts.keys() & {"refused", "no such volume"} else 0


def main(arguments: list[str]) -> int:
    if arguments not in ([], ["--check"]):
        say("Use it with --check, or with nothing.")
        return 2
    try:
        return run(FOLDER, None if arguments else lambda: setup(os.environ))
    except (SpinesError, ApiError, BlobError) as exc:
        say(f"Stopped: {exc}")
    except FileRefusedError as exc:
        say(f"Stopped: {exc.words}")
    except Exception as exc:  # noqa: BLE001 - its own text can quote a value
        say(f"Stopped: spines.{type(exc).__name__}")
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
