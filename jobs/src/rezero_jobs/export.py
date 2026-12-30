"""``Download everything`` (phase 73): the Go API's tables as one Excel or JSON file.

For reading, not for restoring. Every name in the tables is one the app shows him, so
this file only lays them out: numbers as numbers, dates as dates, headings that stay in
sight. It works nothing out and adds nothing.
"""

from __future__ import annotations

import io
import json
import re
from collections.abc import Mapping
from datetime import date
from typing import Any

from openpyxl import Workbook
from openpyxl.cell.cell import Cell
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
_BAD = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]")
"""What a workbook can't hold."""
_WIDEST, _NARROWEST = 60, 8
_CELL_AT_MOST = 32767


def _value(text: str | None, kind: str) -> str | int | float | date | None:
    if text is None:
        return None
    if kind == "date":
        return date.fromisoformat(text)
    if kind == "number":
        return int(text) if re.fullmatch(r"-?[0-9]+", text) else float(text)
    return text


def as_json(data: Mapping[str, Any]) -> bytes:
    """A list per kind of thing, each thing under its headings."""
    out: dict[str, Any] = {"made": data["made"]}
    for table in data["tables"]:
        kinds = [(one["name"], one["kind"]) for one in table["columns"]]
        out[table["name"]] = [
            {
                name: value if kind == "date" else _value(value, kind)
                for (name, kind), value in zip(kinds, row, strict=True)
            }
            for row in table["rows"]
        ]
    return json.dumps(out, ensure_ascii=False, indent=2).encode()


def as_excel(data: Mapping[str, Any]) -> bytes:
    """A sheet per kind of thing."""
    book = Workbook()
    book.remove(book.worksheets[0])
    for table in data["tables"]:
        sheet = book.create_sheet(table["name"])
        columns = table["columns"]
        for at, column in enumerate(columns, 1):
            cell = sheet.cell(1, at, column["name"])
            cell.font = Font(bold=True)
            cell.fill = PatternFill("solid", fgColor="E6EEF2")
            cell.alignment = Alignment(vertical="top", wrap_text=True)
        widths = [len(one["name"]) for one in columns]
        for down, row in enumerate(table["rows"], 2):
            for at, (column, text) in enumerate(zip(columns, row, strict=True), 1):
                value = _value(text, column["kind"])
                if value is None:
                    continue
                cell = sheet.cell(down, at)
                _write(cell, value)
                widths[at - 1] = max(widths[at - 1], 12 if isinstance(value, date) else len(text))
        for at, width in enumerate(widths, 1):
            sheet.column_dimensions[get_column_letter(at)].width = min(
                max(width + 2, _NARROWEST), _WIDEST
            )
        sheet.freeze_panes = "B2"
        if table["rows"]:
            sheet.auto_filter.ref = sheet.dimensions
    book.properties.creator = "Re:Zero DB"
    book.properties.title = f"Re:Zero DB, {data['made']}"
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def _write(cell: Any, value: str | int | float | date) -> None:
    if not isinstance(value, str):
        cell.value = value
        if isinstance(value, date):
            cell.number_format = "d mmm yyyy"
        elif isinstance(value, float):
            cell.number_format = "0.00##"
        return
    words = _BAD.sub("", value)[:_CELL_AT_MOST]
    assert isinstance(cell, Cell)  # noqa: S101 - never a merged cell here
    cell.value = words
    cell.data_type = "s"  # a text that begins with "=" is a text, not a formula
    if len(words) > _WIDEST:
        cell.alignment = Alignment(vertical="top", wrap_text=True)
