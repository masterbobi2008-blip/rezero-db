"""Two lists of rows held against each other (phase 74.1).

Rows are matched by what they are, never by their place. A row on one side only is a
finding, and so is a row that stands in another place. Numbers are the same when they
differ by less than a billionth, texts when every character is.
"""

from __future__ import annotations

import bisect
import datetime as dt
import re
from collections import defaultdict
from collections.abc import Callable, Iterable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any

from rezero_jobs.cells import EPOCH, Day

type Value = str | bool | Decimal | dt.date | dt.datetime | tuple[str, ...] | None
type Key = tuple[Any, ...] | None

NEAR = Decimal("0.000000001")
"""The sheet keeps its numbers as floats."""

ONLY_OLD, ONLY_NEW, MOVED = "only in gen 1", "only in gen 2", "in another place"


class CompareError(Exception):
    """The comparison can't be made: a short code, and where. Never a value."""

    def __init__(self, code: str, where: str = "") -> None:
        super().__init__(f"{code} ({where})" if where else code)
        self.code = code


_ESCAPED = re.compile("_x([0-9A-Fa-f]{4})_")


def value_of(raw: object) -> Value:
    """One cell or field, the same whichever side it comes from. A day is a date without
    a time; line ends are one character, as Excel files and Google make them."""
    if raw is None or isinstance(raw, bool):
        return raw
    if isinstance(raw, int):
        return Decimal(raw)
    if isinstance(raw, float):
        return Decimal(repr(raw))
    if isinstance(raw, Decimal):
        return raw
    if isinstance(raw, Day):
        return raw.date
    if isinstance(raw, dt.datetime):
        if raw.tzinfo is not None:
            raw = raw.astimezone(dt.UTC).replace(tzinfo=None)
        return raw.date() if raw.time() == dt.time() else raw
    if isinstance(raw, dt.date):
        return raw
    if isinstance(raw, list | tuple):
        return tuple(str(one) for one in raw)
    return str(raw).replace("\r\n", "\n") or None


def cell_of(raw: object) -> Value:
    """A cell of an Excel file, where a character that XML can't hold stands as _x000D_."""
    if isinstance(raw, str):
        raw = _ESCAPED.sub(lambda m: chr(int(m[1], 16)), raw)
    return value_of(raw)


def equal(old: Value, new: Value) -> bool:
    if isinstance(old, Decimal) and type(new) is dt.date:
        new = Decimal((new - EPOCH).days)  # a date whose cell shows it as a number
    if isinstance(old, Decimal) and isinstance(new, Decimal):
        return abs(old - new) < NEAR
    return type(old) is type(new) and old == new


def folded(text: str) -> str:
    return " ".join(text.split()).casefold()


@dataclass(frozen=True)
class Line:
    """One row: its number as a person sees it (none in a database), what it says, and
    the keys it is known by, the surest first."""

    number: int | None
    values: Mapping[str, Value]
    keys: tuple[Key, ...]

    @property
    def name(self) -> str:
        """The key in words, for the file only Bobi opens."""
        return ", ".join(str(part) for part in self.keys[0] or ())


@dataclass(frozen=True)
class Table:
    name: str
    columns: tuple[str, ...]
    old: Sequence[Line]
    new: Sequence[Line]
    ordered: bool = False


@dataclass(frozen=True)
class Case:
    """One difference, for the rules: a cell, or a row only one side has."""

    table: str
    what: str  # a column, or ONLY_OLD or ONLY_NEW
    old: Value
    new: Value
    old_line: Line | None
    new_line: Line | None


@dataclass(frozen=True)
class Item:
    row: int | None
    name: str
    old: Value = None
    new: Value = None


@dataclass
class Finding:
    """One kind of difference: where, and every place it was found."""

    table: str
    what: str
    items: list[Item] = field(default_factory=list)

    @property
    def rows(self) -> list[int]:
        return sorted(one.row for one in self.items if one.row is not None)


@dataclass
class Count:
    """How a table came out. A row on one side only counts with its filled cells."""

    table: str
    rows: int = 0
    same: int = 0
    purpose: int = 0
    wrong: int = 0

    @property
    def cells(self) -> int:
        return self.same + self.purpose + self.wrong


