"""Finding rows in Bobi's own tabs by what stands in them (phase 70, 06b).

A row is found by its number, its words or its App Id, never by its place. Words that
stand twice are no find: nothing is guessed. ``find`` is what both the builder
(``own.py``) and the write rule (``writes.py``) go by.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from rezero_jobs.google import Layout

LOG, VOLUMES, TIMELINE, SIDE = "Daily Log", "Mainline Volumes", "Journey Timeline", "Sidecontent"
OWN_TABS = (LOG, VOLUMES, TIMELINE, SIDE)

LOG_FIRST, LOG_ROWS = 4, 600
"""The Daily Log's data: rows 5 to 604. His formulas end there."""

type Seen = Mapping[str, Sequence[Sequence[Any]]]
"""A tab → its rows as they stand, from A1."""


class SheetError(Exception):
    """A short code only."""


_ID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
_BLOCK = re.compile(r"(Side content after )?Volume \d{1,2}", re.IGNORECASE)
_LENGTH = re.compile(r"Arc (\d{1,2}) length (so far )?\(days\)", re.IGNORECASE)
_TOTAL = "total days of the journey so far"
_BANNER = re.compile(r"arc \d+\b", re.IGNORECASE)

TOTAL = 0
"""The key of the "Total days" setting among the arcs' lengths."""


@dataclass(frozen=True)
class Anchors:
    """Row numbers from 0, by what stands there."""

    volumes: dict[int, int] = field(default_factory=dict)
    blocks: dict[str, int] = field(default_factory=dict)  # by the folded words
    lengths: dict[int, int] = field(default_factory=dict)  # by arc, and TOTAL
    ids: dict[str, int] = field(default_factory=dict)
    names: list[tuple[int, str]] = field(default_factory=list)  # Sidecontent's rows
    free: dict[str, int] = field(default_factory=dict)
    """Sidecontent's rows without an App Id, by a name that stands there once."""


def cell(rows: Sequence[Sequence[Any]], row: int, column: int) -> Any:
    return rows[row][column] if row < len(rows) and column < len(rows[row]) else None


def folded(text: Any) -> str:
    """A name as it is compared: without case, and any run of spaces as one."""
    return " ".join(str(text).split()).casefold() if isinstance(text, str) else ""


def _number(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        return int(value) if value == int(value) else None
    text = str(value).strip() if isinstance(value, str) else ""
    return int(text) if re.fullmatch(r"\d{1,2}", text) else None


def _once[K](found: list[tuple[K, int]]) -> dict[K, int]:
    keys = [key for key, _ in found]
    return {key: row for key, row in found if keys.count(key) == 1}


def ranges(layout: Layout) -> dict[str, str]:
    """What of each tab is read to find its rows. The Daily Log's rows stand by
    themselves: only its headers are read."""
    out = {}
    for tab, last in ((LOG, "H"), (VOLUMES, "G"), (TIMELINE, "K"), (SIDE, "X")):
        there = layout.tabs.get(tab)
        if there is None:
            raise SheetError("sheet.tab_missing")
        rows = LOG_FIRST if tab == LOG else there.rows
        out[tab] = f"'{tab}'!A1:{last}{rows}"
    return out


# The words each written column must have above it. If one was moved, the app would
# write into another column: it stops instead, and the code says which tab.
HEADERS: dict[str, tuple[int, dict[int, str]]] = {
    LOG: (3, {0: "date", 2: "item", 3: "type"}),
    VOLUMES: (0, {1: "pages", 6: "notes"}),
    SIDE: (0, {11: "status", 14: "read day", 15: "days taken", 16: "pages", 23: "app id"}),
}


def check_headers(seen: Seen) -> None:
    for tab, (row, words) in HEADERS.items():
        if tab in seen and any(
            word not in folded(cell(seen[tab], row, column)) for column, word in words.items()
        ):
            raise SheetError("sheet.header_" + tab.lower().replace(" ", "_"))


def find(seen: Seen) -> Anchors:
    volumes = [
        (number, i)
        for i, row in enumerate(seen[VOLUMES])
        if i > 0 and row and (number := _number(row[0])) is not None
    ]
    blocks, lengths = [], []
    for i, row in enumerate(seen[TIMELINE]):
        words = folded(cell(seen[TIMELINE], i, 0))
        if i > 0 and _BLOCK.fullmatch(words):
            blocks.append((words, i))
        setting = folded(cell(seen[TIMELINE], i, 10)) if len(row) > 10 else ""
        if match := _LENGTH.fullmatch(setting):
            lengths.append((int(match[1]), i))
        elif setting == _TOTAL:
            lengths.append((TOTAL, i))
    ids, names, linked = [], [], set()
    for i, row in enumerate(seen[SIDE]):
        name = folded(cell(seen[SIDE], i, 0))
        if i == 0 or not name:
            continue
        # A banner is an arc's name standing alone, merged over the row.
        if _BANNER.match(name) and not any(row[1:13]):
            continue
        names.append((i, name))
        app_id = cell(seen[SIDE], i, 23)
        if isinstance(app_id, str) and _ID.fullmatch(app_id.strip()):
            ids.append((app_id.strip(), i))  # gen 1's numbers are no IDs of the app
            linked.add(i)
    once = _once([(name, i) for i, name in names])
    free = {name: i for name, i in once.items() if i not in linked}
    return Anchors(_once(volumes), _once(blocks), _once(lengths), _once(ids), names, free)
