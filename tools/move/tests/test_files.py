"""Finding and reading the backup: its zip, its Excel download, backup.json's counts."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from rezero_move import fake, shape, workbook
from rezero_move.safe import MoveError


def test_the_made_up_backup_is_in_the_real_shape(backup: Path) -> None:
    archive, xlsx = workbook.find_files(backup, None, None)
    counts = workbook.table_counts(workbook.read_backup_json(archive))
    _, excel = workbook.read_gen1(xlsx)
    assert counts == excel  # backup.json and the Excel download agree
    assert counts["sidestory"] == 12
    assert workbook.zip_entry_counts(archive) == {"covers": 5, "files": 1}


def test_every_table_in_the_made_up_world_is_a_sheet() -> None:
    world, _ = fake.make_world()
    assert set(shape.TABLES) | set(shape.COUNT_ONLY) == set(world)


def test_an_empty_folder_or_two_files_is_refused(tmp_path: Path, backup: Path) -> None:
    with pytest.raises(MoveError) as caught:
        workbook.find_files(tmp_path / "nowhere", None, None)
    assert caught.value.code == "file.folder_missing"
    empty = tmp_path / "empty"
    empty.mkdir()
    with pytest.raises(MoveError) as caught:
        workbook.find_files(empty, None, None)
    assert caught.value.code == "file.zip_not_one"
    (backup / "second.zip").write_bytes(b"")
    with pytest.raises(MoveError) as caught:
        workbook.find_files(backup, None, None)
    assert caught.value.code == "file.zip_not_one"
    archive, _ = workbook.find_files(backup, next(backup.glob("rezero*.zip")).name, None)
    assert archive.name.startswith("rezero")


def test_counts_in_a_list_of_objects_are_found_too() -> None:
    document = {"tables": [{"name": "Arc", "rows": 10}, {"name": "Volume", "rows": 46},
                           {"name": "SideStory", "rows": 106}]}  # fmt: skip
    assert workbook.table_counts(document) == {"arc": 10, "volume": 46, "sidestory": 106}


def test_counts_under_another_key_are_found() -> None:
    document = {"kind": "daily", "rowCounts": {"Arc": 10, "Volume": 46}, "covers": 45}
    assert workbook.table_counts(document) == {"arc": 10, "volume": 46}


def test_a_backup_json_with_no_counts_is_one_code() -> None:
    with pytest.raises(MoveError) as caught:
        workbook.table_counts({"kind": "daily", "files": 1})
    assert caught.value.code == "file.backup_counts_not_found"


def test_backup_json_may_start_with_a_byte_order_mark(backup: Path) -> None:
    import zipfile

    archive = next(backup.glob("*.zip"))
    with zipfile.ZipFile(archive) as bundle:
        document = json.loads(bundle.read("backup.json"))
    with zipfile.ZipFile(archive, "w") as bundle:
        bundle.writestr("backup.json", "﻿" + json.dumps(document))
    assert workbook.table_counts(workbook.read_backup_json(archive))["arc"] == 10


def test_blank_rows_in_a_sheet_are_not_counted(tmp_path: Path, world: fake.World) -> None:
    world["Arc"].append({"Id": None, "Number": None, "Name": None})
    folder = tmp_path / "blank"
    fake.write_backup(folder, world)
    _, counts = workbook.read_gen1(next(folder.glob("*.xlsx")))
    assert counts["arc"] == 10


def test_the_shape_list_parses_and_has_a_first_name_for_every_column() -> None:
    for table in shape.TABLES:
        for col in shape.columns(table):
            assert col.name == col.names[0]
            assert col.kind in {"id", "ref", "int", "dec", "text", "date", "ts", "bool", "enum"}
            assert (col.kind in {"ref", "enum"}) == (col.target is not None)
            if col.kind == "enum":
                assert col.target in shape.ENUMS
            if col.kind == "ref":
                assert col.target in shape.TABLES


def test_an_enum_word_is_found_whatever_its_case_and_spacing() -> None:
    assert shape.enum_value("period_kind", "IF route") == "if_route"
    assert shape.enum_value("session_kind", "Side content") == "side_content"
    assert shape.enum_value("status", "Nonsense") is None
