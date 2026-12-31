"""A made-up gen 1 for the comparison (phase 74.1): its sheet, its Excel download and its
backup, made to say the same as the made-up journey Go answers with.

``old_sheet`` writes the sheet as gen 1 did, with everything that is different on purpose:
its own numbers for IDs, 0 for a missing v2 score, the chapters of volumes not begun.
``old_data`` makes the 23 tables, and ``gen2_of`` the rows a right move makes of them.
CANARY# stands on names that he hasn't met and that nothing may ever tell.
"""

from __future__ import annotations

import copy
import datetime as dt
import json
import zipfile
from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any

from fake import his_tabs, with_real_ids
from openpyxl import Workbook

from rezero_jobs.anchors import OWN_TABS, find, folded
from rezero_jobs.cells import Day
from rezero_jobs.compare.new import Gen2
from rezero_jobs.compare.old import old_rows, read_gen1
from rezero_jobs.compare.tables import Rows
from rezero_jobs.own import own_tabs
from rezero_jobs.tabs import app_tabs

HIDDEN = "Orla Fennimore CANARY#1"
HIDDEN_TITLE = "The Shut Gate CANARY#2"
LOADED_ALIAS = "The Younger Arlen"
MADE = dt.datetime(2026, 12, 11, 9, 30, tzinfo=dt.UTC)

type Tables = dict[str, list[dict[str, Any]]]
type Tabs = dict[str, list[list[Any]]]


# --- The sheet ---------------------------------------------------------------------------


def _plain(cell: object) -> object:
    """A cell as gen 1 left it: a float, and a real date."""
    if isinstance(cell, Day):
        return dt.datetime.combine(cell.date, dt.time())
    return float(cell) if isinstance(cell, Decimal) else cell


def old_tabs(data: dict[str, Any], pushed: str = "11 Dec 2026, 11:20") -> Tabs:
    """Every tab of gen 1's sheet, from A1."""
    ids: dict[str, dict[Any, int]] = {}

    def number(kind: str, one: object) -> int | None:
        known = ids.setdefault(kind, {})
        return None if one is None else known.setdefault(one, len(known) + 101)

    tabs: Tabs = {}
    for tab in app_tabs(data):
        rows: list[list[Any]] = [list(tab.header)]
        for row in tab.rows:
            cells = [*map(_plain, row), *([None] * (tab.width - len(row)))]
            for i, name in enumerate(tab.header):
                if name == "Story Id" or (name == "Id" and tab.name == "app_Stories"):
                    cells[i] = number("story", cells[i])
                elif name in {"Id", "Rating Id"}:
                    cells[i] = number(name, cells[i])
            if tab.name == "app_Stories" and cells[19] is not None and cells[6] is None:
                cells[6] = 0
                if cells[5] is not None:
                    cells[7] = round(float(str(cells[5])), 2)
            rows.append(cells)
        tabs[tab.name] = rows
    tabs["app_Meta"][1][1] = pushed
    blank: list[Any] = [None] * 18
    for part in (1, 2):
        row = [*blank]
        row[0:3], row[4:8] = ["Volume 9", "Volume", 9], [part, "Chapter", part, f"Chapter {part}"]
        row[16] = "Pages to fill in"
        tabs["app_Chapters"].insert(1, row)

    his = his_tabs(data)
    rows_of = {name: [list(row) for row in his[name].values()] for name in OWN_TABS}
    story_rows = {folded(row[0]): i for i, row in enumerate(rows_of["Sidecontent"]) if row}
    at = find(rows_of)
    at.ids.update({one["id"]: story_rows[folded(one["name"])] for one in data["stories"]})
    for line in rows_of["Journey Timeline"]:  # gen 1 left a block that isn't reached empty
        for column, filled in ((1, "1-2"), (11, 7)):
            if len(line) > column and line[column] == filled:
                line[column] = None
    for block in own_tabs(data, at).blocks:
        grid = rows_of[block.tab]
        for r in range(block.height):
            while len(grid) <= block.row + r:
                grid.append([])
            line = grid[block.row + r]
            line += [None] * (block.column + block.width - len(line))
            for c in range(block.width):
                given = block.rows[r] if r < len(block.rows) else []
                line[block.column + c] = _plain(given[c]) if c < len(given) else None
    rows_of["Sidecontent"].pop()  # "a story of his own" is no story of gen 1's
    return {**tabs, **rows_of, "Dashboard": [["Made-up heading", 1]]}


def write_book(path: Path, tabs: Tabs) -> None:
    book = Workbook()
    book.remove(book.worksheets[0])
    for name, rows in tabs.items():
        page = book.create_sheet(name)
        for row in rows:
            page.append(["" if cell is None else cell for cell in row] if row else [None])
    book.save(path)


# --- The tables -----------------------------------------------------------------------------


