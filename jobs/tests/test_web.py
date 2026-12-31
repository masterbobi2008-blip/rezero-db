"""The jobs service's web app, the quiet after a save, and the sheet that isn't there
(phase 71)."""

from __future__ import annotations

import hashlib
import io
import json
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any

import pytest
import zips
from conftest import Run
from fake import KEY, SPREADSHEET, FakeGo

from rezero_jobs import backup, stand_in, web
from rezero_jobs.api import Api, ApiError, Asker
from rezero_jobs.backup import Made
from rezero_jobs.blob import Blob, BlobError
from rezero_jobs.push import QUIET, Outcome, check, link, push, push_after_saves
from rezero_jobs.stand_in import TITLE, StandIn, wanted

ROOT = Path(__file__).parents[2]
CRON = "a-made-up-cron-secret-0123456789"
PREVIEW = {
    "VERCEL": "1",
    "VERCEL_ENV": "preview",
    "JOBS_API_KEY": KEY,
    "JOBS_SHEET": "stand-in",
    "CRON_SECRET": CRON,
}


# --- A burst of saves -----------------------------------------------------------------------


class Clock:
    """Ten requests of ten saves, each on its own in time: sleeping tells the clock."""

    def __init__(self) -> None:
        self.now = 0.0

    def sleep(self, seconds: float) -> None:
        self.now += seconds


def _after(run: Run, change: int, clock: Clock) -> Outcome:
    return push_after_saves(
        run._api(), run._open, change, sleep=clock.sleep, clock=lambda: clock.now
    )


def test_ten_saves_are_one_push(run: Run) -> None:
    run.go.change = 10  # all ten are saved before the first request has waited
    outcomes = [_after(run, change, Clock()) for change in range(1, 11)]
    assert [one.code for one in outcomes] == ["sheet.nothing_to_do"] * 9 + [None]
    assert run.google.calls.count("write") == 1
    assert len(run.go.ended) == 1
    assert _after(run, 10, Clock()).code == "sheet.nothing_to_do"


def test_a_save_waits_for_quiet(run: Run) -> None:
    run.go.change = 1
    clock = Clock()
    assert _after(run, 1, clock).code is None
    assert clock.now == QUIET == 5
    assert run.go.asked == [{"why": "save", "change": 1}]


def test_what_is_saved_while_it_writes_follows(run: Run) -> None:
    """That save's own request finds the sheet taken; this run pushes it."""
    run.go.change = 1
    run.go.save_meanwhile = True
    clock = Clock()

    def sleep(seconds: float) -> None:
        clock.sleep(seconds)
        run.go.save_meanwhile = len(run.go.ended) == 0

    done = push_after_saves(run._api(), run._open, 1, sleep=sleep, clock=lambda: clock.now)
    assert done.code is None
    assert not done.behind
    assert [one["change"] for one in run.go.asked] == [1, 2]
    assert run.google.calls.count("write") == 2


def test_saves_without_an_end_leave_the_rest_to_their_own_requests(run: Run) -> None:
    run.go.change = 1
    run.go.save_meanwhile = True  # after every push there is one more
    clock = Clock()
    assert _after(run, 1, clock).behind
    assert 60 < clock.now <= 60 + 2 * QUIET


def test_a_failure_isnt_tried_at_once(run: Run) -> None:
    run.go.change = 1
    run.google.fail = ["refused"]
    assert _after(run, 1, Clock()).code == "google.refused"
    assert len(run.go.ended) == 1


# --- The three addresses --------------------------------------------------------------------


