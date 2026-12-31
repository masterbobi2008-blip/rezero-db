"""The comparison on a real move (phase 74.1), in CI only: a made-up gen 1 went through
``tools/move`` into a database of its own, and the app runs on it. It must match; then the
database is changed one mistake at a time, and each must be found."""

from __future__ import annotations

import datetime as dt
import os
import re
from pathlib import Path
from typing import cast

import psycopg
import pytest
from gen1 import old_tabs, write_book

from rezero_jobs.__main__ import main
from rezero_jobs.api import Api

pytestmark = pytest.mark.db

NAMES = ("OWNER_URL", "READER_URL", "FOLDER", "API", "KEY_FILE")


class Moved:
    def __init__(self, given: dict[str, str], folder: Path) -> None:
        self.given, self.sheet, self.out = given, folder / "sheet", folder / "out"
        self.sheet.mkdir()
        key = Path(given["KEY_FILE"]).read_text().strip()
        data = Api(given["API"], key).data()
        # Gen 1's sheet as it would be: the same day as its backup.
        write_book(self.sheet / "sheet.xlsx", old_tabs(data, pushed="14 Dec 2026, 14:00"))
        self.env = {
            "JOBS_API_URL": given["API"],
            "JOBS_API_KEY": key,
            "BACKUP_DATABASE_URL": given["READER_URL"],
            "MOVE_PRODUCTION_HOST": "made-up-live.example.com",
        }

    def compare(self) -> int:
        folders = ("--sheet", self.sheet, "--gen1", self.given["FOLDER"], "--out", self.out)
        return main(["compare", *map(str, folders)])


@pytest.fixture(scope="module")
def moved(tmp_path_factory: pytest.TempPathFactory) -> Moved:
    given = {name: os.environ.get(f"TEST_MOVED_{name}", "") for name in NAMES}
    if not all(given.values()):
        if os.environ.get("REQUIRE_DATABASE") == "1":
            pytest.fail("the moved database isn't there (TEST_MOVED_…)")
        pytest.skip("no test database")
    return Moved(given, tmp_path_factory.mktemp("moved"))


@pytest.fixture(autouse=True)
def settings(moved: Moved, monkeypatch: pytest.MonkeyPatch) -> None:
    for name, value in moved.env.items():
        monkeypatch.setenv(name, value)


def test_a_real_move_matches(moved: Moved, capsys: pytest.CaptureFixture[str]) -> None:
    code = moved.compare()
    said = capsys.readouterr().out
    assert said.splitlines()[-1] == "Everything matches", said
    assert code == 0
    assert "CANARY" not in said
    assert not list(moved.out.glob("*.xlsx"))


@pytest.mark.parametrize(
    ("change", "undo", "wanted"),
    [
        (
            "UPDATE core.rating_value SET value = value + 0.01 WHERE id = (SELECT v.id"
            " FROM core.rating_value v JOIN core.rubric_component c ON c.id = v.component_id"
            " WHERE c.code = 'character' ORDER BY v.id LIMIT 1) RETURNING id",
            "UPDATE core.rating_value SET value = value - 0.01 WHERE id = %s",
            ["RatingValue · Value: 1 place", "app_Stories · Character: 1 place"],
        ),
        (
            "UPDATE core.reading_session SET deleted_at = now() WHERE id = (SELECT id"
            " FROM core.reading_session ORDER BY session_date, id LIMIT 1) RETURNING id",
            "UPDATE core.reading_session SET deleted_at = NULL WHERE id = %s",
            ["ReadingSession · only in gen 1: 1 row", "app_Sessions · only in gen 1: 1 row"],
        ),
        (
            "UPDATE core.reading_session SET session_date = session_date + 1 WHERE id = (SELECT id"
            " FROM core.reading_session ORDER BY session_date, id LIMIT 1) RETURNING id",
            "UPDATE core.reading_session SET session_date = session_date - 1 WHERE id = %s",
            ["ReadingSession · Date: 1 place", "Daily Log · Date: 1 place"],
        ),
    ],
    ids=["a value", "a session", "a day"],
)
def test_a_mistake_in_the_database_is_found(
    moved: Moved, capsys: pytest.CaptureFixture[str], change: str, undo: str, wanted: list[str]
) -> None:
    with psycopg.connect(moved.given["OWNER_URL"], autocommit=True) as owner:
        row = owner.execute(change.encode()).fetchone()
        assert row is not None
        try:
            code = moved.compare()
        finally:
            owner.execute(undo.encode(), cast("tuple[object]", row))
    said = capsys.readouterr().out
    assert code == 1
    assert re.fullmatch(r"\d+ kinds of differences to look at", said.splitlines()[-1])
    for one in wanted:
        assert f"  {one}" in said, said
    assert "CANARY" not in said
    written = list(moved.out.glob(f"*{dt.datetime.now(dt.UTC).year}*.xlsx"))
    assert written
    for path in written:
        path.unlink()


def test_it_matches_again(moved: Moved) -> None:
    assert moved.compare() == 0
