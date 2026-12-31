"""The push and the linking by name: claim, read, build, check, write, give back
(phases 69 and 70, D9 W1).

A push that fails anywhere gives the sheet back with a code; the app's tabs are
written in full every time, so the next push repairs whatever this one left.
"""

from __future__ import annotations

import re
import time
from collections.abc import Callable, Mapping
from dataclasses import asdict, dataclass, field, replace
from decimal import Decimal
from functools import partial
from typing import Any, Protocol

from rezero_jobs.anchors import (
    LOG,
    LOG_FIRST,
    LOG_ROWS,
    SIDE,
    Anchors,
    SheetError,
    cell,
    check_headers,
    find,
    ranges,
)
from rezero_jobs.api import ApiError
from rezero_jobs.cells import Block, Cell, Day, Rows, column_letters
from rezero_jobs.google import GoogleError, Layout
from rezero_jobs.own import NAMED, Links, Missing, links, own_tabs, taken
from rezero_jobs.tabs import COLUMNS, ROWS, app_tabs
from rezero_jobs.writes import DateColumn, RuleError, Write, checked, requests_of

TEST_COPY = "(gen 2 test)"
"""The lock (F11, phase 78): a spreadsheet whose title doesn't end like this is the real one,
and only the live app opens it. The laptop, ``dev`` and every preview refuse it: a copy of the
live database there has the real sheet's link, and the same service account can write to it."""


class Sheet(Protocol):
    def layout(self) -> Layout: ...
    def read(self, ranges: list[str]) -> list[list[list[Any]]]: ...
    def write(self, changes: list[dict[str, Any]]) -> None: ...


class Go(Protocol):
    def data(self) -> dict[str, Any]: ...
    def claim(self, why: str, change: int | None = None) -> str: ...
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
    missing: list[Missing] = field(default_factory=list)


@dataclass(frozen=True)
class Outcome:
    code: str | None = None  # None when it went well
    error_id: str | None = None
    behind: bool = False
    change: int | None = None  # the newest there is, for the push that follows
    tabs: list[TabCount] = field(default_factory=list)
    missing: list[Missing] = field(default_factory=list)
    links: Links | None = None


def is_test_copy(title: str) -> bool:
    return title.rstrip().endswith(TEST_COPY)


def may_open(title: str, live: bool) -> bool:
    """The one place that says which sheet may be opened."""
    return live or is_test_copy(title)


def _is_live(data: Mapping[str, Any], live: bool) -> bool:
    """Both must say so: the one who runs this, and the app whose data it is."""
    return live and data.get("live") is True


def _filled(rows: Rows) -> int:
    return sum(one is not None for row in rows for one in row)


def look(sheet: Sheet, live: bool = False) -> tuple[Layout, Anchors]:
    """The layout, then the keys and headers of his tabs. Stops at a sheet that this app
    may not open before anything of it is read."""
    layout = sheet.layout()
    if not may_open(layout.title, live):
        raise SheetError("sheet.not_the_test_copy")
    wanted = ranges(layout)
    if layout.tabs[LOG].rows < LOG_FIRST + LOG_ROWS or layout.tabs[SIDE].columns < 24:
        raise SheetError("sheet.tab_too_small")
    seen = dict(zip(wanted, sheet.read(list(wanted.values())), strict=True))
    check_headers(seen)
    return layout, find(seen)


def plan(data: Mapping[str, Any], layout: Layout, at: Anchors) -> Plan:
    """The cells of one push, checked against the write rule and the tabs there are."""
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
    # A row Pull took gets its App Id, and with it everything a linked row gets.
    fresh = taken(data, at)
    writes += [Block(SIDE, row, 23, 1, 1, [[app_id]]) for app_id, row in fresh.items()]
    linked = replace(at, ids=at.ids | fresh)
    own = own_tabs(data, linked)
    writes += own.blocks
    counts += [
        TabCount(tab, rows, sum(_filled(b.rows) for b in own.blocks if b.tab == tab))
        for tab, rows in own.rows.items()
    ]
    return Plan(checked(writes, linked, taken=fresh), counts, own.missing)


def code_of(error: Exception) -> str:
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


def _claimed(go: Go, job: str, take: Callable[[], str], work: Callable[[], Outcome]) -> Outcome:
    """Does the work while the sheet is this run's, and writes its end down whatever
    happened. Never raises: how it ended is the answer."""
    try:
        claim = take()
    except ApiError as exc:
        return Outcome(code=str(exc))
    try:
        done = work()
    except Exception as exc:  # noqa: BLE001 - every end is written down, by its code
        done = Outcome(code=code_of(exc))
    result: dict[str, Any] = {
        "claim": claim,
        "job": job,
        "tabs": [asdict(tab) for tab in done.tabs],
        "missing": [asdict(missing) for missing in done.missing],
    }
    if done.code:
        result["code"] = done.code
    try:
        ended = go.finish(result)
    except ApiError as exc:
        return replace(done, code=done.code or str(exc), behind=True)
    return replace(
        done,
        error_id=ended.get("errorId"),
        behind=bool(ended.get("behind")),
        change=ended.get("change"),
    )


def _ids(layout: Layout) -> dict[str, int]:
    return {name: tab.sheet_id for name, tab in layout.tabs.items()}


