"""The comparison of gen 1 and gen 2 (phase 74.1). Everything made up matches; then one
mistake is planted at a time, and each must be found. And whatever is found, no name is
printed, and none that he hasn't met is in the file."""

from __future__ import annotations

import datetime as dt
import re
from collections.abc import Callable
from decimal import Decimal
from pathlib import Path
from typing import Any, cast

import pytest
from gen1 import HIDDEN, LOADED_ALIAS, World
from openpyxl import load_workbook

from rezero_jobs.api import ApiError
from rezero_jobs.compare import run as command
from rezero_jobs.compare.new import Gen2, read_gen2
from rezero_jobs.compare.purpose import CASES, OnPurpose
from rezero_jobs.compare.run import Asked, run
from rezero_jobs.compare.same import CompareError
from rezero_jobs.compare.tables import SHAPES
from rezero_jobs.tabs import app_tabs

type Plant = Callable[[World], None]


@pytest.fixture
def world(tmp_path: Path) -> World:
    return World.right(tmp_path)


class Told:
    def __init__(self, code: int, lines: list[str], folder: Path) -> None:
        self.code, self.lines, self.text = code, lines, "\n".join(lines)
        at = lines.index("To look at:") if "To look at:" in lines else len(lines)
        self.found = [one.strip() for one in lines[at + 1 :] if one.startswith("  ")]
        files = list(folder.glob("*.xlsx"))
        assert len(files) <= 1
        self.rows: list[tuple[Any, ...]] = []
        if files:
            page = load_workbook(files[0]).worksheets[0]
            self.rows = list(page.iter_rows(min_row=2, values_only=True))


def compared(world: World, monkeypatch: pytest.MonkeyPatch, **given: Any) -> Told:
    if not (world.folder / "gen1").exists():
        world.write()
    monkeypatch.setattr(command, "read_gen2", lambda _: world.gen2())
    out = world.folder / "out"
    asked = Asked(world.folder / "sheet", world.folder / "gen1", out, **given)
    lines: list[str] = []
    code = run(asked, lambda: world.data, "made-up", lines.append)
    told = Told(code, lines, out)
    _says_no_name(world, told)
    return told


def _says_no_name(world: World, told: Told) -> None:
    names = {one["name"] for one in (*world.data["stories"], *world.data["index"])}
    names |= {row["Name"] for row in world.tables["SideStory"]} | {"CANARY", "Made-up Notebook"}
    for name in names:
        assert name not in told.text
    assert "CANARY" not in repr(told.rows)


