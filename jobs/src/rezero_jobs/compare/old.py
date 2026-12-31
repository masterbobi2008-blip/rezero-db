"""What gen 1 holds: its Excel download and the files in its backup (phase 74.1).

Read here from the start, by docs/move-translation.md and not with the move's code, so a
mistake in the move can't excuse itself. A cell this can't read stops the comparison with
its table, row and column, never with its value.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import re
import zipfile
from collections import Counter
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from rezero_jobs.compare.same import CompareError, Value, cell_of, value_of
from rezero_jobs.compare.sheet import grids
from rezero_jobs.compare.tables import NEEDED, SHAPES, Rows

FIXED_CAMPS = ("Emilia", "Crusch", "Felt", "Priscilla", "Anastasia")

_BOOK_TYPE = {
    "exvolume": "EX volume",
    "tanpenshuu": "Tanpenshuu",
    "bluray": "Blu-ray bonus",
    "mangavolume": "Manga volume bonus",
    "guidebook": "Guidebook / Visual book",
    "event": "Event special",
    "magazine": "Other",
    "other": "Other",
}
"""T2: a book's source type when its stories don't agree on one."""

_READ = {
    "Arc": "!Id Number Name",
    "Volume": "!Id Number ArcId Pages FirstTextPage Edition Notes CoverFile",
    "StoryPeriod": "!Id Name SortOrder Kind",
    "SourceType": "!Id Name !SortOrder",
    "SourceBook": "!Id Name Kind VolumeId ReleaseDate CoverFile",
    "SideStory": (
        "!Id Name SectionArcId|ArcId SortOrder StoryPeriodId PlacementVolumeId|PlacementVolume "
        "SafeAfterVolumeId|SafeAfterVolume Status Pages SourceTypeId SourceBookId Camp CampOther "
        "FocusNote RatingNote Notes ConfirmedAt CoverFile ReadAroundVolumeId|ReadAroundVolume "
        "CreatedAt UpdatedAt"
    ),
    "Character": "!Id Name Aliases FirstVolumeId|FirstVolume Shown FromMasterList",
    "Location": "!Id Name Aliases FirstVolumeId|FirstVolume Shown FromMasterList",
    "SideStoryCharacter": "SideStoryId CharacterId Role Position",
    "SideStoryLocation": "SideStoryId LocationId Position",
    "RubricVersion": (
        "!Id Code Name Status ScoreDecimals CalculatorKey Definition|DefinitionMarkdown "
        "IntroducedOn"
    ),
    "RubricComponent": (
        "!Id RubricVersionId Code Name MinValue|Min MaxValue|Max Role Definition SortOrder"
    ),
    "Rating": "!Id SideStoryId RubricVersionId RatedOn Notes",
    "RatingValue": "RatingId RubricComponentId Value",
    "ReadingSession": (
        "!Id Date Kind VolumeId SideStoryId OtherTitle PageFrom PageTo IsEstimated Notes"
    ),
    "QueueItem": "!Id VolumeId SideStoryId CustomTitle BridgeLabel PagesOverride Notes !Position",
    "ChapterMap": "!Id VolumeId SideStoryId IsOn ResearchKey ResearchName CreatedAt",
    "ChapterEntry": "ChapterMapId Position Kind Number Label Title StartPage",
    "AppSettings": (
        "StartDate PlanningPace|PlanningPaceOverride StatsFromDay ListDensity DateFormat "
        "ShowAllCovers EnglishVolumesReleased CurrentRubricVersionId"
    ),
    "SyncRun": "!Id Direction StartedAt FinishedAt Status RowsRead RowsWritten",
    "StoryFile": "!Id SideStoryId FileName|OriginalName !StoredName",
}
"""The columns this reads; ``|`` joins names one may have. Every other column gen 1 has
must be named in on-purpose.md, and so must one with ``!``: it is needed here, but gen 2
doesn't keep it."""


def _normal(word: str) -> str:
    return re.sub(r"[\s_\-]+", "", word).lower()


