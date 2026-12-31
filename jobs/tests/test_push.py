"""The push against the made-up Google (phases 69 and 70)."""

from __future__ import annotations

import io
import json
import re
from contextlib import redirect_stdout
from pathlib import Path
from typing import Any

import pytest
import requests
from conftest import Run
from fake import DATA, KEY, SPREADSHEET, Grid, OutsideTheRuleError, made_up_data

from rezero_jobs import __main__, writes
from rezero_jobs.anchors import OWN_TABS, Anchors
from rezero_jobs.api import Api, ApiError
from rezero_jobs.cells import Block, Day
from rezero_jobs.google import GoogleError, Sheets, signed_in
from rezero_jobs.push import check, check_link, is_test_copy, link, push
from rezero_jobs.tabs import APP_TABS, app_tabs
from rezero_jobs.writes import DateColumn, RuleError, checked

CANARY = "CANARY#"


def test_a_push_writes_every_tab_and_nothing_else(run: Run) -> None:
    before = dict(run.google.tabs["Dashboard"].cells)
    outcome = run.push()
    assert outcome.code is None
    assert not outcome.behind
    assert run.google.tabs["Dashboard"].cells == before
    assert set(run.google.touched) == {*APP_TABS, *OWN_TABS} - {"Sidecontent"}  # not linked yet
    for tab in app_tabs(run.go.data):
        there = run.google.tabs[tab.name].values()
        assert there[0] == list(tab.header)
        assert len(there) == len(tab.rows) + 1
        for want, got in zip(tab.rows, there[1:], strict=True):
            for i, cell in enumerate(want):
                value = got[i] if i < len(got) else ""
                if cell is None:
                    assert value == ""
                elif isinstance(cell, Day):
                    assert value == cell.serial
                elif isinstance(cell, str):
                    assert value == cell
                else:
                    assert value == float(cell)
    formats = run.google.tabs["app_Sessions"].formats
    assert set(formats.values()) == {"d.m.yy"}
    assert (1, 1) in formats
    assert (4999, 1) in formats


def test_a_push_is_three_calls_to_google(run: Run) -> None:
    run.push()
    assert run.google.calls == ["layout", "read", "write"]
    assert run.go.calls == ["claim", "data", "finish"]


def test_what_is_left_below_is_emptied(run: Run) -> None:
    old = run.google.tabs["app_Queue"]
    old.cells = {(r, c): "old" for r in range(900) for c in range(18)}
    run.push()
    assert len(run.google.tabs["app_Queue"].values()) == len(run.go.data["queue"]) + 1
    assert "old" not in run.google.tabs["app_Queue"].cells.values()


def test_a_column_past_the_last_is_left_alone(run: Run) -> None:
    run.google.tabs["app_Meta"].cells[3, 5] = "his own"
    run.push()
    assert run.google.tabs["app_Meta"].cells[3, 5] == "his own"


@pytest.mark.parametrize(
    "title", ["Made-up", "Made-up (gen 2 test) old", "gen 2 test", "", "(gen 2 test) Made-up"]
)
def test_only_the_test_copy_is_written(run: Run, title: str) -> None:
    run.google.title = title
    outcome = run.push()
    assert outcome.code == "sheet.not_the_test_copy"
    assert run.google.calls == ["layout"]
    assert run.check().code == "sheet.not_the_test_copy"
    assert not is_test_copy(title)


REAL = "Side stories"


@pytest.mark.parametrize(
    ("runs_live", "says_live", "opens"),
    [(False, False, False), (False, True, False), (True, False, False), (True, True, True)],
)
def test_the_real_sheet_needs_the_live_app_and_its_own_data(
    run: Run, runs_live: bool, says_live: bool, opens: bool
) -> None:
    """The laptop, ``dev`` and a preview refuse it, also when they hold a copy of the live
    database with its link; and a run for the live app refuses another app's data."""
    run.google.title = REAL
    run.go.data["live"] = says_live
    refused = None if opens else "sheet.not_the_test_copy"
    api = run._api()
    for work in (push, check, link, check_link):
        run.google.calls.clear()
        run.google.linking = work is link
        assert work(api, run._open, live=runs_live).code == refused
        if not opens:
            assert run.google.calls == ["layout"]
        assert ("write" in run.google.calls) is (opens and work in (push, link))


def test_the_live_app_may_still_write_the_test_copy(run: Run) -> None:
    run.go.data["live"] = True
    assert run.push(live=True).code is None


def test_a_missing_or_a_small_tab_stops_it_before_a_cell(run: Run) -> None:
    kept = run.google.tabs.pop("app_Index")
    assert run.push().code == "sheet.tab_missing"
    run.google.tabs["app_Index"] = Grid(kept.sheet_id, 3, 40)
    assert run.push().code == "sheet.tab_too_small"
    run.google.tabs["app_Index"] = Grid(kept.sheet_id, 5000, 5)
    assert run.push().code == "sheet.tab_too_small"
    assert "write" not in run.google.calls


