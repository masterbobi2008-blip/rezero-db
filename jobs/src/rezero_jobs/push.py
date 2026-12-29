"""The push: claim, read, build, check, write, give back (phase 69, D9 W1).

A push that fails anywhere gives the sheet back with a code; the app's tabs are
written in full every time, so the next push repairs whatever this one left.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Protocol

from rezero_jobs.api import ApiError
from rezero_jobs.cells import Block, Cell, Day, Rows, column_letters
from rezero_jobs.google import GoogleError, Layout
from rezero_jobs.tabs import COLUMNS, ROWS, app_tabs
from rezero_jobs.writes import DateColumn, RuleError, Write, checked, requests_of

TEST_COPY = "(gen 2 test)"
"""Until phase 78 the app writes only to a spreadsheet whose title ends like this
(F11): gen 1's service account can write to the real sheet too."""


class SheetError(Exception):
    """A short code only."""


class Sheet(Protocol):
    def layout(self) -> Layout: ...
    def read(self, ranges: list[str]) -> list[list[list[Any]]]: ...
    def write(self, changes: list[dict[str, Any]]) -> None: ...


class Go(Protocol):
    def data(self) -> dict[str, Any]: ...
    def claim(self) -> str: ...
    def finish(self, result: Mapping[str, Any]) -> dict[str, Any]: ...


@dataclass(frozen=True)
class TabCount:
    tab: str
    rows: int
    cells: int


@dataclass(frozen=True)
class Plan:
    """What one push writes, and its counts for the report."""

    writes: list[Write]
    tabs: list[TabCount]


@dataclass(frozen=True)
class Outcome:
    code: str | None = None  # None when it went well
    error_id: str | None = None
    behind: bool = False
    tabs: list[TabCount] = field(default_factory=list)


def is_test_copy(title: str) -> bool:
    return title.rstrip().endswith(TEST_COPY)


def _filled(rows: Rows) -> int:
    return sum(cell is not None for row in rows for cell in row)


def plan(data: Mapping[str, Any], layout: Layout) -> Plan:
    """The cells of one push, checked against the write rule and the tabs there are."""
    if not is_test_copy(layout.title):
        raise SheetError("sheet.not_the_test_copy")
    writes: list[Write] = []
    counts: list[TabCount] = []
    for tab in app_tabs(data):
        there = layout.tabs.get(tab.name)
        if there is None:
            raise SheetError("sheet.tab_missing")
        height = min(there.rows, ROWS)
        if len(tab.rows) + 1 > height or tab.width > min(there.columns, COLUMNS):
            raise SheetError("sheet.tab_too_small")
        rows: Rows = [list(tab.header), *tab.rows]
        writes.append(Block(tab.name, 0, 0, height, tab.width, rows))
        writes += [DateColumn(tab.name, column, height - 1) for column in tab.dates]
        counts.append(TabCount(tab.name, len(tab.rows), _filled(tab.rows)))
    return Plan(checked(writes), counts)


def _code(error: Exception) -> str:
    if isinstance(error, ApiError | GoogleError | RuleError | SheetError):
        return str(error)
    # Only the kind of a mistake in the code: its message can quote a value.
    return "jobs." + re.sub(r"[^a-z]", "", type(error).__name__.lower())[:40]


type Opens = Callable[[str], Sheet]
"""Opens the spreadsheet with this ID."""


def _linked(data: Mapping[str, Any]) -> str:
    spreadsheet = data.get("spreadsheet")
    if not spreadsheet:
        raise SheetError("sheet.not_linked")
    return str(spreadsheet)


def push(go: Go, opens: Opens) -> Outcome:
    """One push. Never raises: how it ended is the answer."""
    try:
        claim = go.claim()
    except ApiError as exc:
        return Outcome(code=str(exc))
    code: str | None = None
    counts: list[TabCount] = []
    try:
        data = go.data()  # after the claim, so nothing saved before it is missed
        sheet = opens(_linked(data))
        layout = sheet.layout()
        planned = plan(data, layout)
        ids = {name: tab.sheet_id for name, tab in layout.tabs.items()}
        sheet.write(requests_of(planned.writes, ids))
        counts = planned.tabs
    except Exception as exc:  # noqa: BLE001 - every end is written down, by its code
        code = _code(exc)
    result: dict[str, Any] = {
        "claim": claim,
        "tabs": [{"tab": t.tab, "rows": t.rows, "cells": t.cells} for t in counts],
    }
    if code:
        result["code"] = code
    try:
        ended = go.finish(result)
    except ApiError as exc:
        return Outcome(code=code or str(exc), behind=True, tabs=counts)
    return Outcome(code, ended.get("errorId"), bool(ended.get("behind")), counts)


# --- The dry run ----------------------------------------------------------------------


def _same(want: Cell, there: Any) -> bool:
    """Is this cell already so? Google answers numbers as numbers and leaves the
    empty cells at the end of a row out."""
    if there is None or there == "":
        return want is None
    if isinstance(want, Day):
        want = want.serial
    if isinstance(want, int | Decimal):
        number = isinstance(there, int | float) and not isinstance(there, bool)
        return number and abs(float(want) - float(there)) < 1e-9
    return want is not None and str(want) == there


def _cell(rows: list[list[Any]], row: int, column: int) -> Any:
    return rows[row][column] if row < len(rows) and column < len(rows[row]) else None


def check(go: Go, opens: Opens) -> Outcome:
    """What a push would change, counted cell by cell. Writes nothing, claims
    nothing and leaves no trace."""
    try:
        data = go.data()
        sheet = opens(_linked(data))
        planned = plan(data, sheet.layout())
        blocks = [write for write in planned.writes if isinstance(write, Block)]
        there = sheet.read([_range(block) for block in blocks])
        counts = []
        for block, rows in zip(blocks, there, strict=True):
            changes = sum(
                not _same(_cell(block.rows, r, c), _cell(rows, r, c))
                for r in range(max(len(rows), len(block.rows)))
                for c in range(block.width)
            )
            counts.append(TabCount(block.tab, len(block.rows) - 1, changes))
    except Exception as exc:  # noqa: BLE001 - only its code is told
        return Outcome(code=_code(exc))
    return Outcome(tabs=counts)


def _range(block: Block) -> str:
    first = f"{column_letters(block.column)}{block.row + 1}"
    last = f"{column_letters(block.column + block.width - 1)}{block.row + block.height}"
    return f"'{block.tab}'!{first}:{last}"