def _day(text: str | None) -> dt.datetime | None:
    return None if text is None else dt.datetime.fromisoformat(text)


def old_data(data: dict[str, Any]) -> Tables:
    stories = {one["id"]: i for i, one in enumerate(data["stories"], 1)}
    moment = dt.datetime(2026, 11, 20, 10, 5)
    t: Tables = {}
    t["Arc"] = [{"Id": n, "Number": n, "Name": f"Meadow {n}"} for n in range(1, 11)]
    t["Volume"] = [
        {
            "Id": v["number"] + 50,
            "Number": v["number"],
            "ArcId": v["arc"],
            "Pages": v.get("pages"),
            "FirstTextPage": None if v["number"] == 12 else v["firstTextPage"],
            "Edition": v.get("edition"),
            "Notes": v.get("notes"),
            "CoverFile": "one.webp" if v["number"] == 1 else None,
        }
        for v in data["volumes"]
    ]
    t["StoryPeriod"] = [
        {"Id": i, "Name": f"Made-up period {i}", "SortOrder": i + 0.5, "Kind": "IfRoute"}
        for i in (1, 2, 3)
    ]
    types = sorted({one.get("source") for one in data["stories"]} - {None})
    t["SourceType"] = [{"Id": i, "Name": n, "SortOrder": i} for i, n in enumerate(types, 1)]
    t["SourceBook"] = [
        {"Id": 1, "Name": "Made-up Main Book 1", "Kind": "MainVolume", "VolumeId": 51,
         "ReleaseDate": dt.datetime(2026, 1, 20), "CoverFile": "one.webp"},
        {"Id": 2, "Name": "Made-up Collection", "Kind": "Tanpenshuu", "VolumeId": 52,
         "ReleaseDate": None, "CoverFile": "two.webp"},
        {"Id": 3, "Name": "Made-up Extra", "Kind": "ExVolume", "VolumeId": None,
         "ReleaseDate": None, "CoverFile": None},
    ]  # fmt: skip
    people: dict[str, list[dict[str, Any]]] = {"Character": [], "Location": []}
    links: dict[str, list[dict[str, Any]]] = {"Character": [], "Location": []}
    camps = {
        story["id"]: name["name"]
        for name in data["index"]
        if name["kind"] == "Camp"
        for story in name["stories"]
    }
    for name in data["index"]:
        if name["kind"] == "Camp":
            continue
        rows = people[name["kind"]]
        rows.append(
            {
                "Id": len(rows) + 1,
                "Name": name["name"],
                "Aliases": ", ,".join(name["aliases"]) or None,
                "FirstVolumeId": 51,
                "Shown": "Auto",
                "FromMasterList": len(rows) % 2 == 0,
            }
        )
        for place, story in enumerate(name["stories"]):
            links[name["kind"]].append(
                {
                    "SideStoryId": stories[story["id"]],
                    f"{name['kind']}Id": len(rows),
                    "Position": place,
                    **({"Role": story["role"]} if name["kind"] == "Character" else {}),
                }
            )
    people["Character"].append(
        {"Id": 99, "Name": HIDDEN, "Aliases": None, "FirstVolumeId": 70, "Shown": "Auto",
         "FromMasterList": True}
    )  # fmt: skip
    t |= people
    t["SideStory"] = [
        {
            "Id": i,
            "Name": s["name"],
            "SectionArcId": s["arc"],
            "SortOrder": float(i * 10),
            "StoryPeriodId": 1 if "period" in s else None,
            "PlacementVolumeId": int(s["reading"].split()[-1]) + 50 if "reading" in s else None,
            "SafeAfterVolumeId": None,
            "Status": s["status"],
            "Pages": s.get("pages"),
            "SourceTypeId": types.index(s["source"]) + 1 if "source" in s else None,
            "SourceBookId": {1: 1, 2: 2}.get(i),
            "Camp": "Other" if s["id"] in camps else None,
            "CampOther": camps.get(s["id"]),
            "FocusNote": None,
            "RatingNote": s.get("ratingNote"),
            "Notes": s.get("notes"),
            "ConfirmedAt": moment,
            "CoverFile": None,
            "ReadAroundVolumeId": 54 if i == 5 else None,
            "CreatedAt": moment,
            "UpdatedAt": dt.datetime(2026, 12, 2, 10, i),
        }
        for i, s in enumerate(data["stories"], 1)
    ]
    t["SideStoryCharacter"], t["SideStoryLocation"] = links["Character"], links["Location"]
    parts = {
        rating["version"]: [part["name"] for part in rating["parts"]] for rating in data["ratings"]
    }
    t["RubricVersion"] = [
        {"Id": i, "Code": code, "Name": f"Made-up {code}", "Status": status, "ScoreDecimals": i,
         "CalculatorKey": code, "DefinitionMarkdown": "Made-up text.\n\nMore of it.",
         "IntroducedOn": dt.datetime(2026, 11, 28) if code == "v3" else None}
        for i, (code, status) in enumerate((("v2", "Archived"), ("v3", "Current")), 1)
    ]  # fmt: skip
    component: dict[tuple[str, str], int] = {}
    t["RubricComponent"] = []
    for version, code in ((1, "v2"), (2, "v3")):
        for place, name in enumerate(parts[code]):
            component[code, name] = len(component) + 1
            t["RubricComponent"].append(
                {"Id": len(component), "RubricVersionId": version, "Code": name,
                 "Name": name, "Min": -3, "Max": 5, "Role": "Additive", "Definition": None,
                 "SortOrder": place}
            )  # fmt: skip
    t["Rating"], t["RatingValue"] = [], []
    for i, rating in enumerate(data["ratings"], 1):
        t["Rating"].append(
            {"Id": i, "SideStoryId": stories[rating["story"]],
             "RubricVersionId": 1 if rating["version"] == "v2" else 2,
             "RatedOn": _day(rating.get("ratedOn")), "Notes": "Made-up" if i == 1 else None}
        )  # fmt: skip
        t["RatingValue"] += [
            {
                "RatingId": i,
                "RubricComponentId": component[rating["version"], part["name"]],
                # A number, or the same as a text: both are in the real file.
                "Value": part["value"] if i % 2 else float(part["value"]),
            }
            for part in rating["parts"]
        ]
    t["ReadingSession"] = [
        {
            "Id": i,
            "Date": _day(s["date"]),
            "Kind": "Mainline" if s["type"] == "Mainline" else "SideContent",
            "VolumeId": s["volume"] + 50 if "volume" in s else None,
            "SideStoryId": stories[s["story"]] if "story" in s else None,
            "OtherTitle": None,
            "PageFrom": s["from"],
            "PageTo": s["to"],
            "IsEstimated": s["estimated"],
            "Notes": s.get("note"),
        }
        for i, s in enumerate(data["sessions"], 1)
    ]
    t["QueueItem"] = [
        {
            "Id": i,
            "Position": i,
            "BridgeLabel": q.get("heading"),
            "VolumeId": q["volume"] + 50 if "volume" in q else None,
            "SideStoryId": stories[q["story"]] if "story" in q else None,
            "CustomTitle": None,
            "PagesOverride": None,
            "Notes": q.get("note"),
        }
        for i, q in enumerate(data["queue"], 1)
    ]
    for i, title in enumerate(("Made-up Notebook", "made-up NOTEBOOK "), 1):
        t["QueueItem"].append(
            {"Id": 90 + i, "Position": 90 + i, "CustomTitle": title, "PagesOverride": 40}
        )
    t["ChapterMap"], t["ChapterEntry"] = [], []
    for i, book in enumerate(data["chapters"], 1):
        t["ChapterMap"].append(
            {"Id": i, "VolumeId": book["volume"] + 50 if "volume" in book else None,
             "SideStoryId": stories[book["story"]] if "story" in book else None, "IsOn": True,
             "ResearchKey": f"book-{i}", "ResearchName": book["book"],
             "CreatedAt": moment if i > 1 else None}
        )  # fmt: skip
        t["ChapterEntry"] += [
            {"ChapterMapId": i, "Position": place, "Kind": part["kind"],
             "Number": part.get("chapter"), "Label": None,
             "Title": part.get("title", HIDDEN_TITLE), "StartPage": part.get("start")}
            for place, part in enumerate(book["parts"])
        ]  # fmt: skip
    t["AppSettings"] = [
        {"Id": 1, "StartDate": dt.datetime(2026, 7, 1), "PlanningPaceOverride": 12.5,
         "StatsFromDay": 1, "ListDensity": "Compact", "DateFormat": "d MMM yyyy",
         "ShowAllCovers": False, "EnglishVolumesReleased": 30, "CurrentRubricVersionId": 2,
         "FilesFolder": "C:\\Made-up",
         "SecondBackupFolder": None}
    ]  # fmt: skip
    t["SyncRun"] = [
        {"Id": i, "Direction": "Push", "StartedAt": dt.datetime(2026, 12, i, 9, 0),
         "FinishedAt": None if status == "Running" else dt.datetime(2026, 12, i, 9, 0, 5),
         "Status": status, "RowsRead": 100 + i, "RowsWritten": i, "Report": HIDDEN}
        for i, status in enumerate(("Succeeded", "Failed", "Running"), 1)
    ]  # fmt: skip
    t["StoryFile"] = [
        {"Id": 1, "SideStoryId": 1, "FileName": "Made-up.pdf", "StoredName": "a.pdf",
         "SizeBytes": 3, "AddedAt": moment},
        {"Id": 2, "SideStoryId": 2, "FileName": "The same again.pdf", "StoredName": "b.pdf",
         "SizeBytes": 3, "AddedAt": moment},
        {"Id": 3, "SideStoryId": 3, "FileName": None, "StoredName": "c.pdf",
         "SizeBytes": 5, "AddedAt": moment},
    ]  # fmt: skip
    t["SheetLink"] = [{"Id": 1, "SpreadsheetId": "made-up"}]
    t["SheetPullMemory"] = [{"Key": "rating:1", "Value": HIDDEN}]
    t["__EFMigrationsHistory"] = [{"MigrationId": "20261201_Made_up"}]
    return t


