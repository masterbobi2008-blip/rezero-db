"""The backup (phase 73): what is in it, what is never in it, and what may be deleted."""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import zipfile
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import psycopg
import pytest

from rezero_jobs import backup
from rezero_jobs.api import Api
from rezero_jobs.backup import About, BackupError, Made, back_up, environment, make
from rezero_jobs.blob import BlobError

ROOT = Path(__file__).parents[2]
CLAIM = {"claim": "a-claim", "startedAt": "2026-12-30T23:05:12Z", "app": "0.73"}
NEW = "backups/dev/20261230T230512Z-daily.zip"
MADE = Made(b"a made-up zip", tables=36, rows=5210, files=3)


class Go(Api):
    """The Go API's side of a backup."""

    def __init__(self, remove: list[Any] | None = None) -> None:
        super().__init__("https://made-up.vercel.app", "k" * 40)
        self.remove = remove or []
        self.ended: list[dict[str, Any]] = []

    def finish_backup(self, result: Any) -> dict[str, Any]:
        self.ended.append(dict(result))
        return {"remove": self.remove}


class Shelf:
    """A store in memory."""

    def __init__(self, files: dict[str, int] | None = None, lasting: bool = True) -> None:
        self.files = dict(files or {})
        self.lasting = lasting
        self.refuses = False

    def sizes(self) -> dict[str, int]:
        return dict(self.files)

    def put(self, pathname: str, data: bytes) -> None:
        if self.refuses:
            raise BlobError("blob.http_500")
        self.files[pathname] = len(data)

    def delete(self, pathname: str) -> None:
        del self.files[pathname]

    def stream(self, pathname: str) -> tuple[int, Iterator[bytes]] | None:
        raise AssertionError(pathname)


def _run(go: Go, shelf: Shelf, made: Made = MADE) -> str | None:
    return back_up(go, shelf, lambda _: made, CLAIM, "daily", "dev")


def test_a_backup_is_stored_and_told() -> None:
    old = "backups/dev/20261201T230500Z-daily.zip"
    others = {"backups/production/20261201T230500Z-daily.zip": 5, "gen1/cover/a.jpg": 7}
    go, shelf = Go(remove=[old]), Shelf({old: 9, **others})
    assert _run(go, shelf) is None
    assert go.ended == [
        {
            "claim": "a-claim",
            "name": NEW,
            "size": len(MADE.data),
            "sha256": hashlib.sha256(MADE.data).hexdigest(),
            "tables": 36,
            "rows": 5210,
            "files": 3,
            "stored": [old, NEW],
        }
    ]
    assert shelf.files == {NEW: len(MADE.data), **others}


@pytest.mark.parametrize(
    "asked",
    [
        NEW,
        "backups/production/20261201T230500Z-daily.zip",
        "backups/dev/20261202T100000Z-manual.zip",
        "backups/dev/20260101T230500Z-daily.zip",  # not in the store
        "gen1/cover/a.jpg",
        "backups/dev/../../gen1/cover/a.jpg",
        None,
        7,
    ],
)
def test_nothing_else_is_ever_deleted(asked: Any) -> None:
    """Whatever the answer says."""
    held = {
        "backups/production/20261201T230500Z-daily.zip": 1,
        "backups/dev/20261202T100000Z-manual.zip": 1,
        "gen1/cover/a.jpg": 1,
    }
    go, shelf = Go(remove=[asked]), Shelf(held)
    assert _run(go, shelf) is None
    assert shelf.files == {**held, NEW: len(MADE.data)}


def test_a_full_store_gets_no_backup() -> None:
    go, shelf = Go(), Shelf({"up/large": backup.STORE_LIMIT - 5})
    assert _run(go, shelf) == "backup.store_full"
    assert go.ended == [{"claim": "a-claim", "code": "backup.store_full"}]
    assert NEW not in shelf.files


def test_a_store_that_fails_is_told_by_its_code() -> None:
    go, shelf = Go(), Shelf()
    shelf.refuses = True
    assert _run(go, shelf) == "blob.http_500"
    assert go.ended == [{"claim": "a-claim", "code": "blob.http_500"}]


def test_what_nobody_thought_of_keeps_its_text() -> None:
    def broken(_: About) -> Made:
        raise ValueError("a row's own words")

    go = Go()
    assert back_up(go, Shelf(), broken, CLAIM, "manual", "dev") == "backup.unexpected"
    assert go.ended == [{"claim": "a-claim", "code": "backup.unexpected"}]


def test_a_store_that_keeps_nothing_says_nothing_of_the_rest() -> None:
    go = Go()
    assert _run(go, Shelf(lasting=False)) is None
    assert "stored" not in go.ended[0]


def test_whose_backups_they_are() -> None:
    assert environment({}) == "dev"
    assert environment({"VERCEL": "1", "VERCEL_ENV": "production"}) == "production"
    assert environment({"VERCEL": "1", "VERCEL_ENV": "preview"}) == "preview"
    assert environment({"VERCEL": "1"}) == "dev"
    summer = datetime(2026, 7, 1, 1, 5, 9, tzinfo=UTC)
    assert About("manual", "dev", summer, "1").name == "backups/dev/20260701T010509Z-manual.zip"


