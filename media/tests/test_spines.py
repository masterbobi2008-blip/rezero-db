"""Real spines (phase 39.1): the checks, the small copy and the import script. Made-up pictures."""

from __future__ import annotations

import io
import os
from pathlib import Path
from typing import Any

import psycopg
import pytest
from PIL import Image
from test_service import PDF, World, document, picture, raw

from rezero_media import checks, images, spines


def sideways_photo() -> bytes:
    """A phone's photo: stored lying down, with a note that says to turn it."""
    out = io.BytesIO()
    exif = Image.Exif()
    exif[0x0112] = 6
    Image.new("RGB", (900, 200), (40, 90, 160)).save(out, "JPEG", exif=exif)
    return out.getvalue()


def test_a_spine_is_kept_without_its_name() -> None:
    world = World()
    assert world.upload("what it shows.png", picture(80, 900), "spine").status == 200
    row = world.records.rows[0]
    assert (row.name, row.purpose) == ("spine.png", "spine")


@pytest.mark.parametrize(
    ("data", "words"),
    [
        (picture(900, 80), checks.NOT_TALL),
        (picture(300, 300), checks.NOT_TALL),
        (PDF, checks.WRONG_TYPE["spine"]),
        (picture(80, 900)[:60], checks.WRONG_TYPE["spine"]),
    ],
)
def test_a_spine_has_to_be_a_tall_picture(data: bytes, words: str) -> None:
    world = World()
    done = world.upload("a.png", data, "spine")
    assert (done.status, document(done)["detail"]) == (422, words)
    assert (world.records.rows, world.store.files) == ([], {})


def test_a_photo_counts_the_way_it_is_turned() -> None:
    assert images.stands(sideways_photo())
    assert World().upload("a.jpg", sideways_photo(), "spine").status == 200


def test_a_spines_small_copy_is_narrow() -> None:
    world = World()
    file_id = str(document(world.upload("a.png", picture(240, 2000), "spine"))["file"])
    with Image.open(io.BytesIO(raw(world.call("GET", f"/files/{file_id}/thumb")))) as small:
        assert small.size == (images.SPINE_WIDTH, 1000)


class Linked:
    def __init__(self) -> None:
        self.files: dict[int, str] = {}

    def link(self, volume: int, file_id: str) -> str:
        before = self.files.get(volume)
        self.files[volume] = file_id
        return "added" if before is None else "same" if before == file_id else "replaced"


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    (tmp_path / "01.png").write_bytes(picture(80, 900))
    (tmp_path / "2.JPG").write_bytes(picture(90, 900, "JPEG"))
    (tmp_path / "sources CANARY.txt").write_text("CANARY")
    return tmp_path


def test_the_import_adds_and_a_second_run_changes_nothing(
    folder: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    world, linked = World(), Linked()
    assert spines.run(folder, lambda: (world.service, linked)) == 0
    assert set(linked.files) == {1, 2}
    assert "2 added" in capsys.readouterr().out
    first = dict(linked.files)
    assert spines.run(folder, lambda: (world.service, linked)) == 0
    assert linked.files == first
    assert len(world.records.rows) == 2
    out = capsys.readouterr().out
    assert "2 same" in out
    assert "CANARY" not in out


def test_a_bad_picture_is_named_by_its_number_and_the_rest_go_in(
    folder: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (folder / "03.png").write_bytes(picture(900, 80))
    world, linked = World(), Linked()
    assert spines.run(folder, lambda: (world.service, linked)) == 1
    assert set(linked.files) == {1, 2}
    assert f"Volume 3: refused. {checks.NOT_TALL}" in capsys.readouterr().out


def test_the_check_keeps_nothing(folder: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def never(_: object) -> None:
        raise AssertionError("the check needs no key")

    monkeypatch.setattr(spines, "setup", never)
    monkeypatch.setattr(spines, "FOLDER", folder)
    assert spines.main(["--check"]) == 0


@pytest.mark.parametrize(
    ("env", "code"),
    [
        ({}, "media.not_set_up"),
        ({"DATABASE_URL": "postgresql://a:CANARY@one.test/x"}, "spines.two_databases"),
        ({"DATABASE_URL": "CANARY not an address"}, "spines.bad_address"),
        ({"DATABASE_URL": "postgresql://a:CANARY@two-pooler.test/x"}, None),
    ],
)
def test_both_keys_have_to_open_one_database(env: dict[str, str], code: str | None) -> None:
    if env:
        env = env | {
            "MEDIA_API_KEY": "k" * 40,
            "MEDIA_DATABASE_URL": "postgresql://m:CANARY@two.test/x",
            "BLOB_READ_WRITE_TOKEN": "vercel_blob_rw_store_madeup",
        }
    if code is None:
        spines.setup(env)
        return
    with pytest.raises(Exception, match=code) as caught:
        spines.setup(env)
    assert "CANARY" not in str(caught.value)


def test_two_pictures_of_one_volume_or_no_folder_stop_it(
    folder: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(spines, "FOLDER", folder / "none")
    assert spines.main([]) == 2
    (folder / "1.webp").write_bytes(picture(80, 900, "WEBP"))
    monkeypatch.setattr(spines, "FOLDER", folder)
    assert spines.main([]) == 2
    out = capsys.readouterr().out
    assert "spines.no_folder" in out
    assert "volume=1" in out


def test_the_link_is_written_as_the_api_writes_it() -> None:
    """Against a migrated database (CI), signed in as the API, and rolled back."""
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        if os.environ.get("REQUIRE_DATABASE") == "1":
            pytest.fail("TEST_DATABASE_URL is not set")
        pytest.skip("no test database (set TEST_DATABASE_URL)")

    def one(conn: psycopg.Connection[Any], sql: str, *values: object) -> Any:
        found = conn.execute(sql.encode(), values).fetchone()
        assert found is not None
        return found[0]

    with psycopg.connect(url) as conn:
        add = (
            "INSERT INTO media.file (storage_key, purpose, original_name, content_type, "
            "size_bytes, sha256) VALUES (%s, 'spine', 'spine.png', 'image/png', 10, "
            "repeat('d', 64)) RETURNING id::text"
        )
        first, second = one(conn, add, "up/one.png"), one(conn, add, "up/two.png")
        conn.execute("GRANT rezero_api TO current_user")
        conn.execute("SET LOCAL ROLE rezero_api")
        assert spines.link(conn, 1, first) == "added"
        assert spines.link(conn, 1, first) == "same"
        assert spines.link(conn, 1, second) == "replaced"
        assert spines.link(conn, 999, first) == "no such volume"
        conn.execute("UPDATE core.volume_spine SET deleted_at = now() WHERE volume_number = 1")
        assert spines.link(conn, 1, first) == "added"
        logged = "SELECT count(*) FROM core.change_log WHERE table_name = 'core.volume_spine'"
        assert one(conn, logged) == 3
        conn.rollback()
