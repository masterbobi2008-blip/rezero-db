"""The only way anything leaves this tool (phase 21).

The move reads the whole of gen 1's data, later volumes included, so what it
prints must never carry a cell's value. Three rules keep that true:

* An error is a ``MoveError``: a short code plus the table, the row and the
  column it happened at. It never wraps another error's text (``raise ... from
  None``), because ``invalid literal for int() with base 10: '...'`` quotes
  the cell.
* Everything is printed with ``say``, which refuses a line that holds the
  canary marker the tests plant in hidden values.
* A crash prints only the stage and the error's class name, never a message
  or a traceback (``install_excepthook``).
"""

from __future__ import annotations

import sys
from types import TracebackType

CANARY = "CANARY#"
"""The marker the tests put in every value that must stay hidden."""

# The stage the tool is in, for the line a crash prints.
_stage = "start"


def stage(name: str) -> None:
    """Remembers what the tool is doing now, for a crash line."""
    global _stage
    _stage = name


class MoveError(Exception):
    """A failure the tool understands: a code and where it happened.

    The text is only ever the code, the table, the row (the sheet's own row
    number), the column and, for the database, the constraint's name. No value
    goes in.
    """

    def __init__(
        self,
        code: str,
        table: str | None = None,
        row: int | None = None,
        column: str | None = None,
        constraint: str | None = None,
    ) -> None:
        super().__init__(code)
        self.code = code
        self.table = table
        self.row = row
        self.column = column
        self.constraint = constraint

    def __str__(self) -> str:
        parts = [self.code]
        if self.table is not None:
            parts.append(f"table={self.table}")
        if self.row is not None:
            parts.append(f"row={self.row}")
        if self.column is not None:
            parts.append(f"column={self.column}")
        if self.constraint is not None:
            parts.append(f"constraint={self.constraint}")
        return " ".join(parts)


def say(line: str = "") -> None:
    """Prints one line, unless it holds the canary marker."""
    if CANARY in line:
        print("output.blocked: a hidden value reached the printer", file=sys.stderr)  # noqa: T201
        return
    print(line)  # noqa: T201


def say_error(line: str) -> None:
    """Prints one line to standard error, unless it holds the canary marker."""
    if CANARY in line:
        line = "output.blocked: a hidden value reached the printer"
    print(line, file=sys.stderr)  # noqa: T201


def crash_line(exc_type: type[BaseException]) -> str:
    """What a crash prints: the stage and the error's class name, nothing else."""
    return f"error.unexpected stage={_stage} type={exc_type.__name__}"


def install_excepthook() -> None:
    """Makes an uncaught error print `crash_line` instead of a traceback."""

    def hook(
        exc_type: type[BaseException],
        _value: BaseException,
        _tb: TracebackType | None,
    ) -> None:
        say_error(crash_line(exc_type))

    sys.excepthook = hook
