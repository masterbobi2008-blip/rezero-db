"""A made-up gen-1 backup, for the tests and for trying the tool (phase 21; D12 S2).

Same shape as the real one (the shape comes from docs/spec 02, 07 and 11, not
from Bobi's files): an Excel workbook with one sheet per table and gen 1's
column names, and a zip holding ``backup.json``. Every name is invented, and
``CANARY#n`` sits on every value that must stay hidden at Volume 6 (names of
people and places not met, their aliases, arc and period names, chapter titles
not reached, story names not reached) and on the text of columns the move
never reads (a sync run's report, a file's name). A test searches everything
the tool prints or writes for the marker.

``make_world`` builds the rows; ``write_backup`` writes the two files.
"""

from __future__ import annotations

import json
import struct
import zipfile
import zlib
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

from openpyxl import Workbook

from rezero_move import shape
from rezero_move.safe import CANARY
from rezero_move.seeds import SOURCE_TYPES, arc_of_volume

World = dict[str, list[dict[str, object]]]

YOU_ARE_AT = 6
"""The volume the made-up reader has finished (hidden = past it)."""


class _Marks:
    """Hands out CANARY#n markers, each used once."""

    def __init__(self) -> None:
        self.used: list[str] = []

    def __call__(self, label: str) -> str:
        mark = f"{CANARY}{len(self.used) + 1}"
        self.used.append(mark)
        return f"{label} {mark}"


