"""The comparison, start to finish (phase 74.1): read, check that the files belong
together, compare, tell.

What it prints is counts, columns, row numbers and codes, never a name. The two values
side by side go into a file that only Bobi opens; there a name that gen 1's sheet doesn't
show is covered, on whichever side it stands.
"""

from __future__ import annotations

import datetime as dt
import re
import sys
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from openpyxl import Workbook

from rezero_jobs.api import ApiError
from rezero_jobs.compare.new import Gen2, read_gen2
from rezero_jobs.compare.old import Gen1, old_rows, read_gen1
from rezero_jobs.compare.purpose import Facts, OnPurpose, Rule
from rezero_jobs.compare.same import (
    MOVED,
    ONLY_NEW,
    ONLY_OLD,
    CompareError,
    Count,
    Finding,
    Item,
    Line,
    Table,
    Value,
    compare,
    folded,
    texts,
)
from rezero_jobs.compare.sheet import Sheet, day_of, meta, read_sheet, sheet_tables, whole
from rezero_jobs.compare.tables import SHAPES, data_tables
from rezero_jobs.live import LiveError

COVERED = "(a name gen 1's sheet doesn't show)"
HIDDEN = "a name gen 1's sheet doesn't show"
_ROWS_TOLD = 30
_BAD = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]")


class Veil:
    """The names and titles either app holds that gen 1's sheet doesn't show him."""

    def __init__(self, names: Iterable[str], shown: str) -> None:
        self._shown = "\n".join(folded(line) for line in shown.splitlines())
        self._hidden = [
            name
            for name in {folded(one) for one in names}
            if name and not self._in(self._shown)(name)
        ]

    @staticmethod
    def _in(text: str) -> Callable[[str], bool]:
        def there(name: str) -> bool:
            return name in text and (
                re.search(rf"(?<!\w){re.escape(name)}(?!\w)", text) is not None
            )

        return there

    def covers(self, value: Value) -> bool:
        there = [self._in(folded(text)) for text in texts([value])]
        return any(one(name) for one in there for name in self._hidden)

    def told(self, value: Value) -> str:
        """A value for the file."""
        if value is None:
            return ""
        if self.covers(value):
            return COVERED
        if isinstance(value, tuple):
            return " | ".join(value)
        return str(value)


@dataclass(frozen=True)
class Report:
    apart: list[str]
    """Why the files don't belong together."""
    sheet: list[Count]
    data: list[Count]
    findings: list[Finding]
    on_purpose: OnPurpose
    side_by_side: list[tuple[str, ...]]
    counted_only: int
    """Findings about things that may be hidden: they are in no file."""

    @property
    def kinds(self) -> int:
        return len(self.apart) + len(self.findings)


# --- Do the files belong together? --------------------------------------------------------


def _rows(table: Table) -> list[Line]:
    """Gen 1's rows without the banners."""
    return [line for line in table.old if line.values.get("Id") is not None]


def _apart(
    gen1: Gen1,
    gen2: Gen2,
    data: Mapping[str, Any],
    sheet: Mapping[str, Table],
    old: Mapping[str, Any],
) -> list[str]:
    out = []

    def hold(words: str, one: object, other: object) -> None:
        if one != other:
            out.append(f"{words}: {one} and {other}")

    if not gen1.backup_counts:
        out.append("The backup's backup.json says no counts")
    for name, count in sorted(gen1.backup_counts.items()):
        if name in gen1.counts:
            hold(f"Rows of {name} in the backup and in the Excel file", count, gen1.counts[name])
    there = meta(sheet["app_Meta"])
    stories, sessions = _rows(sheet["app_Stories"]), _rows(sheet["app_Sessions"])
    hold("Stories in the sheet and in the Excel file", len(stories), len(old["SideStory"]))
    hold("Sessions in the sheet and in the Excel file", len(sessions), len(old["ReadingSession"]))

    def last(days: Iterable[Value]) -> str:
        return max((str(day) for day in days), default="none")

    in_excel = last(values["Date"] for _, values in old["ReadingSession"])
    in_sheet = last(line.values["Date"] for line in sessions)
    hold("The last session in the sheet and in the Excel file", in_sheet, in_excel)
    hold(
        "Journey day today in the sheet and in gen 2 (let gen 1 push today, then download)",
        whole(there.get("Journey day today")),
        data["meta"]["today"],
    )
    pushed = day_of(there.get("Pushed at"))
    if gen1.made and pushed:
        # Sofia's day, summer or winter.
        days = {(gen1.made.astimezone(dt.UTC) + dt.timedelta(hours=h)).date() for h in (2, 3)}
        if pushed not in days:
            out.append(f"The sheet is from {pushed}, the backup from {max(days)}")
    # The app and the database it is read back from must be the same one.
    for words, name, table in (
        ("stories", "stories", "SideStory"),
        ("sessions", "sessions", "ReadingSession"),
    ):
        hold(f"The app's {words} and the database's", len(data[name]), len(gen2.rows[table]))
    return out


