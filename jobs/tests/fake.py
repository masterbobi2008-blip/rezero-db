"""A made-up Google and a made-up Go API, at the level of HTTP (phase 69).

The spreadsheet is a grid in memory: tabs, values and number formats. It counts its
calls, fails on purpose, and **stops a test when a cell outside the write rule is
touched, even with the value it already had**. Its rule is written here a second
time, on its own, so a mistake in ``writes.py`` can't excuse itself. It works out no
formula. No request leaves the process.
"""

from __future__ import annotations

import copy
import json
import re
import urllib.parse
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import requests
from requests.adapters import BaseAdapter

SPREADSHEET = "made-up-sheet-0123456789-abcdefghijklmnop"
KEY = "a-made-up-jobs-key-for-the-tests-0123456789"
DATA = Path(__file__).parent / "made_up" / "journey.json"

APP_WIDTHS = {
    "app_Stories": 31,
    "app_Ratings": 10,
    "app_Sessions": 15,
    "app_Volumes": 11,
    "app_Queue": 18,
    "app_Index": 6,
    "app_Meta": 2,
    "app_Chapters": 18,
}


def made_up_data() -> dict[str, Any]:
    value: dict[str, Any] = json.loads(DATA.read_text(encoding="utf-8"))
    value["spreadsheet"] = SPREADSHEET
    return value


class OutsideTheRuleError(AssertionError):
    """A cell the app may never write was touched."""


@dataclass
class Grid:
    sheet_id: int
    rows: int
    columns: int
    cells: dict[tuple[int, int], Any] = field(default_factory=dict)
    formats: dict[tuple[int, int], Any] = field(default_factory=dict)

    def values(self) -> list[list[Any]]:
        """The rows as Google sends them: no empty ends."""
        out: list[list[Any]] = []
        for row, column in sorted(self.cells):
            while len(out) <= row:
                out.append([])
            while len(out[row]) < column:
                out[row].append("")
            out[row].append(self.cells[row, column])
        return out


def _body(request: requests.PreparedRequest) -> Any:
    assert request.body is None or isinstance(request.body, bytes)
    return json.loads(request.body or b"{}")


def _answer(status: int, value: Any) -> requests.Response:
    response = requests.Response()
    response.status_code = status
    response._content = json.dumps(value).encode()
    response.headers["content-type"] = "application/json"
    return response


class _Adapter(BaseAdapter):
    def __init__(self, handle: Callable[[requests.PreparedRequest], requests.Response]) -> None:
        super().__init__()
        self._handle = handle

    def send(self, request: requests.PreparedRequest, *_: Any, **__: Any) -> requests.Response:
        return self._handle(request)

    def close(self) -> None:
        """Nothing is open."""


def session_to(handle: Callable[[requests.PreparedRequest], requests.Response]) -> requests.Session:
    session = requests.Session()
    session.trust_env = False
    session.mount("https://", _Adapter(handle))
    session.mount("http://", _Adapter(handle))
    return session