@dataclass(frozen=True)
class Row:
    """One row, with a reader for each kind of cell."""

    table: str
    number: int
    cells: Mapping[str, Value]

    def _bad(self, column: str) -> CompareError:
        return CompareError("compare.bad_cell", f"{self.table}, row {self.number}, {column}")

    def text(self, column: str) -> str | None:
        """As it was typed; an empty or blank cell is none."""
        value = self.cells.get(column)
        if value is None or (isinstance(value, str) and not value.strip()):
            return None
        if not isinstance(value, str):
            raise self._bad(column)
        return value

    def word(self, column: str) -> str | None:
        text = self.text(column)
        return None if text is None else _normal(text)

    def number_in(self, column: str) -> Decimal | None:
        value = self.cells.get(column)
        if isinstance(value, Decimal):
            return value
        text = self.text(column)
        if text is None:
            return None
        try:
            return Decimal(text.strip().replace(",", "."))
        except InvalidOperation:
            raise self._bad(column) from None

    def flag(self, column: str) -> bool | None:
        value = self.cells.get(column)
        if isinstance(value, bool):
            return value
        if isinstance(value, Decimal) and value in (0, 1):
            return value == 1
        word = self.word(column)
        if word is None:
            return None
        if word not in {"true", "yes", "1", "false", "no", "0"}:
            raise self._bad(column)
        return word in {"true", "yes", "1"}

    def time(self, column: str) -> dt.date | dt.datetime | None:
        value = self.cells.get(column)
        if isinstance(value, dt.date):
            return value
        text = self.text(column)
        if text is None:
            return None
        try:
            made = value_of(dt.datetime.fromisoformat(text.strip()))
        except ValueError:
            raise self._bad(column) from None
        assert isinstance(made, dt.date)  # noqa: S101 - a date or a time is what it makes
        return made

    def ref(self, column: str) -> str | None:
        """Another row's number, as text: 12, 12.0 and "12" are one."""
        value = self.cells.get(column)
        if isinstance(value, Decimal):
            return str(int(value))
        text = self.text(column)
        return None if text is None else text.strip()


@dataclass
class Gen1:
    """The download, as rows, and the files of the backup by their names in it."""

    tables: dict[str, list[Row]]
    unknown: list[tuple[str, str | None, int]]
    """What this doesn't read: a table, its column (none: the whole table), how many
    rows have something there."""
    counts: dict[str, int]
    covers: Mapping[str, bytes] = field(default_factory=dict)
    files: Mapping[str, bytes] = field(default_factory=dict)
    backup_counts: Mapping[str, int] = field(default_factory=dict)
    made: dt.datetime | None = None


def _table(name: str, grid: list[tuple[Any, ...]]) -> tuple[list[Row], list[tuple[str, int]]]:
    header = [str(one).strip() if one is not None else "" for one in (grid[0] if grid else ())]
    lowered = [one.lower() for one in header]
    at: dict[str, int] = {}
    kept = set()
    for spec in _READ[name].split():
        column = spec.removeprefix("!")
        for known in column.split("|"):
            if known.lower() in lowered:
                here = lowered.index(known.lower())
                at[known if known.endswith("Volume") else column.split("|")[0]] = here
                kept |= set() if spec.startswith("!") else {here}
                break
        else:
            if column != "Id":  # some tables have none
                raise CompareError("compare.column_missing", f"{name}, {column.split('|')[0]}")
    rows, filled = [], Counter[int]()
    for number, cells in enumerate(grid[1:], 2):
        values = [cell_of(one) for one in cells]
        filled.update(i for i, one in enumerate(values) if one is not None)
        if any(one is not None for one in values):
            cells_of = {c: values[i] if i < len(values) else None for c, i in at.items()}
            rows.append(Row(name, number, cells_of))
    rest = [(header[i], filled[i]) for i in range(len(header)) if header[i] and i not in kept]
    return rows, rest


def _numbers(node: Any) -> dict[str, int]:
    """The table counts somewhere in backup.json: the mapping, or the list of pairs, that
    knows the most tables. Its exact shape isn't in the spec."""
    known = {name.lower() for name in _READ}
    best: dict[str, int] = {}

    def look(found: dict[str, int]) -> None:
        nonlocal best
        if len(known & found.keys()) > len(known & best.keys()):
            best = found

    def walk(one: Any) -> None:
        if isinstance(one, dict):
            look({str(k).lower(): v for k, v in one.items() if type(v) is int})
            for value in one.values():
                walk(value)
        elif isinstance(one, list):
            pairs = {}
            for part in one:
                walk(part)
                if isinstance(part, dict):
                    lowered = {str(k).lower(): v for k, v in part.items()}
                    name = lowered.get("name", lowered.get("table"))
                    rows = next(
                        (lowered[k] for k in ("rows", "count", "rowcount") if k in lowered), None
                    )
                    if isinstance(name, str) and type(rows) is int:
                        pairs[name.lower()] = rows
            look(pairs)

    walk(node)
    return best


