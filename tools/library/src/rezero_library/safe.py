"""The only way anything leaves this tool (phase 38.1).

The omnibus holds the whole series, and the file names inside it are titles
too. So what the tool prints is counts, piece numbers and short codes, never a
title, a file name from inside a book, a line of text or an exception's message:

* An error is a ``LibraryError``: a short code plus, at most, a contents
  entry's number and a document's number. It never wraps another error's text
  (``raise ... from None``).
* Everything is printed with ``say``, which refuses a line that holds the
  canary marker the tests plant in every title, file name and text.
* A crash prints only the stage and the error's class name.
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


class LibraryError(Exception):
    """A failure the tool understands: a code and where it happened.

    ``entry`` is the contents entry's number and ``document`` the document's
    place in reading order, both counted from 1; ``story`` and ``piece`` are the
    list's and the index's own numbers. No value goes in.
    """

    def __init__(
        self,
        code: str,
        entry: int | None = None,
        document: int | None = None,
        story: int | None = None,
        piece: int | None = None,
    ) -> None:
        super().__init__(code)
        self.code = code
        self.entry = entry
        self.document = document
        self.story = story
        self.piece = piece

    def __str__(self) -> str:
        parts = [self.code]
        if self.entry is not None:
            parts.append(f"entry={self.entry}")
        if self.document is not None:
            parts.append(f"document={self.document}")
        if self.story is not None:
            parts.append(f"story={self.story}")
        if self.piece is not None:
            parts.append(f"piece={self.piece}")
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
