"""``backup fetch`` (phase 73): the laptop's copies, checked, never overwritten."""

from __future__ import annotations

import hashlib
import io
import json
import zipfile
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import pytest
import requests
from requests.adapters import BaseAdapter

from rezero_jobs.fetch import FetchError, Got, fetch, folder_from, source_from

KEY = "a-made-up-backup-key-for-the-tests-0123456789"
IDS = [f"{n:08x}-1111-4222-8333-444455556666" for n in range(3)]


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _zip(files: Mapping[str, bytes]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as zipped:
        listed = [{"key": k, "size": len(v), "sha256": _sha(v)} for k, v in files.items()]
        zipped.writestr("backup.json", json.dumps({"files": listed}))
    return out.getvalue()


class App(BaseAdapter):
    """The app and its store, made up. Nothing leaves the process."""

    def __init__(self) -> None:
        super().__init__()
        self.files = {"gen1/cover/a.jpg": b"a picture", "up/b.pdf": b"a paper" * 50}
        self.zips = [_zip(self.files), _zip({"gen1/cover/a.jpg": b"a picture"})]
        self.names = ["production/20261230T230512Z-daily", "production/20261229T230501Z-daily"]
        self.arrived: list[str] = []
        self.asked: list[str] = []
        self.spoiled: set[str] = set()
        self.status = 200

    def send(self, request: requests.PreparedRequest, *_: Any, **__: Any) -> requests.Response:
        assert request.url is not None
        assert request.headers["x-backup-key"] == KEY
        path = request.url.split("/api/v1", 1)[1]
        self.asked.append(path)
        answer = requests.Response()
        answer.status_code, body = self._answer(path)
        if self.status != 200:
            answer.status_code, body = self.status, b"{}"
        answer.raw = io.BytesIO(body)
        answer.url = request.url
        return answer

    def close(self) -> None:
        """Nothing is open."""

    def _answer(self, path: str) -> tuple[int, bytes]:
        if path == "/backups/stored":
            rows = [
                {
                    "id": IDS[n],
                    "name": f"backups/{name}.zip",
                    "size": len(data),
                    "sha256": _sha(data),
                    "onLaptop": IDS[n] in self.arrived,
                }
                for n, (name, data) in enumerate(zip(self.names, self.zips, strict=True))
            ]
            return 200, json.dumps({"backups": rows}).encode()
        last = path.split("/")[-1]
        if path.endswith("/arrived"):
            self.arrived.append(path.split("/")[-2])
            return 204, b""
        if path.startswith("/jobs/backups/"):
            data = self.zips[IDS.index(last)]
        else:
            found = [one for one in self.files.values() if _sha(one) == last]
            if not found:
                return 404, b"{}"
            data = found[0]
        return 200, data[:-1] + b"?" if last in self.spoiled else data


class Laptop:
    def __init__(self, folder: Path) -> None:
        self.app = App()
        self.folder = folder
        self.said: list[str] = []

    def run(self) -> Got:
        session = requests.Session()
        session.mount("https://", self.app)
        env = {"BACKUP_API_URL": "https://made-up.vercel.app", "BACKUP_FETCH_KEY": KEY}
        self.said.clear()
        return fetch(source_from(env, session), self.folder, self.said.append)

    def there(self) -> set[str]:
        return {
            one.relative_to(self.folder).as_posix()
            for one in self.folder.rglob("*")
            if one.is_file()
        }


@pytest.fixture
def laptop(tmp_path: Path) -> Laptop:
    return Laptop(tmp_path / "backups")


def test_the_first_run_takes_everything_and_the_next_nothing(laptop: Laptop) -> None:
    app = laptop.app
    first = laptop.run()
    want = {f"{name}.zip" for name in app.names} | {
        f"files/{_sha(b'a picture')}.jpg",
        f"files/{_sha(b'a paper' * 50)}.pdf",
    }
    assert laptop.there() == want
    assert (first.backups, first.new, first.files, first.new_files) == (2, 2, 2, 2)
    assert first.newest == "20261230T230512Z"
    assert app.arrived == IDS[:2]
    app.asked.clear()
    again = laptop.run()
    assert (again.backups, again.new, again.new_files, again.size) == (2, 0, 0, 0)
    assert app.asked == ["/backups/stored"]
    assert laptop.said == []


def test_a_damaged_download_is_not_called_a_backup(laptop: Laptop) -> None:
    laptop.app.spoiled = {IDS[0]}
    got = laptop.run()
    assert got.trouble == ("20261230T230512Z: fetch.bad_checksum",)
    assert got.newest == "20261229T230501Z"  # the older one arrived
    assert laptop.app.arrived == [IDS[1]]
    assert "production/20261230T230512Z-daily.zip" not in laptop.there()
    laptop.app.spoiled = set()
    assert laptop.run().trouble == ()
    assert not any(one.endswith(".part") for one in laptop.there())


def test_a_backup_without_all_its_files_hasnt_arrived(laptop: Laptop) -> None:
    picture = laptop.app.files.pop("gen1/cover/a.jpg")
    got = laptop.run()
    assert [one.split(": ")[1] for one in got.trouble] == ["fetch.http_404"] * 2
    assert laptop.app.arrived == []
    laptop.app.files["gen1/cover/a.jpg"] = picture
    laptop.run()
    assert laptop.app.arrived == IDS[:2]


def test_nothing_of_his_is_overwritten(laptop: Laptop) -> None:
    laptop.run()
    changed = laptop.folder / "production" / "20261230T230512Z-daily.zip"
    changed.write_bytes(b"something else")
    mine = laptop.folder / "notes.txt"
    mine.write_text("mine")
    got = laptop.run()
    assert got.trouble == ("20261230T230512Z: fetch.changed_on_the_laptop",)
    assert changed.read_bytes() == b"something else"
    assert mine.read_text() == "mine"


def test_a_backup_the_app_let_go_stays_on_the_laptop(laptop: Laptop) -> None:
    laptop.run()
    gone = laptop.app.names.pop()
    laptop.app.zips.pop()
    assert laptop.run().backups == 1
    assert f"{gone}.zip" in laptop.there()


def test_a_name_from_the_app_cant_leave_the_folder(laptop: Laptop) -> None:
    laptop.app.names = ["../20261230T230512Z-daily", "production/20261229T230501Z-daily"]
    got = laptop.run()
    assert got.trouble == ("fetch.bad_answer",)
    assert got.backups == 1


def test_a_wrong_key_is_one_code(laptop: Laptop) -> None:
    laptop.app.status = 401
    with pytest.raises(FetchError, match=r"^api\.key_refused$"):
        laptop.run()
    with pytest.raises(FetchError, match=r"^fetch\.no_key$"):
        source_from({"BACKUP_FETCH_KEY": "short"})
    assert KEY not in repr(source_from({"BACKUP_FETCH_KEY": KEY}))


def test_the_folder_is_never_where_git_looks(tmp_path: Path) -> None:
    (tmp_path / "repository" / ".git").mkdir(parents=True)
    inside = tmp_path / "repository"
    assert folder_from(str(inside / "data" / "backups")) == (inside / "data" / "backups").resolve()
    assert folder_from(str(tmp_path / "Backups")) == (tmp_path / "Backups").resolve()
    for wrong in (inside, inside / "docs", inside / "server" / "data"):
        with pytest.raises(FetchError, match=r"^fetch\.folder_in_repository$"):
            folder_from(str(wrong))
    for none in ("", "backups"):
        with pytest.raises(FetchError, match=r"^fetch\.no_folder$"):
            folder_from(none)
