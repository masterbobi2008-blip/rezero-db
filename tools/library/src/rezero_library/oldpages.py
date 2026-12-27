"""`library pages`: the page counts gen 1 has beside the counted ones (38.3).

It prepares phase 78.1 and changes nothing: for each story already in the app
it writes the old count, the new one and the difference to a file next to the
pieces. From gen 1's backup it takes two columns of one table, the side stories'
names and page counts; every other value is skipped unread.
"""

from __future__ import annotations

import csv
import io
import re
import zipfile
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from rezero_library.listing import Listing
from rezero_library.report import number
from rezero_library.safe import LibraryError

BACKUPS = "data/sealed/gen1"
OUT = "page-counts.csv"
_DUMP = "database.sql"
_TABLE = r"`?SideStory`?"
_CREATE = re.compile(rf"CREATE TABLE (?:IF NOT EXISTS )?{_TABLE}\s*\(", re.IGNORECASE)
_INSERT = re.compile(
    rf"INSERT (?:IGNORE )?INTO {_TABLE}\s*(?:\(([^)]*)\)\s*)?VALUES\s*", re.IGNORECASE
)
_COLUMN = re.compile(r"^\s*`(\w+)`", re.MULTILINE)
_ESCAPED = {"n": "\n", "t": "\t", "r": "\r", "0": "\0", "b": "\b", "Z": "\x1a"}


def newest_backup(folder: Path) -> Path:
    """The backup zips are named by date, so the last name is the newest."""
    try:
        found = sorted(folder.glob("*.zip"), key=lambda p: p.name)
    except OSError:
        found = []
    if not found:
        raise LibraryError("backup.missing")
    return found[-1]


def _dump(path: Path) -> str:
    try:
        with zipfile.ZipFile(path) as archive:
            names = [n for n in archive.namelist() if n.rsplit("/", 1)[-1].lower() == _DUMP]
            if len(names) != 1:
                raise LibraryError("backup.no_database")
            return archive.read(names[0]).decode("utf-8-sig")
    except OSError, ValueError, zipfile.BadZipFile, RuntimeError:
        raise LibraryError("backup.unreadable") from None


def _rows(sql: str, at: int, wanted: set[int]) -> Iterator[dict[int, str | None]]:
    """The rows of one INSERT from `at` on, only the wanted columns' values."""
    row: dict[int, str | None] = {}
    column = 0
    depth = 0
    value: list[str] = []
    quoted = False
    while at < len(sql):
        sign = sql[at]
        if sign == "'":
            quoted = True
            value.clear()  # an introducer like _utf8mb4 comes before the quote
            at += 1
            while at < len(sql):
                if sql[at] == "\\":
                    value.append(_ESCAPED.get(sql[at + 1], sql[at + 1]))
                    at += 2
                elif sql.startswith("''", at):
                    value.append("'")
                    at += 2
                elif sql[at] == "'":
                    break
                else:
                    value.append(sql[at])
                    at += 1
        elif sign == "(":
            depth += 1
        elif sign in ",)" and depth == 1:
            if column in wanted:
                text = "".join(value)
                row[column] = None if not quoted and text.strip().upper() == "NULL" else text
            value.clear()
            quoted = False
            column += 1
            if sign == ")":
                depth = 0
                yield row
                row, column = {}, 0
        elif sign == ")":
            depth -= 1
        elif sign == ";" and depth == 0:
            return
        elif depth and not quoted:
            value.append(sign)
        at += 1
    raise LibraryError("backup.not_as_expected")


def old_counts(path: Path) -> dict[str, int | None]:
    """Each side story's name (case ignored) and its page count in gen 1."""
    sql = _dump(path)
    created = _CREATE.search(sql)
    order = []
    if created:
        end = sql.find("\n)", created.end())
        order = _COLUMN.findall(sql[created.end() : end])
    out: dict[str, int | None] = {}
    seen = False
    for insert in _INSERT.finditer(sql):
        seen = True
        columns = [c.strip(" `\n") for c in insert.group(1).split(",")] if insert[1] else order
        lower = [c.lower() for c in columns]
        if "name" not in lower or "pages" not in lower:
            raise LibraryError("backup.not_as_expected")
        name, pages = lower.index("name"), lower.index("pages")
        for row in _rows(sql, insert.end(), {name, pages}):
            text, count = row.get(name), row.get(pages)
            if text is None or (count is not None and not count.strip().isdigit()):
                raise LibraryError("backup.not_as_expected")
            key = text.strip().casefold()
            if key in out:
                raise LibraryError("backup.name_twice")
            out[key] = None if count is None else int(count)
    if not seen:
        raise LibraryError("backup.not_as_expected")
    return out


@dataclass
class Counts:
    """How the two counts compare."""

    linked: int = 0
    not_found: int = 0
    no_old: int = 0
    estimates: int = 0
    equal: int = 0
    one_less: int = 0
    one_more: int = 0
    more_apart: int = 0
    far: list[tuple[int, int]] = field(default_factory=list)
    """Of those, the ones more than ten pages apart."""
    apart: Counter[tuple[int, int]] = field(default_factory=Counter)
    """(pages of difference, full-page pictures in the story) of those."""

    def render(self) -> str:
        out = ["Page counts of the stories already in the app"]
        out.append(number("stories linked to the app", self.linked, 99))
        out.append(number("not found in gen 1", self.not_found, 0))
        for label, count in (
            ("no page count in gen 1", self.no_old),
            ("the new count is an estimate", self.estimates),
            ("equal", self.equal),
            ("one page less now", self.one_less),
            ("one page more now", self.one_more),
            ("differ by two or more", self.more_apart),
            ("  of them by more than ten", len(self.far)),
        ):
            out.append(number(label, count))
        if self.far:
            out.append("    " + ", ".join(f"story={n} ({d:+})" for n, d in self.far))
        if self.apart:
            out.append("  those by (difference, the story's pictures): how many")
            out.append(
                "    " + ", ".join(f"({d:+},{p}): {n}" for (d, p), n in sorted(self.apart.items()))
            )
        return "\n".join(out) + "\n"


def compare(
    wanted: Listing, records: dict[int, dict[str, Any]], old: dict[str, int | None]
) -> tuple[Counts, str]:
    """The counts to print and the file to write."""
    counts = Counts()
    text = io.StringIO()
    table = csv.writer(text, lineterminator="\n")
    table.writerow(["story", "app_title", "old_pages", "new_pages", "difference", "reason"])
    for story in wanted.stories:
        if story.app_title is None:
            continue
        counts.linked += 1
        record = records.get(story.number)
        if record is None:
            raise LibraryError("pages.no_pdf_yet", story=story.number)
        new, before = int(record["pages"]), None
        key = story.app_title.strip().casefold()
        if key not in old:
            counts.not_found += 1
            reason = "not found in gen 1"
        elif (before := old[key]) is None:
            counts.no_old += 1
            reason = "no old count"
        elif record["estimate"]:
            counts.estimates += 1
            reason = "the new count is an estimate"
        elif new == before:
            counts.equal += 1
            reason = "equal"
        elif new == before - 1:
            counts.one_less += 1
            reason = "one page less"
        elif new == before + 1:
            counts.one_more += 1
            reason = "one page more"
        else:
            counts.more_apart += 1
            if abs(new - before) > 10:
                counts.far.append((story.number, new - before))
            counts.apart[new - before, int(record.get("pictures", 0))] += 1
            reason = "differs by two or more"
        gap = "" if before is None else new - before
        table.writerow(
            [story.number, story.app_title, "" if before is None else before, new, gap, reason]
        )
    return counts, text.getvalue()
