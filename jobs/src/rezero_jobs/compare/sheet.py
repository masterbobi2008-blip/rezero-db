"""What the two apps work out (phase 74.1): gen 1's cells in the sheet, from the file that
Google made of it, beside the cells a push of gen 2 would write now.

The same builders as the push make gen 2's side (``tabs.py`` and ``own.py``); nothing is
written and nothing talks to Google.
"""

from __future__ import annotations

import datetime as dt
import re
import warnings
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from decimal import Decimal
from pathlib import Path
from typing import Any

from openpyxl import load_workbook

from rezero_jobs.anchors import (
    LOG,
    LOG_FIRST,
    LOG_ROWS,
    OWN_TABS,
    SIDE,
    TIMELINE,
    TOTAL,
    VOLUMES,
    SheetError,
    cell,
    check_headers,
    find,
    folded,
)
from rezero_jobs.cells import column_letters
from rezero_jobs.compare.same import (
    CompareError,
    Finding,
    Item,
    Key,
    Line,
    Table,
    Value,
    cell_of,
    texts,
    value_of,
)
from rezero_jobs.own import own_tabs
from rezero_jobs.tabs import APP_TABS, Tab, app_tabs

type Grid = list[tuple[Any, ...]]


@dataclass(frozen=True)
class Sheet:
    """Gen 1's sheet: each tab's rows as they stand, from A1."""

    tabs: Mapping[str, Grid]

    def words(self) -> str:
        """Every text in it: what gen 1 shows him."""
        rows = (row for grid in self.tabs.values() for row in grid)
        return "\n".join(texts(cell_of(one) for row in rows for one in row))


def grids(path: Path) -> dict[str, Grid]:
    """Every tab of an Excel file, as values."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")  # a warning can quote the file
            book = load_workbook(path, read_only=True, data_only=True)
            try:
                out = {}
                for tab in book.worksheets:
                    tab.reset_dimensions()
                    out[tab.title] = [tuple(row) for row in tab.iter_rows(values_only=True)]
            finally:
                book.close()
    except Exception:  # noqa: BLE001 - its text can quote a cell
        raise CompareError("compare.unreadable_file") from None
    return out


def read_sheet(path: Path) -> Sheet:
    tabs = grids(path)
    for name in (*APP_TABS, *OWN_TABS):
        if name not in tabs:
            raise CompareError("compare.tab_missing", name)
    return Sheet(tabs)


# --- The app's tabs ---------------------------------------------------------------------


def _keys(tab: str, values: Mapping[str, Value]) -> tuple[Key, ...]:
    """What a row is known by, the surest first."""

    def of(*columns: str, fold: str = "") -> Key:
        key = [values[c] for c in columns]
        if fold:
            key.append(folded(values[fold]))
        return None if all(one is None or one == "" for one in key) else tuple(key)

    match tab:
        case "app_Stories":
            return of("Name"), of(fold="Name")
        case "app_Ratings":
            return of("Story", "Version", "Component"), of("Version", "Component", fold="Story")
        case "app_Sessions":
            pages = ("Pages from", "Pages to")
            return of("Date", "Item", *pages), of("Item", *pages), of("Date", "Item"), of("Date")
        case "app_Volumes":
            return (of("Volume"),)
        case "app_Queue":
            return of("Kind", "Item"), of(fold="Item")
        case "app_Index":
            return of("Kind", "Name", "Story"), of("Kind", "Story", fold="Name")
        case "app_Meta":
            return (of("Key"),)
    return (of("Book type", "Book", "Part"),)


def _app_tab(grid: Grid, tab: Tab) -> tuple[Table, list[Finding]]:
    """One of the app's tabs, and what is wrong with its first row."""
    header = [value_of(one) for one in (grid[0] if grid else ())]
    wrong = [
        Item(1, f"column {column_letters(i)}", old, new)
        for i, new in enumerate(tab.header)
        if (old := header[i] if i < len(header) else None) != new
    ]
    more = [
        Item(None, f"column {column_letters(i)}")
        for i in range(len(tab.header), max(map(len, grid), default=0))
        if any(i < len(row) and value_of(row[i]) is not None for row in grid)
    ]
    findings = [
        Finding(tab.name, what, items)
        for what, items in (("the headings", wrong), ("a column gen 2 doesn't write", more))
        if items
    ]

    def lines(rows: Sequence[Sequence[Any]], old: bool) -> list[Line]:
        out = []
        for number, row in enumerate(rows, 2):
            cells = [(cell_of if old else value_of)(one) for one in row[: tab.width]]
            if all(one is None for one in cells):
                continue
            cells += [None] * (tab.width - len(cells))
            values = dict(zip(tab.header, cells, strict=True))
            out.append(Line(number, values, _keys(tab.name, values)))
        return out

    table = Table(tab.name, tab.header, lines(grid[1:], True), lines(tab.rows, False), True)
    if not table.old:
        raise CompareError("compare.nothing_read", tab.name)
    return table, findings


# --- His own tabs -----------------------------------------------------------------------

_LOG = {"Date": 0, "Item": 2, "Type": 3, "Pages from": 4, "Pages to": 5, "Notes": 7}
_SIDE = {"Status": 11, "Read Day": 14, "Days Taken": 15, "Pages / Day": 16}