def test_the_tables_are_the_databases_own() -> None:
    """The list here is the one the Go code keeps in step with the migrations."""
    text = (ROOT / "server/internal/database/database.go").read_text(encoding="utf-8")
    listed = re.findall(r'^\t\{"(\w+)", "(\w+)", (?:true|false)\},', text, re.MULTILINE)
    assert listed
    assert sorted(f"{area}.{name}" for area, name in listed if area != "auth") == sorted(
        backup.TABLES
    )
    assert not any(name.startswith("auth.") for name in backup.TABLES)


# --- Against a database: CI's own, with the made-up data ------------------------------------

db = pytest.mark.db


@pytest.fixture(scope="session")
def urls() -> tuple[str, str]:
    """The owner's address and that of rezero_backup."""
    owner, reader = (os.environ.get(f"TEST_BACKUP_{one}_URL", "") for one in ("OWNER", "READER"))
    if not owner or not reader:
        if os.environ.get("REQUIRE_DATABASE") == "1":
            pytest.fail("TEST_BACKUP_OWNER_URL and TEST_BACKUP_READER_URL are not set")
        pytest.skip("no test database")
    return owner, reader


ABOUT = About("daily", "dev", datetime(2026, 12, 30, 23, 5, 12, tzinfo=UTC), "0.73")
SHEET = "made-up-sheet-0123456789-abcdefghijklmnop"


@db
def test_every_row_is_in_it(urls: tuple[str, str]) -> None:
    owner, reader = urls
    with psycopg.connect(owner, autocommit=True) as conn:
        conn.execute(
            "UPDATE sheet.link SET spreadsheet_id = %s, title = 'A made-up title',"
            " linked_at = now()",
            (SHEET,),
        )
        conn.execute("INSERT INTO ops.backup (kind) VALUES ('manual')")
        try:
            made = make(reader, ABOUT)
        finally:
            conn.execute("DELETE FROM ops.backup")
            conn.execute(
                "UPDATE sheet.link SET spreadsheet_id = NULL, title = NULL, linked_at = NULL"
            )
        zipped = zipfile.ZipFile(io.BytesIO(made.data))
        assert zipped.testzip() is None
        head = json.loads(zipped.read("backup.json"))
        assert zipped.namelist()[0] == "DO-NOT-OPEN.txt"
        assert (head["format"], head["kind"], head["environment"]) == (1, "daily", "dev")
        assert head["app"] == "0.73"
        assert head["startedAt"] == "2026-12-30T23:05:12+00:00"
        assert head["counters"]["core.change_seq"]["last"] > 0
        listed = {one["name"]: one for one in head["tables"]}
        assert set(listed) == set(backup.TABLES)
        assert len(zipped.namelist()) == len(backup.TABLES) + 2
        rows = 0
        for name, one in listed.items():
            data = zipped.read(f"tables/{name}.jsonl")
            lines = data.split(b"\n")[:-1]
            count = conn.execute(f"SELECT count(*) FROM {name}".encode()).fetchone()  # noqa: S608
            assert count is not None
            assert len(lines) == one["rows"] == count[0], name
            assert hashlib.sha256(data).hexdigest() == one["sha256"]
            for line in lines:
                assert list(json.loads(line)) == one["columns"]
            rows += len(lines)
        assert rows == made.rows > 100
        whole = b"".join(zipped.read(one) for one in zipped.namelist())
        assert SHEET.encode() not in whole
        assert b"A made-up title" not in whole
        assert not any("auth" in one for one in zipped.namelist())
        row = json.loads(zipped.read("tables/sheet.link.jsonl"))
        assert row["spreadsheet_id"] is None
        assert row["push_after_save"] == "true"


@db
def test_a_table_nobody_told_it_of_stops_it(urls: tuple[str, str]) -> None:
    owner, reader = urls
    with psycopg.connect(owner, autocommit=True) as conn:
        for where in ("core", "public"):
            conn.execute(f"CREATE TABLE {where}.made_up_later (id int PRIMARY KEY)".encode())
            try:
                with pytest.raises(BackupError, match=r"^backup\.unknown_table$"):
                    make(reader, ABOUT)
            finally:
                conn.execute(f"DROP TABLE {where}.made_up_later".encode())


@db
def test_a_database_that_says_no_is_one_code(urls: tuple[str, str]) -> None:
    owner, reader = urls
    with psycopg.connect(owner, autocommit=True) as conn:
        conn.execute("REVOKE SELECT ON core.work FROM rezero_backup")
        try:
            with pytest.raises(BackupError, match=r"^backup\.database$"):
                make(reader, ABOUT)
        finally:
            conn.execute("GRANT SELECT ON core.work TO rezero_backup")
