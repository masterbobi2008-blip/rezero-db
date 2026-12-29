"""What a push asks the sheet to change, and the rule every change passes first.

The write rule (docs/spec/06-sheet-link.md): the app writes its own ``app_`` tabs and
the few cells of Bobi's tabs that 06b names. ``checked`` is the only way to the
sheet, so a mistake in a builder stops the push instead of touching a cell.
"""

from __future__ import annotations

from collections.abc import Container, Iterable
from dataclasses import dataclass
from typing import Any

from rezero_jobs.anchors import (
    LOG,
    LOG_FIRST,
    LOG_ROWS,
    OWN_TABS,
    SIDE,
    TIMELINE,
    VOLUMES,
    Anchors,
)
from rezero_jobs.cells import Block, Cell, Day
from rezero_jobs.tabs import APP_TABS, COLUMNS, ROWS


class RuleError(Exception):
    """A short code only."""


@dataclass(frozen=True)
class DateColumn:
    """The app's date format, set again on a column of one of its tabs."""

    tab: str
    column: int
    height: int


type Write = Block | DateColumn


_OWN_COLUMNS = {
    LOG: {0, 2, 3, 4, 5, 7},
    VOLUMES: {1, 6},
    TIMELINE: {1, 11},
    SIDE: {11, 14, 15, 16},
}
"""The columns of Bobi's tabs the app may write (06b)."""
_APP_ID = 23


def _app_id(write: Block, at: Anchors, taken: Container[str]) -> bool:
    """An App Id beside a row Pull took: one cell, still free, holding that story's ID."""
    alone = write.width == 1 and write.height == 1 and len(write.rows) == 1
    return alone and write.row in at.free.values() and write.rows[0][0] in taken


def _his(write: Block, at: Anchors, linking: bool, taken: Container[str]) -> bool:
    """A cell of one of his tabs: the column is named in 06b and the row was found."""
    columns = set(range(write.column, write.column + write.width))
    rows = set(range(write.row, write.row + write.height))
    if linking:  # only App Ids are written then
        named = {row for row, _ in at.names}
        return write.tab == SIDE and columns == {_APP_ID} and rows <= named
    if write.tab == SIDE and columns == {_APP_ID}:
        return _app_id(write, at, taken)
    if not columns <= _OWN_COLUMNS[write.tab]:
        return False
    match write.tab:
        case "Daily Log":
            return rows <= set(range(LOG_FIRST, LOG_FIRST + LOG_ROWS))
        case "Mainline Volumes":
            return rows <= set(at.volumes.values())
        case "Journey Timeline":
            found = at.blocks if columns == {1} else at.lengths
            return len(columns) == 1 and rows <= set(found.values())
    return rows <= set(at.ids.values())


def _allowed(write: Write, at: Anchors, linking: bool, taken: Container[str]) -> bool:
    if write.tab in OWN_TABS:
        return isinstance(write, Block) and _his(write, at, linking, taken)
    if write.tab not in APP_TABS or linking:
        return False
    if isinstance(write, DateColumn):
        return write.column < COLUMNS and write.height < ROWS
    return write.row + write.height <= ROWS and write.column + write.width <= COLUMNS


def checked(
    writes: Iterable[Write], at: Anchors, *, linking: bool = False, taken: Container[str] = ()
) -> list[Write]:
    """``taken`` are the stories whose App Id a push may write: those Pull took."""
    listed = list(writes)
    if not all(_allowed(write, at, linking, taken) for write in listed):
        raise RuleError("sheet.outside_the_rule")
    return listed


# --- As Google's requests (spreadsheets.batchUpdate) --------------------------------


def _value(cell: Cell) -> dict[str, Any]:
    match cell:
        case None:
            return {}
        case str():
            # A text stays a text: "=1+1" in a note is never a formula.
            return {"userEnteredValue": {"stringValue": cell}}
        case Day():
            return {"userEnteredValue": {"numberValue": cell.serial}}
        case int():
            return {"userEnteredValue": {"numberValue": cell}}
    return {"userEnteredValue": {"numberValue": float(cell)}}


def requests_of(writes: Iterable[Write], sheet_ids: dict[str, int]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for write in writes:
        where: dict[str, int] = {"sheetId": sheet_ids[write.tab]}
        if isinstance(write, DateColumn):
            where |= {
                "startRowIndex": 1,
                "endRowIndex": 1 + write.height,
                "startColumnIndex": write.column,
                "endColumnIndex": write.column + 1,
            }
            date = {"numberFormat": {"type": "DATE", "pattern": "d.m.yy"}}
            out.append(
                {
                    "repeatCell": {
                        "range": where,
                        "cell": {"userEnteredFormat": date},
                        "fields": "userEnteredFormat.numberFormat",
                    }
                }
            )
            continue
        where |= {
            "startRowIndex": write.row,
            "endRowIndex": write.row + write.height,
            "startColumnIndex": write.column,
            "endColumnIndex": write.column + write.width,
        }
        # Cells of the range that the rows don't name are emptied (Google's rule for
        # the fields listed). Only the value is named, so a format is never touched.
        rows = [{"values": [_value(cell) for cell in row]} for row in write.rows]
        out.append(
            {"updateCells": {"range": where, "rows": rows, "fields": "userEnteredValue"}},
        )
    return out
