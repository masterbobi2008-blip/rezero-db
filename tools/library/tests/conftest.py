"""Every test runs in its own empty folder, on the made-up book only."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

import pytest

from rezero_library import fake

Change = Callable[[dict[str, bytes]], None]


@pytest.fixture(autouse=True)
def elsewhere(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """The default paths are relative, so no test can reach a real file."""
    monkeypatch.chdir(tmp_path)


@pytest.fixture
def book(tmp_path: Path) -> Callable[..., Path]:
    """The made-up book, with its files changed first if asked."""

    def make(change: Change | None = None) -> Path:
        files = fake.members()
        if change is not None:
            change(files)
        path = tmp_path / "book.epub"
        fake.save(path, files)
        return path

    return make


def tree(folder: Path) -> dict[str, bytes]:
    """Every file under a folder, by its relative path."""
    return {
        p.relative_to(folder).as_posix(): p.read_bytes()
        for p in sorted(folder.rglob("*"))
        if p.is_file()
    }
