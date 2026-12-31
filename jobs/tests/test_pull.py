"""What Pull reads, and the App Ids a push writes after it (phase 72)."""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

import pytest
from conftest import Run
from fake import SPREADSHEET, OutsideTheRuleError
from test_own import _at, _row

from rezero_jobs import stand_in, web
from rezero_jobs.anchors import SIDE, Anchors
from rezero_jobs.cells import Block
from rezero_jobs.push import side
from rezero_jobs.writes import RuleError, checked


def _rows(run: Run) -> list[list[Any]]:
    return side(run._open(SPREADSHEET))


def test_the_tab_is_handed_over_as_it_stands(run: Run) -> None:
    grid = run.google.tabs[SIDE]
    grid.put(290, "A row", 0.1, 3, "2,5", True, -0.55, "", 1e-7)
    before = dict(grid.cells)
    rows = _rows(run)
    assert run.google.calls == ["layout", "read"]
    assert grid.cells == before
    assert rows[0][:5] == ["Name", "Character", "World", "Reach", "Craft"]
    numbers = [{"n": "0.1"}, {"n": "3"}, "2,5", "True", {"n": "-0.55"}, None, {"n": "0.0000001"}]
    assert rows[289] == ["A row", *numbers]
    assert max(len(row) for row in rows) == 24  # A to X, no further
    json.dumps(rows)


def test_it_reads_the_test_copy_only(run: Run) -> None:
    run.google.title = "Side stories"
    with pytest.raises(Exception, match=r"^sheet\.not_the_test_copy$"):
        _rows(run)
    assert run.google.calls == ["layout"]


def test_the_live_app_reads_the_real_sheet(run: Run) -> None:
    run.google.title = "Side stories"
    assert side(run._open(SPREADSHEET), live=True)


def _without_tab(run: Run) -> None:
    del run.google.tabs[SIDE]


def _narrow(run: Run) -> None:
    run.google.tabs[SIDE].columns = 20


def _moved(run: Run) -> None:
    run.google.tabs[SIDE].put(1, "Something else", at=23)


@pytest.mark.parametrize(
    ("breaks", "code"),
    [
        (_without_tab, "sheet.tab_missing"),
        (_narrow, "sheet.tab_too_small"),
        (_moved, "sheet.header_sidecontent"),
    ],
)
def test_a_tab_that_is_not_as_it_was(run: Run, breaks: Callable[[Run], None], code: str) -> None:
    breaks(run)
    with pytest.raises(Exception, match=f"^{code}$"):
        _rows(run)


def test_another_tabs_heading_is_no_matter(run: Run) -> None:
    run.google.tabs["Daily Log"].put(4, "Something else")
    assert _rows(run)


def test_the_address_of_reading(run: Run, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(web, "opens_from", lambda *_: run._open)
    service = web.Service({})
    assert len(service.read({"spreadsheet": SPREADSHEET})["rows"]) > 10
    assert service.read({"spreadsheet": "x"}) == {"code": "jobs.bad_request"}
    run.google.fail = ["refused"]
    assert service.read({"spreadsheet": SPREADSHEET}) == {"code": "google.refused"}


def test_the_stand_in_has_something_to_pull() -> None:
    rows = side(stand_in.StandIn())
    assert rows[1] == ["Arc 1"]
    assert rows[2] == ["The Night Ferry", {"n": "2.8"}, {"n": "2.2"}, {"n": "1.4"}, {"n": "0.3"}]
    assert (rows[0][8], rows[0][23]) == ("Chronological Placement", "app id")


# --- The App Ids ----------------------------------------------------------------------------


def _taken(run: Run, i: int) -> tuple[str, str]:
    story = run.go.data["stories"][i]
    run.go.data["toLink"] = [story["id"]]
    run.google.taking = {story["name"].lower()}
    return story["id"], story["name"]


def test_a_push_writes_the_app_id_of_a_row_pull_took(run: Run) -> None:
    app_id, name = _taken(run, 3)
    grid = run.google.tabs[SIDE]
    row = _row(grid, f" {name.upper()} ".replace(" ", "  "))
    others = {(r, c): v for (r, c), v in grid.cells.items() if c == 23 and r != row - 1}
    done = run.push()
    assert done.code is None
    assert _at(grid, "X", row) == app_id
    assert {(r, c): v for (r, c), v in grid.cells.items() if c == 23 and r != row - 1} == others
    # With its App Id it is a linked row at once: its status and its reading too.
    assert _at(grid, "L", row) == run.go.data["stories"][3]["status"]
    assert app_id not in {row for one in done.missing for row in one.rows}
    # Once it stands there, the next push has nothing to add.
    run.google.touched.clear()
    run.push()
    assert (row - 1, 23) not in run.google.touched[SIDE]


def test_a_row_that_is_gone_or_stands_twice_gets_none(run: Run) -> None:
    app_id, name = _taken(run, 3)
    grid = run.google.tabs[SIDE]
    grid.put(280, name)
    assert run.push().code is None
    assert app_id not in grid.cells.values()
    run.go.data["toLink"] = ["00000000-0000-4000-8000-000000000000"]  # deleted meanwhile
    assert run.push().code is None


def test_an_app_id_there_is_never_replaced(run: Run) -> None:
    run.link()
    run.google.linking = False
    app_id, _ = _taken(run, 3)
    grid = run.google.tabs[SIDE]
    row = _row(grid, app_id, "X")
    other = "99999999-1111-4222-8333-444455556666"
    grid.put(row, other, at=23)
    assert run.push().code is None
    assert _at(grid, "X", row) == other


def test_the_rule_for_app_ids() -> None:
    at = Anchors(ids={"old": 4}, names=[(4, "a"), (7, "b")], free={"b": 7})
    checked([Block(SIDE, 7, 23, 1, 1, [["new"]])], at, taken={"new": 7})
    for block, taken in (
        (Block(SIDE, 7, 23, 1, 1, [["new"]]), {}),
        (Block(SIDE, 7, 23, 1, 1, [["another"]]), {"new": 7}),
        (Block(SIDE, 7, 23, 1, 1, [[None]]), {"new": 7}),
        (Block(SIDE, 4, 23, 1, 1, [["new"]]), {"new": 7}),
        (Block(SIDE, 7, 22, 1, 2, [[None, "new"]]), {"new": 7}),
        (Block(SIDE, 7, 23, 2, 1, [["new"], ["new"]]), {"new": 7}),
    ):
        with pytest.raises(RuleError):
            checked([block], at, taken=taken)


def test_the_made_up_google_guards_app_ids(run: Run) -> None:
    run.google.taking = set()
    with pytest.raises(OutsideTheRuleError):
        run.google._touch("updateCells", SIDE, 2, 23)