class FakeGoogle:
    def __init__(self, title: str = "Made-up (gen 2 test)") -> None:
        self.title = title
        self.tabs: dict[str, Grid] = {
            name: Grid(100 + i, 5000, 40) for i, name in enumerate(APP_WIDTHS)
        }
        self.tabs["Dashboard"] = Grid(0, 60, 12, {(5, 1): "his formula"})
        self.calls: list[str] = []
        self.fail: list[str] = []
        """What the next calls do instead: refused, not_found, too_many, server,
        no_answer (nothing arrived), lost_answer (it was done, the answer got lost)."""
        self.touched: dict[str, set[tuple[int, int]]] = {}

    @property
    def session(self) -> requests.Session:
        return session_to(self._handle)

    def _handle(self, request: requests.PreparedRequest) -> requests.Response:
        url = urllib.parse.urlsplit(str(request.url))
        assert url.scheme == "https"
        assert url.netloc == "sheets.googleapis.com"
        place = f"/v4/spreadsheets/{SPREADSHEET}"
        if not url.path.startswith(place):
            self.calls.append("another spreadsheet")
            return _answer(404, {"error": {"message": "Requested entity was not found."}})
        what = {"": "layout", "/values:batchGet": "read", ":batchUpdate": "write"}[
            url.path.removeprefix(place)
        ]
        self.calls.append(what)
        failure = self.fail.pop(0) if self.fail else ""
        statuses = {"refused": 403, "not_found": 404, "too_many": 429, "server": 503}
        if failure in statuses:
            return _answer(statuses[failure], {"error": {"message": f"Google on {SPREADSHEET}"}})
        if failure == "no_answer":
            raise requests.ConnectionError("cut off")
        query = urllib.parse.parse_qs(url.query)
        answer = getattr(self, "_" + what)(query, _body(request))
        if failure == "lost_answer":
            raise requests.ReadTimeout("cut off")
        return _answer(200, answer)

    def _layout(self, query: Mapping[str, list[str]], _: Any) -> Any:
        assert query["fields"] == [
            "properties.title,sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))"
        ]
        sheets = []
        for name, grid in self.tabs.items():
            size = {"rowCount": grid.rows, "columnCount": grid.columns}
            facts: dict[str, Any] = {"title": name, "gridProperties": size}
            if grid.sheet_id:  # Google leaves a 0 out
                facts["sheetId"] = grid.sheet_id
            sheets.append({"properties": facts})
        return {"properties": {"title": self.title}, "sheets": sheets}

    def _read(self, query: Mapping[str, list[str]], _: Any) -> Any:
        assert query["valueRenderOption"] == ["UNFORMATTED_VALUE"]
        assert query["dateTimeRenderOption"] == ["SERIAL_NUMBER"]
        out = []
        for wanted in query["ranges"]:
            match = re.fullmatch(r"'([^']+)'!A1:([A-Z]+)(\d+)", wanted)
            assert match, wanted
            values = self.tabs[match[1]].values()
            part: dict[str, Any] = {"range": wanted}
            if values:  # Google sends no "values" for an empty range
                part["values"] = values
            out.append(part)
        return {"valueRanges": out}

    def _write(self, _: Any, body: Any) -> Any:
        """One batchUpdate: all of it, or nothing."""
        tabs = copy.deepcopy(self.tabs)
        by_id = {grid.sheet_id: name for name, grid in tabs.items()}
        for change in body["requests"]:
            ((kind, what),) = change.items()
            where = what["range"]
            name = by_id[where["sheetId"]]
            rows = range(where["startRowIndex"], where["endRowIndex"])
            columns = range(where["startColumnIndex"], where["endColumnIndex"])
            grid = tabs[name]
            assert rows.stop <= grid.rows
            assert columns.stop <= grid.columns
            for row in rows:
                for column in columns:
                    self._touch(kind, name, row, column)
            if kind == "repeatCell":
                assert what["fields"] == "userEnteredFormat.numberFormat"
                number = what["cell"]["userEnteredFormat"]["numberFormat"]
                grid.formats.update({(r, c): number["pattern"] for r in rows for c in columns})
                continue
            assert kind == "updateCells"
            assert what["fields"] == "userEnteredValue"  # a format is never touched
            for i, row in enumerate(rows):
                sent = what["rows"][i]["values"] if i < len(what["rows"]) else []
                for j, column in enumerate(columns):
                    self._put(grid, (row, column), sent[j] if j < len(sent) else {})
        self.tabs = tabs
        return {"spreadsheetId": SPREADSHEET, "replies": []}

    @staticmethod
    def _put(grid: Grid, place: tuple[int, int], cell: Mapping[str, Any]) -> None:
        if not cell:
            grid.cells.pop(place, None)
            return
        assert set(cell) == {"userEnteredValue"}
        ((kind, value),) = cell["userEnteredValue"].items()
        assert kind in {"stringValue", "numberValue"}  # never a formula
        assert isinstance(value, str if kind == "stringValue" else int | float)
        grid.cells[place] = value

    def _touch(self, kind: str, tab: str, row: int, column: int) -> None:
        if not self.may_touch(kind, tab, row, column):
            raise OutsideTheRuleError(f"{kind} touched {tab}, row {row + 1}, column {column + 1}")
        if kind == "updateCells":
            self.touched.setdefault(tab, set()).add((row, column))

    def may_touch(self, kind: str, tab: str, row: int, column: int) -> bool:
        """The write rule, in the test's own words: the app's tabs, never past the
        columns 06b names; a format only on the dates, never on the header."""
        if tab not in APP_WIDTHS:
            return False
        if kind == "repeatCell":
            dates = {"app_Ratings": 5, "app_Sessions": 1, "app_Queue": 15, "app_Chapters": 15}
            return row > 0 and dates.get(tab) == column
        return column < APP_WIDTHS[tab]


class FakeGo:
    """The /sheet routes of the Go API, with one claim at a time."""

    def __init__(self, data: dict[str, Any] | None = None) -> None:
        self.data = made_up_data() if data is None else data
        self.calls: list[str] = []
        self.claim: str | None = None
        self.ended: list[dict[str, Any]] = []
        self.save_meanwhile = False
        self.fail: dict[str, int] = {}
        """A route's name → the status it answers with; 0 for no answer."""

    @property
    def session(self) -> requests.Session:
        return session_to(self._handle)

    def _handle(self, request: requests.PreparedRequest) -> requests.Response:
        route = urllib.parse.urlsplit(str(request.url)).path.removeprefix("/api/v1/sheet/")
        name = route.rsplit("/", 1)[-1]
        self.calls.append(name)
        if name in self.fail:
            if self.fail[name] == 0:
                raise requests.ConnectionError("cut off")
            return _answer(self.fail[name], {"type": "urn:rezero-db:problem:server-error"})
        if request.headers.get("x-jobs-key") != KEY:
            return _answer(401, {"type": "urn:rezero-db:problem:signed-out"})

        def refused(kind: str) -> requests.Response:
            return _answer(409, {"type": f"urn:rezero-db:problem:sheet-{kind}"})

        if name == "data":
            return _answer(200, self.data)
        if name == "claim":
            if "spreadsheet" not in self.data:
                return refused("not-linked")
            if self.claim:
                return refused("busy")
            self.claim = f"claim-{len(self.ended)}"
            return _answer(200, {"claim": self.claim})
        body = _body(request)
        if body.get("claim") != self.claim:
            return refused("claim-over")
        self.claim = None
        self.ended.append(body)
        ended: dict[str, Any] = {"run": "run-1", "behind": self.save_meanwhile or "code" in body}
        if "code" in body:
            ended["errorId"] = "E-7K2QXM"
        return _answer(200, ended)
