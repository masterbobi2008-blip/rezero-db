"""From the two files Bobi puts in a folder to a plan and its report (phase 21).

Everything here runs on the laptop without a database, so the tests cover it
all: reading the Excel download and backup.json, comparing their counts, and
translating. ``cli`` adds the database around it.
"""

from __future__ import annotations

import dataclasses
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from rezero_move import files, report, workbook
from rezero_move.files import Files
from rezero_move.plan import Plan
from rezero_move.report import Line, Report
from rezero_move.safe import MoveError
from rezero_move.seeds import Seeds
from rezero_move.translate import translate
from rezero_move.workbook import Gen1


@dataclass
class Inputs:
    """What the folder held, read."""

    zip_path: Path
    xlsx_path: Path
    gen1: Gen1
    files: Files
    excel_counts: dict[str, int]
    json_counts: dict[str, int]
    zip_counts: dict[str, int]


def read_inputs(
    folder: Path,
    zip_name: str | None = None,
    xlsx_name: str | None = None,
    *,
    with_files: bool = True,
) -> Inputs:
    """Reads the backup zip's counts, the Excel download's typed rows and, unless
    ``with_files`` is off, the files the rows name (checked here, before anything
    is uploaded or written). ``move run`` leaves them for ``add_files`` so that
    two files taken at different moments are reported as such first."""
    zip_path, xlsx_path = workbook.find_files(folder, zip_name, xlsx_name)
    json_counts = workbook.table_counts(workbook.read_backup_json(zip_path))
    gen1, excel_counts = workbook.read_gen1(xlsx_path)
    inputs = Inputs(
        zip_path,
        xlsx_path,
        gen1,
        Files(),
        excel_counts,
        json_counts,
        workbook.zip_entry_counts(zip_path),
    )
    return add_files(inputs) if with_files else inputs


def add_files(inputs: Inputs) -> Inputs:
    """The same inputs with the covers and attached files the rows name read and checked."""
    return dataclasses.replace(inputs, files=files.read_files(inputs.zip_path, inputs.gen1))


def covers_named(gen1: Gen1) -> dict[str, int]:
    """How many rows name a cover file (counts only)."""
    return {
        f"{table}.{column}": sum(1 for row in gen1[table] if row.text(column) is not None)
        for table, column in files.COVER_COLUMNS.items()
    }


def counts_disagree(inputs: Inputs) -> list[Line]:
    """The tables whose Excel count and backup.json count differ (or are missing)."""
    return [
        line
        for line in report.table_lines(inputs.json_counts, inputs.excel_counts, None)
        if not line.ok
    ]


def plan_and_report(
    inputs: Inputs,
    seeds: Seeds,
    new_id: Callable[[], uuid.UUID] = uuid.uuid4,
    mode: str = "run",
) -> tuple[Plan | None, Report]:
    """Translates, and builds the report as far as it can go without a database."""
    plan: Plan | None = None
    error = ""
    try:
        plan = translate(inputs.gen1, seeds, new_id, inputs.files)
    except MoveError as exc:
        error = str(exc)
    lines = report.table_lines(inputs.json_counts, inputs.excel_counts, plan)
    return plan, Report(
        lines=lines,
        counters=dict(sorted(plan.counters.items())) if plan else {},
        zip_counts=inputs.zip_counts,
        covers_named=covers_named(inputs.gen1),
        files=files.summary(inputs.files),
        mode=mode,
        error=error,
    )
