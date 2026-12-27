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

import hashlib
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import psycopg
import pytest
from psycopg import sql

from rezero_move import blob, cli, fake, load, pipeline, plan, seeds
from rezero_move.safe import CANARY
from tests.conftest import counter_ids, write
from tests.fakeblob import FakeBlob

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
        # a test's own made-up file (the move leaves rows it didn't write alone, by design)
        cur.execute("DELETE FROM media.file WHERE NOT starts_with(storage_key, 'gen1/')")


@pytest.fixture(autouse=True)
def clean(
    owner: psycopg.Connection[tuple[Any, ...]],
    url: str,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    store: FakeBlob,  # a made-up Blob store, and the environment that points the tool at it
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


# ---- the files (phase 22) ---------------------------------------------------------------


def one(conn: psycopg.Connection[tuple[Any, ...]], query: str) -> Any:
    row = conn.execute(sql.SQL(query)).fetchone()
    assert row is not None
    return row[0]


def test_the_files_are_rows_links_and_blobs(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    store: FakeBlob,
    capsys: pytest.CaptureFixture[str],
) -> None:
    code, text = run(backup, tmp_path / "r", capsys=capsys)
    assert code == 0, text
    assert "uploaded now: 4" in text
    keys = {r[0] for r in owner.execute("SELECT storage_key FROM media.file").fetchall()}
    assert keys == set(store.blobs)
    assert all(k.startswith("gen1/") for k in keys)
    for key, sha in owner.execute("SELECT storage_key, sha256 FROM media.file").fetchall():
        assert hashlib.sha256(store.blobs[key]).hexdigest() == sha  # the bytes are the row's
    # Volume 1's seeded book has its cover; its pixel size came from the file.
    sized = owner.execute(
        "SELECT f.width, f.height FROM core.publication p "
        "JOIN media.file f ON f.id = p.cover_file_id "
        "JOIN core.work w ON w.publication_id = p.id "
        "JOIN core.main_volume v ON v.work_id = w.id WHERE v.number = 1"
    ).fetchone()
    assert sized == (300, 400)
    assert one(owner, "SELECT count(*) FROM core.side_story WHERE cover_file_id IS NOT NULL") == 2
    assert one(owner, "SELECT count(*) FROM core.work_attachment") == 1
    assert one(owner, "SELECT count(*) FROM media.file WHERE purpose = 'attachment'") == 1
    assert CANARY not in text


def test_a_second_run_uploads_nothing_and_rebuilds_the_same_rows(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    store: FakeBlob,
    capsys: pytest.CaptureFixture[str],
) -> None:
    code, text = run(backup, tmp_path / "r1", capsys=capsys)
    assert code == 0, text
    first = dump(owner)
    assert first["media.file"] and first["core.work_attachment"]
    assert store.puts == 4
    code, text = run(backup, tmp_path / "r2", capsys=capsys)
    assert code == 0, text
    assert "already in Blob: 4" in text
    assert "uploaded now: 0" in text
    assert store.puts == 4  # nothing new went to Blob
    assert dump(owner) == first


def test_a_rehearsal_uploads_nothing(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    store: FakeBlob,
    capsys: pytest.CaptureFixture[str],
) -> None:
    code, text = run(backup, tmp_path / "r", "--check", capsys=capsys)
    assert code == 0, text
    assert "would upload: 4" in text
    assert store.puts == 0
    assert one(owner, "SELECT count(*) FROM media.file") == 0


def test_a_cover_dropped_in_gen_1_is_let_go_on_the_next_run(
    tmp_path: Path,
    world: fake.World,
    owner: psycopg.Connection[tuple[Any, ...]],
    store: FakeBlob,
    capsys: pytest.CaptureFixture[str],
) -> None:
    code, text = run(write(tmp_path, world, "first"), tmp_path / "r1", capsys=capsys)
    assert code == 0, text
    with_covers = one(
        owner, "SELECT count(*) FROM core.publication WHERE cover_file_id IS NOT NULL"
    )
    assert with_covers == 2  # Volumes 1 and 2
    world["Volume"][0]["CoverFile"] = None
    world["SourceBook"][0]["CoverFile"] = None
    code, text = run(write(tmp_path, world, "second"), tmp_path / "r2", capsys=capsys)
    assert code == 0, text
    assert one(owner, "SELECT count(*) FROM core.publication WHERE cover_file_id IS NOT NULL") == 1
    assert one(owner, "SELECT count(*) FROM media.file") == 3  # the cover nobody names is gone
    assert len(store.blobs) == 4  # the move never deletes a blob


def test_a_file_added_in_gen_2_is_a_foreign_row(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    capsys: pytest.CaptureFixture[str],
) -> None:
    code, text = run(backup, tmp_path / "r1", capsys=capsys)
    assert code == 0, text
    owner.execute(
        "INSERT INTO media.file "
        "(storage_key, purpose, original_name, content_type, size_bytes, sha256) "
        "VALUES ('uploads/made-up', 'cover', 'cover.png', 'image/png', 10, repeat('a', 64))"
    )
    code, text = run(backup, tmp_path / "r2", capsys=capsys)
    assert code == 2
    assert "guard.foreign_rows" in text
    assert "media.file: 1 rows" in text


def test_a_blob_problem_stops_the_run_before_anything_is_written(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    store: FakeBlob,
    capsys: pytest.CaptureFixture[str],
) -> None:
    before = dump(owner)
    jobs = owner.execute("SELECT count(*) FROM ops.job_run").fetchone()
    store.failures.append(
        (403, '{"error": {"code": "store_suspended", "message": "CANARY#1"}}', {})
    )
    code, text = run(backup, tmp_path / "r", capsys=capsys)
    assert code == 2
    assert "blob.http_403.store_suspended" in text
    assert CANARY not in text
    assert dump(owner) == before
    assert owner.execute("SELECT count(*) FROM ops.job_run").fetchone() == jobs


def test_without_a_token_the_run_is_refused_and_nothing_is_written(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.delenv(blob.TOKEN_VARIABLE)
    before = dump(owner)
    code, text = run(backup, tmp_path / "r", capsys=capsys)
    assert code == 2
    assert "blob.no_token" in text
    assert dump(owner) == before


def test_a_database_failure_after_the_upload_keeps_the_blobs_for_the_next_run(
    backup: Path,
    tmp_path: Path,
    owner: psycopg.Connection[tuple[Any, ...]],
    store: FakeBlob,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    real = pipeline.plan_and_report

    def tampered(*args: Any, **kwargs: Any) -> Any:
        made, report = real(*args, **kwargs)
        assert made is not None
        made.inserts["core.work"].append(dict(made.inserts["core.work"][0]))  # the key twice
        return made, report

    monkeypatch.setattr(pipeline, "plan_and_report", tampered)
    code, text = run(backup, tmp_path / "r1", capsys=capsys)
    assert code == 2, text
    assert store.puts == 4
    assert one(owner, "SELECT count(*) FROM media.file") == 0  # the transaction rolled back
    monkeypatch.setattr(pipeline, "plan_and_report", real)  # only this one, not the set-up
    code, text = run(backup, tmp_path / "r2", capsys=capsys)
    assert code == 0, text
    assert store.puts == 4  # found by checksum: not sent again


def test_the_move_login_may_write_files_and_still_not_sign_in_data(
    owner: psycopg.Connection[tuple[Any, ...]],
) -> None:
    owner.execute("SET ROLE rezero_move")
    try:
        with owner.transaction(force_rollback=True):
            owner.execute(
                "INSERT INTO media.file (storage_key, purpose, original_name, content_type, "
                "size_bytes, sha256) VALUES ('gen1/cover/x', 'cover', 'cover.png', 'image/png', "
                "10, repeat('b', 64))"
            )
            assert (
                one(owner, "SELECT count(*) FROM media.file WHERE storage_key = 'gen1/cover/x'")
                == 1
            )
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            owner.execute("SELECT count(*) FROM auth.account")
    finally:
        owner.execute("RESET ROLE")


def test_a_spine_is_no_change_and_stays(owner: psycopg.Connection[tuple[Any, ...]]) -> None:
    """A real spine (phase 39.1) doesn't stop a reload, and the reload leaves it."""
    with owner.transaction(force_rollback=True):
        before = load.foreign_rows(owner)
        owner.execute(
            "WITH f AS (INSERT INTO media.file (storage_key, purpose, original_name, content_type, "
            "size_bytes, sha256) VALUES ('up/made-up.png', 'spine', 'spine.png', 'image/png', "
            "10, repeat('c', 64)) RETURNING id) "
            "INSERT INTO core.volume_spine (volume_number, file_id) SELECT 1, id FROM f"
        )
        assert load.foreign_rows(owner) == before
        given = load.read_seeds(owner)
        with owner.cursor() as cur:
            load._empty(cur, given)
        assert one(owner, "SELECT count(*) FROM core.volume_spine") == 1