FILES = {
    "covers/one.webp": b"the first cover",
    "covers/two.webp": b"the second cover",
    "covers/nobody-names-this.webp": b"left over",
    "files/a.pdf": b"pdf",
    "files/b.pdf": b"pdf",
    "files/c.pdf": b"other",
}


def write_data(folder: Path, tables: Tables, counts: dict[str, int] | None = None) -> None:
    """The Excel download and the backup."""
    tabs: Tabs = {}
    for name, rows in tables.items():
        columns = list(dict.fromkeys(column for row in rows for column in row))
        tabs[name] = [list(columns), *([row.get(c) for c in columns] for row in rows)]
    write_book(folder / "made-up.xlsx", tabs)
    document = {
        "createdAtUtc": MADE.isoformat(),
        "tables": counts or {name: len(rows) for name, rows in tables.items()},
        "covers": 3,
    }
    with zipfile.ZipFile(folder / "made-up.zip", "w") as bundle:
        bundle.writestr("backup.json", json.dumps(document))
        bundle.writestr("covers/", "")
        for name, held in FILES.items():
            bundle.writestr(name, held)


# --- Gen 2 after a right move --------------------------------------------------------------


def gen2_of(folder: Path) -> Gen2:
    """What the move makes of the two files, with every change it makes on purpose."""
    rows, _ = old_rows(read_gen1(folder / "made-up.xlsx", folder / "made-up.zip"))
    new: dict[str, Rows] = copy.deepcopy(rows)
    for _, volume in new["Volume"]:
        volume["FirstTextPage"] = volume["FirstTextPage"] or Decimal(1)
    new["SourceBook"] = [one for one in new["SourceBook"] if one[1]["Kind"] != "mainvolume"]
    for _, item in new["QueueItem"]:
        if item["What"] == "other":
            item["Item"] = "Made-up Notebook"
    for _, one in new["RubricComponent"]:
        one["Code"] = str(one["Code"]).lower()
    for _, one in new["RatingValue"]:
        one["RubricComponentId"] = str(one["RubricComponentId"]).lower()
    for _, one in new["ChapterMap"]:
        one["CreatedAt"] = one["CreatedAt"] or dt.datetime(2026, 12, 14, 9, 1)
    for _, one in new["SyncRun"]:
        if one["Status"] == "running":
            one["Status"], one["FinishedAt"] = "failed", one["StartedAt"]
    new["StoryFile"][1][1]["FileName"] = "Made-up.pdf"
    new["StoryFile"][2][1]["FileName"] = "file.pdf"
    names = {
        str(value)
        for kind in ("Character", "Location", "ChapterEntry", "SideStory", "Arc")
        for _, one in new[kind]
        for value in (one.get("Name"), one.get("Title"))
        if value
    }
    return Gen2(
        {name: [(None, values) for _, values in one] for name, one in new.items()},
        frozenset({*names, HIDDEN, HIDDEN_TITLE}),
        {},
        set(),
        set(),
        set(),
    )


# --- One made-up world, to plant a mistake in -----------------------------------------------


@dataclass
class World:
    folder: Path
    data: dict[str, Any]  # what Go answers
    tabs: Tabs  # gen 1's sheet
    tables: Tables  # gen 1's data
    counts: dict[str, int] | None = None
    change_gen2: Callable[[Gen2], None] | None = None

    @classmethod
    def right(cls, folder: Path) -> World:
        data = with_real_ids()
        for i, one in enumerate((*data["sessions"], *data["ratings"])):
            one["id"] = f"{i:08x}-2222-4222-8333-444455556666"
        return cls(folder, data, old_tabs(data), old_data(data))

    def write(self) -> None:
        for name in ("sheet", "gen1"):
            (self.folder / name).mkdir(exist_ok=True)
        write_book(self.folder / "sheet" / "made-up-sheet.xlsx", self.tabs)
        write_data(self.folder / "gen1", self.tables, self.counts)

    def gen2(self) -> Gen2:
        made = gen2_of(self.folder / "gen1")
        if self.change_gen2:
            self.change_gen2(made)
        return made
