"""The move against a real Postgres (phase 21). CI runs these; the laptop has no Postgres.

They need ``TEST_DATABASE_URL``: a throwaway database with the migrations
applied, reached as its owner. Each test acts as the ``rezero_move`` login
(``SET ROLE``), so the areas it may and may not touch are the real ones.
Without the URL they are skipped, except when ``REQUIRE_DATABASE=1`` (CI),
where a missing URL is a failure.

Everything here is made up. ``CANARY#`` sits on every value that must stay
hidden, and the tests search every place the tool writes for it.
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import psycopg
import pytest
from psycopg import sql

from rezero_move import cli, load, pipeline, plan, seeds
from rezero_move.safe import CANARY
from tests.conftest import counter_ids

pytestmark = pytest.mark.db

PRODUCTION_HOST = "production.example.invalid"


@pytest.fixture(scope="module")
def url() -> str:
    found = os.environ.get("TEST_DATABASE_URL", "")
    if not found:
        if os.environ.get("REQUIRE_DATABASE") == "1":
            pytest.fail("TEST_DATABASE_URL is not set, but REQUIRE_DATABASE=1")
        pytest.skip("TEST_DATABASE_URL is not set")
    return found


@pytest.fixture
def owner(url: str) -> Iterator[psycopg.Connection[tuple[Any, ...]]]:
    """The owner's connection, for looking and for setting up."""
    conn = psycopg.connect(url, autocommit=True)
    yield conn
    conn.close()


def _empty_again(owner: psycopg.Connection[tuple[Any, ...]]) -> None:
    """Back to a database with only its seeds and no move recorded."""
    given = load.read_seeds(owner)
    with owner.transaction(), owner.cursor() as cur:
        load._empty(cur, given)
        cur.execute("DELETE FROM ops.job_run WHERE job = 'move'")


