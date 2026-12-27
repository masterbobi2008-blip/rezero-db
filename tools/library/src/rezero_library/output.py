"""Writing: into a temporary folder, swapped in at the end.

Every file name here is made by the tool. Nothing from inside a book ever
names a file, so nothing in a book can write outside the folder.
"""

from __future__ import annotations

import json
import shutil
import time
from collections.abc import Callable
from pathlib import Path
from typing import Protocol

from rezero_library.safe import LibraryError

MADE_BY = "rezero-library"
INDEX = "index.json"

# Antivirus and file watchers hold new files for a moment on Windows.
RENAME_TRIES = 20
RENAME_WAIT = 0.5


class Writer(Protocol):
    def write(self, path: str, data: bytes) -> None:
        """Writes one file at a path the tool made, relative to the output."""


class NullWriter:
    """For `inspect`: everything is worked out and nothing is written."""

    def write(self, path: str, data: bytes) -> None:
        del path, data


class FolderWriter:
    def __init__(self, root: Path) -> None:
        self._root = root

    def write(self, path: str, data: bytes) -> None:
        target = self._root / path
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        except OSError:
            raise LibraryError("out.write_failed") from None


def _is_ours(folder: Path) -> bool:
    """Whether this tool made the folder, so it may replace it."""
    if not folder.is_dir():
        return False
    if not any(folder.iterdir()):
        return True
    try:
        index = json.loads((folder / INDEX).read_text(encoding="utf-8"))
    except OSError, ValueError:
        return False
    return isinstance(index, dict) and index.get("made_by") == MADE_BY


def _rename(source: Path, target: Path) -> None:
    for _ in range(RENAME_TRIES - 1):
        try:
            source.rename(target)
            return
        except PermissionError:
            time.sleep(RENAME_WAIT)
    source.rename(target)


def replace_folder[T](parent: Path, name: str, build: Callable[[Writer], T]) -> T:
    """Builds `parent/name` anew. A stopped run never leaves a half-made one."""
    target = parent / name
    fresh = parent / f".{name}.new"
    old = parent / f".{name}.old"
    try:
        parent.mkdir(parents=True, exist_ok=True)
        if old.exists() and not target.exists():
            _rename(old, target)  # a run stopped between the two renames below
        if target.exists() and not _is_ours(target):
            raise LibraryError("out.not_made_by_this_tool")
        for leftover in (fresh, old):
            if leftover.exists():
                shutil.rmtree(leftover)
        fresh.mkdir()
    except OSError:
        raise LibraryError("out.folder_busy") from None

    try:
        result = build(FolderWriter(fresh))
    except BaseException:
        shutil.rmtree(fresh, ignore_errors=True)
        raise

    try:
        if target.exists():
            _rename(target, old)
        try:
            _rename(fresh, target)
        except OSError:
            if old.exists():
                _rename(old, target)
            raise
    except OSError:
        shutil.rmtree(fresh, ignore_errors=True)
        raise LibraryError("out.folder_busy") from None
    shutil.rmtree(old, ignore_errors=True)
    return result
