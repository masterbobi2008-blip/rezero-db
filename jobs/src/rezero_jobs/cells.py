"""What a cell can hold, and a block of them (phase 69)."""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass
from decimal import Decimal

EPOCH = dt.date(1899, 12, 30)
"""Day 0 of Google's dates: a date is the number of days since."""
_MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


@dataclass(frozen=True)
class Day:
    """A date as a real date in the sheet, not a text."""

    date: dt.date

    @property
    def serial(self) -> int:
        return (self.date - EPOCH).days

    @property
    def text(self) -> str:
        """The copy in words beside it: "5 Dec 2026"."""
        return f"{self.date.day} {_MONTHS[self.date.month - 1]} {self.date.year}"


type Cell = str | int | Decimal | Day | None
"""None is an empty cell. A Decimal stays exact until it goes into the JSON."""

type Rows = list[list[Cell]]


@dataclass(frozen=True)
class Block:
    """Cells to write: a rectangle whose first cell is (row, column), both from 0.

    ``height`` and ``width`` say how far it reaches; cells the rows don't fill
    are emptied.
    """

    tab: str
    row: int
    column: int
    height: int
    width: int
    rows: Rows

    def __post_init__(self) -> None:
        fits = len(self.rows) <= self.height and all(len(r) <= self.width for r in self.rows)
        if min(self.row, self.column) < 0 or min(self.height, self.width) < 1 or not fits:
            raise ValueError("a block's cells don't fit in it")


def column_letters(index: int) -> str:
    """0 is A, 25 is Z, 26 is AA."""
    letters = ""
    index += 1
    while index:
        index, rest = divmod(index - 1, 26)
        letters = chr(65 + rest) + letters
    return letters


def day(text: str | None) -> Day | None:
    """A date as Go sends it: "2026-12-05"."""
    return None if text is None else Day(dt.date.fromisoformat(text))


def words(value: Day | None) -> str | None:
    return None if value is None else value.text


def number(text: str | None) -> Decimal | None:
    """An exact number as Go sends it: "5.075"."""
    return None if text is None else Decimal(text)
