"""media.file, the only table this service may touch (login rezero_media; D6).

One short connection per question: the functions sleep between requests, and
Neon's pooled address holds the connections.
"""

from __future__ import annotations

from dataclasses import dataclass

import psycopg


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
        with psycopg.connect(
            self._url, autocommit=True, prepare_threshold=None, connect_timeout=15
        ) as conn:
            return conn.execute(sql.encode(), values).fetchone()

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
        """Writes a file's row; a second write of the same upload gives the first's ID."""
        found = self._one(
            "INSERT INTO media.file (storage_key, purpose, original_name, content_type, "
            "size_bytes, sha256, width, height) VALUES (%s, %s, %s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (storage_key) DO UPDATE SET storage_key = excluded.storage_key "
            "RETURNING id::text",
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
        assert found is not None  # noqa: S101 - RETURNING always gives the row
        return str(found[0])
