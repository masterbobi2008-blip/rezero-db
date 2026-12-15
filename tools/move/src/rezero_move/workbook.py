"""Reading gen 1's Excel download and its backup (phase 21).

Two things come out of a workbook: its typed rows (``read_gen1``, for the
move) and its shape (``survey``, for ``move inspect``: sheet names, column
names, row counts and how many cells of each type, never a value).
"""

from __future__ import annotations

import json
import warnings
import zipfile
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import cast

from openpyxl import load_workbook

from rezero_move import cells, shape
from rezero_move.safe import MoveError


@dataclass(frozen=True)
class Row:
    """One typed row. ``number`` is the sheet's own row number (1 is the header)."""

    table: str
    number: int
    values: dict[str, object]

    def _get(self, column: str) -> object:
        return self.values.get(column)

    def text(self, column: str) -> str | None:
        return cast("str | None", self._get(column))

    def int_(self, column: str) -> int | None:
        return cast("int | None", self._get(column))

    def dec(self, column: str) -> Decimal | None:
        return cast("Decimal | None", self._get(column))

    def day(self, column: str) -> date | None:
        return cast("date | None", self._get(column))

    def ts(self, column: str) -> datetime | None:
        return cast("datetime | None", self._get(column))

    def flag(self, column: str) -> bool | None:
        return cast("bool | None", self._get(column))

    def ref(self, column: str) -> str | None:
        return cast("str | None", self._get(column))

    def enum(self, column: str) -> str | None:
        return cast("str | None", self._get(column))

    def need_text(self, column: str) -> str:
        value = self.text(column)
        if value is None:
            raise MoveError("value.missing", self.table, self.number, column)
        return value

    def need_int(self, column: str) -> int:
        value = self.int_(column)
        if value is None:
            raise MoveError("value.missing", self.table, self.number, column)
        return value

    def need_dec(self, column: str) -> Decimal:
        value = self.dec(column)
        if value is None:
            raise MoveError("value.missing", self.table, self.number, column)
        return value

    def need_day(self, column: str) -> date:
        value = self.day(column)
        if value is None:
            raise MoveError("value.missing", self.table, self.number, column)
        return value

    def need_ts(self, column: str) -> datetime:
        value = self.ts(column)
        if value is None:
            raise MoveError("value.missing", self.table, self.number, column)
        return value

    def need_flag(self, column: str) -> bool:
        value = self.flag(column)
        if value is None:
            raise MoveError("value.missing", self.table, self.number, column)
        return value

    def need_ref(self, column: str) -> str:
        value = self.ref(column)
        if value is None:
            raise MoveError("value.missing", self.table, self.number, column)
        return value

    def need_enum(self, column: str) -> str:
        value = self.enum(column)
        if value is None:
            raise MoveError("value.missing", self.table, self.number, column)
        return value


Gen1 = dict[str, list[Row]]
"""Every table the move reads, as typed rows."""


@dataclass
class Sheet:
    """A sheet as read: its header and its non-empty rows (row number, cells)."""

    name: str
    header: list[str | None]
    rows: list[tuple[int, tuple[object, ...]]] = field(default_factory=list)


def _clean_header(raw: object) -> str | None:
    return raw.strip() if isinstance(raw, str) and raw.strip() else None


def open_sheets(path: Path) -> dict[str, Sheet]:
    """Reads every sheet of the workbook, keyed by its lower-case name.

    Rows with nothing in them are dropped; the rest keep their sheet row
    number. Anything wrong with the file is one code, never openpyxl's text.
    """
    sheets: dict[str, Sheet] = {}
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            book = load_workbook(path, read_only=True, data_only=True)
            try:
                for ws in book.worksheets:
                    iterator = ws.iter_rows(values_only=True)
                    first = next(iterator, None)
                    if first is None:
                        sheets[ws.title.lower()] = Sheet(ws.title, [])
                        continue
                    sheet = Sheet(ws.title, [_clean_header(c) for c in first])
                    for number, values in enumerate(iterator, start=2):
                        if any(not cells.is_blank(v) for v in values):
                            sheet.rows.append((number, tuple(values)))
                    sheets[ws.title.lower()] = sheet
            finally:
                book.close()
    except MoveError:
        raise
    except Exception:  # noqa: BLE001 - openpyxl's own messages can quote a cell
        raise MoveError("file.unreadable_workbook") from None
    return sheets


