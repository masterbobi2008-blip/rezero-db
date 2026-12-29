"""The app's tabs, cell by cell, from the made-up journey (phase 69)."""

from __future__ import annotations

import json
import os
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest
from fake import APP_WIDTHS, made_up_data

from rezero_jobs.cells import Block, Cell, Day, column_letters, day
from rezero_jobs.tabs import APP_TABS, Tab, app_tabs

EXPECTED = Path(__file__).parent / "expected"


def _shown(cell: Cell) -> str:
    match cell:
        case None:
            return ""
        case Day():
            return f"<{cell.serial}>"  # a real date, by its number
        case str():
            return json.dumps(cell, ensure_ascii=False)
    return str(cell)


def _as_text(tab: Tab) -> str:
    lines = ["\t".join(tab.header)]
    lines += ["\t".join(_shown(cell) for cell in row) for row in tab.rows]
    return "\n".join(lines) + "\n"


@pytest.fixture
def tabs() -> dict[str, Tab]:
    return {tab.name: tab for tab in app_tabs(made_up_data())}


@pytest.mark.parametrize("name", APP_TABS)
def test_each_tab_is_its_expected_file(tabs: dict[str, Tab], name: str) -> None:
    """One file per tab. After a change that is meant: UPDATE_EXPECTED=1, then read
    the difference before it is committed."""
    path = EXPECTED / f"{name}.tsv"
    if os.environ.get("UPDATE_EXPECTED") == "1":
        path.write_text(_as_text(tabs[name]), encoding="utf-8", newline="\n")
    assert _as_text(tabs[name]) == path.read_text(encoding="utf-8")


def test_every_column_stands_where_06b_puts_it(tabs: dict[str, Tab]) -> None:
    """The headers against the layout document itself, by their letters."""
    assert {name: tab.width for name, tab in tabs.items()} == APP_WIDTHS
    spec = (Path(__file__).parents[2] / "docs" / "spec" / "06b-sheet-layout.md").read_text(
        encoding="utf-8"
    )
    for name in APP_TABS:
        if name in {"app_Stories", "app_Meta"}:
            continue
        part = spec.split(f"### {name}\n")[1].split("\n### ")[0].split("\n## ")[0]
        line = next(line for line in part.splitlines() if line.startswith("A ") and " · B " in line)
        for i, piece in enumerate(line.split(" · ")):
            letter, _, title = piece.partition(" ")
            assert letter == column_letters(i)
            assert title.startswith(tabs[name].header[i]), f"{name} {letter}"
    rows = [r.split("|") for r in spec.split("### app_Stories\n")[1].split("### ")[0].splitlines()]
    named: list[str] = []
    for row in rows:
        if len(row) > 3 and row[1].strip() not in {"Col", "---"}:
            named += [title.strip() for title in row[2].split(",")]
    assert tuple(named) == tabs["app_Stories"].header


def test_the_keys_are_06bs_letter_by_letter(tabs: dict[str, Tab]) -> None:
    spec = (Path(__file__).parents[2] / "docs" / "spec" / "06b-sheet-layout.md").read_text(
        encoding="utf-8"
    )
    table = spec.split("### app_Meta\n")[1].split("### ")[0]
    keys = [line.split("|")[1].strip() for line in table.splitlines() if line.startswith("| ")]
    keys = [key for key in keys if key not in {"Key", "---"}]
    assert len(keys) == 18
    assert [row[0] for row in tabs["app_Meta"].rows] == keys


def test_a_banner_stands_alone_above_its_arc(tabs: dict[str, Tab]) -> None:
    data = made_up_data()
    rows = tabs["app_Stories"].rows
    arcs = [story["arc"] for story in data["stories"]]
    assert len(rows) == len(arcs) + len(set(arcs))
    banners = [row for row in rows if len(row) == 1]
    assert banners == [[f"Arc {arc}"] for arc in sorted(set(arcs))]
    for at, row in enumerate(rows):
        if len(row) == 1:
            assert rows[at + 1][20] == int(str(row[0]).removeprefix("Arc "))


def _small(**story: Any) -> dict[str, Any]:
    data = made_up_data()
    data["stories"] = [
        {
            "id": "s",
            "name": "A story",
            "arc": 1,
            "parts": [],
            "status": "Upcoming",
            "pagesRead": 0,
            "toConfirm": False,
            "mainCharacters": [],
            "supportingCharacters": [],
            "locations": [],
            **story,
        }
    ]
    return data


def test_what_is_missing_is_an_empty_cell() -> None:
    row = app_tabs(_small())[0].rows[1]
    filled = {column_letters(i): cell for i, cell in enumerate(row) if cell is not None}
    # Pages read is 0 when never read; nothing else stands for "nothing".
    assert filled == {"A": "A story", "L": "Upcoming", "T": "s", "U": 1, "AD": 0}


def test_numbers_stay_exact_and_texts_stay_texts() -> None:
    story = {
        "score": "5.075",
        "parts": [{"name": "Craft", "value": "-0.25"}, {"name": "Reach", "value": "0"}],
        "toConfirm": True,
        "notes": "=1+1",
        "mainCharacters": ["One", "Two"],
    }
    row = app_tabs(_small(**story))[0].rows[1]
    assert row[5] == Decimal("5.075")
    assert row[1:5] == [None, None, Decimal("0"), Decimal("-0.25")]
    assert (row[22], row[24], row[28]) == ("Yes", "One, Two", "=1+1")


def test_a_date_is_its_number() -> None:
    assert day("2026-12-05") is not None
    first = day("1899-12-31")
    assert first is not None
    assert first.serial == 1
    fifth = day("2026-12-05")
    assert fifth is not None
    assert (fifth.serial, fifth.text) == (46361, "5 Dec 2026")


def test_letters() -> None:
    assert [column_letters(i) for i in (0, 25, 26, 30, 51, 52)] == [
        "A",
        "Z",
        "AA",
        "AE",
        "AZ",
        "BA",
    ]


def test_a_block_holds_its_rows() -> None:
    with pytest.raises(ValueError, match="fit"):
        Block("app_Meta", 0, 0, 1, 1, [[1, 2]])