class Asked:
    """One made-up deployment: the web app, a made-up Go API behind it."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch, env: dict[str, str]) -> None:
        self.go = FakeGo()
        self.hosts: list[str] = []
        self.starts: list[int] = []
        env = dict(env)

        def api(url: str, key: str, bypass: str = "") -> Api:
            self.hosts.append(url)
            return Api(url, key, bypass, session=self.go.session)

        def after(go: Api, opens: Any, change: int, *, live: bool) -> Outcome:
            self.starts.append(change)
            return push(go, opens, lambda: go.claim("save", change), live=live)

        monkeypatch.setattr(web, "Api", api)
        monkeypatch.setattr(web, "push_after_saves", after)
        monkeypatch.setattr(stand_in, "StandIn", lambda: StandIn(lambda _: None))
        self._app: Callable[..., Iterable[bytes]] = web.application(web.Service(env))

    def __call__(
        self, method: str, path: str, body: Any = None, **headers: str
    ) -> tuple[int, Iterable[bytes]]:
        sent = b"" if body is None else json.dumps(body).encode()
        environ = {
            "REQUEST_METHOD": method,
            "PATH_INFO": path,
            "HTTP_HOST": "made-up-abc.vercel.app",
            "CONTENT_LENGTH": str(len(sent)),
            "wsgi.input": io.BytesIO(sent),
            **headers,
        }
        status: list[str] = []
        answer = self._app(environ, lambda line, _: status.append(line))
        return int(status[0].split()[0]), answer


@pytest.fixture
def asked(monkeypatch: pytest.MonkeyPatch) -> Asked:
    return Asked(monkeypatch, PREVIEW)


def test_a_push_says_started_before_it_works(asked: Asked) -> None:
    asked.go.change = 3
    status, answer = asked(
        "POST", "/api/v1/jobs/push", {"why": "save", "change": 3}, HTTP_X_JOBS_KEY=KEY
    )
    parts = iter(answer)
    assert status == 200
    assert next(parts) == b'{"started":true}\n'
    assert asked.go.calls == []
    assert list(parts) == []
    assert asked.starts == [3]
    assert asked.go.calls == ["claim", "data", "finish"]
    assert "code" not in asked.go.ended[0]
    assert asked.hosts == ["https://made-up-abc.vercel.app"]


def test_push_now_comes_with_its_claim(asked: Asked) -> None:
    asked.go.claim = "claim-of-go"
    _, answer = asked(
        "POST", "/api/v1/jobs/push", {"why": "now", "claim": "claim-of-go"}, HTTP_X_JOBS_KEY=KEY
    )
    list(answer)
    assert asked.go.calls == ["data", "finish"]
    assert asked.go.ended[0]["claim"] == "claim-of-go"
    # What was saved while it wrote follows by itself.
    asked.go.claim, asked.go.save_meanwhile = "another", True
    _, answer = asked("POST", "/api/v1/jobs/push", {"claim": "another"}, HTTP_X_JOBS_KEY=KEY)
    list(answer)
    assert asked.starts == [1]


def test_only_the_key_opens_it(asked: Asked) -> None:
    body = {"why": "save", "change": 1}
    for key in ("", "wrong", KEY + "x"):
        for path in ("/push", "/look", "/read"):
            assert asked("POST", "/api/v1/jobs" + path, body, HTTP_X_JOBS_KEY=key)[0] == 401
    for method, path in (
        ("GET", "/api/v1/jobs/push"),
        ("POST", "/api/v1/jobs/other"),
        ("POST", "/api/jobs"),
        ("GET", "/api/v1/jobs/daily"),
    ):
        assert asked(method, path, body, HTTP_X_JOBS_KEY=KEY)[0] == 404
    bodies: list[Any] = [None, [], "text", {"x": "y" * 5000}]
    for bad in bodies:
        assert asked("POST", "/api/v1/jobs/push", bad, HTTP_X_JOBS_KEY=KEY)[0] == 400
    assert asked.go.calls == []


def test_without_a_key_of_its_own_nothing_opens(monkeypatch: pytest.MonkeyPatch) -> None:
    asked = Asked(monkeypatch, {"VERCEL": "1"})
    assert asked("POST", "/api/v1/jobs/push", {"change": 1}, HTTP_X_JOBS_KEY="")[0] == 401
    assert asked("GET", "/api/jobs", HTTP_AUTHORIZATION="Bearer ")[0] == 401


def test_the_daily_push(asked: Asked, monkeypatch: pytest.MonkeyPatch) -> None:
    for wrong in ("", "Bearer", "Bearer wrong", CRON):
        assert asked("GET", "/api/jobs", HTTP_AUTHORIZATION=wrong)[0] == 401
    status, answer = asked("GET", "/api/jobs", HTTP_AUTHORIZATION=f"Bearer {CRON}")
    list(answer)
    assert status == 200
    assert asked.go.asked == [{"why": "daily"}]
    assert len(asked.go.ended) == 1
    # Nothing linked: the Go API refuses, and no run is written down.
    del asked.go.data["spreadsheet"]
    list(asked("GET", "/api/jobs", HTTP_AUTHORIZATION=f"Bearer {CRON}")[1])
    assert len(asked.go.ended) == 1
    # No key: nobody is asked at all.
    keyless = Asked(monkeypatch, {**PREVIEW, "JOBS_SHEET": ""})
    list(keyless("GET", "/api/jobs", HTTP_AUTHORIZATION=f"Bearer {CRON}")[1])
    assert keyless.go.calls == []


def test_looking_at_a_sheet(asked: Asked, monkeypatch: pytest.MonkeyPatch) -> None:
    def look(spreadsheet: Any) -> Any:
        status, answer = asked(
            "POST", "/api/v1/jobs/look", {"spreadsheet": spreadsheet}, HTTP_X_JOBS_KEY=KEY
        )
        assert status == 200
        return json.loads(b"".join(answer))

    assert look(SPREADSHEET) == {"title": TITLE}
    for bad in ("short", "../../evil-evil-evil-evil", None, 5):
        assert look(bad) == {"code": "jobs.bad_request"}
    monkeypatch.setattr(stand_in, "TITLE", "")

    class Real(StandIn):
        def layout(self) -> Any:
            return type("Layout", (), {"title": "My real sheet"})()

    monkeypatch.setattr(stand_in, "StandIn", Real)
    assert look(SPREADSHEET) == {"code": "sheet.not_the_test_copy"}  # and its name isn't told
    live = {"VERCEL_ENV": "production", "JOBS_API_KEY": KEY}
    for env, may in (({"VERCEL": "1", **live}, True), (live, False), (PREVIEW, False)):
        assert web.Service(env)._live is may  # the laptop never is, whatever is set there
    monkeypatch.setattr(web, "opens_from", lambda *_: lambda _: Real())
    assert web.Service({"VERCEL": "1", **live}).look({"spreadsheet": SPREADSHEET}) == {
        "title": "My real sheet"
    }
    monkeypatch.undo()
    keyless = Asked(monkeypatch, {"JOBS_API_KEY": KEY})
    _, answer = keyless(
        "POST", "/api/v1/jobs/look", {"spreadsheet": SPREADSHEET}, HTTP_X_JOBS_KEY=KEY
    )
    assert json.loads(b"".join(answer)) == {"code": "google.no_key"}


def test_a_crash_tells_its_kind_only(
    asked: Asked, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    def crash(*_: Any) -> Any:
        raise RuntimeError("a private value")

    monkeypatch.setattr(asked.go, "_handle", crash)
    _, answer = asked("POST", "/api/v1/jobs/push", {"change": 1}, HTTP_X_JOBS_KEY=KEY)
    list(answer)
    said = capsys.readouterr()
    assert said.err == "error jobs RuntimeError\n"
    assert said.out == ""


# --- Backups and the export (phase 73) ----------------------------------------------------------

BACKING = {**PREVIEW, "BACKUP_DATABASE_URL": "made-up", "BACKUP_STORE": "stand-in"}
CLAIM = {"claim": "a-claim", "startedAt": "2026-12-30T23:05:12Z", "app": "0.73"}
ONE = "0f0f0f0f-1111-4222-8333-444455556666"


class Backups:
    """The Go API's side of the backups and the export, and a store in a folder."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch, folder: Path) -> None:
        self.asked: list[tuple[str, dict[str, str]]] = []
        self.ended: list[dict[str, Any]] = []
        self.refuse = ""
        self.store = stand_in.StandInStore(folder)
        monkeypatch.setattr(stand_in, "StandInStore", lambda: self.store)
        monkeypatch.setattr(Api, "claim_backup", self._claim)
        monkeypatch.setattr(Api, "finish_backup", self._finish)
        monkeypatch.setattr(Asker, "_ask", self._ask)
        monkeypatch.setattr(backup, "make", lambda url, about: Made(b"zipped", 36, 10, 2))
        monkeypatch.setattr(backup, "stored_key", lambda url, sha: "gen1/cover/a.jpg")

    def _claim(self, *_: Any) -> dict[str, Any]:
        if self.refuse:
            raise ApiError(self.refuse)
        return CLAIM

    def _finish(self, result: Any) -> dict[str, Any]:
        self.ended.append(dict(result))
        return {"remove": []}

    def _ask(self, method: str, path: str, body: Any = None) -> Any:
        self.asked.append((path, {}))
        if self.refuse:
            raise ApiError(self.refuse)
        if path == "/export":
            return {"made": "now", "tables": []}
        if path == "/backups/stored":
            return {"backups": []}
        return {"name": "backups/preview/20261230T230512Z-manual.zip"}


