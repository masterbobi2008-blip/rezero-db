"""What a push asks the sheet to change, and the rule every change passes first.

The write rule (docs/spec/06-sheet-link.md): the app writes its own ``app_`` tabs and
the few cells of Bobi's tabs that 06b names. ``checked`` is the only way to the
sheet, so a mistake in a builder stops the push instead of touching a cell.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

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


def _allowed(write: Write) -> bool:
    if write.tab not in APP_TABS:
        return False
    if isinstance(write, DateColumn):
        return write.column < COLUMNS and write.height < ROWS
    return write.row + write.height <= ROWS and write.column + write.width <= COLUMNS


def checked(writes: Iterable[Write]) -> list[Write]:
    listed = list(writes)
    if not all(_allowed(write) for write in listed):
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
