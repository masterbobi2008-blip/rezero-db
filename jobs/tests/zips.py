"""Made-up backups, and real ones with something broken in them."""

from __future__ import annotations

import hashlib
import io
import json
import zipfile
from collections.abc import Callable
from typing import Any

TABLES: dict[str, list[dict[str, Any]]] = {
    "core.made_up": [{"id": "1", "name": "The Night Ferry"}, {"id": "2", "name": None}],
    "ops.empty": [],
}
FILES = {"gen1/cover/a.jpg": 7, "up/b.pdf": 9}


def _lines(rows: list[dict[str, Any]]) -> bytes:
    return b"".join(json.dumps(row, separators=(",", ":")).encode() + b"\n" for row in rows)


def made() -> bytes:
    """A whole backup of two made-up tables."""
    entries = {"DO-NOT-OPEN.txt": b"words"}
    tables = []
    for name, rows in TABLES.items():
        data = entries[f"tables/{name}.jsonl"] = _lines(rows)
        sha = hashlib.sha256(data).hexdigest()
        tables.append({"name": name, "rows": len(rows), "sha256": sha, "columns": ["id", "name"]})
    head = {
        "format": 1,
        "kind": "daily",
        "environment": "dev",
        "startedAt": "2026-12-30T23:05:12+00:00",
        "app": "0.74",
        "migration": 23,
        "tables": tables,
        "counters": {"core.change_seq": {"last": 7, "called": True}},
        "files": [{"key": key, "size": size, "sha256": "a" * 64} for key, size in FILES.items()],
        "leftOut": [],
    }
    entries["backup.json"] = json.dumps(head).encode()
    return written(entries)


def written(entries: dict[str, bytes]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zipped:
        for name, data in entries.items():
            zipped.writestr(name, data)
    return out.getvalue()


def entries_of(data: bytes) -> dict[str, bytes]:
    with zipfile.ZipFile(io.BytesIO(data)) as zipped:
        return {name: zipped.read(name) for name in zipped.namelist()}


def changed(data: bytes, change: Callable[[dict[str, bytes], dict[str, Any]], None]) -> bytes:
    """The same backup after ``change(entries, head)``."""
    entries = entries_of(data)
    head = json.loads(entries["backup.json"])
    change(entries, head)
    if "backup.json" in entries:
        entries["backup.json"] = json.dumps(head).encode()
    return written(entries)


def relisted(entries: dict[str, bytes], head: dict[str, Any], table: str, data: bytes) -> None:
    """Another content for a table, with a count and a checksum that fit it."""
    entries[f"tables/{table}.jsonl"] = data
    for one in head["tables"]:
        if one["name"] == table:
            one["rows"], one["sha256"] = data.count(b"\n"), hashlib.sha256(data).hexdigest()