def _locate(header: list[str | None], col: shape.Col) -> int | None:
    lowered = [h.lower() if h else None for h in header]
    for name in col.names:
        if name.lower() in lowered:
            return lowered.index(name.lower())
    return None


def _parse(col: shape.Col, raw: object, at: cells.Where, matched: str) -> object:
    kind = col.kind
    if kind == "id":
        return cells.identifier(raw, at)
    if kind == "ref":
        # A column not named "...Id" that points at a volume holds its number.
        if col.target == "Volume" and not matched.lower().endswith("id"):
            return _volume_number(raw, at)
        return cells.identifier(raw, at)
    if kind == "int":
        return cells.integer(raw, at)
    if kind == "dec":
        return cells.decimal(raw, at)
    if kind == "text":
        return cells.text(raw, at)
    if kind == "date":
        return cells.day(raw, at)
    if kind == "ts":
        return cells.moment(raw, at)
    if kind == "bool":
        return cells.boolean(raw, at)
    if kind == "enum":
        word = cells.text(raw, at)
        if word is None:
            return None
        value = shape.enum_value(col.target or "", word)
        if value is None:
            raise at.error("value.unknown_word")
        return value
    raise AssertionError(kind)


def _volume_number(raw: object, at: cells.Where) -> str | None:
    """A volume given as its number: kept as "number:N" so it can't be taken for an ID."""
    number = cells.integer(raw, at)
    return None if number is None else f"number:{number}"


def read_gen1(path: Path) -> tuple[Gen1, dict[str, int]]:
    """Reads the workbook into typed rows, and every sheet's row count.

    Returns the rows of the tables the move reads and the row counts of all
    sheets (lower-case names), the count-only ones included.
    """
    sheets = open_sheets(path)
    counts = {name: len(sheet.rows) for name, sheet in sheets.items()}
    gen1: Gen1 = {}
    for table in shape.TABLES:
        sheet = sheets.get(table.lower())
        if sheet is None:
            raise MoveError("shape.sheet_missing", table)
        positions: dict[str, int] = {}
        matched: dict[str, str] = {}
        for col in shape.columns(table):
            where = _locate(sheet.header, col)
            if where is None:
                if col.required:
                    raise MoveError("shape.column_missing", table, None, col.name)
                continue
            positions[col.name] = where
            matched[col.name] = cast("str", sheet.header[where])
        rows: list[Row] = []
        for number, values in sheet.rows:
            parsed: dict[str, object] = {}
            for col in shape.columns(table):
                if col.name not in positions:
                    continue
                at = cells.Where(table, number, col.name)
                raw = values[positions[col.name]] if positions[col.name] < len(values) else None
                value = _parse(col, raw, at, matched[col.name])
                if value is None and col.required:
                    raise MoveError("value.missing", table, number, col.name)
                parsed[col.name] = value
            rows.append(Row(table, number, parsed))
        gen1[table] = rows
    return gen1, counts


# ---- the backup ---------------------------------------------------------------------


def find_files(folder: Path, zip_name: str | None, xlsx_name: str | None) -> tuple[Path, Path]:
    """The backup zip and the Excel download in a folder (exactly one of each)."""
    if not folder.is_dir():
        raise MoveError("file.folder_missing")
    zips = [folder / zip_name] if zip_name else sorted(folder.glob("*.zip"))
    books = [folder / xlsx_name] if xlsx_name else sorted(folder.glob("*.xlsx"))
    if len(zips) != 1 or not zips[0].is_file():
        raise MoveError("file.zip_not_one")
    if len(books) != 1 or not books[0].is_file():
        raise MoveError("file.xlsx_not_one")
    return zips[0], books[0]


