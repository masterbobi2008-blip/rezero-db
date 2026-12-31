"""Putting a backup back (phase 74): the locks, and in CI the proof. The made-up data is
backed up, put into a second empty database, and every table compared row by row."""

from __future__ import annotations

import os
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import psycopg
import pytest
import zips

from rezero_jobs import backup
from rezero_jobs.__main__ import main
from rezero_jobs.backup import About, BackupError, make
from rezero_jobs.restore import CONFIRMATION, SEEDS, restore, target_from
from rezero_jobs.unpack import Backup

LIVE = "ep-made-up.example.com"
SETTINGS = {
    "RESTORE_DATABASE_URL": "postgresql://owner:made-up@ep-other.example.com/restored",
    "MOVE_PRODUCTION_HOST": LIVE,
}
ON_LIVE = {
    **SETTINGS,
    "RESTORE_DATABASE_URL": "postgresql://owner:made-up@EP-made-up-pooler.example.com/restored",
}


def _never(_: str) -> str:
    raise AssertionError("nothing is asked here")


def test_another_branch_needs_no_words() -> None:
    assert target_from(SETTINGS, False, _never) == SETTINGS["RESTORE_DATABASE_URL"]


@pytest.mark.parametrize(
    ("env", "production", "code"),
    [
        ({}, False, "restore.no_address"),
        ({"DATABASE_URL": "postgresql://a/b"}, False, "restore.no_address"),
        ({**SETTINGS, "MOVE_PRODUCTION_HOST": " "}, False, "restore.no_production_host"),
        ({**SETTINGS, "RESTORE_DATABASE_URL": "nonsense"}, False, "restore.bad_address"),
        ({**SETTINGS, "RESTORE_DATABASE_URL": "postgresql://[x/b"}, False, "restore.bad_address"),
        (SETTINGS, True, "restore.not_production"),
        (ON_LIVE, False, "restore.production_needs_flag"),
    ],
)
def test_the_locks(env: dict[str, str], production: bool, code: str) -> None:
    with pytest.raises(BackupError, match=f"^{code}$"):
        target_from(env, production, _never)


def test_production_needs_the_typed_words() -> None:
    assert (
        target_from(ON_LIVE, True, lambda _: f" {CONFIRMATION} ")
        == (ON_LIVE["RESTORE_DATABASE_URL"])
    )

    def nobody(_: str) -> str:
        raise EOFError

    answers: list[Callable[[str], str]] = [lambda _: "yes", lambda _: "", nobody]
    for answer in answers:
        with pytest.raises(BackupError, match=r"^restore\.not_confirmed$"):
            target_from(ON_LIVE, True, answer)


def test_the_command_says_why_it_stopped(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str], tmp_path: Path
) -> None:
    for key, value in SETTINGS.items():
        monkeypatch.setenv(key, value)
    broken = tmp_path / "broken.zip"
    broken.write_bytes(
        zips.changed(zips.made(), lambda entries, head: head["tables"][0].update(rows=9))
    )
    assert main(["backup", "restore", str(broken)]) == 1
    assert main(["backup", "restore", str(tmp_path / "nowhere.zip"), "--check"]) == 1
    said = capsys.readouterr().out
    assert said == (
        "A daily backup of dev from 2026-12-30, 23:05 UTC, app 0.74, migration 23\n"
        "Stopped: check.tables_damaged (1)\nNothing was written.\n"
        "Stopped: check.not_a_backup\nNothing was written.\n"
    )


# --- Against two databases: CI's own ------------------------------------------------------------

db = pytest.mark.db

ABOUT = About("manual", "dev", datetime(2026, 12, 30, 23, 5, 12, tzinfo=UTC), "0.74")


@pytest.fixture(scope="module")
def target() -> str:
    """A second database, migrated and empty."""
    url = os.environ.get("TEST_RESTORE_URL", "")
    if not url:
        if os.environ.get("REQUIRE_DATABASE") == "1":
            pytest.fail("TEST_RESTORE_URL is not set")
        pytest.skip("no test database")
    return url


@pytest.fixture(scope="module")
def zipped(urls: tuple[str, str], target: str) -> bytes:
    """A backup of the made-up data, with rows in the tables that have none of their own."""
    owner, reader = urls
    with psycopg.connect(owner, autocommit=True) as conn:
        conn.execute(
            "UPDATE sheet.link SET spreadsheet_id = 'made-up-sheet-0123456789-abcdefghijk',"
            " title = 'A made-up title', linked_at = now()"
        )
        conn.execute(
            "INSERT INTO core.change_log (save_id, table_name, row_id, action, field, old_value,"
            " new_value, actor) SELECT gen_random_uuid(), 'core.work', id, 'update', 'notes',"
            " E'a\\ttab, a \\\\ and a\\nnew line', 'Schön, 猫, \"quoted\"', 'bobi'"
            " FROM core.work LIMIT 3"
        )
        conn.execute(
            "INSERT INTO core.processed_ops (op_id, result_status, result)"
            ' VALUES (gen_random_uuid(), 200, \'{"b": [1, 2.50], "a": null}\')'
        )
        conn.execute(
            "INSERT INTO ops.backup (kind, status, finished_at, name, size_bytes, sha256)"
            " VALUES ('daily', 'succeeded', now(), 'backups/dev/20261229T230512Z-daily.zip', 10,"
            " repeat('a', 64))"
        )
        conn.execute("INSERT INTO ops.backup (kind) VALUES ('manual')")
        try:
            return make(reader, ABOUT).data
        finally:
            conn.execute("DELETE FROM ops.backup WHERE status = 'running'")
            # What a backup leaves out is empty here too, so that the app has to answer
            # the same on both databases (TestARestoredDatabaseAnswersTheSame).
            conn.execute(
                "UPDATE sheet.link SET spreadsheet_id = NULL, title = NULL, linked_at = NULL"
            )