# --- Comparing --------------------------------------------------------------------------


def _facts(
    gen2: Gen2, sheet: Mapping[str, Table], old: Mapping[str, Any], twice: set[str]
) -> Facts:
    return Facts(
        finished=whole(meta(sheet["app_Meta"]).get("Last finished volume")),
        begun={
            whole(line.values["Volume"])
            for line in (*sheet["app_Volumes"].old, *sheet["app_Volumes"].new)
            if line.values["Started (day)"] is not None
        },
        rated_v2={
            str(line.values["Story"])
            for line in sheet["app_Ratings"].old
            if str(line.values["Version"]).lower() == "v2"
        },
        library=gen2.library,
        mapped={folded(str(values["Of"])) for _, values in old["ChapterMap"]},
        loader_names=gen2.loader_names,
        loader_aliases=gen2.loader_aliases,
        loader_maps=gen2.loader_maps,
        twice_files=twice,
    )


def compare_all(sheet: Sheet, data: Mapping[str, Any], gen1: Gen1, gen2: Gen2) -> Report:
    old, twice = old_rows(gen1)
    tables, findings = sheet_tables(sheet, data)
    by_name = {table.name: table for table in tables}
    on_purpose = OnPurpose(_facts(gen2, by_name, old, twice))
    held = [
        name
        for rows in gen1.tables.values()
        for row in rows
        for column in ("Name", "Title", "ResearchName", "OtherTitle", "CustomTitle")
        if isinstance(name := row.cells.get(column), str)
    ]
    aliases = [
        one
        for kind in ("Character", "Location")
        for _, v in old[kind]
        for one in texts([v["Aliases"]])
    ]
    veil = Veil([*gen2.names, *held, *aliases], sheet.words())

    lines: list[tuple[str, ...]] = []
    counts = []
    for table in tables:
        count, found = compare(table, on_purpose)
        counts.append(count)
        findings += found
    unseen: list[Finding] = []
    for one in findings:
        covered = [item for item in one.items if veil.covers(item.new)]
        if covered:
            unseen.append(Finding(one.table, f"{one.what}, {HIDDEN}", covered))
        lines += _side_by_side("sheet", one, veil)
    findings = [*unseen, *findings]

    counted_only = 0
    data_counts = []
    for table in data_tables(old, gen2.rows):
        count, found = compare(table, on_purpose)
        data_counts.append(count)
        findings += found
        for one in found:
            open_ones = [
                item
                for item in one.items
                if SHAPES[table.name].shown and not veil.covers(item.name)
            ]
            counted_only += len(one.items) - len(open_ones)
            lines += _side_by_side("data", Finding(one.table, one.what, open_ones), veil)
    for name, column, filled in gen1.unknown:
        if not on_purpose.not_moved(name, column) and filled:
            what = (
                "a table nobody has named"
                if column is None
                else f"{column}, a column nobody has named"
            )
            findings.append(Finding(name, what, [Item(None, "") for _ in range(filled)]))
    return Report(
        _apart(gen1, gen2, data, by_name, old),
        counts,
        data_counts,
        findings,
        on_purpose,
        lines,
        counted_only,
    )


def _side_by_side(part: str, finding: Finding, veil: Veil) -> list[tuple[str, ...]]:
    return [
        (
            part,
            finding.table,
            finding.what,
            "" if item.row is None else str(item.row),
            COVERED if veil.covers(item.name) else item.name,
            veil.told(item.old),
            veil.told(item.new),
        )
        for item in finding.items
    ]


# --- Telling ----------------------------------------------------------------------------


def _where(finding: Finding) -> str:
    rows = finding.rows
    if not rows:
        return ""
    more = f" and {len(rows) - _ROWS_TOLD} more" if len(rows) > _ROWS_TOLD else ""
    word = "row" if len(rows) == 1 else "rows"
    return f", {word} {', '.join(map(str, rows[:_ROWS_TOLD]))}{more}"


def _told(finding: Finding) -> str:
    many = len(finding.items)
    thing = "row" if finding.what in {ONLY_OLD, ONLY_NEW, MOVED} else "place"
    thing += "" if many == 1 else "s"
    return f"{finding.table} · {finding.what}: {many} {thing}{_where(finding)}"