def make_world() -> tuple[World, list[str]]:
    """The made-up gen-1 tables, and every canary marker planted in them."""
    mark = _Marks()
    world: World = {}

    world["Arc"] = [
        {"Id": n, "Number": n, "Name": f"Meadow {n}" if n <= 3 else mark("Arc")}
        for n in range(1, 11)
    ]
    world["Volume"] = [
        {
            "Id": n,
            "Number": n,
            "ArcId": arc_of_volume(n),
            "Pages": 200 + n if n <= 12 else None,
            "FirstTextPage": {2: 13, 3: 14}.get(n, 1),
            "Edition": "First printing" if n <= 3 else None,
            "Notes": "Made-up volume note" if n == 1 else None,
            "CoverFile": f"cover-{n:04d}.webp" if n <= 2 else None,
            "Unused": "x",  # a column the move doesn't read
        }
        for n in range(1, 47)
    ]
    kinds = ["Prequel", "Arc", "Interlude", "Arc", "Interlude", "Arc", "Arc", "Interlude"]
    kinds += ["Arc"] * 6 + ["IfRoute"]
    keys = ["0", "1", "1.5", "2", "2.5", "3", "4", "4.5", "5", "6", "7", "8", "9", "10", "99"]
    names = ["Prequel", "Arc 1", "Between Arc 1 and 2", "Arc 2", "Arc 2.5", "Arc 3"]
    world["StoryPeriod"] = [
        {
            "Id": i + 1,
            "Name": names[i] if i < 6 else ("IF route" if i == 14 else mark("Period")),
            "SortOrder": float(Decimal(key)),
            "Kind": kinds[i],
        }
        for i, key in enumerate(keys)
    ]
    world["SourceType"] = [
        {"Id": i + 1, "Name": name, "SortOrder": i + 1} for i, name in enumerate(SOURCE_TYPES)
    ]
    type_id = {name: i + 1 for i, name in enumerate(SOURCE_TYPES)}

    world["SourceBook"] = [
        {"Id": 1, "Name": "Made-up Main Book 1", "Kind": "MainVolume", "VolumeId": 1,
         "ReleaseDate": datetime(2026, 1, 20), "CoverFile": "cover-0001.webp"},
        {"Id": 2, "Name": "Made-up Main Book 2", "Kind": "main volume", "VolumeId": 2,
         "ReleaseDate": None, "CoverFile": None},
        {"Id": 3, "Name": "Made-up Short Collection 1", "Kind": "Tanpenshuu", "VolumeId": 2,
         "ReleaseDate": datetime(2026, 3, 1), "CoverFile": None},
        {"Id": 4, "Name": "Made-up Short Collection 2", "Kind": "Tanpenshuu", "VolumeId": 3,
         "ReleaseDate": None, "CoverFile": None},
        {"Id": 5, "Name": "Made-up Extra Volume 1", "Kind": "ExVolume", "VolumeId": None,
         "ReleaseDate": None, "CoverFile": None},
        {"Id": 6, "Name": "Made-up Disc Bonus", "Kind": "BluRay", "VolumeId": None,
         "ReleaseDate": None, "CoverFile": None},
        {"Id": 7, "Name": "Made-up Guide", "Kind": "Guidebook", "VolumeId": None,
         "ReleaseDate": None, "CoverFile": None},
        {"Id": 8, "Name": "Made-up Extra Volume 2", "Kind": "ExVolume", "VolumeId": None,
         "ReleaseDate": None, "CoverFile": None},
    ]  # fmt: skip

    # People and places: met ones first, then unmet ones (first volume past the reader's).
    def person(i: int, hidden: bool, noun: str) -> dict[str, object]:
        name = mark(f"Hidden {noun}") if hidden else f"Made-up {noun.title()} {i}"
        aliases = mark("Hidden alias") if hidden else {1: "Wren, wren ,, Sparrow", 2: ""}.get(i)
        return {
            "Id": i,
            "Name": name,
            "Aliases": aliases,
            "FirstVolumeId": (YOU_ARE_AT + 2) if hidden else min(i, YOU_ARE_AT),
            "Shown": "Auto" if i % 3 else "Met",
            "FromMasterList": i % 2 == 0,
        }

    world["Character"] = [person(i, i > 9, "person") for i in range(1, 13)]
    world["Location"] = [person(i, i > 3, "place") for i in range(1, 6)]

    # Side stories: 8 met, 4 not reached.
    def story(i: int) -> dict[str, object]:
        later = i > 8
        camp = [None, "Emilia", "Crusch", "Other", "Other", "felt", None, "Priscilla"][i % 8]
        return {
            "Id": i,
            "Name": mark("Hidden story") if later else f"Made-up Story {i}",
            "SectionArcId": 1 + (i % 3),
            "SortOrder": float(i * 10),
            "StoryPeriodId": (i % 6) + 1 if i % 4 else None,
            "PlacementVolumeId": (YOU_ARE_AT + 1) if later else (i % 5) + 1,
            "SafeAfterVolumeId": None,
            "Status": "Upcoming"
            if later
            else ["Completed", "Reading", "Bypassed", "Dropped"][i % 4],
            "Pages": 20 + i if i % 3 else None,
            "SourceTypeId": type_id["Tanpenshuu"]
            if i in (1, 2, 3)
            else (type_id["Web novel"] if i == 6 else None),
            "SourceBookId": {1: 3, 2: 3, 3: 4, 4: 5, 5: 1, 6: 3}.get(i),
            "Camp": camp,
            "CampOther": "Made-up Camp" if i == 4 else None,
            "FocusNote": f"Made-up focus {i}" if i % 2 else None,
            "RatingNote": "Waiting for the full text" if i == 7 else None,
            "Notes": "Made-up long note\nwith a second line" if i == 2 else None,
            "ConfirmedAt": datetime(2026, 12, 1, 9, 30) if i % 3 else None,
            "CoverFile": {2: "cover-0002-copy.webp", 8: "cover-0008.webp"}.get(i),
            "ReadAroundVolumeId": 4 if i == 5 else None,
            "CreatedAt": datetime(2026, 11, 20, 10, i),
            "UpdatedAt": datetime(2026, 12, 2, 10, i),
        }

    world["SideStory"] = [story(i) for i in range(1, 13)]
    links: list[dict[str, object]] = [
        {
            "SideStoryId": s,
            "CharacterId": c,
            "Role": "Main" if c == s else "Supporting",
            "Position": p,
        }
        for s in range(1, 9)
        for p, c in enumerate(sorted({s, (s % 5) + 1, 10 + (s % 3)}))
    ]
    links.append({"SideStoryId": 10, "CharacterId": 11, "Role": "Main", "Position": 0})
    world["SideStoryCharacter"] = links
    world["SideStoryLocation"] = [
        {"SideStoryId": s, "LocationId": (s % 5) + 1, "Position": 0} for s in range(1, 9)
    ]

    # Ratings: two rubric versions rated for the first eight stories, and a draft.
    world["RubricVersion"] = [
        {"Id": 1, "Code": "v2", "Name": "Made-up index v2", "Status": "Archived", "ScoreDecimals": 1,
         "CalculatorKey": "v2", "DefinitionMarkdown": "Made-up v2 text.\n\nA second paragraph.",
         "IntroducedOn": None},
        {"Id": 2, "Code": "v3", "Name": "Made-up index v3", "Status": "Current", "ScoreDecimals": 2,
         "CalculatorKey": "v3", "DefinitionMarkdown": "Made-up v3 text.", "IntroducedOn": datetime(2026, 11, 28)},
        {"Id": 3, "Code": "v4", "Name": "Made-up draft", "Status": "Draft", "ScoreDecimals": 1,
         "CalculatorKey": "sum", "DefinitionMarkdown": None, "IntroducedOn": None},
    ]  # fmt: skip
    components = [
        (1, "Psychology", "Psychology", 0, 4.5, "Additive"),
        (1, "Lore", "Lore", 0, 4.5, "Additive"),
        (1, "Delivery", "Delivery", -3, 1, "Additive"),
        (2, "Character", "Character", 0, 5, "Yield"),
        (2, "World", "World", 0, 5, "Yield"),
        (2, "Reach", "Reach", 0, 5, "Yield"),
        (2, "Craft", "Craft", -3, 1, "Modifier"),
        (3, "extra", "Extra", 0, 5, "Additive"),
    ]
    world["RubricComponent"] = [
        {"Id": i + 1, "RubricVersionId": v, "Code": code, "Name": name, "Min": low, "Max": high,
         "Role": role, "Definition": f"Made-up definition {code}", "SortOrder": i % 4}
        for i, (v, code, name, low, high, role) in enumerate(components)
    ]  # fmt: skip
    world["Rating"] = []
    world["RatingValue"] = []
    v3_values = ["2.5", "1.1", "2.6", "0.3"]
    v2_values = ["4", "3.5", "-1.5"]
    rating_id = 0
    for s in range(1, 9):
        for version, values, first_component in ((2, v3_values, 4), (1, v2_values, 1)):
            rating_id += 1
            world["Rating"].append(
                {"Id": rating_id, "SideStoryId": s, "RubricVersionId": version,
                 "RatedOn": datetime(2026, 11, 28) if version == 2 else None,
                 "Notes": "Made-up rating note" if s == 1 else None}
            )  # fmt: skip
            for offset, value in enumerate(values):
                number: object = float(Decimal(value)) if (s + offset) % 2 else value
                world["RatingValue"].append(
                    {
                        "RatingId": rating_id,
                        "RubricComponentId": first_component + offset,
                        "Value": number,
                    }
                )
    rating_id += 1
    world["Rating"].append(
        {"Id": rating_id, "SideStoryId": 1, "RubricVersionId": 3, "RatedOn": None, "Notes": None}
    )

    # Reading: sessions (two on one day), re-reads, typed titles.
    sessions: list[dict[str, object]] = []

    def session(day: int, kind: str, **link: object) -> None:
        sessions.append(
            {"Id": len(sessions) + 1, "Date": datetime(2026, 7, day), "Kind": kind,
             "VolumeId": link.get("volume"), "SideStoryId": link.get("story"),
             "OtherTitle": link.get("title"), "PageFrom": link.get("start", 1),
             "PageTo": link.get("end", 20), "IsEstimated": bool(link.get("estimated", False)),
             "Notes": link.get("notes")}
        )  # fmt: skip

    for day in range(1, 7):
        session(day, "Mainline", volume=1, start=(day - 1) * 30 + 1, end=day * 30)
    session(7, "Mainline", volume=2, start=13, end=60, estimated=True, notes="estimated")
    session(7, "SideContent", story=1, start=1, end=22)
    session(8, "Side content", story=2, start=1, end=22)
    session(9, "ReRead", volume=1, start=1, end=40)
    session(9, "ReRead", story=1, start=1, end=10)
    session(10, "Other", title="Made-up Notebook", start=1, end=25)
    session(11, "Other", title="made-up notebook ", start=26, end=40)
    session(12, "Mainline", volume=3, start=14, end=100)
    world["ReadingSession"] = sessions
    world["QueueItem"] = [
        {"Id": 1, "Position": 1, "BridgeLabel": "Made-up bridge", "VolumeId": 4, "SideStoryId": None,
         "CustomTitle": None, "PagesOverride": None, "Notes": None},
        {"Id": 2, "Position": 2, "BridgeLabel": None, "VolumeId": None, "SideStoryId": 3,
         "CustomTitle": None, "PagesOverride": 30, "Notes": "Made-up queue note"},
        {"Id": 3, "Position": 3, "BridgeLabel": None, "VolumeId": None, "SideStoryId": None,
         "CustomTitle": "Made-up NOTEBOOK", "PagesOverride": 120, "Notes": None},
        {"Id": 4, "Position": 4, "BridgeLabel": None, "VolumeId": None, "SideStoryId": None,
         "CustomTitle": "Made-up Story 5", "PagesOverride": 40, "Notes": None},
        {"Id": 5, "Position": 5, "BridgeLabel": None, "VolumeId": 5, "SideStoryId": None,
         "CustomTitle": None, "PagesOverride": None, "Notes": None},
    ]  # fmt: skip

    # Chapter maps: volumes 1 and 7 (past the reader), stories 1 and 2, two parked.
    maps = [
        (1, 1, None, True, "volume-1"),
        (2, 7, None, True, "volume-7"),
        (3, None, 1, False, "entry-1"),
        (4, None, 2, True, "entry-2"),
        (5, None, None, False, "volume-50"),
        (6, None, None, False, "ex-9"),
    ]
    world["ChapterMap"] = [
        {"Id": i, "VolumeId": v, "SideStoryId": s, "IsOn": on, "ResearchKey": key,
         "ResearchName": mark("Research name") if v == 7 or s is None else f"Made-up map {i}",
         "CreatedAt": datetime(2026, 12, 3, 8, i) if i % 2 else None}
        for i, v, s, on, key in maps
    ]  # fmt: skip
    entries: list[dict[str, object]] = []
    for map_id, count in ((1, 6), (2, 5), (3, 3), (4, 4), (5, 3), (6, 2)):
        for position in range(count):
            first, last = position == 0, position == count - 1
            hidden = map_id in (2, 5, 6) or (map_id == 4 and position > 1)
            kind = (
                "Prologue"
                if first
                else ("Epilogue" if last else ("Interlude" if position == 2 else "Chapter"))
            )
            if map_id == 6 and last:
                kind = "Other"
            entries.append(
                {"ChapterMapId": map_id, "Position": position, "Kind": kind,
                 "Number": position if kind == "Chapter" else None,
                 "Label": "Afterword" if kind == "Other" else None,
                 "Title": mark("Chapter title") if hidden else f"Made-up chapter {map_id}.{position}",
                 "StartPage": position * 10 + 1 if map_id == 1 else None}
            )  # fmt: skip
    world["ChapterEntry"] = entries

    world["AppSettings"] = [
        {"StartDate": datetime(2026, 7, 1), "PlanningPaceOverride": 12.5, "StatsFromDay": 1,
         "ListDensity": "Compact", "DateFormat": "d MMM yyyy", "ShowAllCovers": False,
         "EnglishVolumesReleased": 30, "CurrentRubricVersionId": 2,
         "FilesFolder": "C:\\ReZeroDb", "BackupFolder": "C:\\ReZeroDb\\backups"}
    ]  # fmt: skip
    world["SyncRun"] = [
        {"Id": i, "Direction": d, "StartedAt": datetime(2026, 12, i, 9, 0),
         "FinishedAt": None if status == "Running" else datetime(2026, 12, i, 9, 0, 5),
         "Status": status, "RowsRead": 100 + i, "RowsWritten": i,
         "Report": mark("Sync report names")}
        for i, (d, status) in enumerate(
            [("Import", "Succeeded"), ("Push", "Succeeded"), ("Pull", "Failed"),
             ("Cutover", "Succeeded"), ("Push", "Running")], start=1)
    ]  # fmt: skip
    # Counted only: their text is never read.
    world["StoryFile"] = [
        {
            "Id": 1,
            "SideStoryId": 1,
            "FileName": mark("File name") + ".pdf",
            "StoredName": "abc.pdf",
        }
    ]
    world["SheetLink"] = [{"Id": 1, "SpreadsheetId": mark("Sheet id"), "Mode": "AppIsMaster"}]
    world["SheetPullMemory"] = [
        {"Key": f"rating:{i}", "Value": mark("Cells seen")} for i in range(1, 4)
    ]
    world["__EFMigrationsHistory"] = [
        {"MigrationId": f"2026120{i}_Made_up", "ProductVersion": "10.0.0"} for i in range(1, 4)
    ]
    return world, mark.used