def _made(document: Any) -> dt.datetime | None:
    """When the backup was made, if the file says so."""
    for key, value in document.items() if isinstance(document, dict) else ():
        if "created" in str(key).lower() and isinstance(value, str):
            try:
                made = dt.datetime.fromisoformat(value)
            except ValueError:
                return None
            return made if made.tzinfo else made.replace(tzinfo=dt.UTC)
    return None


def read_gen1(xlsx: Path, archive: Path) -> Gen1:
    sheets = {name.lower(): (name, grid) for name, grid in grids(xlsx).items()}
    tables: dict[str, list[Row]] = {}
    unknown: list[tuple[str, str | None, int]] = []
    counts: dict[str, int] = {}
    for name in _READ:
        if name.lower() not in sheets:
            raise CompareError("compare.table_missing", name)
        tables[name], rest = _table(name, sheets.pop(name.lower())[1])
        counts[name.lower()] = len(tables[name])
        unknown += [(name, column, filled) for column, filled in rest]
    for lowered, (name, grid) in sheets.items():
        rows = sum(any(value_of(one) is not None for one in row) for row in grid[1:])
        counts[lowered] = rows
        unknown.append((name, None, rows))
    for name in NEEDED:
        if not tables[name]:
            raise CompareError("compare.nothing_read", name)
    named = {
        "covers": {
            row.text("CoverFile")
            for table in ("Volume", "SourceBook", "SideStory")
            for row in tables[table]
        }
    }
    try:
        with zipfile.ZipFile(archive) as bundle:
            entries = {info.filename: info for info in bundle.infolist() if not info.is_dir()}
            document = json.loads(
                bundle.read(
                    next(one for one in entries if one.rsplit("/", 1)[-1].lower() == "backup.json")
                ).decode("utf-8-sig")
            )
            held: dict[str, dict[str, bytes]] = {"covers": {}, "files": {}}
            for entry, info in entries.items():
                top, _, rest_of = entry.partition("/")
                part = held.get(top.lower())
                if part is None or not rest_of:
                    continue
                if top.lower() == "files" or rest_of in named["covers"]:
                    part[rest_of] = bundle.read(info)
    except OSError, ValueError, StopIteration, zipfile.BadZipFile, NotImplementedError:
        raise CompareError("compare.unreadable_backup") from None
    except RuntimeError:  # a zip with a password
        raise CompareError("compare.unreadable_backup") from None
    return Gen1(
        tables, unknown, counts, held["covers"], held["files"], _numbers(document), _made(document)
    )


# --- The rows, as gen 2 should hold them -----------------------------------------------


def _called(volume: Decimal) -> str:
    return f"Volume {int(volume)}"


def _by_id(rows: list[Row]) -> dict[str, Row]:
    return {key: row for row in rows if (key := row.ref("Id")) is not None}


