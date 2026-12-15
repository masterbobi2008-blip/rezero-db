"""The move's report: counts, codes and IDs only (phase 21; D8: logs hold IDs, never names).

One line per gen-1 table: what backup.json says, what the Excel download
holds, how many rows were read, where they went, and whether the numbers
agree. Nothing in here is a cell's value: every word comes from a table or
column name, a code or a number.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from rezero_move import shape
from rezero_move.plan import Outcome, Plan

NOT_MOVED = {
    "SheetLink": "not moved: no home until the sheet link (phase 69)",
    "SheetPullMemory": "not moved: Pull's memory, rebuilt with the sheet link",
    "__EFMigrationsHistory": "not moved: EF Core's own bookkeeping",
}


@dataclass(frozen=True)
class Line:
    """One gen-1 table in the report."""

    table: str
    backup: int | None
    excel: int | None
    read: int | None
    goes_to: str
    problem: str  # empty when the numbers agree

    @property
    def ok(self) -> bool:
        return not self.problem


@dataclass(frozen=True)
class Check:
    """One gen-2 table after the load: what it should hold and what it holds."""

    table: str
    expected: int
    found: int

    @property
    def ok(self) -> bool:
        return self.expected == self.found


@dataclass
class Report:
    lines: list[Line]
    counters: dict[str, int]
    checks: list[Check] = field(default_factory=list)
    zip_counts: dict[str, int] = field(default_factory=dict)
    covers_named: dict[str, int] = field(default_factory=dict)
    files: dict[str, int] = field(default_factory=dict)  # counts and a byte total, never a name
    mode: str = "run"  # run, check
    change_seq_end: int | None = None
    error: str = ""

    @property
    def passed(self) -> bool:
        return (
            not self.error
            and all(line.ok for line in self.lines)
            and all(c.ok for c in self.checks)
        )


def goes_to(table: str, outcome: Outcome | None) -> str:
    """Where a gen-1 table's rows went, in words and numbers."""
    if table in NOT_MOVED:
        return NOT_MOVED[table]
    if outcome is None:
        return "not read"
    parts = [f"{name} {count}" for name, count in outcome.to.items() if count]
    if outcome.filled:
        parts.append(f"filled {outcome.filled} seeded")
    if outcome.merged:
        parts.append(f"merged {outcome.merged} into seeded")
    parts.extend(f"+ {name} {count}" for name, count in outcome.extra.items())
    return " · ".join(parts) or "nothing"


def table_lines(
    json_counts: dict[str, int],
    excel_counts: dict[str, int],
    plan: Plan | None,
) -> list[Line]:
    """Compares the three counts of every table. ``plan`` is None when nothing was
    translated (the Excel and backup.json already disagree)."""
    names = [*shape.TABLES, *shape.COUNT_ONLY]
    known = {n.lower() for n in names}
    names += sorted(n for n in {*json_counts, *excel_counts} if n not in known)
    lines: list[Line] = []
    for table in names:
        key = table.lower()
        backup, excel = json_counts.get(key), excel_counts.get(key)
        outcome = plan.outcomes.get(table) if plan else None
        read = outcome.read if outcome else None
        problem = ""
        counted_only = table in shape.COUNT_ONLY or table not in shape.TABLES
        if backup is None:
            problem = "backup.json has no count"
        elif excel is None and not counted_only:
            problem = "no sheet in the Excel download"
        elif excel is not None and excel != backup:
            problem = "Excel and backup.json disagree"
        elif outcome is not None and read != backup:
            problem = "rows read differ from the backup's count"
        elif outcome is not None and outcome.accounted() != outcome.read:
            problem = "some rows went nowhere"
        elif plan is not None and outcome is None and not counted_only:
            problem = "table not read"
        goes = (
            goes_to(table, outcome) if table in shape.TABLES or table in NOT_MOVED else "not read"
        )
        lines.append(Line(table, backup, excel, read, goes, problem))
    return lines


def _num(value: int | None) -> str:
    return "-" if value is None else str(value)


def render(report: Report) -> str:
    """The report as text."""
    out: list[str] = []
    title = (
        "Move report (rehearsal: nothing was written)" if report.mode == "check" else "Move report"
    )
    out.append(title)
    out.append("")
    width = max(len(line.table) for line in report.lines)
    out.append(f"{'Gen-1 table':<{width}}  {'backup':>6}  {'Excel':>6}  {'read':>6}  Goes to")
    for line in report.lines:
        mark = "" if line.ok else f"   <-- {line.problem}"
        out.append(
            f"{line.table:<{width}}  {_num(line.backup):>6}  {_num(line.excel):>6}  "
            f"{_num(line.read):>6}  {line.goes_to}{mark}"
        )
    if report.zip_counts:
        out.append("")
        out.append(
            "Backup zip: "
            + ", ".join(f"{name} {count}" for name, count in sorted(report.zip_counts.items()))
        )
    if report.covers_named:
        out.append(
            "Cover files named in the rows: "
            + ", ".join(f"{name} {count}" for name, count in report.covers_named.items())
        )
    if report.files:
        out.append("Files (counts and bytes in all, never a name):")
        out.extend(f"  {name}: {count}" for name, count in report.files.items())
    if report.counters:
        out.append("")
        out.append("Made from the rows:")
        out.extend(f"  {name}: {count}" for name, count in sorted(report.counters.items()))
    if report.checks:
        out.append("")
        out.append("Gen 2 after the load (rows it holds against rows it should hold):")
        for check in report.checks:
            mark = "" if check.ok else "   <-- MISMATCH"
            out.append(f"  {check.table:<22} {check.found:>6} of {check.expected:>6}{mark}")
    if report.change_seq_end is not None:
        out.append("")
        out.append(f"change_seq_end={report.change_seq_end}")
    out.append("")
    if report.error:
        out.append(f"FAIL: {report.error}")
    elif report.passed:
        out.append(
            "PASS: every count matches backup.json"
            + (" (rehearsal)" if report.mode == "check" else "")
        )
    else:
        failing = [line.table for line in report.lines if not line.ok]
        failing += [c.table for c in report.checks if not c.ok]
        out.append("FAIL: " + ", ".join(failing))
    return "\n".join(out) + "\n"