def match(
    old: Sequence[Line], new: Sequence[Line]
) -> tuple[list[tuple[Line, Line]], list[Line], list[Line]]:
    """The pairs, and what is left on each side. The first key decides, rows with the same
    one in their order. A weaker key pairs only what is left, and only one with one."""
    pairs: list[tuple[int, Line, Line]] = []
    left, right = list(enumerate(old)), list(new)
    for level in range(max((len(line.keys) for line in (*old, *new)), default=0)):

        def key(line: Line, level: int = level) -> Key:
            return line.keys[level] if level < len(line.keys) else None

        there: dict[Key, list[Line]] = defaultdict(list)
        here: dict[Key, int] = defaultdict(int)
        for line in right:
            there[key(line)].append(line)
        for _, line in left:
            here[key(line)] += 1
        rest = []
        for at, line in left:
            own = key(line)
            found = there[own] if own is not None else []
            if found and (level == 0 or (len(found) == 1 and here[own] == 1)):
                pairs.append((at, line, found.pop(0)))
            else:
                rest.append((at, line))
        taken = {id(one) for _, _, one in pairs}
        left, right = rest, [line for line in right if id(line) not in taken]
    pairs.sort(key=lambda pair: pair[0])
    return [(a, b) for _, a, b in pairs], [line for _, line in left], right


def out_of_place(places: Sequence[int]) -> set[int]:
    """Which of them must move so that the rest stands in order (as few as can be)."""
    ends: list[int] = []
    at: list[int] = []
    before: list[int | None] = []
    for i, place in enumerate(places):
        length = bisect.bisect_left(ends, place)
        before.append(at[length - 1] if length else None)
        if length == len(ends):
            ends.append(place)
            at.append(i)
        else:
            ends[length], at[length] = place, i
    stay: set[int] = set()
    here = at[-1] if at else None
    while here is not None:
        stay.add(here)
        here = before[here]
    return set(range(len(places))) - stay


def sides(what: str, row: Value) -> tuple[Value, Value]:
    """A row that one side has, on its side."""
    return (row, None) if what is ONLY_OLD else (None, row)


type Judge = Callable[[Case], bool]
"""Whether a difference is one of those on purpose."""


def compare(table: Table, on_purpose: Judge) -> tuple[Count, list[Finding]]:
    count = Count(table.name)
    found: dict[str, Finding] = {}

    def add(what: str, item: Item) -> None:
        found.setdefault(what, Finding(table.name, what)).items.append(item)

    pairs, only_old, only_new = match(table.old, table.new)
    count.rows = len(pairs) + len(only_old) + len(only_new)
    for a, b in pairs:
        for column in table.columns:
            if column not in a.values or column not in b.values:
                continue  # gen 2 doesn't write this cell
            old, new = a.values[column], b.values[column]
            if equal(old, new):
                count.same += 1
            elif on_purpose(Case(table.name, column, old, new, a, b)):
                count.purpose += 1
            else:
                count.wrong += 1
                add(column, Item(a.number, a.name, old, new))
    for what, lines in ((ONLY_OLD, only_old), (ONLY_NEW, only_new)):
        for line in lines:
            filled = max(1, sum(v is not None for v in line.values.values()))
            ours, theirs = (line, None) if what is ONLY_OLD else (None, line)
            if on_purpose(Case(table.name, what, None, None, ours, theirs)):
                count.purpose += filled
            else:
                count.wrong += filled
                whole = tuple(str(v) for v in line.values.values() if v is not None)
                add(what, Item(line.number, line.name, *sides(what, whole)))
    if table.ordered:
        place = {id(line): i for i, line in enumerate(table.new)}
        for i in sorted(out_of_place([place[id(b)] for _, b in pairs])):
            add(MOVED, Item(pairs[i][0].number, pairs[i][0].name))
    return count, list(found.values())


def texts(values: Iterable[Value]) -> Iterator[str]:
    """Every text among them, the ones in a list too."""
    for one in values:
        if isinstance(one, str):
            yield one
        elif isinstance(one, tuple):
            yield from one
