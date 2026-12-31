"""The evening of the switch (docs/switch.md) from its first step to its last, in CI only:
a made-up gen 1, a made-up Google, a made-up store, and a database of its own that every
command takes for production. The real commands run as they are typed, with the words. The
tests stand in the evening's order, and each needs the one before it.
"""

from __future__ import annotations

import io
import json
import os
import shutil
import socket
import subprocess
import threading
import time
from collections.abc import Callable, Iterator
from contextlib import redirect_stdout
from pathlib import Path
from typing import Any, LiteralString
from urllib.parse import urlsplit

import psycopg
import pytest
import requests
from fake import SPREADSHEET, FakeGoogle, his_tabs
from gen1 import old_tabs, write_book
from requests.adapters import HTTPAdapter

from rezero_jobs import __main__, web
from rezero_jobs.stand_in import StandInStore

pytestmark = pytest.mark.db

ROOT = Path(__file__).parents[2]
LIVE = "https://made-up-live.vercel.app"
HOST = "localhost"
"""Production's host. The drill's database has the same server under its other name."""
JOBS_KEY, FETCH_KEY = "made-up-live-jobs-key-" + "j" * 32, "made-up-live-fetch-key-" + "f" * 32


def _url(role: str, database: str, host: str = HOST) -> str:
    return f"postgres://{role}@{host}:5432/{database}?sslmode=disable"


def _free_port() -> int:
    with socket.socket() as one:
        one.bind(("127.0.0.1", 0))
        return int(one.getsockname()[1])


class _Kept(StandInStore):
    """The store, in a folder: this one keeps what it is given."""

    lasting = True


class _Front(HTTPAdapter):
    """What Vercel does with the live app's address: the jobs routes to Python, the rest
    to Go. Nothing else is let out."""

    def __init__(self, go: int, jobs: int) -> None:
        super().__init__()
        self._go, self._jobs = go, jobs

    def send(self, request: requests.PreparedRequest, *args: Any, **more: Any) -> requests.Response:
        at = urlsplit(str(request.url))
        port = self._jobs if at.path.startswith("/api/v1/jobs/") else self._go
        request.url = f"http://127.0.0.1:{port}{at.path}" + (f"?{at.query}" if at.query else "")
        return super().send(request, *args, **more)


