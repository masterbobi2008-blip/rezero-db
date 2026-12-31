"""Reads a backup back (phase 74): one reader for "Check this backup" on the server and for
the restore on the laptop, so what one calls whole the other can put back.

A backup is whole when it holds exactly what its own list says: every table, every row
readable, every count and every checksum. **Nothing out of a row is ever printed, logged
or answered:** a fault is a short code and a count.
"""

from __future__ import annotations

import hashlib
import io
import json
import zipfile
import zlib
from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from rezero_jobs.backup import FORMAT, BackupError, Store

_WORDS = "DO-NOT-OPEN.txt"
_LIST = "backup.json"
_LINE_AT_MOST = 32 * 1024 * 1024
_UNREADABLE = (OSError, EOFError, ValueError, RuntimeError, zipfile.BadZipFile, zlib.error)
"""What a broken zip or line can raise. Every single flipped byte is tried in a test."""


@dataclass(frozen=True)
class Listed:
    """A table as the backup's own list tells it."""

    rows: int
    sha256: str
    columns: tuple[str, ...]


@dataclass(frozen=True)
class Head:
    """``backup.json``."""

    kind: str
    environment: str
    started: datetime
    app: str
    migration: int
    tables: dict[str, Listed]
    counters: dict[str, tuple[int, bool]]
    files: dict[str, int]

    @property
    def rows(self) -> int:
        return sum(one.rows for one in self.tables.values())


def _head(raw: bytes) -> Head:
    try:
        said: dict[str, Any] = json.loads(raw)
        if said["format"] != FORMAT:
            raise BackupError("check.format")
        head = Head(
            kind=str(said["kind"]),
            environment=str(said["environment"]),
            started=datetime.fromisoformat(said["startedAt"]),
            app=str(said["app"]),
            migration=int(said["migration"]),
            tables={
                str(one["name"]): Listed(
                    int(one["rows"]), str(one["sha256"]), tuple(map(str, one["columns"]))
                )
                for one in said["tables"]
            },
            counters={
                str(name): (int(one["last"]), bool(one["called"]))
                for name, one in said["counters"].items()
            },
            files={str(one["key"]): int(one["size"]) for one in said["files"]},
        )
    except BackupError:
        raise
    except Exception:  # noqa: BLE001 - its text could quote what stands there
        raise BackupError("check.not_a_backup") from None
    if not head.tables or len(head.tables) != len(said["tables"]):
        raise BackupError("check.not_a_backup")
    return head


class Backup:
    """An opened zip. Opening looks at its list only; ``verify`` reads every row."""

    def __init__(self, source: bytes | Path) -> None:
        try:
            self._zip = zipfile.ZipFile(io.BytesIO(source) if isinstance(source, bytes) else source)
            names = self._zip.namelist()
            if _LIST not in names:
                raise BackupError("check.not_a_backup")
            self.head = _head(self._zip.read(_LIST))
        except _UNREADABLE:
            raise BackupError("check.not_a_backup") from None
        wanted = {f"tables/{name}.jsonl" for name in self.head.tables}
        if missing := wanted - set(names):
            raise BackupError("check.table_missing", len(missing))
        if len(names) != len(set(names)) or set(names) != wanted | {_WORDS, _LIST}:
            raise BackupError("check.unknown_entry")

    def _lines(self, table: str) -> Iterator[bytes]:
        with self._zip.open(f"tables/{table}.jsonl") as entry:
            while line := entry.readline(_LINE_AT_MOST):
                yield line

    def _whole(self, table: str) -> bool:
        """Every line readable, and as many, with the same checksum, as the list says."""
        listed = self.head.tables[table]
        count, digest = 0, hashlib.sha256()
        try:
            for line in self._lines(table):
                digest.update(line)
                count += 1
                _row(line, listed.columns)
        except _UNREADABLE:
            return False
        return (count, digest.hexdigest()) == (listed.rows, listed.sha256)

    def verify(self) -> None:
        damaged = sum(not self._whole(table) for table in self.head.tables)
        if damaged:
            raise BackupError("check.tables_damaged", damaged)

    def rows(self, table: str) -> Iterator[list[str | None]]:
        """A table's rows, each value as Postgres wrote it."""
        columns = self.head.tables[table].columns
        for line in self._lines(table):
            yield _row(line, columns)

    def missing_files(self, held: Mapping[str, int]) -> int:
        """How many of the files it names the store doesn't hold, or not whole."""
        return sum(held.get(key) != size for key, size in self.head.files.items())


def _row(line: bytes, columns: tuple[str, ...]) -> list[str | None]:
    row = json.loads(line) if line.endswith(b"\n") else None
    if not isinstance(row, dict) or tuple(row) != columns:
        raise ValueError
    values = list(row.values())
    if not all(one is None or isinstance(one, str) for one in values):
        raise ValueError
    return values


def check(store: Store, name: str, sha256: str) -> None:
    """ "Check this backup": the zip as the store holds it now, against what was written
    down when it was made, and the files it names. A BackupError says what is wrong."""
    found = store.stream(name)
    if found is None:
        raise BackupError("check.gone")
    data = b"".join(found[1])
    if hashlib.sha256(data).hexdigest() != sha256:
        raise BackupError("check.changed")
    backup = Backup(data)
    backup.verify()
    # A preview's stand-in store can't say which files there are.
    if store.lasting and (missing := backup.missing_files(store.sizes())):
        raise BackupError("check.files_missing", missing)
