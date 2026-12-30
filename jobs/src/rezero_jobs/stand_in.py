"""A sheet that isn't there (phase 71): for a preview, which has no Google key.

It opens for any address, says yes to every write and keeps nothing, so a preview can
show linking and pushing, and CI can count the pushes. Its Sidecontent tab holds a few
made-up rows, so a preview can show Pull too (phase 72). Never on production.

``StandInStore`` is the same for the backups (phase 73): a folder of this machine's own
in place of the Blob store. On Vercel it is gone when the machine is.
"""

from __future__ import annotations

import tempfile
import time
from collections.abc import Callable, Iterator, Mapping
from pathlib import Path
from typing import Any

from rezero_jobs.anchors import HEADERS, OWN_TABS, SIDE
from rezero_jobs.google import Layout, TabInfo
from rezero_jobs.tabs import APP_TABS

TITLE = "Made-up sheet (gen 2 test)"

ROWS: list[list[Any]] = [
    ["Arc 1"],
    ["The Night Ferry", 2.8, 2.2, 1.4, 0.3],
    ["The Visitor's Book"],
    ["A Half-Written Rating", 1.5],
]
"""Under the headings: a new row with a rating, one without, and one that can't be pulled."""


PULLED = {
    0: "Name",
    1: "Character",
    2: "World",
    3: "Reach",
    4: "Craft",
    8: "Chronological Placement",
    9: "Reading Placement",
    12: "Pages",
    17: "Source",
    18: "Focus",
}
"""The headings only Pull reads."""


def wanted(env: Mapping[str, str]) -> bool:
    return env.get("JOBS_SHEET") == "stand-in" and env.get("VERCEL_ENV") != "production"


class StandIn:
    def __init__(self, sleep: Callable[[float], None] = time.sleep) -> None:
        self._sleep = sleep

    def layout(self) -> Layout:
        tabs = (*APP_TABS, *OWN_TABS)
        return Layout(TITLE, {name: TabInfo(i + 1, 5000, 60) for i, name in enumerate(tabs)})

    def read(self, ranges: list[str]) -> list[list[list[Any]]]:
        """The headings of his tabs, and nothing under them but Pull's rows."""
        out = []
        for one in ranges:
            tab = one.split("'")[1]
            row, words = HEADERS.get(tab, (0, {}))
            heading: list[Any] = [words.get(i, "") for i in range(max(words, default=-1) + 1)]
            if tab == SIDE:
                for column, word in PULLED.items():
                    heading[column] = word
            out.append([*([[]] * row), heading, *(ROWS if tab == SIDE else [])])
        return out

    def write(self, changes: list[dict[str, Any]]) -> None:
        self._sleep(1.0 if changes else 0.0)  # about what Google takes


def store_wanted(env: Mapping[str, str]) -> bool:
    return env.get("BACKUP_STORE") == "stand-in" and env.get("VERCEL_ENV") != "production"


class StandInStore:
    """Keeps backups in the temp folder. Of the app's other files it says that they are
    there: a preview's rows name files in the real store, which it may not ask."""

    lasting = False

    def __init__(self, folder: Path | None = None) -> None:
        self._folder = folder or Path(tempfile.gettempdir()) / "rezero-stand-in-store"

    def _path(self, pathname: str) -> Path:
        return self._folder / pathname.replace("/", "+")

    def sizes(self) -> dict[str, int]:
        if not self._folder.is_dir():
            return {}
        return {one.name.replace("+", "/"): one.stat().st_size for one in self._folder.iterdir()}

    def put(self, pathname: str, data: bytes) -> None:
        self._folder.mkdir(parents=True, exist_ok=True)
        self._path(pathname).write_bytes(data)

    def delete(self, pathname: str) -> None:
        self._path(pathname).unlink(missing_ok=True)

    def stream(self, pathname: str) -> tuple[int, Iterator[bytes]] | None:
        path = self._path(pathname)
        if not path.is_file():
            return None
        data = path.read_bytes()
        return len(data), iter([data])