def _own(sheet: Sheet, data: Mapping[str, Any]) -> list[Table]:
    """The cells gen 2 would write there, found by what stands in them (``anchors.py``).
    Column X of the Sidecontent tab has gen 1's numbers, so its rows go by their names."""
    seen = {name: sheet.tabs[name] for name in OWN_TABS}
    try:
        check_headers(seen)
        at = find(seen)
    except SheetError as exc:
        raise CompareError(str(exc)) from None
    names = [name for _, name in at.names]
    rows = {name: row for row, name in at.names if names.count(name) == 1}
    ids = {
        story["id"]: rows[folded(story["name"])]
        for story in data["stories"]
        if folded(story["name"]) in rows
    }
    own = own_tabs(data, replace(at, ids=ids))
    new = {
        (block.tab, block.row + r, block.column + c): value_of(
            block.rows[r][c] if r < len(block.rows) and c < len(block.rows[r]) else None
        )
        for block in own.blocks
        for r in range(block.height)
        for c in range(block.width)
    }

    def line(tab: str, row: int, columns: Mapping[str, int], key: Key, old: bool) -> Line | None:
        """The written cells of one row, on one side; nothing if gen 2 writes none."""
        written = {name: c for name, c in columns.items() if (tab, row, c) in new}
        values = {
            name: cell_of(cell(sheet.tabs[tab], row, c)) if old else new[tab, row, c]
            for name, c in written.items()
        }
        return Line(row + 1, values, (key,)) if values else None

    def both(tab: str, columns: Mapping[str, int], known: Mapping[int, Key]) -> Table:
        sides = [
            [one for row, key in known.items() if (one := line(tab, row, columns, key, old))]
            for old in (True, False)
        ]
        return Table(tab, tuple(columns), sides[0], sides[1])

    def with_rest(table: Table, old: list[Line], extra: list[Line]) -> Table:
        """With the rows only one side has."""
        return replace(table, old=[*table.old, *old], new=[*table.new, *extra])

    def missing(tab: str) -> list[Line]:
        """What gen 2 would write and finds no row for: the push only tells it."""
        story = {one["id"]: one["name"] for one in data["stories"]}
        lines: list[Line] = []
        for one in (one for one in own.missing if one.tab == tab):
            lines += [Line(None, {}, ((story.get(name, name),),)) for name in one.rows]
            lines += [Line(None, {}, (("more", i),)) for i in range(one.count - len(one.rows))]
        return lines

    # The Daily Log: whole rows, matched like the app's own list of sessions.
    log = both(LOG, _LOG, {LOG_FIRST + i: None for i in range(LOG_ROWS)})
    keyed = [
        [
            Line(one.number, one.values, _keys("app_Sessions", one.values))
            for one in side
            if any(value is not None for value in one.values.values())
        ]
        for side in (log.old, log.new)
    ]
    log = Table(LOG, log.columns, keyed[0], keyed[1], ordered=True)

    volumes = both(
        VOLUMES, {"Pages": 1, "Notes": 6}, {row: (number,) for number, row in at.volumes.items()}
    )

    blocks: dict[int, Key] = {row: (words,) for words, row in at.blocks.items()}
    lengths: dict[int, Key] = {
        row: ("Total days" if arc == TOTAL else f"Arc {arc} length",)
        for arc, row in at.lengths.items()
    }
    timeline = both(TIMELINE, {"Days read (arc)": 1}, blocks)
    settings = both(TIMELINE, {"Value": 11}, lengths)
    unwritten = [
        Line(row + 1, {name: there}, (key,))
        for known, name, column in ((blocks, "Days read (arc)", 1), (lengths, "Value", 11))
        for row, key in known.items()
        if (TIMELINE, row, column) not in new
        and (there := cell_of(cell(sheet.tabs[TIMELINE], row, column))) is not None
    ]
    timeline = Table(
        TIMELINE,
        ("Days read (arc)", "Value"),
        [*timeline.old, *settings.old, *unwritten],
        [*timeline.new, *settings.new],
    )

    side = both(SIDE, _SIDE, {row: (name,) for row, name in at.names})
    his = {name for name, row in rows.items() if row in ids.values()}
    alone = [Line(row + 1, {}, ((name,),)) for row, name in at.names if name not in his]
    return [
        with_rest(log, [], missing(LOG)),
        with_rest(volumes, [], missing(VOLUMES)),
        with_rest(timeline, [], missing(TIMELINE)),
        with_rest(side, alone, missing(SIDE)),
    ]


def sheet_tables(sheet: Sheet, data: Mapping[str, Any]) -> tuple[list[Table], list[Finding]]:
    """Every tab, both sides, and what is wrong with a tab itself."""
    tables, findings = [], []
    for tab in app_tabs(data):
        table, wrong = _app_tab(sheet.tabs[tab.name], tab)
        tables.append(table)
        findings += wrong
    return [*tables, *_own(sheet, data)], findings


# --- What gen 1's sheet says about itself -------------------------------------------------


def meta(table: Table) -> dict[str, Value]:
    """app_Meta's keys, on gen 1's side."""
    return {str(line.values["Key"]): line.values["Value"] for line in table.old}


def whole(value: Value) -> int:
    return int(value) if isinstance(value, Decimal) else 0


def day_of(text: Value) -> dt.date | None:
    """The day in "7 Dec 2026, 15:24"."""
    found = re.match(r"\d{1,2} [A-Z][a-z]{2} \d{4}\b", text) if isinstance(text, str) else None
    try:
        return dt.datetime.strptime(found[0], "%d %b %Y").date() if found else None
    except ValueError:
        return None
