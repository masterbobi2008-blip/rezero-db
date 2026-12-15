"""Reading one cell into a typed value (phase 21).

Every parser takes what openpyxl found in the cell and either returns a value
or raises a ``MoveError`` with the table, row and column. A parser never lets
Python's own error through: ``int('...')`` and ``Decimal('...')`` quote the
cell in their messages.
"""

from __future__ import annotations

import re
from datetime import UTC, date, datetime
from decimal import Decimal, InvalidOperation

from rezero_move.safe import MoveError

Raw = object
"""What openpyxl gives for a cell: str, int, float, bool, datetime, date or None."""

_INT_TEXT = re.compile(r"^[+-]?\d{1,18}$")
_TRUE = {"true", "yes", "1"}
_FALSE = {"false", "no", "0"}


class Where:
    """Where a cell is, for an error."""

    def __init__(self, table: str, row: int, column: str) -> None:
        self.table = table
        self.row = row
        self.column = column

    def error(self, code: str) -> MoveError:
        return MoveError(code, self.table, self.row, self.column)


def is_blank(raw: Raw) -> bool:
    """An empty cell, or one holding only spaces."""
    return raw is None or (isinstance(raw, str) and raw.strip() == "")


def text(raw: Raw, at: Where) -> str | None:
    """Text, copied as it is (never trimmed inside); a blank cell is None."""
    if is_blank(raw):
        return None
    if isinstance(raw, str):
        return raw
    raise at.error("value.not_text")


def integer(raw: Raw, at: Where) -> int | None:
    """A whole number from a number cell or from text."""
    if is_blank(raw):
        return None
    if isinstance(raw, bool):
        raise at.error("value.not_int")
    if isinstance(raw, int):
        return raw
    if isinstance(raw, float):
        if raw.is_integer():
            return int(raw)
        raise at.error("value.not_int")
    if isinstance(raw, str) and _INT_TEXT.match(raw.strip()):
        return int(raw.strip())
    raise at.error("value.not_int")


def decimal(raw: Raw, at: Where) -> Decimal | None:
    """An exact decimal. A number cell goes through its shortest text (2.6 stays
    2.6, never 2.600000000000000088…); a float is never used in arithmetic."""
    if is_blank(raw):
        return None
    if isinstance(raw, bool):
        raise at.error("value.not_decimal")
    try:
        if isinstance(raw, int):
            value = Decimal(raw)
        elif isinstance(raw, float):
            value = Decimal(repr(raw))
        elif isinstance(raw, str):
            value = Decimal(raw.strip().replace(",", "."))
        else:
            raise at.error("value.not_decimal")
    except InvalidOperation:
        raise at.error("value.not_decimal") from None
    # A finite value with an absurd exponent (1e999999999) can't be a score or a pace.
    if not value.is_finite() or abs(value.adjusted()) > 30:
        raise at.error("value.not_decimal")
    return value


def boolean(raw: Raw, at: Where) -> bool | None:
    """A yes/no from a boolean cell, 0 or 1, or the words true/false/yes/no."""
    if is_blank(raw):
        return None
    if isinstance(raw, bool):
        return raw
    if isinstance(raw, int) and raw in (0, 1):
        return bool(raw)
    if isinstance(raw, float) and raw in (0.0, 1.0):
        return bool(raw)
    if isinstance(raw, str):
        word = raw.strip().lower()
        if word in _TRUE:
            return True
        if word in _FALSE:
            return False
    raise at.error("value.not_bool")


def day(raw: Raw, at: Where) -> date | None:
    """A date with no time. A date cell must hold midnight."""
    if is_blank(raw):
        return None
    if isinstance(raw, datetime):
        if raw.hour or raw.minute or raw.second or raw.microsecond:
            raise at.error("value.not_date")
        return raw.date()
    if isinstance(raw, date):
        return raw
    if isinstance(raw, str):
        try:
            return date.fromisoformat(raw.strip()[:10])
        except ValueError:
            raise at.error("value.not_date") from None
    raise at.error("value.not_date")


def moment(raw: Raw, at: Where) -> datetime | None:
    """A timestamp in UTC (gen 1 stored UTC; an Excel cell has no zone)."""
    if is_blank(raw):
        return None
    if isinstance(raw, datetime):
        return raw.replace(tzinfo=UTC) if raw.tzinfo is None else raw.astimezone(UTC)
    if isinstance(raw, date):
        return datetime(raw.year, raw.month, raw.day, tzinfo=UTC)
    if isinstance(raw, str):
        try:
            parsed = datetime.fromisoformat(raw.strip())
        except ValueError:
            raise at.error("value.not_timestamp") from None
        return parsed.replace(tzinfo=UTC) if parsed.tzinfo is None else parsed.astimezone(UTC)
    raise at.error("value.not_timestamp")


def identifier(raw: Raw, at: Where) -> str | None:
    """A gen-1 row ID or a reference to one, as text: 12, 12.0 and "12" are one."""
    if is_blank(raw):
        return None
    if isinstance(raw, bool):
        raise at.error("value.not_id")
    if isinstance(raw, int):
        return str(raw)
    if isinstance(raw, float):
        if raw.is_integer():
            return str(int(raw))
        raise at.error("value.not_id")
    if isinstance(raw, str):
        word = raw.strip()
        return str(int(word)) if _INT_TEXT.match(word) else word
    raise at.error("value.not_id")


def normal(word: str) -> str:
    """An enum word with its case, spaces, hyphens and underscores removed, so
    "IF route", "IfRoute" and "if_route" are one."""
    return re.sub(r"[\s_\-]+", "", word).lower()