def _rows(url: str, table: str, but: tuple[str, ...]) -> list[Any]:
    """Every row as Postgres itself writes it whole, without the columns a backup empties."""
    without = "".join(f" - '{one}'" for one in but)
    query = f"SELECT (to_jsonb(t){without})::text FROM {table} t ORDER BY 1"  # noqa: S608
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute("SET TimeZone = 'UTC'")
        return conn.execute(query.encode()).fetchall()


def _untouched(url: str) -> None:
    for table in backup.TABLES:
        assert len(_rows(url, table, ())) == SEEDS.get(table, 0), table


@db
def test_the_seeds_are_what_a_new_database_holds(target: str) -> None:
    _untouched(target)


@db
def test_what_is_refused_leaves_the_database_empty(target: str, zipped: bytes) -> None:
    def other_migration(entries: dict[str, bytes], head: dict[str, Any]) -> None:
        head["migration"] -= 1

    def a_missing_table(entries: dict[str, bytes], head: dict[str, Any]) -> None:
        """Not even its own list knows that it is missing."""
        head["tables"] = [one for one in head["tables"] if one["name"] != "core.rating_value"]
        del entries["tables/core.rating_value.jsonl"]

    def a_missing_file(entries: dict[str, bytes], head: dict[str, Any]) -> None:
        del entries["tables/core.rating_value.jsonl"]

    def a_wrong_count(entries: dict[str, bytes], head: dict[str, Any]) -> None:
        next(one for one in head["tables"] if one["name"] == "core.rating")["rows"] += 1

    def a_lost_row(entries: dict[str, bytes], head: dict[str, Any]) -> None:
        """A list that fits, but the ratings' stories are gone."""
        zips.relisted(entries, head, "core.side_story", b"")
        zips.relisted(entries, head, "core.work", b"")

    def another_order(entries: dict[str, bytes], head: dict[str, Any]) -> None:
        """Every row is there: what is read back isn't the zip's."""
        lines = entries["tables/core.arc.jsonl"].splitlines(keepends=True)
        zips.relisted(entries, head, "core.arc", b"".join(reversed(lines)))

    def a_counter_too_few(entries: dict[str, bytes], head: dict[str, Any]) -> None:
        head["counters"].popitem()

    for change, code in (
        (other_migration, "restore.other_migration"),
        (a_missing_table, "restore.other_shape"),
        (a_missing_file, "check.table_missing"),
        (a_wrong_count, "check.tables_damaged"),
        (a_lost_row, "restore.database_23503"),
        (another_order, "restore.not_the_same"),
        (a_counter_too_few, "restore.other_shape"),
    ):
        with pytest.raises(BackupError) as told:
            restore(target, Backup(zips.changed(zipped, change)))
        assert str(told.value) == code
        _untouched(target)

    with psycopg.connect(target, autocommit=True) as conn:
        conn.execute(
            "INSERT INTO ops.log (level, event, version, git_commit, region)"
            " VALUES ('info', 'made.up', '0', '0', '0')"
        )
        try:
            with pytest.raises(BackupError, match=r"^restore\.not_empty$") as told:
                restore(target, Backup(zipped))
        finally:
            conn.execute("DELETE FROM ops.log")
    assert told.value.count == 1


@db
def test_a_try_takes_everything_back(target: str, zipped: bytes) -> None:
    done = restore(target, Backup(zipped), dry=True)
    assert done.tables == len(backup.TABLES)
    assert done.rows > 100
    _untouched(target)


@db
def test_a_restored_database_is_the_same(urls: tuple[str, str], target: str, zipped: bytes) -> None:
    """The last here: what it leaves is what the Go tests then read (CI)."""
    owner, _ = urls
    head = Backup(zipped).head
    done = restore(target, Backup(zipped))
    assert (done.tables, done.rows) == (len(backup.TABLES), head.rows)
    for table in backup.TABLES:
        but = backup.BLANK.get(table, ())
        there = _rows(target, table, but)
        assert there == _rows(owner, table, but), table
        assert len(there) == head.tables[table].rows
    with psycopg.connect(owner) as old, psycopg.connect(target) as new:
        assert backup.counters(old) == backup.counters(new)
        # The app's own rules stand again: a change gives a row its next version.
        row = new.execute(
            "UPDATE core.arc SET name = 'A made-up arc' WHERE number = 1 RETURNING version"
        ).fetchone()
        was = old.execute("SELECT version FROM core.arc WHERE number = 1").fetchone()
        assert row is not None
        assert was is not None
        assert row[0] == was[0] + 1
        new.rollback()
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            new.execute("DELETE FROM core.source_type")
        new.rollback()
    # Never a second time over what is there now.
    with pytest.raises(BackupError, match=r"^restore\.not_empty$"):
        restore(target, Backup(zipped))