@pytest.fixture(autouse=True)
def clean(
    owner: psycopg.Connection[tuple[Any, ...]],
    url: str,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    _empty_again(owner)
    monkeypatch.setenv("MOVE_DATABASE_URL", url)
    monkeypatch.setenv("MOVE_PRODUCTION_HOST", PRODUCTION_HOST)
    monkeypatch.setattr(cli, "_new_id", counter_ids())
    monkeypatch.setattr(cli, "DEFAULT_REPORTS", str(tmp_path / "reports"))

    def as_the_move_login(target: str) -> load.Conn:
        conn = psycopg.connect(target, autocommit=True)
        conn.execute("SET ROLE rezero_move")
        return conn

    monkeypatch.setattr(load, "connect", as_the_move_login)


def run(
    folder: Path,
    reports: Path,
    *flags: str,
    capsys: pytest.CaptureFixture[str],
) -> tuple[int, str]:
    cli._new_id = counter_ids()  # each run counts from 1, so two runs make the same IDs
    code = cli.main(["run", str(folder), "--report-dir", str(reports), *flags])
    seen = capsys.readouterr()
    return code, seen.out + seen.err


def dump(conn: psycopg.Connection[tuple[Any, ...]]) -> dict[str, list[Any]]:
    """Every table the move writes, without the columns that change per run."""
    out: dict[str, list[Any]] = {}
    tables = [*plan.INSERT_ORDER, "core.arc", "core.story_period", "core.source_type"]
    tables += ["core.main_volume", "core.settings"]
    changing = sql.SQL(
        "ARRAY['created_at','updated_at','version','change_seq','started_at','finished_at']"
    )
    # A job run's ID is made by the database (time-ordered), so it differs per run.
    changing_job = sql.SQL(
        "ARRAY['created_at','updated_at','version','change_seq','started_at','finished_at','id']"
    )
    for table in tables:
        dropped = changing_job if table == "ops.job_run" else changing
        where = sql.SQL(" WHERE job LIKE 'gen1.sheet.%'" if table == "ops.job_run" else "")
        query = sql.SQL(
            "SELECT j FROM (SELECT to_jsonb(t) - {} AS j FROM {} t{}) s ORDER BY j::text"
        ).format(dropped, sql.Identifier(*table.split(".")), where)
        out[table] = [row[0] for row in conn.execute(query).fetchall()]
    return out


def test_the_standard_seeds_are_the_databases_seeds(
    owner: psycopg.Connection[tuple[Any, ...]],
) -> None:
    real = load.read_seeds(owner)
    made = seeds.standard(counter_ids())
    assert set(real.arcs) == set(made.arcs)
    assert set(real.periods) == set(made.periods)
    assert {k: v.kind for k, v in real.periods.items()} == {
        k: v.kind for k, v in made.periods.items()
    }
    assert set(real.source_types) == set(made.source_types)
    assert {n: (v.arc_number, v.first_text_page) for n, v in real.volumes.items()} == {
        n: (v.arc_number, v.first_text_page) for n, v in made.volumes.items()
    }
    assert set(real.versions) == set(made.versions)
    assert set(real.components) == set(made.components)
    assert set(real.camps) == set(made.camps)


def test_a_run_passes_and_a_second_run_gives_the_same_rows(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    capsys: pytest.CaptureFixture[str],
) -> None:
    code, text = run(backup, tmp_path / "r1", capsys=capsys)
    assert code == 0, text
    assert "PASS" in text
    first = dump(owner)
    assert first["core.work"], "the made-up backup moved nothing"
    code, text = run(backup, tmp_path / "r2", capsys=capsys)
    assert code == 0, text
    assert dump(owner) == first


def test_a_rehearsal_changes_nothing(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    capsys: pytest.CaptureFixture[str],
) -> None:
    before = dump(owner)
    jobs = owner.execute("SELECT count(*) FROM ops.job_run").fetchone()
    code, text = run(backup, tmp_path / "r", "--check", capsys=capsys)
    assert code == 0, text
    assert "PASS" in text
    assert dump(owner) == before
    assert owner.execute("SELECT count(*) FROM ops.job_run").fetchone() == jobs


def test_nothing_is_written_to_the_change_log(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    capsys: pytest.CaptureFixture[str],
) -> None:
    row = owner.execute("SELECT count(*) FROM core.change_log").fetchone()
    code, text = run(backup, tmp_path / "r", capsys=capsys)
    assert code == 0, text
    assert owner.execute("SELECT count(*) FROM core.change_log").fetchone() == row


def test_production_is_refused_without_its_flag_and_its_words(
    backup: Path,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    owner: psycopg.Connection[tuple[Any, ...]],
    capsys: pytest.CaptureFixture[str],
) -> None:
    host = owner.info.host or "localhost"
    monkeypatch.setenv("MOVE_PRODUCTION_HOST", host)
    before = dump(owner)
    code, text = run(backup, tmp_path / "r", capsys=capsys)
    assert code == 2
    assert "guard.production_needs_flag" in text
    code, text = run(backup, tmp_path / "r", "--production", capsys=capsys)
    assert code == 2  # no typed words: stdin is not a terminal under pytest
    assert dump(owner) == before


def test_without_a_production_host_every_run_is_refused(
    backup: Path,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.delenv("MOVE_PRODUCTION_HOST")
    code, text = run(backup, tmp_path / "r", capsys=capsys)
    assert code == 2
    assert "guard.no_production_host" in text


def test_rows_the_last_move_did_not_write_are_refused(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    capsys: pytest.CaptureFixture[str],
) -> None:
    code, text = run(backup, tmp_path / "r1", capsys=capsys)
    assert code == 0, text
    owner.execute(
        "UPDATE core.work SET notes = 'a gen-2 edit' "
        "WHERE id = (SELECT id FROM core.work ORDER BY id LIMIT 1)"
    )
    code, text = run(backup, tmp_path / "r2", capsys=capsys)
    assert code == 2
    assert "guard.foreign_rows" in text
    assert CANARY not in text
    code, text = run(backup, tmp_path / "r3", "--discard-gen2-changes", capsys=capsys)
    assert code == 0, text


def test_made_up_data_before_the_first_move_is_refused(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    capsys: pytest.CaptureFixture[str],
) -> None:
    owner.execute(
        "INSERT INTO core.work (kind, title, pages, first_text_page) "
        "VALUES ('other', 'made-up row', 10, 1)"
    )
    code, text = run(backup, tmp_path / "r", capsys=capsys)
    assert code == 2
    assert "guard.foreign_rows" in text


def test_the_job_run_row_and_every_output_hold_no_canary(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    capsys: pytest.CaptureFixture[str],
) -> None:
    reports = tmp_path / "reports"
    code, text = run(backup, reports, capsys=capsys)
    assert code == 0, text
    assert CANARY not in text
    saved = list(reports.glob("report-*.txt"))
    assert saved and all(CANARY not in p.read_text(encoding="utf-8") for p in saved)
    job = owner.execute(
        "SELECT status, report FROM ops.job_run WHERE job = 'move' ORDER BY started_at DESC"
    ).fetchone()
    assert job is not None
    status, text_in_row = job
    assert status == "succeeded"
    assert "change_seq_end=" in text_in_row
    assert CANARY not in text_in_row
    # Hidden values that went into the database are in tables reveal filters,
    # never in the unfiltered ones the tool itself writes.
    for table in ("ops.job_run", "ops.log"):
        query = sql.SQL("SELECT to_jsonb(t)::text FROM {} t").format(
            sql.Identifier(*table.split("."))
        )
        rows = owner.execute(query).fetchall()
        assert not any(CANARY in row[0] for row in rows), table


def test_a_database_error_is_a_code_a_failed_job_run_and_nothing_written(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    real = pipeline.plan_and_report

    def tampered(*args: Any, **kwargs: Any) -> Any:
        made, report = real(*args, **kwargs)
        assert made is not None
        # The same work twice: the database's own primary key says no.
        twin = dict(made.inserts["core.work"][0])
        twin["title"] = CANARY + "twin"
        made.inserts["core.work"].append(twin)
        return made, report

    monkeypatch.setattr(pipeline, "plan_and_report", tampered)
    before = dump(owner)
    code, text = run(backup, tmp_path / "r", capsys=capsys)
    assert code == 2, text
    assert "db.23505" in text
    assert CANARY not in text
    assert dump(owner) == before  # the whole transaction rolled back
    job = owner.execute(
        "SELECT status, report FROM ops.job_run WHERE job = 'move' ORDER BY started_at DESC"
    ).fetchone()
    assert job is not None
    assert job[0] == "failed"
    assert CANARY not in str(job[1])


def test_the_move_login_cannot_reach_what_it_must_not(
    owner: psycopg.Connection[tuple[Any, ...]],
) -> None:
    owner.execute("SET ROLE rezero_move")
    try:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            owner.execute("SELECT count(*) FROM auth.account")
    finally:
        owner.execute("RESET ROLE")