def push(
    go: Go, opens: Opens, take: Callable[[], str] | None = None, *, live: bool = False
) -> Outcome:
    """One push. ``take`` gets it the sheet: one asked for just takes it. ``live`` is the
    live app's own run; only that one may open the real sheet."""

    def work() -> Outcome:
        data = go.data()  # after the claim, so nothing saved before it is missed
        sheet = opens(_linked(data))
        layout, at = look(sheet, _is_live(data, live))
        planned = plan(data, layout, at)
        sheet.write(requests_of(planned.writes, _ids(layout)))
        return Outcome(tabs=planned.tabs, missing=planned.missing)

    return _claimed(go, "push", take or (lambda: go.claim("now")), work)


QUIET = 5.0
"""Seconds of quiet after a save before it is pushed (D9 W2). Every save starts its own
request; the Go API gives the sheet to the last one, or after 30 seconds to any."""
_FOLLOWS = 60.0
"""How long after its start a run still pushes what was saved while it was writing."""


def push_after_saves(
    go: Go,
    opens: Opens,
    change: int,
    *,
    live: bool = False,
    sleep: Callable[[float], None] = time.sleep,
    clock: Callable[[], float] = time.monotonic,
) -> Outcome:
    """Waits for quiet, then pushes, unless a newer save's own request will. A save made
    while it wrote found the sheet taken and gave up: this run then pushes once more."""
    began = clock()
    while True:
        sleep(QUIET)
        done = push(go, opens, partial(go.claim, "save", change), live=live)
        if done.code or not done.behind or done.change is None or clock() - began > _FOLLOWS:
            return done
        change = done.change


def _linking(go: Go, opens: Opens, write: bool, live: bool) -> Outcome:
    data = go.data()
    sheet = opens(_linked(data))
    layout, at = look(sheet, _is_live(data, live))
    found = links(data["stories"], at)
    changes = checked(found.blocks, at, linking=True)
    if write and changes:
        sheet.write(requests_of(changes, _ids(layout)))
    missing = [Missing(SIDE, len(found.no_row), found.no_row[:NAMED])] if found.no_row else []
    return Outcome(tabs=[TabCount(SIDE, len(changes), len(changes))], missing=missing, links=found)


def link(go: Go, opens: Opens, *, live: bool = False) -> Outcome:
    """Writes each story's App Id beside its name (Sidecontent, column X). A command of
    its own, never part of a push."""
    return _claimed(
        go, "link", lambda: go.claim("now"), lambda: _linking(go, opens, write=True, live=live)
    )


def check_link(go: Go, opens: Opens, *, live: bool = False) -> Outcome:
    """What linking by name would do. Writes nothing and leaves no trace."""
    try:
        return _linking(go, opens, write=False, live=live)
    except Exception as exc:  # noqa: BLE001 - only its code is told
        return Outcome(code=code_of(exc))


# --- Pull (phase 72) -------------------------------------------------------------------


def _handed(value: Any) -> Any:
    """A cell as Go reads it: nothing, a text, or a number written out exactly."""
    if value is None or value == "":
        return None
    if isinstance(value, int | float) and not isinstance(value, bool):
        return {"n": format(Decimal(str(value)), "f")}
    return str(value)


def side(sheet: Sheet, live: bool = False) -> list[list[Any]]:
    """The Sidecontent tab as it stands, A to X, for Pull. Nothing is judged here but
    that it is the right sheet and that App Id stands where it should."""
    layout = sheet.layout()
    if not may_open(layout.title, live):
        raise SheetError("sheet.not_the_test_copy")
    there = layout.tabs.get(SIDE)
    if there is None:
        raise SheetError("sheet.tab_missing")
    if there.columns < 24:
        raise SheetError("sheet.tab_too_small")
    (rows,) = sheet.read([f"'{SIDE}'!A1:X{there.rows}"])
    check_headers({SIDE: rows})
    return [[_handed(value) for value in row] for row in rows]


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


def check(go: Go, opens: Opens, *, live: bool = False) -> Outcome:
    """What a push would change, counted cell by cell. Writes nothing, claims
    nothing and leaves no trace."""
    try:
        data = go.data()
        sheet = opens(_linked(data))
        planned = plan(data, *look(sheet, _is_live(data, live)))
        blocks = [write for write in planned.writes if isinstance(write, Block)]
        tabs = list(dict.fromkeys(block.tab for block in blocks))
        there = dict(
            zip(tabs, sheet.read([_reach(tab, blocks) for tab in tabs]), strict=True),
        )
        changes = dict.fromkeys(tabs, 0)
        for block in blocks:
            rows = there[block.tab]
            last = max(len(rows) - block.row, len(block.rows))
            changes[block.tab] += sum(
                not _same(cell(block.rows, r, c), cell(rows, block.row + r, block.column + c))
                for r in range(min(last, block.height))
                for c in range(block.width)
            )
    except Exception as exc:  # noqa: BLE001 - only its code is told
        return Outcome(code=code_of(exc))
    counts = [replace(tab, cells=changes.get(tab.tab, 0)) for tab in planned.tabs]
    return Outcome(tabs=counts, missing=planned.missing)


def _reach(tab: str, blocks: list[Block]) -> str:
    """One range from A1 over every block of a tab."""
    of_tab = [block for block in blocks if block.tab == tab]
    column = max(block.column + block.width for block in of_tab) - 1
    return f"'{tab}'!A1:{column_letters(column)}{max(b.row + b.height for b in of_tab)}"