class _Reader:
    def __init__(self, gen1: Gen1) -> None:
        self.gen1 = gen1
        self.ids = {name: _by_id(rows) for name, rows in gen1.tables.items()}
        self.files: dict[tuple[str, str], int] = {}  # (checksum, what it is) → bytes
        self.twice: set[str] = set()

    def rows(self, table: str) -> list[Row]:
        return self.gen1.tables[table]

    def at(self, row: Row, column: str, table: str) -> Row | None:
        ref = row.ref(column)
        if ref is None:
            return None
        if ref not in self.ids[table]:
            raise CompareError("compare.points_nowhere", f"{row.table}, row {row.number}, {column}")
        return self.ids[table][ref]

    def named(self, row: Row, column: str, table: str, name: str = "Name") -> str | None:
        there = self.at(row, column, table)
        return None if there is None else there.text(name)

    def volume(self, row: Row, column: str) -> Decimal | None:
        """A volume's number: by its row's ID, or in a column named without "Id" as it is."""
        plain = column.removesuffix("Id")
        if plain != column and plain in row.cells:
            return row.number_in(plain)
        there = self.at(row, column, "Volume")
        return None if there is None else there.number_in("Number")

    def cover(self, row: Row) -> str | None:
        return self.file(row, "CoverFile", self.gen1.covers, "cover")

    def file(self, row: Row, column: str, held: Mapping[str, bytes], purpose: str) -> str | None:
        """The checksum of a file the backup holds under this name."""
        name = row.text(column)
        if name is None:
            return None
        if name not in held:
            raise CompareError("compare.file_missing", f"{row.table}, row {row.number}, {column}")
        sha = hashlib.sha256(held[name]).hexdigest()
        self.files[sha, purpose] = len(held[name])
        return sha

    def book(self, row: Row) -> str | None:
        """A story's book: its name, or the volume a main volume's book is (T3)."""
        there = self.at(row, "SourceBookId", "SourceBook")
        if there is None:
            return None
        if there.word("Kind") == "mainvolume":
            volume = self.volume(there, "VolumeId")
            return None if volume is None else _called(volume)
        return there.text("Name")

    def book_type(self, book: Row) -> str | None:
        """T2: what its stories agree on, else what its kind says."""
        types = {
            self.named(story, "SourceTypeId", "SourceType")
            for story in self.rows("SideStory")
            if story.ref("SourceBookId") == book.ref("Id") and story.ref("SourceTypeId")
        }
        return types.pop() if len(types) == 1 else _BOOK_TYPE.get(book.word("Kind") or "")

    @staticmethod
    def camp(story: Row) -> str | None:
        """T4: a typed camp counts by its name; "Other" with nothing typed is none."""
        camp, typed = story.text("Camp"), story.text("CampOther")
        if camp is None or _normal(camp) in {"none", "nocamp"}:
            return None
        if _normal(camp) != "other":
            fixed = [one for one in FIXED_CAMPS if one.lower() == camp.strip().lower()]
            return fixed[0] if fixed else camp
        if typed is None:
            return None
        known = [one for one in FIXED_CAMPS if one.lower() == typed.strip().lower()]
        return known[0] if known else typed.strip()

    def item(self, row: Row, title: str) -> dict[str, Value]:
        """What a session or a place in the queue is about."""
        volume = self.volume(row, "VolumeId")
        if volume is not None:
            return {"What": "main_volume", "Item": _called(volume)}
        story = self.named(row, "SideStoryId", "SideStory")
        if story is not None:
            return {"What": "side_story", "Item": story}
        return {"What": "other", "Item": row.text(title)}


def _aliases(row: Row) -> Value:
    """Gen 1 has them in one text; empty pieces and repeats are no names."""
    out: dict[str, str] = {}
    for piece in (row.text("Aliases") or "").split(","):
        if piece.strip():
            out.setdefault(piece.strip().lower(), piece.strip())
    return tuple(out.values()) or None