def read_backup_json(zip_path: Path) -> object:
    """backup.json from the zip, as parsed JSON."""
    try:
        with zipfile.ZipFile(zip_path) as archive:
            names = [n for n in archive.namelist() if n.lower().rsplit("/", 1)[-1] == "backup.json"]
            if len(names) != 1:
                raise MoveError("file.backup_json_not_one")
            return json.loads(archive.read(names[0]).decode("utf-8-sig"))
    except MoveError:
        raise
    except Exception:  # noqa: BLE001 - a zip's or JSON's own messages can quote content
        raise MoveError("file.unreadable_backup") from None


def zip_entry_counts(zip_path: Path) -> dict[str, int]:
    """How many files the zip holds under covers/ and files/ (counts only)."""
    counts = {"covers": 0, "files": 0}
    try:
        with zipfile.ZipFile(zip_path) as archive:
            for info in archive.infolist():
                if info.is_dir():
                    continue
                top = info.filename.split("/", 1)[0].lower()
                if top in counts:
                    counts[top] += 1
    except Exception:  # noqa: BLE001
        raise MoveError("file.unreadable_backup") from None
    return counts


def table_counts(document: object) -> dict[str, int]:
    """Every table's row count from backup.json (lower-case names).

    gen 1's file is not in the spec, so this looks for the shape rather than
    for a key: a mapping of table names to whole numbers, or a list of objects
    pairing a name with a count. ``move inspect`` shows what it found.
    """
    best: dict[str, int] = {}
    known = {t.lower() for t in [*shape.TABLES, *shape.COUNT_ONLY]}

    def consider(candidate: dict[str, int]) -> None:
        nonlocal best
        hits = sum(1 for name in candidate if name in known)
        if hits > sum(1 for name in best if name in known):
            best = candidate

    def walk(node: object) -> None:
        if isinstance(node, dict):
            mapping = {
                str(k).lower(): v
                for k, v in node.items()
                if isinstance(v, int) and not isinstance(v, bool)
            }
            if mapping:
                consider(mapping)
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            pairs: dict[str, int] = {}
            for item in node:
                if isinstance(item, dict):
                    name = next(
                        (item[k] for k in ("name", "table", "Name", "Table") if k in item), None
                    )
                    count = next(
                        (
                            item[k]
                            for k in ("rows", "count", "rowCount", "Rows", "Count", "RowCount")
                            if k in item
                        ),
                        None,
                    )
                    if (
                        isinstance(name, str)
                        and isinstance(count, int)
                        and not isinstance(count, bool)
                    ):
                        pairs[name.lower()] = count
                    walk(item)
            if pairs:
                consider(pairs)

    walk(document)
    if not any(name in known for name in best):
        raise MoveError("file.backup_counts_not_found")
    return best


# ---- the survey for `move inspect` -------------------------------------------------


@dataclass
class ColumnSurvey:
    """One column of a real sheet: its name and how many cells are of each type."""

    name: str
    types: Counter[str]


@dataclass
class SheetSurvey:
    name: str
    rows: int
    columns: list[ColumnSurvey]


def cell_type(raw: object) -> str:
    """The kind of a cell, never its value."""
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        return "empty"
    if isinstance(raw, bool):
        return "bool"
    if isinstance(raw, int):
        return "int"
    if isinstance(raw, float):
        return "whole" if raw.is_integer() else "decimal"
    if isinstance(raw, datetime):
        return "datetime" if (raw.hour or raw.minute or raw.second) else "date"
    if isinstance(raw, date):
        return "date"
    if isinstance(raw, str):
        return "text"
    return "other"


def survey(path: Path) -> list[SheetSurvey]:
    """Every sheet's name, row count, columns and cell types."""
    result: list[SheetSurvey] = []
    for sheet in open_sheets(path).values():
        columns = []
        for index, name in enumerate(sheet.header):
            if name is None:
                continue
            types = Counter(
                cell_type(values[index] if index < len(values) else None)
                for _, values in sheet.rows
            )
            columns.append(ColumnSurvey(name, types))
        result.append(SheetSurvey(sheet.name, len(sheet.rows), columns))
    return result