class Evening:
    def __init__(self, given: dict[str, str], folder: Path, patch: pytest.MonkeyPatch) -> None:
        self.folder, self.gen1, self.typed = folder, given["MOVED_FOLDER"], ""
        for name in ("sheet", "out", "store", "backups", "lists"):
            (folder / name).mkdir()
        self.google = FakeGoogle("Side stories")
        self.go, self.jobs = _free_port(), _free_port()
        key_file = folder / "google.json"
        key_file.write_text(json.dumps({"client_email": "made-up@example.com"}))
        server = {
            "JOBS_API_KEY": JOBS_KEY,
            "BACKUP_DATABASE_URL": _url("rezero_backup", "evening"),
            "BLOB_READ_WRITE_TOKEN": "made-up-token",
            "GOOGLE_SERVICE_ACCOUNT": key_file.read_text(),
            "VERCEL_ENV": "production",
        }
        self.serving = {
            "PATH": os.environ["PATH"],
            "DATABASE_URL": _url("rezero_api", "evening"),
            "JOBS_URL": f"http://127.0.0.1:{self.jobs}",
            **server,
        }
        self.python = web.Service(
            {
                "VERCEL": "1",
                "VERCEL_PROJECT_PRODUCTION_URL": urlsplit(LIVE).hostname or "",
                **server,
            }
        )
        # What stands in the laptop's .env, by the names docs/switch.md gives.
        for name, value in {
            "MOVE_PRODUCTION_HOST": HOST,
            "MOVE_DATABASE_URL": _url("rezero_move", "evening"),
            "REF_DATABASE_URL": _url("rezero_ref", "evening"),
            "LIVE_DB": _url("postgres", "evening"),
            "LIVE_API_URL": LIVE,
            "LIVE_JOBS_API_KEY": JOBS_KEY,
            "LIVE_BACKUP_DATABASE_URL": _url("rezero_backup", "evening"),
            "BACKUP_API_URL": LIVE,
            "BACKUP_FETCH_KEY": FETCH_KEY,
            "BACKUP_FOLDER": str(folder / "backups"),
            "RESTORE_DATABASE_URL": _url("postgres", "drill", "127.0.0.1"),
            "LEAVE_FILES": str(folder / "store"),
        }.items():
            patch.setenv(name, value)
        for name in ("VIRTUAL_ENV", "JOBS_API_KEY", "JOBS_API_URL", "BACKUP_DATABASE_URL"):
            patch.delenv(name, raising=False)
        store = _Kept(folder / "store")
        patch.setattr(web.Service, "store", lambda _: store)
        for module in (web, __main__):
            patch.setattr(module, "signed_in", lambda _: self.google.session)
        patch.setattr("builtins.input", lambda _="": self.typed)
        front, plain = _Front(self.go, self.jobs), requests.Session.get_adapter

        def adapter(session: requests.Session, url: str) -> Any:
            if url.startswith(LIVE + "/"):
                return front
            assert url.startswith(("http://127.0.0.1:", "https://sheets.googleapis.com/"))
            return plain(session, url)

        patch.setattr(requests.Session, "get_adapter", adapter)

    def sql(self, query: LiteralString, database: str = "evening") -> list[tuple[Any, ...]]:
        with psycopg.connect(_url("postgres", database), autocommit=True) as conn:
            asked = conn.execute(query)
            return asked.fetchall() if asked.description else []

    def one(self, query: LiteralString) -> Any:
        return self.sql(query)[0][0]

    def run(self, *command: str, words: str = "", at: Path = ROOT) -> tuple[int, str]:
        """A command of the evening in a window of its own; ``words`` is what is typed."""
        program = shutil.which(command[0])
        assert program is not None
        done = subprocess.run(  # noqa: S603 - our own arguments, no shell
            [program, *command[1:]],
            cwd=at,
            input=words + "\n",
            capture_output=True,
            text=True,
            timeout=300,
        )
        said = done.stdout + done.stderr
        assert "CANARY" not in said
        return done.returncode, said

    def move(self, *more: str, words: str = "move to production") -> tuple[int, str]:
        command = ("uv", "run", "--locked", "python", "-m", "tests.leave_moved", self.gen1)
        return self.run(*command, *more, words=words, at=ROOT / "tools" / "move")

    def lists(self, *more: str) -> tuple[int, str]:
        files = [
            part
            for name, end in (
                ("characters", "tsv"),
                ("locations", "tsv"),
                ("research", "json"),
                ("maps", "json"),
            )
            for part in (f"--{name}", str(self.folder / "lists" / f"{name}.{end}"))
        ]
        command = ("go", "run", "./server/cmd/reference", "load")
        return self.run(*command, *more, *files, words="load to production")

    def laptop(self, *arguments: str, words: str = "") -> tuple[int, str]:
        """A command of the jobs service."""
        self.typed, said = words, io.StringIO()
        with redirect_stdout(said):
            code = __main__.main(list(arguments))
        assert "CANARY" not in said.getvalue()
        assert SPREADSHEET not in said.getvalue()
        return code, said.getvalue()

    def ask(self, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
        """What a page of the live app asks, signed in."""
        session = (self.folder / "session.txt").read_text().strip()
        answer = requests.request(
            method,
            f"{LIVE}/api/v1{path}",
            json=body,
            headers={"cookie": f"__Host-rezero_session={session}"},
            timeout=60,
        )
        assert answer.status_code == 200, (path, answer.status_code)
        return answer.json()

    def asked(self) -> requests.Response:
        return requests.get(
            f"{LIVE}/api/v1/sheet/data", headers={"x-jobs-key": JOBS_KEY}, timeout=60
        )

    def log(self) -> list[str]:
        """The app's last lines: codes only, as everywhere."""
        return (self.folder / "serve.log").read_text().splitlines()[-5:]

    def data(self) -> dict[str, Any]:
        """What the push is given."""
        asked = self.asked()
        assert asked.status_code == 200, (asked.status_code, self.log())
        value: dict[str, Any] = asked.json()
        return value

    def alone(self) -> None:
        """Nobody is connected to the live database for a moment, as Neon does it."""
        self.sql(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'evening'",
            "postgres",
        )


def _until(there: Callable[[], bool], what: str, seconds: float = 60) -> None:
    end = time.monotonic() + seconds
    while not there():
        assert time.monotonic() < end, f"not in time: {what}"
        time.sleep(0.5)


@pytest.fixture(scope="module")
def evening(tmp_path_factory: pytest.TempPathFactory) -> Iterator[Evening]:
    given = {name: os.environ.get(f"TEST_{name}", "") for name in ("MOVED_FOLDER", "SWITCH_SERVE")}
    if not all(given.values()):
        if os.environ.get("REQUIRE_DATABASE") == "1":
            pytest.fail("the evening's app isn't there (TEST_SWITCH_SERVE)")
        pytest.skip("no test database")
    patch = pytest.MonkeyPatch()
    tonight = Evening(given, tmp_path_factory.mktemp("evening"), patch)
    for name in ("LIVE_DB", "RESTORE_DATABASE_URL"):
        with psycopg.connect(_url("postgres", "postgres"), autocommit=True) as conn:
            conn.execute(
                "CREATE DATABASE evening" if name == "LIVE_DB" else "CREATE DATABASE drill"
            )
        code, said = tonight.run("go", "run", "./server/cmd/migrate", "-env", name, "up")
        assert code == 0, said
    from wsgiref.simple_server import make_server

    from rezero_jobs.__main__ import _Quiet, _Server

    log = (tonight.folder / "serve.log").open("w")
    program = subprocess.Popen(  # noqa: S603 - the app this run has just built
        [
            given["SWITCH_SERVE"],
            "-addr",
            f"127.0.0.1:{tonight.go}",
            "-ci-session",
            str(tonight.folder / "session.txt"),
        ],
        env=tonight.serving,
        stdout=log,
        stderr=log,
    )
    python = make_server(
        "127.0.0.1", tonight.jobs, web.application(tonight.python), _Server, _Quiet
    )
    threading.Thread(target=python.serve_forever, daemon=True).start()

    def answers() -> bool:
        try:
            health = requests.get(f"{LIVE}/api/v1/health", timeout=5)
        except requests.ConnectionError:
            return False
        return health.status_code == 200

    try:
        _until(answers, "the live app")
        yield tonight
    finally:
        program.terminate()
        program.wait(timeout=20)
        python.shutdown()
        python.server_close()
        log.close()
        patch.undo()


def test_the_keys_go_in(evening: Evening) -> None:
    for name, value in (("JOBS_API_KEY", JOBS_KEY), ("BACKUP_FETCH_KEY", FETCH_KEY)):
        os.environ[name] = value
        command = "jobs-key" if name == "JOBS_API_KEY" else "backup-key"
        code, said = evening.run("go", "run", "./server/cmd/account", "-env", "LIVE_DB", command)
        assert code == 0, said
        assert "key is stored (only its hash)" in said
        assert value not in said
    del os.environ["JOBS_API_KEY"]  # the laptop's own is another
    data = evening.data()
    assert data["live"] is True
    assert data["stories"] == []


def test_a_restore_point_is_kept(evening: Evening) -> None:
    evening.alone()
    evening.sql("CREATE DATABASE before_switch TEMPLATE evening", "postgres")


def test_the_move(evening: Evening) -> None:
    for more, words, code in (
        ((), "move to production", "guard.production_needs_flag"),
        (("--production",), "yes", "guard.not_confirmed"),
        (("--production", "--discard-gen2-changes"), "", "guard.discard_on_production"),
    ):
        done, said = evening.move(*more, words=words)
        assert done != 0
        assert code in said
    done, said = evening.move("--check", "--production")
    assert done == 0, said
    assert evening.one("SELECT count(*) FROM core.side_story") == 0
    done, said = evening.move("--production")
    assert done == 0, said
    assert "PASS" in said
    assert evening.one("SELECT count(*) FROM core.side_story") > 0
    # Gen 1's sheet of the same day, as it is downloaded before the move.
    write_book(
        evening.folder / "sheet" / "sheet.xlsx",
        old_tabs(evening.data(), pushed="14 Dec 2026, 14:00"),
    )


def test_the_move_can_run_again_until_the_lists_are_in(evening: Evening) -> None:
    done, said = evening.move("--production")
    assert done == 0, said
    assert "PASS" in said


def test_the_reference_lists(evening: Evening) -> None:
    head = "Name\tFirstVolume\tAliases\n"
    place = evening.folder / "lists"
    (place / "characters.tsv").write_text(
        head + "Brisa Hollow\t3\tBri\nLater Person CANARY#901\t20\tLater Nick CANARY#902\n"
    )
    (place / "locations.tsv").write_text(head + "Later Place CANARY#903\t15\t\n")
    (place / "research.json").write_text(
        json.dumps({"characters": [{"name": "CANARY#904 Only", "firstVolume": 9}], "locations": []})
    )
    part = {"kind": "chapter", "number": 1, "title": "CANARY#906 First"}
    (place / "maps.json").write_text(
        json.dumps({"books": [{"key": "entry-901", "name": "CANARY#905 Map", "items": [part]}]})
    )
    before = evening.one("SELECT count(*) FROM core.entity")
    code, said = evening.lists("--check", "--production")
    assert code == 0, said
    assert "CHECK DONE" in said
    assert evening.one("SELECT count(*) FROM core.entity") == before
    code, said = evening.lists("--production")
    assert code == 0, said
    assert "PASS" in said
    assert evening.one("SELECT count(*) FROM core.entity") == before + 3
    maps = ("--maps", str(place / "maps.json"))
    code, said = evening.run("go", "run", "./server/cmd/reference", "leakcheck", *maps)
    assert code == 0, said
    assert "PASS" in said
    # From here on a second move has no way in: back is the restore point.
    code, said = evening.move("--production")
    assert code != 0
    assert "guard.foreign_rows" in said


def test_the_comparison(evening: Evening) -> None:
    folders = ("--sheet", str(evening.folder / "sheet"), "--gen1", evening.gen1)
    out = ("--out", str(evening.folder / "out"))
    code, said = evening.laptop(
        "compare", "--production", *folders, *out, words="compare with production"
    )
    assert said.splitlines()[-1] == "Everything matches", said
    assert code == 0


def _changes(said: str) -> int:
    """The cells a --check says would change, all tabs together but app_Meta, which holds
    the minute of the push."""
    lines = [one for one in said.splitlines() if one.endswith("cells would change")]
    assert lines, said
    return sum(int(one.split()[-4]) for one in lines if not one.startswith("app_Meta"))


def test_the_sheet(evening: Evening) -> None:
    google = evening.google
    google.tabs |= his_tabs(evening.data())
    address = f"https://docs.google.com/spreadsheets/d/{SPREADSHEET}/edit"
    view = evening.ask("PUT", "/sheet/link", {"link": address})
    assert (view["state"], view["name"]) == ("linked", "Side stories")
    assert view["shareWith"] == "made-up@example.com"
    for command, words in (("link", "link to production"), ("push", "push to production")):
        code, said = evening.laptop(command, "--check", "--production", words=words)
        assert code == 0, said
        assert _changes(said) > 0, said
        assert "write" not in google.calls  # the check wrote nothing, and nothing else did
        google.linking = command == "link"
        code, said = evening.laptop(command, "--production", words=words)
        assert code == 0, said
        assert "The sheet is written." in said
        google.linking = False
        code, said = evening.laptop(command, "--check", "--production", words=words)
        assert code == 0, said
        assert _changes(said) == 0, said
        google.calls.clear()
    assert evening.ask("GET", "/sheet")["state"] == "good"


def test_a_save_reaches_the_sheet_by_itself(evening: Evening) -> None:
    ((story, version),) = evening.sql(
        "SELECT work_id::text, version FROM core.side_story WHERE status = 'completed'"
        " ORDER BY work_id LIMIT 1"
    )
    evening.google.calls.clear()
    note = {"baseVersion": version, "ratingNote": "A made-up note of the evening"}
    evening.ask("PATCH", f"/side-stories/{story}", note)
    _until(lambda: "write" in evening.google.calls, "the push after a save")
    _until(lambda: evening.ask("GET", "/sheet")["state"] == "good", "the push's end")
    code, said = evening.laptop("push", "--check", "--production", words="push to production")
    assert (code, _changes(said)) == (0, 0), said


def test_the_first_backup_and_the_drill(evening: Evening) -> None:
    evening.ask("POST", "/backups")
    _until(lambda: evening.ask("GET", "/backups")["state"] == "good", "the first backup")
    code, said = evening.laptop("backup", "fetch")
    assert code == 0, said
    assert "Backups here: 1, new: 1" in said
    (zipped,) = (evening.folder / "backups" / "production").glob("*.zip")
    code, said = evening.laptop("backup", "restore", str(zipped), "--check")
    assert code == 0, said
    assert "Nothing was written (--check)." in said
    code, said = evening.laptop("backup", "restore", str(zipped))
    assert code == 0, said
    assert "The database is restored." in said
    count: LiteralString = "SELECT count(*) FROM core.reading_session"
    assert evening.sql(count, "drill") == evening.sql(count)


def test_going_back(evening: Evening) -> None:
    """The restore point: nothing of the evening is there, the keys and the sign-in are, and
    another evening can begin."""
    evening.alone()
    evening.sql("DROP DATABASE evening WITH (FORCE)", "postgres")
    evening.sql("CREATE DATABASE evening TEMPLATE before_switch", "postgres")
    # A connection that was cut costs one answer each, then the app is itself again.
    refused = 0
    while evening.asked().status_code != 200:
        refused += 1
        assert refused <= 2, evening.log()  # it keeps two connections
    data = evening.data()
    assert data["live"] is True
    assert data["stories"] == []
    assert evening.ask("GET", "/sheet")["state"] == "none"  # so nothing writes into his sheet
    evening.google.calls.clear()
    code, said = evening.laptop("push", "--production", words="push to production")
    assert (code, said) == (1, "Stopped: sheet.not_linked\n")
    assert evening.google.calls == []
    code, said = evening.move("--check", "--production")
    assert code == 0, said