@pytest.fixture
def backups(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Backups:
    return Backups(monkeypatch, tmp_path)


def _service(env: dict[str, str]) -> Callable[..., tuple[int, dict[str, str], Iterable[bytes]]]:
    app = web.application(web.Service(env))

    def ask(
        method: str, path: str, body: Any = None, **headers: str
    ) -> tuple[int, dict[str, str], Iterable[bytes]]:
        sent = b"" if body is None else json.dumps(body).encode()
        environ = {
            "REQUEST_METHOD": method,
            "PATH_INFO": path,
            "HTTP_HOST": "made-up-abc.vercel.app",
            "CONTENT_LENGTH": str(len(sent)),
            "wsgi.input": io.BytesIO(sent),
            **headers,
        }
        said: list[Any] = []
        answer = app(environ, lambda line, more: said.extend((line, dict(more))))
        return int(said[0].split()[0]), said[1], answer

    return ask


def test_the_night_backs_up_first_and_then_pushes(
    backups: Backups, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    order: list[str] = []
    monkeypatch.setattr(web.Service, "daily", lambda *_: order.append(f"push {len(backups.ended)}"))
    ask = _service(BACKING)
    clock = {"HTTP_AUTHORIZATION": f"Bearer {CRON}"}
    list(ask("GET", "/api/jobs", **clock)[2])
    assert order == ["push 1"]
    assert backups.ended[0]["name"] == "backups/preview/20261230T230512Z-daily.zip"
    assert "stored" not in backups.ended[0]
    # This night's is made: nothing more, and the push still runs.
    backups.refuse = "backup.made"
    list(ask("GET", "/api/jobs", **clock)[2])
    # The backup breaks in a way nobody thought of: the push still runs.
    backups.refuse = ""

    def broken(*_: Any) -> Any:
        raise RuntimeError("a private value")

    monkeypatch.setattr(Api, "finish_backup", broken)
    list(ask("GET", "/api/jobs", **clock)[2])
    assert order == ["push 1"] * 3
    assert capsys.readouterr().err == "error jobs RuntimeError\n"


def test_a_push_that_breaks_leaves_the_backup(
    backups: Backups, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(*_: Any) -> Any:
        raise RuntimeError

    monkeypatch.setattr(web.Service, "daily", broken)
    list(_service(BACKING)("GET", "/api/jobs", HTTP_AUTHORIZATION=f"Bearer {CRON}")[2])
    assert len(backups.ended) == 1


@pytest.mark.parametrize("missing", ["BACKUP_DATABASE_URL", "BACKUP_STORE"])
def test_without_its_settings_there_is_no_backup(backups: Backups, missing: str) -> None:
    env = {name: value for name, value in BACKING.items() if name != missing}
    assert web.Service(env).daily_backup("made-up-abc.vercel.app") == "backup.not_set_up"
    assert backups.ended == []


def test_back_up_now(backups: Backups) -> None:
    ask = _service(BACKING)
    assert ask("POST", "/api/v1/jobs/backup", CLAIM, HTTP_X_JOBS_KEY="wrong")[0] == 401
    status, _, answer = ask("POST", "/api/v1/jobs/backup", CLAIM, HTTP_X_JOBS_KEY=KEY)
    parts = iter(answer)
    assert next(parts) == b'{"started":true}\n'
    assert backups.ended == []
    assert list(parts) == []
    assert status == 200
    assert backups.ended[0]["name"] == "backups/preview/20261230T230512Z-manual.zip"


def test_the_stores_token_may_keep_its_quotes() -> None:
    """Vercel's own snippet writes it in quotes, and .env may hold them."""
    token = "vercel_blob_rw_MadeUpStore_madeupsecret"
    for written in (token, f'"{token}"', f"'{token}'", f' "{token}" '):
        store = web.Service({"BLOB_READ_WRITE_TOKEN": written}).store()
        assert isinstance(store, Blob)
        assert store._token == token


def test_a_store_that_cant_be_opened_is_told(
    backups: Backups, capsys: pytest.CaptureFixture[str]
) -> None:
    env = {name: value for name, value in BACKING.items() if name != "BACKUP_STORE"}
    ask = _service({**env, "BLOB_READ_WRITE_TOKEN": "not a token"})
    list(ask("POST", "/api/v1/jobs/backup", CLAIM, HTTP_X_JOBS_KEY=KEY)[2])
    list(ask("GET", "/api/jobs", HTTP_AUTHORIZATION=f"Bearer {CRON}")[2])
    assert backups.ended == [{"claim": CLAIM["claim"], "code": "blob.bad_token"}] * 2
    assert "not a token" not in capsys.readouterr().err


def test_a_check_is_told_to_the_go_api(backups: Backups, monkeypatch: pytest.MonkeyPatch) -> None:
    told: list[dict[str, Any]] = []
    monkeypatch.setattr(Api, "checked_backup", lambda _, result: told.append(dict(result)))
    ask, path = _service(BACKING), "/api/v1/jobs/check"
    name, data = "backups/preview/20261230T230512Z-manual.zip", zips.made()
    asked = {"id": ONE, "name": name, "sha256": hashlib.sha256(data).hexdigest()}
    assert ask("POST", path, asked, HTTP_X_JOBS_KEY="wrong")[0] == 401
    broken = zips.changed(data, lambda entries, head: head["tables"][0].update(rows=9))

    def answered(sent: dict[str, str]) -> dict[str, Any]:
        status, _, answer = ask("POST", path, sent, HTTP_X_JOBS_KEY=KEY)
        parts = iter(answer)
        assert (status, next(parts)) == (200, b'{"started":true}\n')
        assert list(parts) == []
        return told.pop()

    assert answered(asked) == {"id": ONE, "code": "check.gone"}
    backups.store.put(name, data)
    assert answered(asked) == {"id": ONE}
    assert answered({**asked, "sha256": "0" * 64}) == {"id": ONE, "code": "check.changed"}
    backups.store.put(name, broken)
    sha = hashlib.sha256(broken).hexdigest()
    assert answered({**asked, "sha256": sha}) == {
        "id": ONE,
        "code": "check.tables_damaged",
        "count": 1,
    }

    def says_no(*_: Any) -> None:
        raise BlobError("blob.http_500")

    monkeypatch.setattr(backups.store, "stream", says_no)
    assert answered(asked) == {"id": ONE, "code": "blob.http_500"}


def test_the_laptop_gets_bytes_only_with_its_key(backups: Backups) -> None:
    ask = _service(BACKING)
    backups.store.put("backups/preview/20261230T230512Z-manual.zip", b"zipped")
    backups.store.put("gen1/cover/a.jpg", b"a picture")
    paths = {f"/backups/{ONE}": b"zipped", f"/files/{'a' * 64}": b"a picture"}
    for path, want in paths.items():
        status, headers, answer = ask("GET", "/api/v1/jobs" + path, HTTP_X_BACKUP_KEY="k")
        assert (status, b"".join(answer)) == (200, want)
        assert headers["content-length"] == str(len(want))
        assert headers["cache-control"] == "private, no-store"
        for code, says in (("api.key_refused", 401), ("api.not_found", 404), ("api.http_500", 502)):
            backups.refuse = code
            assert ask("GET", "/api/v1/jobs" + path, HTTP_X_BACKUP_KEY="k")[0] == says
        backups.refuse = ""
    backups.asked.clear()
    for path in ("/backups/", "/backups/x", f"/backups/{ONE}/x", "/files/" + "g" * 64, "/files/.."):
        assert ask("GET", "/api/v1/jobs" + path, HTTP_X_BACKUP_KEY="k")[0] == 404
    assert backups.asked == []
    backups.store.delete("gen1/cover/a.jpg")
    assert ask("GET", f"/api/v1/jobs/files/{'a' * 64}", HTTP_X_BACKUP_KEY="k")[0] == 404


def test_the_export_is_for_who_is_signed_in(
    backups: Backups, monkeypatch: pytest.MonkeyPatch
) -> None:
    given: list[dict[str, str]] = []

    class Seen(Asker):
        def __init__(self, base: str, headers: Any, bypass: str = "") -> None:
            given.append(dict(headers))
            super().__init__(base, headers, bypass)

    monkeypatch.setattr(web, "Asker", Seen)
    ask = _service({"VERCEL": "1"})  # it needs none of the keys
    path = "/api/v1/jobs/export/"
    assert ask("GET", path + "json")[0] == 401
    assert ask("GET", path + "json", HTTP_COOKIE="other=1; x__Host-rezero_session=abc")[0] == 401
    assert given == []
    cookie = "other=1; __Host-rezero_session=a-made-up_token; more=2"
    status, headers, answer = ask("GET", path + "json", HTTP_COOKIE=cookie)
    assert (status, json.loads(b"".join(answer))) == (200, {"made": "now"})
    assert headers["content-type"] == "application/json"
    assert given == [{"cookie": "__Host-rezero_session=a-made-up_token"}]
    assert ask("GET", path + "zip", HTTP_COOKIE=cookie)[0] == 404


# --- Where the key goes -----------------------------------------------------------------------


def test_the_go_apis_address() -> None:
    assert web.api_address({}, "evil.test") == "http://127.0.0.1:8080"
    vercel = {"VERCEL": "1", "VERCEL_ENV": "preview"}
    assert web.api_address(vercel, "x-1.vercel.app") == "https://x-1.vercel.app"
    for host in (
        "",
        "evil.test",
        "x.vercel.app.evil.test",
        "evil.test/.vercel.app",
        "a@b.vercel.app",
    ):
        with pytest.raises(ApiError, match=r"api\.bad_host"):
            web.api_address(vercel, host)
    live = {
        "VERCEL": "1",
        "VERCEL_ENV": "production",
        "VERCEL_PROJECT_PRODUCTION_URL": "app.vercel.app",
    }
    assert web.api_address(live, "one-deployment.vercel.app") == "https://app.vercel.app"


# --- The sheet that isn't there ---------------------------------------------------------------


def test_the_stand_in_takes_a_whole_push(run: Run) -> None:
    api = run._api()
    waited: list[float] = []
    done = push(api, lambda _: StandIn(waited.append))
    assert done.code is None
    assert waited == [1.0]
    assert check(api, lambda _: StandIn(waited.append)).code is None
    linked = link(api, lambda _: StandIn(waited.append))
    assert linked.code is None
    assert linked.links is not None
    assert linked.links.blocks == []
    assert run.google.calls == []


def test_production_never_gets_the_stand_in() -> None:
    assert wanted(PREVIEW)
    assert not wanted({**PREVIEW, "VERCEL_ENV": "production"})
    assert not wanted({})


# --- Vercel -------------------------------------------------------------------------------------


def test_vercel_finds_the_service() -> None:
    settings = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
    assert {"source": "/api/v1/jobs/(.*)", "destination": "/api/jobs"} in settings["rewrites"]
    assert settings["crons"] == [{"path": web.CRON, "schedule": "5 23 * * *"}]
    assert "rezero_jobs.web" in (ROOT / "api" / "jobs.py").read_text(encoding="utf-8")
    python = (ROOT / "jobs" / ".python-version").read_text(encoding="utf-8")
    assert (ROOT / "api" / ".python-version").read_text(encoding="utf-8") == python
