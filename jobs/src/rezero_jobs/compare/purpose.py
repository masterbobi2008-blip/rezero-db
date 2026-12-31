"""The differences on purpose: ``on-purpose.md`` says where and why, this file when.

A rule must find a difference to be exactly the case it was written for. One that only
says "this column may differ" would hide a mistake (only ``not-moved`` is like that, and
it is about columns that gen 2 doesn't have).
"""

from __future__ import annotations

import fnmatch
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from rezero_jobs.compare.same import Case, CompareError, Value, equal, folded

FILE = Path(__file__).parent / "on-purpose.md"

FIRST_TEXT_PAGE = {2: 13, 3: 14}
"""What a new database starts with; 1 for every other volume (migration 00009)."""


@dataclass
class Facts:
    """What the rules need to know besides the two values."""

    finished: int = 0  # the last finished volume, in gen 1's own words
    begun: set[int] = field(default_factory=set)  # volumes either side has a first day of
    rated_v2: set[str] = field(default_factory=set)  # stories with a v2 rating in gen 1
    library: set[str] = field(default_factory=set)  # stories linked to the library's chapters
    mapped: set[str] = field(default_factory=set)  # stories gen 1 has a chapter map of
    loader_names: dict[tuple[str, str], int | None] = field(default_factory=dict)
    """What the reference loader added: (kind, name) → its first volume."""
    loader_aliases: set[tuple[str, str, str]] = field(default_factory=set)
    """(kind, name, alias)."""
    loader_maps: set[str] = field(default_factory=set)  # by research key
    twice_files: set[str] = field(default_factory=set)  # checksums gen 1 names more than once
    ids: dict[str, tuple[dict[Decimal, str], dict[str, Decimal]]] = field(default_factory=dict)
    """A kind of thing → gen 1's number of each gen 2 ID, and the other way round."""


_ID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
_CLOCK = re.compile(r"\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}")


def _new_id(case: Case, facts: Facts) -> bool:
    if not isinstance(case.old, Decimal) or not isinstance(case.new, str):
        return False
    if not _ID.fullmatch(case.new):
        return False
    kind = {"app_Sessions": "session"}.get(case.table, "") if case.what == "Id" else ""
    kind = kind or ("rating" if case.what == "Rating Id" else "story")
    ids, numbers = facts.ids.setdefault(kind, ({}, {}))
    return ids.setdefault(case.old, case.new) == case.new and (
        numbers.setdefault(case.new, case.old) == case.old
    )


def _story(case: Case) -> str:
    line = case.old_line or case.new_line
    return str(line.values.get("Name")) if line else ""


def _no_v2_score(case: Case, facts: Facts) -> bool:
    return case.old == Decimal(0) and case.new is None and _story(case) not in facts.rated_v2


def _shift_from_no_v2(case: Case, facts: Facts) -> bool:
    if case.old_line is None or case.new_line is None or case.new is not None:
        return False
    score = case.old_line.values["Score"]
    return (
        _story(case) not in facts.rated_v2
        and case.new_line.values["v2 Score"] is None
        and isinstance(score, Decimal)
        and equal(case.old, score.quantize(Decimal("0.01"), ROUND_HALF_UP))
    )


def _pushed_at(case: Case, _: Facts) -> bool:
    return (
        case.old_line is not None
        and case.old_line.values["Key"] == "Pushed at"
        and all(isinstance(v, str) and _CLOCK.fullmatch(v) for v in (case.old, case.new))
    )


def _volume_not_begun(case: Case, facts: Facts) -> bool:
    if case.old_line is None or case.old_line.values["Book type"] != "Volume":
        return False
    volume = case.old_line.values["Volume"]
    return isinstance(volume, Decimal) and int(volume) not in facts.begun


def _library_chapters(case: Case, facts: Facts) -> bool:
    if case.new_line is None or case.new_line.values["Book type"] != "Side story":
        return False
    book = folded(str(case.new_line.values["Book"]))
    return book in facts.library and book not in facts.mapped


def _kind(case: Case) -> tuple[str, str]:
    line = case.old_line or case.new_line
    values = line.values if line else {}
    return str(values.get("Kind", case.table)).lower(), str(values.get("Name"))


def _names(value: Value) -> list[str]:
    """app_Index has them in one text, the databases as a list."""
    if isinstance(value, tuple):
        return list(value)
    return value.split(", ") if isinstance(value, str) else []


