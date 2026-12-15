"""Nothing a cell holds ever reaches the screen, a file or a log (D8; phase 21).

Every error path is fed a cell holding a CANARY# value, and everything the tool
prints and writes is searched for the marker.
"""

from __future__ import annotations

import sys
from datetime import datetime
from pathlib import Path

import pytest

from rezero_move import cli, fake, pipeline, report, safe, seeds, workbook
from rezero_move.safe import MoveError

from .conftest import counter_ids, replace_in_zip, write

BAD = "CANARY#777 junk"


def run_cli(
    capsys: pytest.CaptureFixture[str], folder: Path, tmp_path: Path, *extra: str
) -> tuple[int, str]:
    code = cli.main(["run", str(folder), "--report-dir", str(tmp_path / "reports"), *extra])
    captured = capsys.readouterr()
    return code, captured.out + captured.err


def nothing_leaked(tmp_path: Path, output: str) -> None:
    assert safe.CANARY not in output
    assert "output.blocked" not in output
    for path in tmp_path.rglob("report-*.txt"):
        assert safe.CANARY not in path.read_text(encoding="utf-8")


@pytest.mark.parametrize(
    ("table", "column", "code"),
    [
        ("Volume", "Pages", "value.not_int"),
        ("SideStory", "ConfirmedAt", "value.not_timestamp"),
        ("ReadingSession", "Date", "value.not_date"),
        ("RatingValue", "Value", "value.not_decimal"),
        ("AppSettings", "ShowAllCovers", "value.not_bool"),
        ("SideStory", "Status", "value.unknown_word"),
    ],
)
def test_a_bad_cell_is_a_code_and_never_quoted(
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
    world: fake.World,
    table: str,
    column: str,
    code: str,
) -> None:
    world[table][0][column] = BAD
    folder = write(tmp_path, world)
    status, output = run_cli(capsys, folder, tmp_path)
    assert status == 2
    assert f"move: {code} table={table}" in output
    nothing_leaked(tmp_path, output)


def test_a_missing_column_names_the_column_and_nothing_else(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], world: fake.World
) -> None:
    for row in world["Volume"]:
        row["Notes"] = BAD
        del row["Number"]
    status, output = run_cli(capsys, write(tmp_path, world), tmp_path)
    assert status == 2
    assert "move: shape.column_missing table=Volume column=Number" in output
    nothing_leaked(tmp_path, output)


def test_an_unreadable_workbook_is_one_code(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], backup: Path
) -> None:
    (backup / "rezerodb-2026-12-14.xlsx").write_bytes(f"{BAD} is not a workbook".encode())
    status, output = run_cli(capsys, backup, tmp_path)
    assert status == 2
    assert "move: file.unreadable_workbook" in output
    nothing_leaked(tmp_path, output)


def test_an_unreadable_backup_zip_is_one_code(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], backup: Path
) -> None:
    next(backup.glob("*.zip")).write_bytes(f"{BAD}".encode())
    status, output = run_cli(capsys, backup, tmp_path)
    assert status == 2
    assert "move: file.unreadable_backup" in output
    nothing_leaked(tmp_path, output)


def test_backup_json_that_is_not_json_is_one_code(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], backup: Path
) -> None:
    import zipfile

    archive = next(backup.glob("*.zip"))
    with zipfile.ZipFile(archive, "w") as bundle:
        bundle.writestr("backup.json", f"{{ {BAD} ")
    status, output = run_cli(capsys, backup, tmp_path)
    assert status == 2
    assert "move: file.unreadable_backup" in output
    nothing_leaked(tmp_path, output)


def test_a_count_that_disagrees_gives_a_report_with_numbers_only(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], world: fake.World
) -> None:
    folder = write(tmp_path, world)
    archive, _ = folder.glob("*.zip"), None
    import json
    import zipfile

    path = next(archive)
    with zipfile.ZipFile(path) as bundle:
        document = json.loads(bundle.read("backup.json"))
    document["tables"]["SideStory"] = 99
    with zipfile.ZipFile(path, "w") as bundle:
        bundle.writestr("backup.json", json.dumps(document))
    status, output = run_cli(capsys, folder, tmp_path)
    assert status == 1
    assert "SideStory" in output
    assert "Excel and backup.json disagree" in output
    assert "FAIL" in output
    nothing_leaked(tmp_path, output)
    assert len(list((tmp_path / "reports").glob("report-*.txt"))) == 1


