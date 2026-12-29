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


def with_real_ids() -> dict[str, Any]:
    """The same data with IDs of the app's shape: his tabs tell them from gen 1's
    numbers by it."""
    text = json.dumps(made_up_data())
    shaped = re.sub(
        r'"story-(\d+)"', lambda m: f'"{int(m[1]):08x}-1111-4222-8333-444455556666"', text
    )
    value: dict[str, Any] = json.loads(shaped)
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
    formulas: set[tuple[int, int]] = field(default_factory=set)
    merged: set[int] = field(default_factory=set)
    """Rows that are one cell from A on: a banner."""

    def put(self, row: int, *cells: Any, at: int = 0) -> None:
        """Writes a row as he would, counted as the sheet shows it (from 1)."""
        for i, value in enumerate(cells):
            if value is not None:
                self.cells[row - 1, at + i] = value

    def formula(self, value: Any, *places: tuple[int, int]) -> None:
        for place in places:
            self.cells[place] = value
            self.formulas.add(place)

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


def his_tabs(data: Mapping[str, Any]) -> dict[str, Grid]:
    """Bobi's four tabs as 06b describes them, with made-up things in every cell that
    is his: formulas, banners, notes of his own, and gen 1's numbers in column X."""
    log = Grid(201, 700, 26)
    log.put(1, "Made-up heading")
    log.put(4, "Date", "Day", "Item", "Type", "From", "To", "Pages", "Notes", None, "Totals")
    for i in range(600):
        log.formula("day", (4 + i, 1))
        log.formula("pages", (4 + i, 6))
    log.formula("sum", (5, 9), (6, 16))
    log.put(5, 45000, None, "An old item", "Mainline", 1, 2, None, "An old note")
    log.put(300, 45001, None, "Left over", "Mainline", 3, 4, None, "Left over")

    volumes = Grid(202, 40, 12)
    volumes.put(1, "Volume", "Pages", "Started", "Finished", "Days", "Pages / Day", "Notes")
    row = 2
    for first, last in ((1, 1), (2, 3), (4, 9)):
        volumes.put(row, f"Arc {len(volumes.merged) + 1}")
        volumes.merged.add(row - 1)
        for number in range(first, last + 1):
            row += 1
            volumes.put(row, number, 111, None, None, None, None, "His note")
            volumes.formula("days", *((row - 1, c) for c in range(2, 6)))
        row += 1
        volumes.put(row, "Total")
        volumes.formula("total", *((row - 1, c) for c in range(1, 7)))
        row += 1

    line = Grid(203, 60, 20)
    line.put(1, "Block", "Days read (arc)", None, None, None, None, None, None, None, None)
    row = 2
    for arc, (first, last) in enumerate(((1, 1), (2, 3), (4, 9)), 1):
        line.put(row, f"Arc {arc}")
        for number in range(first, last + 1):
            for name in (f"Volume {number}", f"Side content after  Volume {number}"):
                row += 1
                line.put(row, name, "1-2")
                line.formula("days", *((row - 1, c) for c in (*range(2, 9), *range(13, 17))))
        row += 1
        line.put(row, f"Arc {arc} · days spent (so far)")
        line.formula("spent", (row - 1, 1))
        row += 1
    settings = (
        "Arc 1 starts after overall day",
        "Arc 1 length (days)",
        "Arc 2 starts after overall day",
        "Arc 2 length (days)",
        "Arc 3 length so far (days)",
        "Total days of the journey so far",
    )
    for i, words in enumerate(settings):
        line.put(3 + i, words, 7, at=10)

    side = Grid(204, 300, 26)
    side.put(1, "Name", "Character", "World", "Reach", "Craft", "Score", "v2 Score", "Shift")
    side.put(1, "Chronological", "Reading", "Worth it", "Status", "Pages", "Safe After", at=8)
    side.put(1, "Read Day", "Days Taken", "Pages / Day", "Source", "Focus", at=14)
    side.put(1, "App Id", at=23)
    side.formula(6, (0, 21))
    row, arc = 1, 0
    for i, story in enumerate(data["stories"]):
        if story["arc"] != arc:
            arc = story["arc"]
            row += 1
            side.put(row, f"Arc {arc}: made-up words")
            side.merged.add(row - 1)
        row += 1
        side.put(row, f" {story['name'].upper()} ".replace(" ", "  "), 1, 2, 3, 0)
        side.formula("score", *((row - 1, c) for c in (5, 7, 10)))
        side.put(row, "Upcoming", 20, "his", 1, 1, 1, "his", "his", at=11)
        side.put(row, i + 1, at=23)  # gen 1's number
    row += 1
    side.put(row, "A story of his own", 1, 1, 1, 0)
    return {
        "Daily Log": log,
        "Mainline Volumes": volumes,
        "Journey Timeline": line,
        "Sidecontent": side,
    }