def _loader_aliases(case: Case, facts: Facts) -> bool:
    old, new = _names(case.old), _names(case.new)
    added = [one for one in new if one not in old]
    return (
        bool(added)
        and [one for one in new if one in old] == old
        and all((*_kind(case), one) in facts.loader_aliases for one in added)
    )


def _loader_name(case: Case, facts: Facts) -> bool:
    if case.new_line is None or case.new_line.values["Story"] is not None:
        return False
    first = facts.loader_names.get(_kind(case))
    return first is not None and first <= facts.finished


def _loader_row(case: Case, facts: Facts) -> bool:
    if case.new_line is None:
        return False
    if case.table in {"ChapterMap", "ChapterEntry"}:
        return case.new_line.values["ResearchKey"] in facts.loader_maps
    return _kind(case) in facts.loader_names


def _seeds_first_page(case: Case, _: Facts) -> bool:
    if case.old is not None or case.old_line is None:
        return False
    number = case.old_line.values["Number"]
    return isinstance(number, Decimal) and case.new == FIRST_TEXT_PAGE.get(int(number), 1)


def _merged_book(case: Case, _: Facts) -> bool:
    return case.old_line is not None and case.old_line.values["Kind"] == "mainvolume"


def _one_spelling(case: Case, _: Facts) -> bool:
    return (
        case.old_line is not None
        and case.old_line.values["What"] == "other"
        and isinstance(case.old, str)
        and isinstance(case.new, str)
        and case.old.strip().lower() == case.new.lower()
    )


def _small_letters(case: Case, _: Facts) -> bool:
    return isinstance(case.old, str) and case.new == case.old.lower()


def _made_by_the_move(case: Case, _: Facts) -> bool:
    return case.old is None and case.new is not None


def _first_file_name(case: Case, facts: Facts) -> bool:
    return case.old_line is not None and case.old_line.values["File"] in facts.twice_files


def _file_without_name(case: Case, _: Facts) -> bool:
    return case.old is None and isinstance(case.new, str) and case.new.startswith("file.")


def _never_ended(case: Case, _: Facts) -> bool:
    if case.old_line is None or case.new_line is None:
        return False
    started, running = case.old_line.values["StartedAt"], case.old_line.values["Status"]
    if case.what == "Status":
        return running == "running" and case.new == "failed"
    ended = case.old_line.values["FinishedAt"]
    early = ended is None or running == "running" or str(ended) < str(started)
    return early and case.new == started


CASES: dict[str, Callable[[Case, Facts], bool]] = {
    "new-id": _new_id,
    "no-v2-score": _no_v2_score,
    "shift-from-no-v2": _shift_from_no_v2,
    "pushed-at": _pushed_at,
    "volume-not-begun": _volume_not_begun,
    "library-chapters": _library_chapters,
    "loader-aliases": _loader_aliases,
    "loader-name": _loader_name,
    "loader-row": _loader_row,
    "seeds-first-page": _seeds_first_page,
    "merged-book": _merged_book,
    "one-spelling": _one_spelling,
    "small-letters": _small_letters,
    "made-by-the-move": _made_by_the_move,
    "first-file-name": _first_file_name,
    "file-without-name": _file_without_name,
    "never-ended": _never_ended,
    "not-moved": lambda _case, _facts: False,  # asked by column, not by value
}


@dataclass
class Rule:
    where: str
    case: str
    why: str
    used: int = 0


class OnPurpose:
    """The file's lines, and how often each was needed."""

    def __init__(self, facts: Facts, text: str | None = None) -> None:
        self.facts = facts
        self.rules: list[Rule] = []
        for line in (FILE.read_text(encoding="utf-8") if text is None else text).splitlines():
            cells = [one.strip() for one in line.strip().strip("|").split(" | ")]
            if not line.startswith("| ") or cells[0] in {"Where", "---"}:
                continue
            if len(cells) != 3 or not all(cells) or cells[1] not in CASES:
                raise CompareError("compare.bad_rule", cells[0])
            self.rules.append(Rule(cells[0], cells[1], cells[2]))

    def __call__(self, case: Case) -> bool:
        for rule in self.rules:
            if rule.where == f"{case.table} · {case.what}" and CASES[rule.case](case, self.facts):
                rule.used += 1
                return True
        return False

    def not_moved(self, table: str, column: str | None = None) -> bool:
        """Whether this column, or this whole table, is named as not moved."""
        where = table if column is None else f"{table} · {column}"
        for rule in self.rules:
            if rule.case == "not-moved" and fnmatch.fnmatchcase(where, rule.where):
                rule.used += 1
                return True
        return False
