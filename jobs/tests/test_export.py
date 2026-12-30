"""``Download everything`` (phase 73): the same tables, as Excel and as JSON."""

from __future__ import annotations

import io
import json
from datetime import datetime
from typing import Any

from openpyxl import load_workbook

from rezero_jobs.export import as_excel, as_json

DATA: dict[str, Any] = {
    "made": "30 Dec 2026, 21:38",
    "tables": [
        {
            "name": "Side stories",
            "columns": [
                {"name": "Story", "kind": "text"},
                {"name": "Score", "kind": "number"},
                {"name": "Pages", "kind": "number"},
                {"name": "Rated on", "kind": "date"},
            ],
            "rows": [
                ["The Night Ferry", "5.075", "120", "2026-12-30"],
                ['=HYPERLINK("x")', None, "-1", None],
                ["Two\nlines and a \x07 bell", "10", None, None],
            ],
        },
        {"name": "Ratings", "columns": [{"name": "Story", "kind": "text"}], "rows": []},
    ],
}


def test_excel_holds_every_table() -> None:
    book = load_workbook(io.BytesIO(as_excel(DATA)))
    assert book.sheetnames == ["Side stories", "Ratings"]
    sheet = book["Side stories"]
    rows = list(sheet.iter_rows(values_only=True))
    assert rows[0] == ("Story", "Score", "Pages", "Rated on")
    assert rows[1] == ("The Night Ferry", 5.075, 120, datetime(2026, 12, 30))
    assert rows[2] == ('=HYPERLINK("x")', None, -1, None)
    assert sheet["A3"].data_type == "s"  # his words, never a formula
    assert rows[3][0] == "Two\nlines and a  bell"
    assert sheet.freeze_panes == "B2"
    assert list(book["Ratings"].iter_rows(values_only=True)) == [("Story",)]


def test_json_names_every_value() -> None:
    out = json.loads(as_json(DATA))
    assert out["made"] == "30 Dec 2026, 21:38"
    assert out["Side stories"][0] == {
        "Story": "The Night Ferry",
        "Score": 5.075,
        "Pages": 120,
        "Rated on": "2026-12-30",
    }
    assert out["Side stories"][1]["Score"] is None
    assert out["Ratings"] == []
