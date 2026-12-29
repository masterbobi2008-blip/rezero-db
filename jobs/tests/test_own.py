"""Bobi's own tabs and the linking by name, against the made-up Google (phase 70)."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import pytest
from conftest import Run
from fake import Grid, OutsideTheRuleError

from rezero_jobs.anchors import LOG, OWN_TABS, SIDE, TIMELINE, VOLUMES, Anchors
from rezero_jobs.cells import Block, day
from rezero_jobs.own import Missing
from rezero_jobs.writes import RuleError, checked, requests_of


def _at(grid: Grid, letter: str, row: int) -> Any:
    """A cell as the sheet names it; None when it is empty."""
    return grid.cells.get((row - 1, ord(letter) - 65))


def _row(grid: Grid, words: Any, letter: str = "A") -> int:
    """The row whose cell says exactly this, as the sheet counts."""
    column = ord(letter) - 65
    (row,) = [r for (r, c), value in grid.cells.items() if c == column and value == words]
    return row + 1


def _changed(before: dict[tuple[int, int], Any], grid: Grid) -> set[str]:
    """The letters of the columns in which anything is different now."""
    places = before.keys() | grid.cells.keys()
    return {chr(65 + c) for r, c in places if before.get((r, c)) != grid.cells.get((r, c))}


def _serial(date: str) -> int:
    found = day(date)
    assert found is not None
    return found.serial


@pytest.mark.parametrize("tab", OWN_TABS)
def test_each_of_his_tabs_is_its_expected_file(run: Run, tab: str) -> None:
    """The cells one push touches in a linked sheet, by their names; "-" is emptied.
    After a change that is meant: UPDATE_EXPECTED=1, then read the difference."""
    run.link()
    run.google.touched.clear()
    assert run.push().code is None
    cells = run.google.tabs[tab].cells
    lines = [
        f"{chr(65 + c)}{r + 1}\t{json.dumps(cells.get((r, c), '-'), ensure_ascii=False)}\n"
        for r, c in sorted(run.google.touched[tab])
    ]
    path = Path(__file__).parent / "expected" / f"{tab.replace(' ', '_')}.tsv"
    if os.environ.get("UPDATE_EXPECTED") == "1":
        path.write_text("".join(lines), encoding="utf-8", newline="\n")
    assert "".join(lines) == path.read_text(encoding="utf-8")


def test_the_daily_log_is_every_session_oldest_first(run: Run) -> None:
    grid = run.google.tabs[LOG]
    before = dict(grid.cells)
    run.go.data["sessions"][1]["note"] = "=1+1"
    assert run.push().code is None
    sessions = run.go.data["sessions"]
    assert [s["date"] for s in sessions] == sorted(s["date"] for s in sessions)
    for i, session in enumerate(sessions):
        got = [_at(grid, letter, 5 + i) for letter in "ACDEFH"]
        keys = ("item", "type", "from", "to")
        assert got == [_serial(session["date"]), *(session[k] for k in keys), session.get("note")]
    # What stood below the last session is gone; his formulas and headings are not.
    assert not [r for r, c in grid.cells if r >= 4 + len(sessions) and c in {0, 2, 3, 4, 5, 7}]
    assert _changed(before, grid) <= set("ACDEFH")
    assert _at(grid, "A", 4) == "Date"
    assert (_at(grid, "B", 604), _at(grid, "G", 604)) == ("day", "pages")


def test_more_sessions_than_the_daily_log_has_rows(run: Run) -> None:
    """His formulas end at row 604: the rest is told, and never written below."""
    one = run.go.data["sessions"][0]
    run.go.data["sessions"] = [{**one, "from": i + 1, "to": i + 1} for i in range(603)]
    outcome = run.push()
    assert outcome.code is None
    assert Missing(LOG, 3) in outcome.missing
    grid = run.google.tabs[LOG]
    assert (_at(grid, "E", 5), _at(grid, "E", 604), _at(grid, "E", 605)) == (1, 600, None)
    assert run.google.tabs["app_Sessions"].cells[603, 0]  # the app's own tab has them all


def test_the_volumes_he_reached_and_no_other(run: Run) -> None:
    grid = run.google.tabs[VOLUMES]
    before = dict(grid.cells)
    volumes = run.go.data["volumes"]
    del volumes[1]["notes"]  # an emptied note empties the cell
    del volumes[2]["pages"]  # pages that aren't known never empty his
    run.push()
    assert _changed(before, grid) == {"B", "G"}
    assert (_at(grid, "B", _row(grid, 1)), _at(grid, "G", _row(grid, 1))) == (
        volumes[0]["pages"],
        volumes[0]["notes"],
    )
    assert _at(grid, "G", _row(grid, 2)) is None
    assert (_at(grid, "B", _row(grid, 3)), _at(grid, "G", _row(grid, 3))) == (
        111,
        volumes[2]["notes"],
    )
    # Go sends nothing of a volume he hasn't reached: what he typed stays.
    unreached = [v["number"] for v in volumes if "pages" not in v and "notes" not in v]
    for number in (n for n in unreached if n <= 9):
        assert _at(grid, "B", _row(grid, number)) == 111
        assert _at(grid, "G", _row(grid, number)) == "His note"


def test_the_timeline_by_its_words(run: Run) -> None:
    grid = run.google.tabs[TIMELINE]
    before = dict(grid.cells)
    run.push()
    assert _changed(before, grid) == {"B", "L"}
    timeline = run.go.data["timeline"]
    for arc in timeline["arcs"]:
        for block in arc["blocks"]:
            words = block["name"].replace("after ", "after  ")  # as he typed it
            assert _at(grid, "B", _row(grid, words)) == block.get("days")
    for words, value in (
        ("Arc 1 length (days)", timeline["arcs"][0]["length"]),
        ("Arc 2 length (days)", timeline["arcs"][1]["length"]),
        ("Arc 3 length so far (days)", timeline["arcs"][2]["length"]),
        ("Total days of the journey so far", timeline["days"]),
        ("Arc 1 starts after overall day", 7),  # his
        ("Arc 2 starts after overall day", 7),
    ):
        assert _at(grid, "L", _row(grid, words, "K")) == value


def test_an_arc_that_is_over_changes_its_words(run: Run) -> None:
    grid = run.google.tabs[TIMELINE]
    row = _row(grid, "Arc 3 length so far (days)", "K")
    grid.cells[row - 1, 10] = "Arc 3 length (days)"
    assert run.push().code is None
    assert _at(grid, "L", row) == run.go.data["timeline"]["arcs"][2]["length"]


def test_a_row_that_moved_is_found_again(run: Run) -> None:
    """He sorts, adds and drops rows: a value follows its words."""
    grid = run.google.tabs[VOLUMES]
    a, b = _row(grid, 1) - 1, _row(grid, 6) - 1
    grid.cells[a, 0], grid.cells[b, 0] = 6, "1"  # a number typed as a text is one too
    run.push()
    pages = {v["number"]: v.get("pages") for v in run.go.data["volumes"]}
    assert (grid.cells[a, 1], grid.cells[b, 1]) == (pages[6], pages[1])


def test_a_row_that_is_missing_or_stands_twice_is_told(run: Run) -> None:
    volumes, line = run.google.tabs[VOLUMES], run.google.tabs[TIMELINE]
    del volumes.cells[_row(volumes, 2) - 1, 0]
    line.cells[_row(line, "Volume 5") - 1, 0] = "Volume 4"  # now twice: nothing is guessed
    del line.cells[_row(line, "Arc 1 length (days)", "K") - 1, 10]
    kept = {r for (r, c), value in line.cells.items() if c == 0 and value == "Volume 4"}
    outcome = run.push()
    assert outcome.code is None
    missing = {one.tab: one.rows for one in outcome.missing}
    assert missing[VOLUMES] == ["Volume 2"]
    assert missing[TIMELINE] == ["Volume 4", "Volume 5", "Arc 1 length"]
    assert {line.cells[row, 1] for row in kept} == {"1-2"}
    assert run.go.ended[0]["missing"][0]["tab"] == VOLUMES


@pytest.mark.parametrize(
    ("tab", "row", "column", "code"),
    [
        (LOG, 3, 2, "sheet.header_daily_log"),
        (VOLUMES, 0, 6, "sheet.header_mainline_volumes"),
        (SIDE, 0, 11, "sheet.header_sidecontent"),
        (SIDE, 0, 23, "sheet.header_sidecontent"),
    ],
)
def test_a_moved_header_stops_it_before_a_cell(
    run: Run, tab: str, row: int, column: int, code: str
) -> None:
    run.google.tabs[tab].cells[row, column] = "Something else"
    assert run.push().code == code
    assert run.check().code == code
    assert run.link().code == code
    assert "write" not in run.google.calls


@pytest.mark.parametrize("tab", OWN_TABS)
def test_a_tab_of_his_that_is_gone_stops_it(run: Run, tab: str) -> None:
    del run.google.tabs[tab]
    assert run.push().code == "sheet.tab_missing"


# --- Sidecontent, and linking by name -------------------------------------------------------


def test_gen_1s_numbers_are_no_ids(run: Run) -> None:
    before = dict(run.google.tabs[SIDE].cells)
    outcome = run.push()
    assert run.google.tabs[SIDE].cells == before
    (missing,) = outcome.missing
    stories = [story["id"] for story in run.go.data["stories"]]
    assert missing == Missing(SIDE, len(stories), stories)


def test_linking_writes_the_app_ids_and_nothing_else(run: Run) -> None:
    grid = run.google.tabs[SIDE]
    before = dict(grid.cells)
    stories = run.go.data["stories"]
    dry = run.check_link()
    assert dry.links is not None
    assert (len(dry.links.blocks), dry.links.already) == (len(stories), 0)
    assert grid.cells == before
    assert run.go.calls == ["data"]
    done = run.link()
    assert done.code is None
    assert _changed(before, grid) == {"X"}
    assert set(run.google.touched) == {SIDE}
    assert run.go.ended[0]["job"] == "link"
    for story in stories:
        row = _row(grid, story["id"], "X")
        assert " ".join(str(_at(grid, "A", row)).split()) == story["name"].upper()
    own = _row(grid, "A story of his own")
    assert _at(grid, "X", own) is None
    assert done.links is not None
    assert done.links.no_story == [own]
    # Once more: all are right, and nothing is written.
    writes = run.google.calls.count("write")
    again = run.link()
    assert again.links is not None
    assert (len(again.links.blocks), again.links.already) == (0, len(stories))
    assert run.google.calls.count("write") == writes


def test_a_linked_row_gets_its_four_cells(run: Run) -> None:
    run.link()
    grid = run.google.tabs[SIDE]
    before = dict(grid.cells)
    outcome = run.push()
    assert outcome.missing == []
    assert _changed(before, grid) <= set("LOPQ")
    for story in run.go.data["stories"]:
        row = _row(grid, story["id"], "X")
        pace = story.get("pagesPerDay")
        assert [_at(grid, letter, row) for letter in "LOPQ"] == [
            story["status"],
            story.get("readDay"),
            story.get("daysTaken"),
            None if pace is None else float(pace),
        ]
        assert (_at(grid, "M", row), _at(grid, "R", row)) == (20, "his")
    assert all(tab.cells == 0 for tab in run.check().tabs)


def test_only_a_single_exact_name_is_linked(run: Run) -> None:
    grid = run.google.tabs[SIDE]
    stories = run.go.data["stories"]
    first, second, third, fourth = (_row(grid, i, "X") - 1 for i in (1, 2, 3, 4))
    grid.cells[first, 0] = stories[0]["name"] + "!"  # almost
    grid.cells[third, 0] = grid.cells[second, 0]  # twice in the sheet
    stories[3]["name"] = stories[4]["name"]  # twice in the app
    fifth = _row(grid, 5, "X") - 1
    outcome = run.link()
    links = outcome.links
    assert links is not None
    assert first + 1 in links.no_story
    assert fourth + 1 in links.no_story
    assert links.twice == [second + 1, third + 1, fifth + 1]
    assert links.no_row == [story["id"] for story in stories[:5]]
    assert [grid.cells[row, 23] for row in (first, second, third, fourth, fifth)] == [1, 2, 3, 4, 5]
    assert outcome.missing == [Missing(SIDE, 5, links.no_row)]


def test_an_id_that_stands_twice_is_not_written_to(run: Run) -> None:
    run.link()
    grid = run.google.tabs[SIDE]
    one, two = (story["id"] for story in run.go.data["stories"][:2])
    copied = _row(grid, two, "X") - 1
    grid.cells[copied, 23] = one
    before = dict(grid.cells)
    outcome = run.push()
    assert outcome.missing == [Missing(SIDE, 2, [one, two])]
    assert {before[copied, c] for c in (11, 14)} == {grid.cells[copied, c] for c in (11, 14)}
    # Linking puts it right again.
    run.link()
    assert grid.cells[copied, 23] == two


def test_the_missing_rows_are_told_by_id_and_never_by_name(run: Run) -> None:
    run.push()
    run.link()
    told = json.dumps(run.go.ended)
    assert not [
        s["name"] for s in run.go.data["stories"] if s["name"].casefold() in told.casefold()
    ]


# --- The write rule, for his tabs -------------------------------------------------------------

AT = Anchors(
    volumes={6: 9}, blocks={"volume 6": 12}, lengths={0: 5}, ids={"x": 20}, names=[(20, "n")]
)


@pytest.mark.parametrize(
    "write",
    [
        Block(LOG, 3, 0, 1, 1, [["Date"]]),
        Block(LOG, 604, 0, 1, 1, [[1]]),
        Block(LOG, 4, 0, 1, 2, [[1, 2]]),
        Block(LOG, 4, 6, 1, 1, [[1]]),
        Block(VOLUMES, 10, 1, 1, 1, [[1]]),
        Block(VOLUMES, 9, 2, 1, 1, [[1]]),
        Block(TIMELINE, 5, 1, 1, 1, [["1"]]),
        Block(TIMELINE, 12, 11, 1, 1, [[1]]),
        Block(TIMELINE, 12, 2, 1, 1, [["1"]]),
        Block(SIDE, 21, 11, 1, 1, [["Reading"]]),
        Block(SIDE, 20, 5, 1, 1, [[1]]),
        Block(SIDE, 20, 23, 1, 1, [["x"]]),
    ],
)
def test_the_rule_for_his_tabs(run: Run, write: Block) -> None:
    good = [
        Block(LOG, 4, 0, 600, 1, []),
        Block(VOLUMES, 9, 6, 1, 1, [["n"]]),
        Block(TIMELINE, 12, 1, 1, 1, [["1"]]),
        Block(TIMELINE, 5, 11, 1, 1, [[1]]),
        Block(SIDE, 20, 14, 1, 3, [[1, 1, 1]]),
    ]
    assert checked(good, AT) == good
    with pytest.raises(RuleError, match=r"sheet\.outside_the_rule"):
        checked([*good, write], AT)


def test_while_linking_only_app_ids(run: Run) -> None:
    one = Block(SIDE, 20, 23, 1, 1, [["x"]])
    assert checked([one], AT, linking=True) == [one]
    for write in (
        Block(SIDE, 21, 23, 1, 1, [["x"]]),
        Block(SIDE, 20, 11, 1, 1, [["Reading"]]),
        Block("app_Meta", 0, 0, 1, 1, [["Key"]]),
    ):
        with pytest.raises(RuleError):
            checked([write], AT, linking=True)


@pytest.mark.parametrize(
    ("tab", "row", "column"),
    [(LOG, 4, 1), (VOLUMES, 1, 1), (VOLUMES, 3, 1), (TIMELINE, 1, 1), (SIDE, 2, 5), (SIDE, 2, 23)],
)
def test_the_made_up_google_guards_his_cells(run: Run, tab: str, row: int, column: int) -> None:
    """The test of the tests: a formula, a banner, a total or an App Id is caught
    even when the code's own rule is passed by."""
    ids = {name: grid.sheet_id for name, grid in run.google.tabs.items()}
    change = requests_of([Block(tab, row, column, 1, 1, [["x"]])], ids)
    with pytest.raises(OutsideTheRuleError):
        run._open("made-up-sheet-0123456789-abcdefghijklmnop").write(change)