def test_a_name_that_is_not_met_is_in_no_cell(run: Run) -> None:
    run.push()
    everything = json.dumps([tab.values() for tab in run.google.tabs.values()])
    assert CANARY not in everything
    assert CANARY not in json.dumps(run.go.data)


@pytest.mark.parametrize(
    ("failures", "code", "calls"),
    [
        (["refused"], "google.refused", 1),
        (["not_found"], "google.not_found", 1),
        (["too_many"] * 9, "google.too_many", 4),
        (["server"] * 9, "google.server", 4),
        (["no_answer"] * 9, "google.no_answer", 4),
        (["", "refused"], "google.refused", 2),
        (["", "", "refused"], "google.refused", 3),
    ],
)
def test_a_push_that_fails_says_why_and_writes_nothing(
    run: Run, failures: list[str], code: str, calls: int
) -> None:
    run.google.fail = failures
    outcome = run.push()
    assert (outcome.code, outcome.error_id, outcome.behind) == (code, "E-7K2QXM", True)
    assert len(run.google.calls) == calls
    assert not run.google.tabs["app_Meta"].cells
    assert run.go.ended == [
        {"claim": "claim-0", "job": "push", "code": code, "tabs": [], "missing": []}
    ]
    # The sheet is free again, and the next push does it all.
    run.google.fail = []
    assert run.push().code is None


@pytest.mark.parametrize("failure", ["too_many", "server", "no_answer", "lost_answer"])
def test_a_short_trouble_is_tried_again(run: Run, failure: str) -> None:
    run.google.fail = ["", "", failure]
    assert run.push().code is None
    assert run.google.calls == ["layout", "read", "write", "write"]
    assert run.waited == [1.0]


def test_a_push_never_writes_after_its_time(run: Run) -> None:
    """The claim runs out after 4 minutes; a push has given up long before."""
    run.google.fail = ["no_answer"] * 3
    run.now = -165.0
    late = Sheets(
        run.google.session, SPREADSHEET, seconds=4, clock=lambda: run.now, sleep=run._sleep
    )
    with pytest.raises(GoogleError, match=r"google\.no_answer"):
        late.layout()
    assert sum(run.waited) < 4
    run.now = 100.0
    with pytest.raises(GoogleError, match=r"google\.out_of_time"):
        late.write([])


def test_a_mistake_in_the_code_is_a_code_too(run: Run) -> None:
    del run.go.data["queue"]
    assert run.push().code == "jobs.keyerror"
    assert run.go.ended[0]["code"] == "jobs.keyerror"


def test_the_go_apis_refusals(run: Run) -> None:
    run.go.claim = "another push"
    assert run.push().code == "sheet.busy"
    run.go.claim = None
    del run.go.data["spreadsheet"]
    assert run.push().code == "sheet.not_linked"
    assert run.check().code == "sheet.not_linked"
    assert run.google.calls == []
    wrong = Api("https://made-up.vercel.app", "x" * 40, session=run.go.session)
    assert push(wrong, run._open).code == "api.key_refused"
    for status, code in ((0, "api.unreachable"), (500, "api.http_500")):
        run.go.fail = {"claim": status}
        assert run.push().code == code


def test_a_push_whose_end_is_not_heard_stays_behind(run: Run) -> None:
    run.go.fail = {"finish": 0}
    outcome = run.push()
    assert (outcome.code, outcome.behind) == ("api.unreachable", True)


def test_a_save_in_between_leaves_it_behind(run: Run) -> None:
    run.go.save_meanwhile = True
    outcome = run.push()
    assert outcome.code is None
    assert outcome.behind


def test_the_dry_run_counts_and_writes_nothing(run: Run) -> None:
    empty = run.check()
    assert run.google.calls == ["layout", "read", "read"]
    assert run.go.calls == ["data"]
    filled = sum(cell is not None for tab in app_tabs(run.go.data) for r in tab.rows for cell in r)
    headers = sum(tab.width for tab in app_tabs(run.go.data))
    assert sum(tab.cells for tab in empty.tabs if tab.tab in APP_TABS) == filled + headers
    run.push()
    assert [tab.cells for tab in run.check().tabs] == [0] * (len(APP_TABS) + len(OWN_TABS))
    run.google.tabs["app_Meta"].cells[1, 1] = "another time"
    run.google.tabs["app_Meta"].cells[30, 0] = "left over"
    del run.google.tabs["app_Volumes"].cells[1, 0]
    changes = {tab.tab: tab.cells for tab in run.check().tabs if tab.cells}
    assert changes == {"app_Meta": 2, "app_Volumes": 1}


