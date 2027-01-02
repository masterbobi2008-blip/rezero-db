"""media.file, the only table this service may touch (login rezero_media; D6).

A connection is kept a short while for the next question (phase 78, Part 3): opening one is
six trips to Neon and a page asks for dozens of pictures at once. Neon's pooled address holds
the database's own connections, so a few idle ones here cost nothing.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from typing import Any

import psycopg

_IDLE_SECONDS = 60.0
_AT_MOST = 4
"""Questions at the same time; the others wait their turn (a question takes milliseconds)."""
_CONNECT_SECONDS = 5
_TRIES = 3
"""Opening a connection hangs now and then from the laptop (database.go says why)."""


class _Lines:
    """The process's open connections, one user at a time each."""

    def __init__(self) -> None:
        self.turn = threading.BoundedSemaphore(_AT_MOST)
        self._lock = threading.Lock()
        self._idle: list[tuple[float, str, psycopg.Connection[Any]]] = []

    def take(self, url: str) -> psycopg.Connection[Any] | None:
        """The one used last, unless it is another address's or has been idle too long."""
        with self._lock:
            while self._idle:
                since, address, conn = self._idle.pop()
                if address == url and time.monotonic() - since < _IDLE_SECONDS and not conn.closed:
                    return conn
                conn.close()
        return None

    def give(self, url: str, conn: psycopg.Connection[Any]) -> None:
        with self._lock:
            self._idle.append((time.monotonic(), url, conn))


_LINES = _Lines()  # for the whole process: Files is made anew for every request


def _open(url: str) -> psycopg.Connection[Any]:
    for left in reversed(range(_TRIES)):
        try:
            return psycopg.connect(
                url, autocommit=True, prepare_threshold=None, connect_timeout=_CONNECT_SECONDS
            )
        except psycopg.OperationalError:
            if left == 0:
                raise
    raise AssertionError  # the loop returns or raises


@dataclass(frozen=True)
class Row:
    """A stored file."""

    id: str
    storage_key: str
    purpose: str
    name: str
    content_type: str
    size: int
    sha256: str


@dataclass(frozen=True)
class New:
    """A checked file about to be written."""

    storage_key: str
    purpose: str
    name: str
    content_type: str
    size: int
    sha256: str
    width: int | None
    height: int | None


_COLUMNS = "id::text, storage_key, purpose, original_name, content_type, size_bytes, sha256"


class Files:
    def __init__(self, url: str) -> None:
        self._url = url

    def __repr__(self) -> str:  # the connection string is a secret
        return "Files(...)"

    def _one(self, sql: str, values: tuple[object, ...]) -> tuple[object, ...] | None:
        """Asks once more on a new connection if a kept one was closed while it waited.

        The one write here is safe to repeat: a second ``add`` gives the first one's row.
        """
        with _LINES.turn:
            conn = _LINES.take(self._url)
            if conn is not None:
                try:
                    found = conn.execute(sql.encode(), values).fetchone()
                except psycopg.OperationalError:
                    conn.close()
                else:
                    _LINES.give(self._url, conn)
                    return found
            conn = _open(self._url)
            try:
                found = conn.execute(sql.encode(), values).fetchone()
            except BaseException:
                conn.close()
                raise
            _LINES.give(self._url, conn)
            return found

    def _row(self, where: str, values: tuple[object, ...]) -> Row | None:
        sql = f"SELECT {_COLUMNS} FROM media.file WHERE deleted_at IS NULL AND {where} LIMIT 1"  # noqa: S608 - fixed text
        found = self._one(sql, values)
        return None if found is None else Row(*found)  # type: ignore[arg-type]

    def get(self, file_id: str) -> Row | None:
        return self._row("id = %s::uuid", (file_id,))

    def by_key(self, storage_key: str) -> Row | None:
        return self._row("storage_key = %s", (storage_key,))

    def same(self, sha256: str, purpose: str, name: str) -> Row | None:
        """The same bytes under the same name, kept once already."""
        return self._row(
            "sha256 = %s AND purpose = %s AND original_name = %s", (sha256, purpose, name)
        )

    def add(self, new: New) -> str:
        """Writes a file's row; a second write of the same upload gives the first's ID.

        It never changes a row, so a login that may only add (``rezero_spines``) can use it.
        """
        found = self._one(
            "INSERT INTO media.file (storage_key, purpose, original_name, content_type, "
            "size_bytes, sha256, width, height) VALUES (%s, %s, %s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (storage_key) DO NOTHING RETURNING id::text",
            (
                new.storage_key,
                new.purpose,
                new.name,
                new.content_type,
                new.size,
                new.sha256,
                new.width,
                new.height,
            ),
        )
        if found is not None:
            return str(found[0])
        first = self.by_key(new.storage_key)
        assert first is not None  # noqa: S101 - the row that was in the way, and none is removed
        return first.id