def old_rows(gen1: Gen1) -> tuple[dict[str, Rows], set[str]]:
    """Every table of ``tables.py`` as gen 1 has it, and the checksums it names twice."""
    r = _Reader(gen1)
    out: dict[str, Rows] = {}

    def table(name: str, values: Callable[[Row], dict[str, Value]], of: str = "") -> None:
        out[name] = [(row.number, values(row)) for row in r.rows(of or name)]

    table("Arc", lambda x: {"Number": x.number_in("Number"), "Name": x.text("Name")})

    books = {
        volume: book
        for book in r.rows("SourceBook")
        if book.word("Kind") == "mainvolume" and (volume := r.volume(book, "VolumeId")) is not None
    }

    def main_volume(x: Row) -> dict[str, Value]:
        number = x.number_in("Number")
        arc = r.at(x, "ArcId", "Arc")
        book = books.get(number) if number is not None else None
        return {
            "Number": number,
            "ArcId": arc.number_in("Number") if arc else None,
            "Pages": x.number_in("Pages"),
            "FirstTextPage": x.number_in("FirstTextPage"),
            "Edition": x.text("Edition"),
            "Notes": x.text("Notes"),
            "CoverFile": r.cover(x) or (r.cover(book) if book else None),
            "ReleaseDate": book.time("ReleaseDate") if book else None,
        }

    table("Volume", main_volume)
    table(
        "StoryPeriod",
        lambda x: {
            "SortOrder": x.number_in("SortOrder"),
            "Kind": x.word("Kind"),
            "Name": x.text("Name"),
        },
    )
    out["SourceType"] = [
        (x.number, {"Name": x.text("Name")})
        for x in sorted(r.rows("SourceType"), key=lambda x: x.number_in("SortOrder") or Decimal(0))
    ]
    table(
        "SourceBook",
        lambda x: {
            "Name": x.text("Name"),
            "Kind": x.word("Kind"),
            "SourceType": r.book_type(x),
            "VolumeId": r.volume(x, "VolumeId"),
            "ReleaseDate": x.time("ReleaseDate"),
            "CoverFile": r.cover(x),
        },
    )

    def story(x: Row) -> dict[str, Value]:
        arc, period = r.at(x, "SectionArcId", "Arc"), r.at(x, "StoryPeriodId", "StoryPeriod")
        return {
            "Name": x.text("Name"),
            "SectionArcId": arc.number_in("Number") if arc else None,
            "SortOrder": x.number_in("SortOrder"),
            "StoryPeriodId": period.number_in("SortOrder") if period else None,
            "PlacementVolumeId": r.volume(x, "PlacementVolumeId"),
            "SafeAfterVolumeId": r.volume(x, "SafeAfterVolumeId"),
            "ReadAroundVolumeId": r.volume(x, "ReadAroundVolumeId"),
            "Status": x.word("Status"),
            "Pages": x.number_in("Pages"),
            "SourceTypeId": r.named(x, "SourceTypeId", "SourceType"),
            "SourceBookId": r.book(x),
            "Camp": r.camp(x),
            **{name: x.text(name) for name in ("FocusNote", "RatingNote", "Notes")},
            **{name: x.time(name) for name in ("ConfirmedAt", "CreatedAt", "UpdatedAt")},
            "CoverFile": r.cover(x),
        }

    table("SideStory", story)
    for person in ("Character", "Location"):
        table(
            person,
            lambda x: {
                "Name": x.text("Name"),
                "FirstVolumeId": r.volume(x, "FirstVolumeId"),
                "Shown": x.word("Shown"),
                "FromMasterList": x.flag("FromMasterList"),
                "Aliases": _aliases(x),
            },
        )
        links = f"SideStory{person}"
        out[links] = [
            (
                x.number,
                {
                    "SideStoryId": r.named(x, "SideStoryId", "SideStory"),
                    f"{person}Id": r.named(x, f"{person}Id", person),
                    "Role": x.word("Role") if person == "Character" else None,
                    "Position": x.number_in("Position"),
                },
            )
            for x in r.rows(links)
        ]
    camps: dict[str, tuple[int, str]] = {}
    for x in r.rows("SideStory"):
        camp = r.camp(x)
        if camp is not None and camp not in FIXED_CAMPS:
            camps.setdefault(camp.lower(), (x.number, camp))
    out["Typed camps"] = [(number, {"Name": camp}) for number, camp in camps.values()]
    # Every spelling of a typed camp is that one camp (T4).
    for _, values in out["SideStory"]:
        if isinstance(values["Camp"], str) and values["Camp"].lower() in camps:
            values["Camp"] = camps[values["Camp"].lower()][1]

    table(
        "RubricVersion",
        lambda x: {
            **{name: x.text(name) for name in ("Code", "Name", "Definition")},
            **{name: x.word(name) for name in ("Status", "CalculatorKey")},
            "ScoreDecimals": x.number_in("ScoreDecimals"),
            "IntroducedOn": x.time("IntroducedOn"),
        },
    )
    table(
        "RubricComponent",
        lambda x: {
            "RubricVersionId": r.named(x, "RubricVersionId", "RubricVersion", "Code"),
            **{name: x.text(name) for name in ("Code", "Name", "Definition")},
            **{name: x.number_in(name) for name in ("MinValue", "MaxValue", "SortOrder")},
            "Role": x.word("Role"),
        },
    )

    def rated(x: Row) -> dict[str, Value]:
        return {
            "SideStoryId": r.named(x, "SideStoryId", "SideStory"),
            "RubricVersionId": r.named(x, "RubricVersionId", "RubricVersion", "Code"),
        }

    table("Rating", lambda x: {**rated(x), "RatedOn": x.time("RatedOn"), "Notes": x.text("Notes")})

    def part(x: Row) -> dict[str, Value]:
        rating = r.at(x, "RatingId", "Rating")
        if rating is None:
            raise CompareError("compare.points_nowhere", f"RatingValue, row {x.number}, RatingId")
        return {
            **rated(rating),
            "RubricComponentId": r.named(x, "RubricComponentId", "RubricComponent", "Code"),
            "Value": x.number_in("Value"),
        }

    table("RatingValue", part)

    def order(x: Row) -> tuple[bool, int, int]:
        """Gen 1's own order inside a day: by its number."""
        ref = x.ref("Id") or ""
        return not ref.isdigit(), int(ref) if ref.isdigit() else 0, x.number

    out["ReadingSession"] = [
        (
            x.number,
            {
                "Date": x.time("Date"),
                **r.item(x, "OtherTitle"),
                "Kind": x.word("Kind"),
                "PageFrom": x.number_in("PageFrom"),
                "PageTo": x.number_in("PageTo"),
                "IsEstimated": x.flag("IsEstimated"),
                "Notes": x.text("Notes"),
            },
        )
        for x in sorted(r.rows("ReadingSession"), key=lambda x: (str(x.time("Date")), order(x)))
    ]
    out["QueueItem"] = [
        (
            x.number,
            {
                **r.item(x, "CustomTitle"),
                "BridgeLabel": x.text("BridgeLabel"),
                "PagesOverride": x.number_in("PagesOverride"),
                "Notes": x.text("Notes"),
            },
        )
        for x in sorted(r.rows("QueueItem"), key=lambda x: x.number_in("Position") or Decimal(0))
    ]
    typed: dict[str, tuple[int | None, str]] = {}
    for number, values in [*out["ReadingSession"], *out["QueueItem"]]:
        if values["What"] == "other" and isinstance(values["Item"], str):
            typed.setdefault(values["Item"].strip().lower(), (number, values["Item"].strip()))
    out["Typed titles"] = [(number, {"Item": title}) for number, title in typed.values()]

    def of(x: Row) -> Value:
        volume = r.volume(x, "VolumeId")
        if volume is not None:
            return _called(volume)
        return r.named(x, "SideStoryId", "SideStory")

    table(
        "ChapterMap",
        lambda x: {
            "ResearchKey": x.text("ResearchKey"),
            "Of": of(x),
            "IsOn": x.flag("IsOn"),
            "ResearchName": x.text("ResearchName"),
            "CreatedAt": x.time("CreatedAt"),
        },
    )
    table(
        "ChapterEntry",
        lambda x: {
            "ResearchKey": r.named(x, "ChapterMapId", "ChapterMap", "ResearchKey"),
            "Kind": x.word("Kind"),
            **{name: x.number_in(name) for name in ("Position", "Number", "StartPage")},
            **{name: x.text(name) for name in ("Label", "Title")},
        },
    )
    table(
        "AppSettings",
        lambda x: {
            "StartDate": x.time("StartDate"),
            "PlanningPace": x.number_in("PlanningPace"),
            "StatsFromDay": x.number_in("StatsFromDay"),
            "ListDensity": x.word("ListDensity"),
            "DateFormat": x.text("DateFormat"),
            "ShowAllCovers": x.flag("ShowAllCovers"),
            "EnglishVolumesReleased": x.number_in("EnglishVolumesReleased"),
            "CurrentRubricVersionId": r.named(x, "CurrentRubricVersionId", "RubricVersion", "Code"),
        },
    )
    table(
        "SyncRun",
        lambda x: {
            "Run": x.ref("Id"),
            **{name: x.word(name) for name in ("Direction", "Status")},
            **{name: x.time(name) for name in ("StartedAt", "FinishedAt")},
            **{name: x.number_in(name) for name in ("RowsRead", "RowsWritten")},
        },
    )
    out["StoryFile"] = [
        (
            x.number,
            {
                "SideStoryId": r.named(x, "SideStoryId", "SideStory"),
                "File": r.file(x, "StoredName", gen1.files, "attachment"),
                "FileName": x.text("FileName"),
            },
        )
        for x in sorted(r.rows("StoryFile"), key=order)
    ]
    out["Files"] = [
        (None, {"File": sha, "Purpose": purpose, "Bytes": Decimal(size)})
        for (sha, purpose), size in r.files.items()
    ]
    named = Counter(values["File"] for _, values in out["StoryFile"])
    assert set(out) == set(SHAPES)  # noqa: S101 - both lists are here in the code
    return out, {str(sha) for sha, times in named.items() if times > 1}