# --- The write rule, twice --------------------------------------------------------------


@pytest.mark.parametrize(
    "write",
    [
        Block("Dashboard", 0, 0, 1, 1, [[1]]),
        Block("Sidecontent", 4, 5, 1, 1, [[1]]),
        Block("app_Meta", 4999, 0, 2, 1, [[1]]),
        Block("app_Meta", 0, 39, 1, 2, [[1]]),
        Block("app_meta", 0, 0, 1, 1, [[1]]),
        DateColumn("Daily Log", 0, 10),
        DateColumn("app_Queue", 40, 10),
        DateColumn("app_Queue", 1, 5000),
    ],
)
def test_the_rule_refuses_what_is_outside_it(write: Block | DateColumn) -> None:
    with pytest.raises(RuleError, match=r"sheet\.outside_the_rule"):
        checked([Block("app_Meta", 0, 0, 1, 1, [["Key"]]), write], Anchors())


def test_the_made_up_google_catches_a_broken_rule(run: Run) -> None:
    """The test of the tests: with the rule switched off, a cell of his is caught,
    even with the value it already has."""
    change = writes.requests_of(
        [Block("Dashboard", 5, 1, 1, 1, [["his formula"]])], {"Dashboard": 0}
    )
    with pytest.raises(OutsideTheRuleError):
        run._open(SPREADSHEET).write(change)


# --- Nothing private is told ---------------------------------------------------------------


def test_nothing_private_is_told(run: Run, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("JOBS_API_KEY", KEY)
    monkeypatch.setenv("JOBS_API_URL", "http://127.0.0.1:8080")
    monkeypatch.setattr(__main__, "signed_in", lambda _: run.google.session)
    monkeypatch.setattr(__main__, "Api", lambda url, key: Api(url, key, session=run.go.session))
    said = io.StringIO()
    with redirect_stdout(said):
        assert __main__.main(["push", "--check"]) == 0
        assert __main__.main(["push"]) == 0
        assert __main__.main(["link", "--check"]) == 0
        run.google.linking = True
        assert __main__.main(["link"]) == 0
        run.google.linking = False
        run.google.fail = ["refused"]
        assert __main__.main(["push"]) == 1
        run.go.fail = {"claim": 500}
        assert __main__.main(["push"]) == 1
    text = said.getvalue()
    names = [story["name"] for story in run.go.data["stories"]]
    names += [name["name"] for name in run.go.data["index"]]
    assert not [name for name in names if name in text]
    assert SPREADSHEET not in text
    assert KEY not in text
    assert "Stopped: google.refused (E-7K2QXM)" in text
    assert "The sheet is written." in text
    for thing in (run._api(), run._open(SPREADSHEET)):
        assert SPREADSHEET not in repr(thing)
        assert KEY not in repr(thing)


def test_a_run_tells_go_counts_only(run: Run) -> None:
    run.push()
    (result,) = run.go.ended
    assert set(result) == {"claim", "job", "tabs", "missing"}
    assert [set(tab) for tab in result["tabs"]] == [{"tab", "rows", "cells"}] * (
        len(APP_TABS) + len(OWN_TABS)
    )
    assert re.fullmatch(r"[a-zA-Z_ ]+", "".join(tab["tab"] for tab in result["tabs"]))


# --- Keys and addresses -----------------------------------------------------------------------


def test_a_key_that_is_none_is_told_by_a_code(tmp_path: Path) -> None:
    with pytest.raises(GoogleError, match=r"google\.no_key"):
        signed_in({})
    for bad in ("not json", "{}", "[]", '{"type": "service_account"}'):
        with pytest.raises(GoogleError, match=r"google\.bad_key"):
            signed_in({"GOOGLE_SERVICE_ACCOUNT": bad})
    with pytest.raises(GoogleError, match=r"google\.bad_key"):
        signed_in({"GOOGLE_KEY_FILE": str(tmp_path / "nothing.json")})


def test_the_go_address_is_https_or_this_laptop() -> None:
    for address in ("http://example.com", "ftp://127.0.0.1", "", "example.com"):
        with pytest.raises(ApiError, match=r"api\.bad_address"):
            Api(address, KEY)
    with pytest.raises(ApiError, match=r"api\.no_key"):
        Api("http://127.0.0.1:8080", "short")
    Api("http://127.0.0.1:8080", KEY)


def test_no_test_reaches_the_network(run: Run) -> None:
    def leave(*_: Any, **__: Any) -> None:
        raise AssertionError("a request left the process")

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(requests.adapters.HTTPAdapter, "send", leave)
        assert run.push().code is None


def test_the_made_up_data_have_no_sheet_of_their_own() -> None:
    data = json.loads(DATA.read_text("utf-8"))
    assert "spreadsheet" not in data
    assert made_up_data()["spreadsheet"] == SPREADSHEET