def test_an_unexpected_error_prints_only_its_class_and_the_stage(
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
    backup: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def boom(*_args: object, **_kwargs: object) -> None:
        raise KeyError(f"{BAD} is the key")

    monkeypatch.setattr(pipeline, "read_inputs", boom)
    status, output = run_cli(capsys, backup, tmp_path)
    assert status == 3
    assert output.strip() == "error.unexpected stage=read type=KeyError"


def test_an_uncaught_crash_prints_a_line_not_a_traceback(
    capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(sys, "excepthook", sys.excepthook)  # put it back afterwards
    safe.install_excepthook()
    safe.stage("translate")
    sys.excepthook(ValueError, ValueError(BAD), None)
    err = capsys.readouterr().err
    assert err.strip() == "error.unexpected stage=translate type=ValueError"


def test_the_printer_refuses_a_canary(capsys: pytest.CaptureFixture[str]) -> None:
    safe.say(f"a name {BAD}")
    safe.say_error(f"a name {BAD}")
    captured = capsys.readouterr()
    assert captured.out == ""
    assert safe.CANARY not in captured.err
    assert "output.blocked" in captured.err


def test_the_error_text_is_only_codes_and_places() -> None:
    error = MoveError("value.not_int", "Volume", 5, "Pages")
    assert str(error) == "value.not_int table=Volume row=5 column=Pages"
    assert str(MoveError("db.23505", "work", None, None, "work_title_key")) == (
        "db.23505 table=work constraint=work_title_key"
    )


def test_a_translation_error_in_the_report_holds_no_value(
    tmp_path: Path, world: fake.World
) -> None:
    world["SideStoryLocation"][0]["LocationId"] = BAD
    world["SideStory"][0]["Camp"] = BAD
    inputs = pipeline.read_inputs(write(tmp_path, world))
    _, rep = pipeline.plan_and_report(inputs, seeds.standard(counter_ids()), counter_ids())
    text = report.render(rep)
    assert rep.error.startswith("seed.unknown table=SideStory")
    assert safe.CANARY not in text
    assert "FAIL: seed.unknown" in text


def test_a_clean_run_report_and_inspection_hold_no_canary(backup: Path) -> None:
    inputs = pipeline.read_inputs(backup)
    _, rep = pipeline.plan_and_report(inputs, seeds.standard(counter_ids()), counter_ids())
    assert rep.passed
    assert safe.CANARY not in report.render(rep)
    from rezero_move import survey

    inspection = survey.inspect(backup)
    assert safe.CANARY not in inspection
    assert "SideStory: 12 rows" in inspection
    assert "Shape OK" in inspection
    # The sheets hold canaries (the made-up hidden names); the counts of types don't show them.
    assert any(safe.CANARY in str(cell) for cell in _every_cell(backup))


def _every_cell(folder: Path) -> list[object]:
    cells: list[object] = []
    for sheet in workbook.open_sheets(next(folder.glob("*.xlsx"))).values():
        for _, values in sheet.rows:
            cells.extend(v for v in values if isinstance(v, str))
    return cells


def test_nothing_in_the_fake_world_is_a_real_date_in_the_future() -> None:
    world, _ = fake.make_world()
    assert all(
        isinstance(row["StartedAt"], datetime) and row["StartedAt"].year == 2026
        for row in world["SyncRun"]
    )


@pytest.mark.parametrize(
    ("entry", "data", "code", "where"),
    [
        ("covers/cover-0001.webp", None, "files.missing", "table=Volume row=2 column=CoverFile"),
        ("covers/cover-0001.webp", b"", "files.empty", "table=Volume row=2 column=CoverFile"),
        (
            "files/abc.pdf",
            f"{BAD} not a document".encode(),
            "files.type_not_allowed",
            "table=StoryFile row=2 column=StoredName",
        ),
    ],
)
def test_a_file_problem_is_a_code_a_row_and_never_a_name(
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
    backup: Path,
    entry: str,
    data: bytes | None,
    code: str,
    where: str,
) -> None:
    replace_in_zip(next(backup.glob("*.zip")), entry, data)
    status, output = run_cli(capsys, backup, tmp_path)
    assert status == 2
    assert f"move: {code} {where}" in output
    assert "cover-0001" not in output
    assert "abc.pdf" not in output
    nothing_leaked(tmp_path, output)


def test_a_cell_naming_a_file_with_a_canary_is_never_echoed(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], world: fake.World
) -> None:
    world["SideStory"][0]["CoverFile"] = f"{BAD}.webp"
    folder = tmp_path / "named"
    archive, _ = fake.write_backup(folder, world)
    replace_in_zip(archive, f"covers/{BAD}.webp", None)
    status, output = run_cli(capsys, folder, tmp_path)
    assert status == 2
    assert "move: files.missing table=SideStory row=2 column=CoverFile" in output
    nothing_leaked(tmp_path, output)


def test_a_crash_in_the_file_step_prints_a_stage_and_a_class(
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
    backup: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from rezero_move import files

    def boom(*_args: object, **_kwargs: object) -> None:
        raise KeyError(f"{BAD} is a file name")

    monkeypatch.setattr(files, "read_files", boom)
    status, output = run_cli(capsys, backup, tmp_path)
    assert status == 3
    assert output.strip() == "error.unexpected stage=files type=KeyError"


def test_the_inspection_says_how_many_files_the_rows_name_and_none_of_their_names(
    backup: Path,
) -> None:
    from rezero_move import survey

    inspection = survey.inspect(backup)
    assert "files the rows name: 5 (each found in the zip" in inspection
    assert "entries no row names: 1" in inspection
    assert safe.CANARY not in inspection
    assert "cover-0001" not in inspection