def lines_of(report: Report) -> list[str]:
    """What the command says: no name and no value."""
    out = []
    if report.apart:
        out += ["The files don't belong together:", *(f"  {one}" for one in report.apart), ""]
    for title, first, counts in (
        ("What the apps work out: gen 1's sheet and what gen 2 would write", "Tab", report.sheet),
        ("What the apps hold: gen 1's data and gen 2's database", "Table", report.data),
    ):
        out.append(title)
        out.append(f"  {first:<20}{'rows':>7}{'cells':>9}{'same':>9}{'on purpose':>12}{'wrong':>7}")
        out += [
            f"  {c.table:<20}{c.rows:>7,}{c.cells:>9,}{c.same:>9,}{c.purpose:>12,}{c.wrong:>7,}"
            for c in counts
        ]
        out.append("")
    out.append("Different on purpose (jobs/src/rezero_jobs/compare/on-purpose.md):")
    by_case: dict[str, list[Rule]] = {}
    for rule in report.on_purpose.rules:
        by_case.setdefault(rule.case, []).append(rule)
    not_moved = by_case.pop("not-moved", [])
    for rules in by_case.values():
        if used := [f"{rule.where} ({rule.used:,})" for rule in rules if rule.used]:
            out += [f"  {'; '.join(used)}", f"    {rules[0].why}"]
    out.append("Gen 1's, and not moved:")
    out += [f"  {rule.where}: {rule.why}" for rule in not_moved if rule.used]
    if idle := [rule.where for rule in report.on_purpose.rules if not rule.used]:
        out.append(f"Named in that file, but not found this time: {'; '.join(idle)}")
    out.append("")
    if report.findings:
        out += ["To look at:", *(f"  {_told(one)}" for one in report.findings), ""]
    if report.counted_only:
        out.append(
            f"{report.counted_only} of them may be hidden from you, so they are only counted."
        )
    kinds = report.kinds
    if not kinds:
        out.append("Everything matches")
    else:
        out.append(f"{kinds} {'kind' if kinds == 1 else 'kinds'} of differences to look at")
    return out


def write_side_by_side(folder: Path, rows: list[tuple[str, ...]], now: dt.datetime) -> Path:
    """An Excel file with both values. Every cell is a text, so none can be a formula."""
    book = Workbook()
    page = book.worksheets[0]
    page.title = "Differences"
    heads = ("Part", "Tab or table", "Column", "Row", "Which", "Gen 1", "Gen 2")
    for r, row in enumerate([heads, *rows], 1):
        for c, text in enumerate(row, 1):
            cell = page.cell(r, c)
            cell.value = _BAD.sub("", text)[:32767]
            cell.data_type = "s"
    for letter, width in zip("ABCDEFG", (8, 20, 24, 8, 34, 50, 50), strict=True):
        page.column_dimensions[letter].width = width
    page.freeze_panes = "A2"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"differences-{now:%Y%m%d-%H%M%S}.xlsx"
    book.save(path)
    return path


# --- The command ------------------------------------------------------------------------


@dataclass(frozen=True)
class Asked:
    sheet: Path
    gen1: Path
    out: Path
    zip_name: str = ""
    xlsx_name: str = ""


def _one(folder: Path, kind: str, name: str = "") -> Path:
    """The one file of a kind in a folder, or the one asked for."""
    found = [folder / name] if name else [p for p in folder.glob(f"*{kind}") if p.name[:2] != "~$"]
    if len(found) != 1 or not found[0].is_file():
        many = len(found) if not name else 0
        raise CompareError("compare.not_one_file", f"{folder.as_posix()}, {kind}: {many}")
    return found[0]


def run(
    asked: Asked,
    ask_go: Callable[[], Mapping[str, Any]],
    database: str,
    say: Callable[[str], None],
    now: dt.datetime | None = None,
) -> int:
    """0 when everything matches, else 1. An error says its code and the step it was in,
    never what it met there."""
    step = "the files"
    try:
        sheet_file = _one(asked.sheet, ".xlsx")
        xlsx = _one(asked.gen1, ".xlsx", asked.xlsx_name)
        archive = _one(asked.gen1, ".zip", asked.zip_name)
        step = "gen 1's sheet"
        say(f"Reading {step}")
        sheet = read_sheet(sheet_file)
        step = "gen 1's Excel download and backup"
        say(f"Reading {step}")
        gen1 = read_gen1(xlsx, archive)
        step = "gen 2's app"
        say(f"Asking {step}")
        data = ask_go()
        step = "gen 2's database"
        say(f"Reading {step}")
        gen2 = read_gen2(database)
        step = "the comparison"
        report = compare_all(sheet, data, gen1, gen2)
        say("")
        *lines, last = lines_of(report)
        for line in lines:
            say(line)
        step = "the file"
        if report.side_by_side:
            path = write_side_by_side(asked.out, report.side_by_side, now or dt.datetime.now())
            say(f"Both values side by side, for you alone: {path}")
        say(last)
    except (CompareError, ApiError, LiveError) as exc:
        say(f"Stopped: {exc}")
        return 1
    except Exception as exc:  # noqa: BLE001 - its text can quote a value
        say(f"Stopped: compare.unexpected ({step}, {type(exc).__name__})")
        return 1
    return 1 if report.kinds else 0


def say(line: str) -> None:
    sys.stdout.write(line + "\n")
    sys.stdout.flush()
