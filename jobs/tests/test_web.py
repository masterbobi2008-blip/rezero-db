"""The jobs service's web app, the quiet after a save, and the sheet that isn't there
(phase 71)."""

from __future__ import annotations

import io
import json
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any

import pytest
from conftest import Run
from fake import KEY, SPREADSHEET, FakeGo

from rezero_jobs import stand_in, web
from rezero_jobs.api import Api, ApiError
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

        def after(go: Api, opens: Any, change: int) -> Outcome:
            self.starts.append(change)
            return push(go, opens, lambda: go.claim("save", change))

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