SMALL_COVER = "cover-0002.webp"
"""The made-up cover that is under 200 px on a side (the report counts it)."""
DUPLICATE_COVER = "cover-0002-copy.webp"
"""A second name for the same bytes as ``SMALL_COVER``."""
UNNAMED_COVER = "cover-0099.png"
"""A cover in the zip that no row names."""


def png(width: int, height: int, shade: int = 90) -> bytes:
    """A solid-colour PNG that decodes: a made-up picture."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    row = b"\x00" + bytes([shade, shade, shade]) * width
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(row * height))
        + chunk(b"IEND", b"")
    )


def webp(width: int, height: int, seed: int = 0) -> bytes:
    """A WebP with a real header (lossless, with its size) and a made-up payload."""
    bits = (width - 1) | ((height - 1) << 14)
    payload = b"\x2f" + struct.pack("<I", bits) + bytes([seed % 256]) * 31
    chunk = b"VP8L" + struct.pack("<I", len(payload)) + payload
    return b"RIFF" + struct.pack("<I", 4 + len(chunk)) + b"WEBP" + chunk


def pdf(line: str) -> bytes:
    """A made-up one-line PDF (not for a viewer: the tool only looks at its first bytes)."""
    return f"%PDF-1.4\n% {line}\n%%EOF\n".encode()


def cover_bytes(name: str) -> bytes:
    """The made-up picture a cover name stands for (the same name, the same bytes)."""
    if name.endswith(".png"):
        return png(220, 220)
    if name in (SMALL_COVER, DUPLICATE_COVER):
        return webp(150, 150, seed=2)
    return webp(300, 400, seed=sum(name.encode()))


def _cell(value: object) -> object:
    if isinstance(value, Decimal):
        return float(value)
    return value


def write_backup(folder: Path, world: World | None = None) -> tuple[Path, Path]:
    """Writes the Excel download and the backup zip into ``folder``; returns both paths."""
    if world is None:
        world, _ = make_world()
    folder.mkdir(parents=True, exist_ok=True)
    book = Workbook()
    book.remove(book.active)  # type: ignore[arg-type]
    counts: dict[str, int] = {}
    for table, rows in world.items():
        sheet = book.create_sheet(table)
        columns: list[str] = (
            [c.name for c in shape.columns(table)] if not rows and table in shape.TABLES else []
        )
        for row in rows:
            columns += [c for c in row if c not in columns]
        sheet.append(columns)
        for row in rows:
            sheet.append([_cell(row.get(c)) for c in columns])
        counts[table] = len(rows)
    xlsx = folder / "rezerodb-2026-12-14.xlsx"
    book.save(xlsx)
    document: dict[str, object] = {
        "kind": "manual",
        "lastMigration": "20261206200143_Phase29_ChapterMaps",
        "createdAtUtc": datetime(2026, 12, 14, 12, 0, tzinfo=UTC).isoformat(),
        "tables": counts,
        "files": 0,
        "covers": 0,
    }
    covers = sorted(
        {
            str(row[column])
            for table, column in (
                ("Volume", "CoverFile"),
                ("SourceBook", "CoverFile"),
                ("SideStory", "CoverFile"),
            )
            for row in world.get(table, [])
            if row.get(column)
        }
        | {UNNAMED_COVER}
    )
    attached = [row for row in world.get("StoryFile", []) if row.get("StoredName")]
    document["covers"] = len(covers)
    document["files"] = len(attached)
    archive = folder / "rezerodb-2026-12-14-120000-manual.zip"
    with zipfile.ZipFile(archive, "w") as bundle:
        bundle.writestr("backup.json", json.dumps(document, indent=2))
        bundle.writestr("database.sql", "-- a made-up dump, never read by the move\n")
        bundle.writestr("covers/", "")
        bundle.writestr("files/", "")
        for name in covers:
            bundle.writestr(f"covers/{name}", cover_bytes(name))
        for stored in sorted({str(row["StoredName"]) for row in attached}):
            first = next(r for r in attached if r["StoredName"] == stored)
            bundle.writestr(f"files/{stored}", pdf(str(first.get("FileName"))))
    return archive, xlsx