class FakeGoogle:
    def __init__(self, title: str = "Made-up (gen 2 test)") -> None:
        self.title = title
        self.tabs: dict[str, Grid] = {
            name: Grid(100 + i, 5000, 40) for i, name in enumerate(APP_WIDTHS)
        }
        self.tabs["Dashboard"] = Grid(0, 60, 12, {(5, 1): "his formula"})
        self.tabs |= his_tabs(made_up_data())
        self.linking = False
        """Whether App Ids may be written now: only by the linking command."""
        self.taking: set[str] = set()
        """The names of the rows Pull took: their App Id may be written (phase 72)."""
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
            match = re.fullmatch(r"'([^']+)'!A1:([A-Z])([A-Z]?)(\d+)", wanted)
            assert match, wanted
            first, second = (ord(letter) - 64 if letter else 0 for letter in match.group(2, 3))
            width = first * 26 + second if second else first
            grid = self.tabs[match[1]]
            assert int(match[4]) <= grid.rows  # Google refuses a range past the grid
            assert width <= grid.columns
            within = Grid(0, 0, 0)
            within.cells = {
                (r, c): v for (r, c), v in grid.cells.items() if r < int(match[4]) and c < width
            }
            values = within.values()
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
        for name, grid in tabs.items():  # only now, so a write that fails changes nothing
            self.tabs[name].cells, self.tabs[name].formats = grid.cells, grid.formats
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
        grid = self.tabs[tab]
        his = (row, column) in grid.formulas or row in grid.merged
        if his or not self.may_touch(kind, tab, row, column):
            raise OutsideTheRuleError(f"{kind} touched {tab}, row {row + 1}, column {column + 1}")
        if kind == "updateCells":
            self.touched.setdefault(tab, set()).add((row, column))

    def may_touch(self, kind: str, tab: str, row: int, column: int) -> bool:
        """The write rule, in the test's own words: the app's tabs, never past the
        columns 06b names; a format only on the dates, never on the header."""
        if tab not in APP_WIDTHS:
            return kind == "updateCells" and self._his_row(tab, row, column)
        if self.linking:
            return False
        if kind == "repeatCell":
            dates = {"app_Ratings": 5, "app_Sessions": 1, "app_Queue": 15, "app_Chapters": 15}
            return row > 0 and dates.get(tab) == column
        return column < APP_WIDTHS[tab]

    def _his_row(self, tab: str, row: int, column: int) -> bool:
        """His tabs: the cells 06b names, on rows that say what they are."""

        def there(at: int) -> str:
            return str(self.tabs[tab].cells.get((row, at), "")).strip()

        letter = chr(65 + column)
        if self.linking:
            return tab == "Sidecontent" and letter == "X" and row > 0 and there(0) != ""
        match tab:
            case "Daily Log":
                return letter in "ACDEFH" and 5 <= row + 1 <= 604
            case "Mainline Volumes":
                return letter in "BG" and there(0).isdigit()
            case "Journey Timeline" if letter == "B":
                return re.match(r"(Side content after +)?Volume \d+$", there(0)) is not None
            case "Journey Timeline" if letter == "L":
                length = re.match(r"Arc \d+ length (so far )?\(days\)$", there(10))
                return length is not None or there(10) == "Total days of the journey so far"
            case "Sidecontent":
                linked = there(23).count("-") == 4
                fresh = not linked and " ".join(there(0).split()).lower() in self.taking
                return (letter in "LOPQ" and (linked or fresh)) or (letter == "X" and fresh)
        return False


class FakeGo:
    """The /sheet routes of the Go API, with one claim at a time."""

    def __init__(self, data: dict[str, Any] | None = None) -> None:
        self.data = with_real_ids() if data is None else data
        self.calls: list[str] = []
        self.claim: str | None = None
        self.ended: list[dict[str, Any]] = []
        self.save_meanwhile = False
        self.auto = True
        self.change = 0
        self.pushed = 0
        self._claimed_no = 0
        self.asked: list[dict[str, Any]] = []
        """The claims asked for."""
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
            asked = _body(request)
            self.asked.append(asked)
            if self.claim:
                return refused("busy")
            if asked["why"] != "now" and not self.auto:
                return refused("nothing-to-do")
            if asked["why"] == "save" and not self.pushed < self.change <= asked["change"]:
                return refused("nothing-to-do")
            self._claimed_no = self.change
            self.claim = f"claim-{len(self.ended)}"
            return _answer(200, {"claim": self.claim})
        body = _body(request)
        if body.get("claim") != self.claim:
            return refused("claim-over")
        self.claim = None
        self.ended.append(body)
        if self.save_meanwhile:
            self.change += 1
        if "code" not in body and body["job"] == "push":
            self.pushed = self._claimed_no
        behind = self.pushed < self.change or "code" in body
        ended: dict[str, Any] = {"run": "run-1", "behind": behind, "change": self.change}
        if "code" in body:
            ended["errorId"] = "E-7K2QXM"
        return _answer(200, ended)