def test_a_right_move_matches(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    told = compared(world, monkeypatch)
    assert (told.code, told.lines[-1], told.found, told.rows) == (0, "Everything matches", [], [])
    # It has read something of everything, and the counts add up.
    counts = {
        line[2:22].strip(): [int(n.replace(",", "")) for n in line[22:].split()]
        for line in told.lines
        if re.fullmatch(r"  .{20}( +[\d,]+){5}", line)
    }
    assert set(counts) == set(SHAPES) | {tab.name for tab in app_tabs(world.data)} | {
        "Daily Log",
        "Mainline Volumes",
        "Journey Timeline",
        "Sidecontent",
    }
    for rows, cells, same, purpose, wrong in counts.values():
        assert rows > 0
        assert cells == same + purpose
        assert wrong == 0
    assert counts["app_Sessions"][0] == counts["Daily Log"][0] == counts["ReadingSession"][0]


# --- One mistake at a time: what the apps work out -------------------------------------------


def _story(world: World, at: int) -> dict[str, Any]:
    story: dict[str, Any] = world.data["stories"][at]
    return story


def _score(world: World) -> None:
    _story(world, 6)["score"] = "5.56"


def _swapped(world: World) -> None:
    for row in world.tabs["app_Stories"][1:]:
        row[1], row[2] = row[2], row[1]


def _headings(world: World) -> None:
    head = world.tabs["app_Volumes"][0]
    head[5], head[6] = head[6], head[5]


def _column_more(world: World) -> None:
    world.tabs["app_Volumes"][3].append("made-up")


def _session_lost(world: World) -> None:
    del world.data["sessions"][40]


def _story_twice(world: World) -> None:
    world.data["stories"].insert(4, dict(_story(world, 3)))


def _note_lost(world: World) -> None:
    del _story(world, 2)["notes"]


def _status(world: World) -> None:
    _story(world, 5)["status"] = "Upcoming"


def _day_moved(world: World) -> None:
    session = world.data["sessions"][40]
    moved = dt.date.fromisoformat(session["date"]) + dt.timedelta(days=1)
    session["date"] = moved.isoformat()


def _session_more(world: World) -> None:
    session = {**world.data["sessions"][-1], "from": 900, "to": 901}
    world.data["sessions"].append({**session, "id": "99999999-2222-4222-8333-444455556666"})


def _hidden_name(world: World) -> None:
    _story(world, 0)["mainCharacters"].append(HIDDEN)


def _hidden_row(world: World) -> None:
    world.data["index"].append({"kind": "Location", "name": HIDDEN, "aliases": [], "stories": []})


def _v2_score_lost(world: World) -> None:
    """Gen 1 has one, so an empty cell isn't the case that is on purpose."""
    del _story(world, 1)["v2Score"]


def _shift_lost(world: World) -> None:
    del _story(world, 1)["shift"]


def _ids_crossed(world: World) -> None:
    sessions = [one for one in world.data["sessions"] if "story" in one]
    sessions[0]["story"] = _story(world, 9)["id"]


def _another_order(world: World) -> None:
    queue = world.data["queue"]
    queue[3], queue[9] = queue[9], queue[3]


def _chapter_lost(world: World) -> None:
    del world.data["chapters"][0]["parts"][-1]


def _begun_chapters_lost(world: World) -> None:
    """Volume 3 is begun, so its missing chapters aren't on purpose."""
    del world.data["chapters"][0]


def _length(world: World) -> None:
    world.data["timeline"]["arcs"][1]["length"] = 41


def _days_read(world: World) -> None:
    world.data["timeline"]["arcs"][0]["blocks"][0]["days"] = "1-5, 7-11, 14"


def _days_of_an_empty_block(world: World) -> None:
    line = world.tabs["Journey Timeline"][_unreached(world)]
    line += [None] * (2 - len(line))
    line[1] = "3-4"


def _days_of_no_block(world: World) -> None:
    """Gen 1 has days beside a block that gen 2 doesn't even know."""
    _days_of_an_empty_block(world)
    del world.data["timeline"]["arcs"][-1]["blocks"][-2:]


def _unreached(world: World) -> int:
    rows = world.tabs["Journey Timeline"]
    return next(i for i, row in enumerate(rows) if row and row[0] == "Volume 9")


def _volume_note(world: World) -> None:
    world.data["volumes"][1]["notes"] = "Other words"


def _row_of_his(world: World) -> None:
    side = world.tabs["Sidecontent"]
    at = next(i for i, row in enumerate(side) if row and "UMBRELLA" in str(row[0]))
    side[at][0] = "Some other name"


def _a_text_for_a_number(world: World) -> None:
    world.tabs["app_Volumes"][1][2] = "252"


SHEET: list[tuple[Plant, list[str]]] = [
    (_score, ["app_Stories · Score: 1 place, row 10"]),
    (_swapped, ["app_Stories · Character: 9 places", "app_Stories · World: 9 places"]),
    (_headings, ["app_Volumes · the headings: 2 places, rows 1, 1"]),
    (_column_more, ["app_Volumes · a column gen 2 doesn't write: 1 place"]),
    (_session_lost, ["app_Sessions · only in gen 1: 1 row, row 42", "Daily Log · only in gen 1"]),
    (_story_twice, ["app_Stories · only in gen 2: 1 row, row 8"]),
    (_note_lost, ["app_Stories · Notes: 1 place, row 6"]),
    (_status, ["app_Stories · Status: 1 place, row 9", "Sidecontent · Status: 1 place"]),
    (_day_moved, ["app_Sessions · Date: 1 place, row 42", "Daily Log · Date: 1 place, row 45"]),
    (_session_more, ["app_Sessions · only in gen 2: 1 row, row 108", "Daily Log · only in gen 2"]),
    (
        _hidden_name,
        [
            "app_Stories · Main characters, a name gen 1's sheet doesn't show: 1 place, row 3",
            "app_Stories · Main characters: 1 place, row 3",
        ],
    ),
    (
        _hidden_row,
        [
            "app_Index · only in gen 2, a name gen 1's sheet doesn't show: 1 place",
            "app_Index · only in gen 2: 1 row",
        ],
    ),
    (_v2_score_lost, ["app_Stories · v2 Score: 1 place, row 4"]),
    (_shift_lost, ["app_Stories · Shift: 1 place, row 4"]),
    (_ids_crossed, ["app_Sessions · Story Id: 1 place"]),
    (_another_order, ["app_Queue · #: 2 places", "app_Queue · in another place: 2 rows"]),
    (_chapter_lost, ["app_Chapters · only in gen 1: 1 row"]),
    (_begun_chapters_lost, ["app_Chapters · only in gen 1: 5 rows"]),
    (_length, ["Journey Timeline · Value: 1 place, row 6"]),
    (_days_read, ["Journey Timeline · Days read (arc): 1 place, row 3"]),
    (_days_of_an_empty_block, ["Journey Timeline · Days read (arc): 1 place"]),
    (_days_of_no_block, ["Journey Timeline · only in gen 1: 1 row"]),
    (_volume_note, ["app_Volumes · Notes: 1 place, row 3", "Mainline Volumes · Notes: 1 place"]),
    (_row_of_his, ["Sidecontent · only in gen 1: 1 row", "Sidecontent · only in gen 2: 1 row"]),
    (_a_text_for_a_number, ["app_Volumes · Pages: 1 place, row 2"]),
]


def _holds(told: Told, wanted: list[str]) -> None:
    assert told.code == 1
    assert re.fullmatch(r"\d+ kinds? of differences to look at", told.lines[-1])
    for one in wanted:
        assert any(line.startswith(one) for line in told.found), (one, told.found)


@pytest.mark.parametrize(("plant", "wanted"), SHEET, ids=lambda one: getattr(one, "__name__", ""))
def test_a_mistake_in_what_gen_2_works_out_is_found(
    world: World, monkeypatch: pytest.MonkeyPatch, plant: Plant, wanted: list[str]
) -> None:
    plant(world)
    told = compared(world, monkeypatch)
    _holds(told, wanted)
    # Nothing else is found but what the same mistake does in the same or a sister tab.
    tabs = {one.split(" · ")[0] for one in wanted}
    assert {one.split(" · ")[0] for one in told.found} <= tabs | {"app_Queue", "app_Chapters"}
    assert told.rows


# --- One mistake at a time: what the apps hold ------------------------------------------------


def _row(gen2: Gen2, table: str, at: int) -> dict[str, Any]:
    return gen2.rows[table][at][1]


def _value(gen2: Gen2) -> None:
    _row(gen2, "RatingValue", 7)["Value"] += Decimal("0.01")


def _columns_swapped(gen2: Gen2) -> None:
    for _, one in gen2.rows["RubricComponent"]:
        one["MinValue"], one["MaxValue"] = one["MaxValue"], one["MinValue"]


def _held_session_lost(gen2: Gen2) -> None:
    del gen2.rows["ReadingSession"][40]


def _held_story_twice(gen2: Gen2) -> None:
    gen2.rows["SideStory"].append((None, dict(_row(gen2, "SideStory", 3))))


def _held_note_lost(gen2: Gen2) -> None:
    _row(gen2, "Rating", 0)["Notes"] = None


def _held_status(gen2: Gen2) -> None:
    _row(gen2, "SideStory", 5)["Status"] = "dropped"


def _held_day(gen2: Gen2) -> None:
    _row(gen2, "ReadingSession", 40)["Date"] += dt.timedelta(days=1)


def _held_row_more(gen2: Gen2) -> None:
    gen2.rows["Rating"].append((None, {**_row(gen2, "Rating", 0), "RubricVersionId": "v9"}))


def _hidden_person(gen2: Gen2) -> None:
    one: dict[str, Any] = {"Name": "Somebody CANARY#7", "FirstVolumeId": Decimal(9)}
    gen2.rows["Character"].append((None, {**_row(gen2, "Character", 0), **one}))


def _hidden_title(gen2: Gen2) -> None:
    one = next(v for _, v in gen2.rows["ChapterEntry"] if "CANARY" in str(v["Title"]))
    one["Title"] = "Another CANARY#8"


def _story_of_a_hidden_name(gen2: Gen2) -> None:
    _row(gen2, "SideStory", 2)["FocusNote"] = f"With {HIDDEN}"


def _aliases(gen2: Gen2) -> None:
    one = next(v for _, v in gen2.rows["Character"] if v["Aliases"])
    one["Aliases"] = None


def _cover(gen2: Gen2) -> None:
    _row(gen2, "Volume", 0)["CoverFile"] = _row(gen2, "SourceBook", 0)["CoverFile"]


def _same_day_order(gen2: Gen2) -> None:
    rows = gen2.rows["ReadingSession"]
    at = next(i for i, (_, v) in enumerate(rows) if v["Date"] == rows[i + 1][1]["Date"])
    rows[at], rows[at + 1] = rows[at + 1], rows[at]


def _second_typed_title(gen2: Gen2) -> None:
    gen2.rows["Typed titles"].append((None, {"Item": "Made-up notebook"}))


def _setting(gen2: Gen2) -> None:
    _row(gen2, "AppSettings", 0)["PlanningPace"] = Decimal(12)


def _first_page(gen2: Gen2) -> None:
    """Gen 1 had none for Volume 12, and 5 is not what a new database starts with."""
    _row(gen2, "Volume", 11)["FirstTextPage"] = Decimal(5)


def _an_escaped_line(gen2: Gen2) -> None:
    one = _row(gen2, "RubricVersion", 0)
    one["Definition"] = one["Definition"].replace("\n", "_x000D_\n")


def _a_parts_code(gen2: Gen2) -> None:
    """Small letters are on purpose, any other spelling isn't."""
    one = _row(gen2, "RubricComponent", 0)
    one["Code"] = one["Code"].upper()


def _the_rubrics_text(gen2: Gen2) -> None:
    _row(gen2, "RubricVersion", 1)["Definition"] = None


DATA: list[tuple[Callable[[Gen2], None], list[str], int]] = [
    (_a_parts_code, ["RubricComponent · Code: 1 place, row 2"], 0),
    (_the_rubrics_text, ["RubricVersion · Definition: 1 place, row 3"], 0),
    (_value, ["RatingValue · Value: 1 place, row 9"], 0),
    (_columns_swapped, ["RubricComponent · MinValue: 7", "RubricComponent · MaxValue: 7"], 0),
    (_held_session_lost, ["ReadingSession · only in gen 1: 1 row, row 42"], 0),
    (_held_story_twice, ["SideStory · only in gen 2: 1 row"], 0),
    (_held_note_lost, ["Rating · Notes: 1 place, row 2"], 0),
    (_held_status, ["SideStory · Status: 1 place, row 7"], 0),
    (_held_day, ["ReadingSession · Date: 1 place, row 42"], 0),
    (_held_row_more, ["Rating · only in gen 2: 1 row"], 0),
    (_hidden_person, ["Character · only in gen 2: 1 row"], 1),
    (_hidden_title, ["ChapterEntry · Title: 1 place"], 1),
    (_story_of_a_hidden_name, ["SideStory · FocusNote: 1 place, row 4"], 0),
    (_aliases, ["Character · Aliases: 1 place"], 1),
    (_cover, ["Volume · CoverFile: 1 place, row 2"], 0),
    (_same_day_order, ["ReadingSession · in another place: 1 row"], 0),
    (_second_typed_title, ["Typed titles · only in gen 2: 1 row"], 1),
    (_setting, ["AppSettings · PlanningPace: 1 place, row 2"], 0),
    (_first_page, ["Volume · FirstTextPage: 1 place, row 13"], 0),
    (_an_escaped_line, ["RubricVersion · Definition: 1 place, row 2"], 0),
]


@pytest.mark.parametrize(
    ("plant", "wanted", "counted"), DATA, ids=lambda one: getattr(one, "__name__", "")
)
def test_a_mistake_in_what_gen_2_holds_is_found(
    world: World,
    monkeypatch: pytest.MonkeyPatch,
    plant: Callable[[Gen2], None],
    wanted: list[str],
    counted: int,
) -> None:
    world.change_gen2 = plant
    told = compared(world, monkeypatch)
    _holds(told, wanted)
    assert {one.split(" · ")[0] for one in told.found} == {one.split(" · ")[0] for one in wanted}
    # What may be hidden is in no file, only counted.
    assert any("only counted" in line for line in told.lines) == bool(counted)
    assert bool(told.rows) != bool(counted)


def test_the_file_has_both_values(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    _score(world)
    world.change_gen2 = _held_status
    rows = compared(world, monkeypatch).rows
    name, other = _story(world, 6)["name"], _story(world, 5)["name"]
    assert ("sheet", "app_Stories", "Score", "10", name, "5.55", "5.56") in rows
    assert ("data", "SideStory", "Status", "7", other, "bypassed", "dropped") in rows


def test_a_name_he_has_not_met_is_covered(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    _hidden_name(world)
    world.change_gen2 = _story_of_a_hidden_name
    rows = compared(world, monkeypatch).rows
    assert [row[-1] for row in rows] == ["(a name gen 1's sheet doesn't show)"] * 2


# --- Do the files belong together? -----------------------------------------------------------


def _other_day(world: World) -> None:
    world.data["meta"]["today"] += 1


def _older_backup(world: World) -> None:
    world.tabs["app_Meta"][1][1] = "10 Dec 2026, 23:50"


def _other_count(world: World) -> None:
    world.counts = {name: len(rows) for name, rows in world.tables.items()} | {"SideStory": 15}


def _older_excel(world: World) -> None:
    world.tables["ReadingSession"].pop()


@pytest.mark.parametrize(
    ("plant", "words"),
    [
        (_other_day, "Journey day today in the sheet and in gen 2"),
        (_older_backup, "The sheet is from 2026-12-10, the backup from 2026-12-11"),
        (_other_count, "Rows of sidestory in the backup and in the Excel file: 15 and 16"),
        (_older_excel, "Sessions in the sheet and in the Excel file: 106 and 105"),
    ],
)
def test_files_of_different_days_are_told(
    world: World, monkeypatch: pytest.MonkeyPatch, plant: Plant, words: str
) -> None:
    plant(world)
    told = compared(world, monkeypatch)
    assert told.code == 1
    assert "The files don't belong together:" in told.lines
    assert words in told.text


# --- Gen 1's columns nobody has named -----------------------------------------------------


def test_nothing_of_gen_1_is_left_out_in_silence(
    world: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    world.tables["SideStory"][0]["Mood"] = "made-up"
    world.tables["Mood"] = [{"Id": 1}]
    told = compared(world, monkeypatch)
    assert told.found == [
        "SideStory · Mood, a column nobody has named: 1 place",
        "Mood · a table nobody has named: 1 place",
    ]


# --- It never says that everything matches when it has read nothing ---------------------------


def _empty_tab(world: World) -> None:
    del world.tabs["app_Queue"][1:]


def _no_tab(world: World) -> None:
    del world.tabs["Sidecontent"]


def _moved_heading(world: World) -> None:
    world.tabs["Mainline Volumes"][0][1] = "Something"


def _empty_table(world: World) -> None:
    del world.tables["Rating"][:]
    world.tables["Rating"].append(
        dict.fromkeys(("Id", "SideStoryId", "RubricVersionId", "RatedOn", "Notes"))
    )


def _no_table(world: World) -> None:
    del world.tables["QueueItem"]


def _no_column(world: World) -> None:
    for row in world.tables["SideStory"]:
        del row["Status"]


def _bad_cell(world: World) -> None:
    world.tables["SideStory"][1]["Pages"] = "many CANARY"


def _to_nowhere(world: World) -> None:
    world.tables["Rating"][2]["SideStoryId"] = 999


def _no_cover(world: World) -> None:
    world.tables["Volume"][0]["CoverFile"] = "CANARY.webp"


@pytest.mark.parametrize(
    ("plant", "last"),
    [
        (_empty_tab, "Stopped: compare.nothing_read (app_Queue)"),
        (_no_tab, "Stopped: compare.tab_missing (Sidecontent)"),
        (_moved_heading, "Stopped: sheet.header_mainline_volumes"),
        (_empty_table, "Stopped: compare.nothing_read (Rating)"),
        (_no_table, "Stopped: compare.table_missing (QueueItem)"),
        (_no_column, "Stopped: compare.column_missing (SideStory, Status)"),
        (_bad_cell, "Stopped: compare.bad_cell (SideStory, row 3, Pages)"),
        (_to_nowhere, "Stopped: compare.points_nowhere (Rating, row 4, SideStoryId)"),
        (_no_cover, "Stopped: compare.file_missing (Volume, row 2, CoverFile)"),
    ],
)
def test_what_it_cannot_read_stops_it(
    world: World, monkeypatch: pytest.MonkeyPatch, plant: Plant, last: str
) -> None:
    plant(world)
    world.write()
    monkeypatch.setattr(world, "gen2", lambda: World.right(world.folder).gen2)
    told = compared(world, monkeypatch)
    assert (told.code, told.lines[-1]) == (1, last)


def test_the_files_it_needs(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    world.write()
    gen1 = world.folder / "gen1"
    (gen1 / "older.xlsx").write_bytes((gen1 / "made-up.xlsx").read_bytes())
    (world.folder / "sheet" / "~$made-up-sheet.xlsx").write_bytes(b"open in Excel")
    told = compared(world, monkeypatch)
    assert re.fullmatch(r"Stopped: compare\.not_one_file \(.*gen1, \.xlsx: 2\)", told.lines[-1])
    assert compared(world, monkeypatch, xlsx_name="made-up.xlsx").code == 0
    assert compared(world, monkeypatch, xlsx_name="none.xlsx").code == 1
    (gen1 / "older.xlsx").unlink()
    (gen1 / "made-up.zip").write_bytes(b"no zip")
    told = compared(world, monkeypatch)
    assert told.lines[-1] == "Stopped: compare.unreadable_backup"
    (world.folder / "sheet" / "made-up-sheet.xlsx").write_bytes(b"no book")
    told = compared(world, monkeypatch)
    assert told.lines[-1] == "Stopped: compare.unreadable_file"


def test_an_app_or_a_database_that_does_not_answer(
    world: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    world.write()
    asked = Asked(world.folder / "sheet", world.folder / "gen1", world.folder / "out")
    lines: list[str] = []

    def silent() -> dict[str, Any]:
        raise ApiError("api.unreachable")

    assert run(asked, silent, "", lines.append) == 1
    assert lines[-1] == "Stopped: api.unreachable"
    assert run(asked, lambda: world.data, "", lines.append) == 1
    assert lines[-1] == "Stopped: compare.no_database"
    with pytest.raises(CompareError, match=r"^compare\.database \(no answer\)$"):
        read_gen2("postgresql://nobody:CANARY@127.0.0.1:1/nothing")

    def broken(_: str) -> Gen2:
        raise KeyError("CANARY")

    monkeypatch.setattr(command, "read_gen2", broken)
    assert run(asked, lambda: world.data, "", lines.append) == 1
    assert lines[-1] == "Stopped: compare.unexpected (gen 2's database, KeyError)"


# --- What the reference loader and the library add ------------------------------------------


def _loaded(gen2: Gen2) -> None:
    """The loader ran after the move: a new name, another name, a parked map."""
    person = {**_row(gen2, "Character", 0), "Name": HIDDEN + " the second", "Aliases": None}
    gen2.rows["Character"].append((None, person))
    gen2.loader_names["character", str(person["Name"])] = 9
    one = next(v for _, v in gen2.rows["Character"] if v["Aliases"])
    one["Aliases"] = (*cast("tuple[str, ...]", one["Aliases"]), LOADED_ALIAS)
    gen2.loader_aliases.add(("character", str(one["Name"]), LOADED_ALIAS))
    gen2.rows["ChapterMap"].append((None, {**_row(gen2, "ChapterMap", 0), "ResearchKey": "new"}))
    gen2.rows["ChapterEntry"].append(
        (None, {**_row(gen2, "ChapterEntry", 0), "ResearchKey": "new"})
    )
    gen2.loader_maps.add("new")


def test_what_the_loader_adds_is_on_purpose(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    world.change_gen2 = _loaded
    alias = next(one for one in world.data["index"] if one["aliases"])
    alias["aliases"].append(LOADED_ALIAS)
    assert compared(world, monkeypatch).lines[-1] == "Everything matches"


def _loaded_row(world: World, first: int) -> None:
    world.data["index"].append(
        {"kind": "Character", "name": "Zed Marrow", "aliases": [], "stories": []}
    )

    def change(gen2: Gen2) -> None:
        gen2.loader_names["character", "Zed Marrow"] = first
        gen2.rows["Character"].append(
            (None, {**_row(gen2, "Character", 0), "Name": "Zed Marrow", "Aliases": None})
        )

    world.change_gen2 = change


@pytest.mark.parametrize(("first", "code"), [(6, 0), (7, 1)])
def test_a_loaded_name_shows_only_once_its_volume_is_read(
    world: World, monkeypatch: pytest.MonkeyPatch, first: int, code: int
) -> None:
    """A name of a later volume in the sheet's tab is no matter of the loader's."""
    _loaded_row(world, first)
    assert compared(world, monkeypatch).code == code


def test_an_alias_from_nowhere_or_a_lost_one_is_wrong(
    world: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    alias = next(one for one in world.data["index"] if one["aliases"])
    alias["aliases"][:] = [LOADED_ALIAS]
    world.change_gen2 = _loaded
    _holds(compared(world, monkeypatch), ["app_Index · Aliases"])


@pytest.mark.parametrize("linked", [True, False])
def test_chapters_from_the_library(
    world: World, monkeypatch: pytest.MonkeyPatch, linked: bool
) -> None:
    story = _story(world, 11)
    part = {"kind": "Chapter", "chapter": 1, "name": "Chapter 1", "title": "Made-up"}
    world.data["chapters"].append(
        {"book": story["name"], "type": "Side story", "story": story["id"], "map": "x",
         "parts": [part]}
    )  # fmt: skip
    if linked:
        world.change_gen2 = lambda gen2: gen2.library.add(story["name"].casefold())
    assert compared(world, monkeypatch).code == (0 if linked else 1)


# --- The file of rules ---------------------------------------------------------------------


def test_every_rule_has_its_place_and_its_reason(world: World) -> None:
    from rezero_jobs.compare.purpose import Facts

    rules = OnPurpose(Facts()).rules
    assert {rule.case for rule in rules} == set(CASES)
    columns = {f"{name} · {one}" for name, shape in SHAPES.items() for one in shape.columns}
    columns |= {f"{tab.name} · {one}" for tab in app_tabs(world.data) for one in tab.header}
    names = {place.split(" · ")[0] for place in columns}
    columns |= {f"{name} · only in gen {n}" for name in names for n in (1, 2)}
    for rule in rules:
        assert rule.why.endswith(".")
        assert rule.case == "not-moved" or rule.where in columns, rule.where
    # The same place twice needs two different cases.
    assert len({(rule.where, rule.case) for rule in rules}) == len(rules)
    with pytest.raises(CompareError, match="bad_rule"):
        OnPurpose(Facts(), "| app_Stories · Score | whatever | Because. |")
