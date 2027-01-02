"""Real spines (phase 39.1): the checks, the small copy and the import script. Made-up pictures."""

from __future__ import annotations

import io
import os
from pathlib import Path
from typing import Any

import psycopg
import pytest
from PIL import Image
from psycopg import sql
from test_service import PDF, World, document, picture, raw

from rezero_media import checks, db, images, spines
from rezero_media.service import Service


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
        self.files: dict[str, str] = {}

    def link(self, book: spines.Book, file_id: str) -> str:
        before = self.files.get(str(book))
        self.files[str(book)] = file_id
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
    assert set(linked.files) == {"Volume 1", "Volume 2"}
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
    assert set(linked.files) == {"Volume 1", "Volume 2"}
    assert f"Volume 3: refused. {checks.NOT_TALL}" in capsys.readouterr().out


def test_the_check_keeps_nothing(folder: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def never(_: object) -> None:
        raise AssertionError("the check needs no key")

    monkeypatch.setattr(spines, "setup", never)
    monkeypatch.setattr(spines, "FOLDER", folder)
    monkeypatch.setattr(spines, "EX_FOLDER", folder / "none")
    assert spines.main(["--check"]) == 0


@pytest.mark.parametrize(
    ("env", "code"),
    [
        ({}, "media.not_set_up"),
        ({"DATABASE_URL": "postgresql://a:CANARY@one.test/x"}, "spines.two_databases"),
        ({"DATABASE_URL": "CANARY not an address"}, "spines.bad_address"),
        ({"DATABASE_URL": "postgresql://a:CANARY@two-pooler.test/x"}, None),
        (
            {"DATABASE_URL": "postgresql://a:CANARY@two.test/x", "MOVE_PRODUCTION_HOST": ""},
            "spines.no_production_host",
        ),
        (
            {
                "DATABASE_URL": "postgresql://a:CANARY@two-pooler.test/x",
                "MOVE_PRODUCTION_HOST": "Two.test",
            },
            "spines.production_needs_flag",
        ),
    ],
)
def test_both_keys_have_to_open_one_database(env: dict[str, str], code: str | None) -> None:
    if env:
        env = {"MOVE_PRODUCTION_HOST": "live.test"} | env
        env |= {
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
    monkeypatch.setattr(spines, "EX_FOLDER", folder / "none")
    monkeypatch.setattr(spines, "FOLDER", folder / "none")
    assert spines.main([]) == 2
    (folder / "1.webp").write_bytes(picture(80, 900, "WEBP"))
    monkeypatch.setattr(spines, "FOLDER", folder)
    assert spines.main([]) == 2
    out = capsys.readouterr().out
    assert "spines.no_folder" in out
    assert "volume=1" in out


def test_ex_volumes_have_a_folder_of_their_own(
    folder: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    ex = folder / "ex"
    ex.mkdir()
    for n, name in enumerate(("ex1.png", "EX 2.png", "EX_Volume-03.PNG", "ex vol 4.png")):
        (ex / name).write_bytes(picture(70 + n, 900))
    for name in ("05.png", "ex6 CANARY.png", "ex.png"):
        (ex / name).write_bytes(picture(60, 900))
    world, linked = World(), Linked()
    assert spines.run(folder, lambda: (world.service, linked), ex=ex) == 0
    assert set(linked.files) == {"Volume 1", "Volume 2", "EX 1", "EX 2", "EX 3", "EX 4"}
    out = capsys.readouterr().out
    assert "Pictures: 6, 4 of them EX volumes'. Fine: 6." in out
    assert "CANARY" not in out
    (ex / "ex01.webp").write_bytes(picture(80, 900, "WEBP"))
    with pytest.raises(spines.SpinesError, match="ex=1"):
        spines.run(folder, None, ex=ex)


PROD = "postgresql://rezero_spines:CANARY@live-pooler.test/x"
LIVE = {"SPINES_DATABASE_URL": PROD, "MOVE_PRODUCTION_HOST": "live.test"}


@pytest.mark.parametrize(
    ("env", "typed", "code"),
    [
        (LIVE, "spines to production", None),
        (LIVE, "  spines to production ", None),
        (LIVE, "yes", "spines.not_confirmed"),
        (LIVE, "", "spines.not_confirmed"),
        (LIVE | {"SPINES_DATABASE_URL": ""}, "never asked", "spines.no_database"),
        (LIVE | {"MOVE_PRODUCTION_HOST": " "}, "never asked", "spines.no_production_host"),
        (LIVE | {"MOVE_PRODUCTION_HOST": "dev.test"}, "never asked", "spines.not_production"),
        (LIVE | {"SPINES_DATABASE_URL": "CANARY"}, "never asked", "spines.bad_address"),
        # The database the laptop works with is never taken for it.
        ({"DATABASE_URL": PROD, "MOVE_PRODUCTION_HOST": "live.test"}, "", "spines.no_database"),
    ],
)
def test_production_needs_its_own_address_and_the_words(
    env: dict[str, str], typed: str, code: str | None
) -> None:
    def ask(prompt: str) -> str:
        assert typed != "never asked"
        assert "spines to production" in prompt
        assert "CANARY" not in prompt
        return typed

    if code is None:
        assert spines.live(env, ask) == PROD
        return
    with pytest.raises(spines.SpinesError, match=code) as caught:
        spines.live(env, ask)
    assert "CANARY" not in str(caught.value)


def test_no_window_to_ask_in_is_a_no() -> None:
    def gone(_: str) -> str:
        raise EOFError

    with pytest.raises(spines.SpinesError, match="not_confirmed"):
        spines.live(LIVE, gone)


@pytest.mark.parametrize("arguments", [["--live"], ["--check", "--check"], ["--check", "x"]])
def test_an_unknown_word_runs_nothing(
    arguments: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(spines, "_start", lambda *_: pytest.fail("it ran"))
    assert spines.main(arguments) == 2


def test_the_check_on_production_only_looks(
    folder: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    class Looked:
        def would(self, pictures: Any) -> dict[spines.Book, str]:
            assert all(len(sha256) == 64 for sha256 in pictures.values())
            words = iter(("would be added", "same"))
            return {book: next(words) for book in pictures}

    for name, value in LIVE.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr("builtins.input", lambda _: "spines to production")
    monkeypatch.setattr(spines, "FOLDER", folder)
    monkeypatch.setattr(spines, "EX_FOLDER", folder / "none")
    monkeypatch.setattr(spines, "Volumes", lambda _: Looked())
    monkeypatch.setattr(spines, "live_setup", lambda *_: pytest.fail("it would write"))
    assert spines.main(["--production", "--check"]) == 0
    out = capsys.readouterr().out
    assert "Only looked: 1 same, 1 would be added. Nothing was written." in out
    assert "CANARY" not in out


def test_production_writes_as_its_own_login_only(monkeypatch: pytest.MonkeyPatch) -> None:
    """The live app's own settings aren't needed, and aren't read."""
    asked: list[str] = []

    class Env(dict[str, str]):
        def get(self, name: str, default: Any = None) -> Any:
            asked.append(name)
            return super().get(name, default)

    env = Env({"BLOB_READ_WRITE_TOKEN": "vercel_blob_rw_store_madeup"})
    service, volumes = spines.live_setup(env, PROD)
    assert isinstance(service, Service)
    assert "CANARY" not in repr(volumes)
    assert asked == ["BLOB_READ_WRITE_TOKEN"]


@pytest.mark.parametrize("login", ["rezero_api", "rezero_spines"])
def test_the_link_is_written_as_the_api_writes_it(
    login: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Against a migrated database (CI), signed in as each login, and rolled back."""
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        if os.environ.get("REQUIRE_DATABASE") == "1":
            pytest.fail("TEST_DATABASE_URL is not set")
        pytest.skip("no test database (set TEST_DATABASE_URL)")

    def one(conn: psycopg.Connection[Any], text: str, *values: object) -> Any:
        found = conn.execute(text.encode(), values).fetchone()
        assert found is not None
        return found[0]

    with psycopg.connect(url) as conn:
        monkeypatch.setattr(db, "_LINES", db._Lines())
        monkeypatch.setattr(db, "_open", lambda _: conn)

        def keep(key: str, letter: str) -> str:
            new = db.New(key, "spine", "spine.png", "image/png", 10, letter * 64, 80, 900)
            return db.Files("made up").add(new)

        # Files are the media service's to write, or this login's own.
        conn.execute("GRANT rezero_api, rezero_media, rezero_spines TO current_user")
        writer = "rezero_media" if login == "rezero_api" else login
        conn.execute(f"SET LOCAL ROLE {writer}".encode())
        first, second = keep("up/one.png", "d"), keep("up/two.png", "e")
        assert keep("up/one.png", "d") == first
        conn.execute("RESET ROLE")
        conn.execute("DELETE FROM core.volume_spine")
        conn.execute("DELETE FROM core.ex_spine")
        logged = (
            "SELECT count(*) FROM core.change_log WHERE device = 'Spines script' "
            "AND table_name = %s"
        )
        for kind in (spines.VOLUME, spines.EX):
            conn.execute(f"SET LOCAL ROLE {login}".encode())
            book = spines.Book(kind, 1)
            assert spines.link(conn, book, first) == "added"
            assert spines.link(conn, book, first) == "same"
            conn.execute("RESET ROLE")
            conn.execute("SET LOCAL ROLE rezero_spines")  # the check is this login's alone
            assert spines.would(conn, book, "d" * 64) == "same"
            assert spines.would(conn, book, "e" * 64) == "would be replaced"
            assert spines.would(conn, spines.Book(kind, 2), "d" * 64) == "would be added"
            conn.execute("RESET ROLE")
            conn.execute(f"SET LOCAL ROLE {login}".encode())
            assert spines.link(conn, book, second) == "replaced"
            conn.execute("RESET ROLE")
            conn.execute(sql.SQL("UPDATE {} SET deleted_at = now()").format(kind.table))
            conn.execute(f"SET LOCAL ROLE {login}".encode())
            assert spines.link(conn, book, first) == "added"
            conn.execute("RESET ROLE")
            assert one(conn, logged, kind.logged) == 3
        conn.execute(f"SET LOCAL ROLE {login}".encode())
        assert spines.link(conn, spines.Book(spines.VOLUME, 99), first) == "no such volume"
        conn.rollback()
