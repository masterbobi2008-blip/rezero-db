"""The WSGI app Vercel runs (api/jobs.py) and the laptop serves (``python -m rezero_jobs
serve``), phase 71. Only the Go API and Vercel's daily clock ask here, never a page.

    POST /api/v1/jobs/push   the push after a save, or one asked for (the claim comes along)
    POST /api/v1/jobs/look   opens a spreadsheet and says its name
    POST /api/v1/jobs/read   the Sidecontent tab as it stands, for Pull (phase 72)
    GET  /api/jobs           Vercel Cron, once a day

A push answers "started" at once and works on. How it ended goes to the Go API, never
into an answer or a log line.
"""

from __future__ import annotations

import hmac
import json
import os
import re
import sys
from collections.abc import Callable, Iterable, Iterator, Mapping
from typing import Any

from rezero_jobs import stand_in
from rezero_jobs.api import Api, ApiError
from rezero_jobs.google import GoogleError, Sheets, has_key, signed_in
from rezero_jobs.push import (
    Opens,
    Outcome,
    Sheet,
    code_of,
    is_test_copy,
    push,
    push_after_saves,
    side,
)

PREFIX = "/api/v1/jobs"
CRON = "/api/jobs"
_MAX_BODY = 4096
_LOOK_SECONDS = 20.0
_SPREADSHEET = re.compile(r"[A-Za-z0-9_-]{20,100}")

SECURITY = {
    "content-type": "application/json",
    "cache-control": "private, no-store",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-resource-policy": "same-origin",
    "x-robots-tag": "noindex",
}


def api_address(env: Mapping[str, str], host: str) -> str:
    """Where the Go API is: production's own address, a preview's own deployment, or the
    laptop's server. The jobs key goes nowhere else."""
    if not env.get("VERCEL"):
        return env.get("JOBS_API_URL", "http://127.0.0.1:8080")
    if env.get("VERCEL_ENV") == "production":
        host = env.get("VERCEL_PROJECT_PRODUCTION_URL", "")
    if not re.fullmatch(r"[A-Za-z0-9.-]+\.vercel\.app", host):
        raise ApiError("api.bad_host")
    return "https://" + host


def opens_from(env: Mapping[str, str], seconds: float = 170) -> Opens:
    """Opens the real spreadsheet, or on a preview the one that isn't there."""

    def opens(spreadsheet: str) -> Sheet:
        if stand_in.wanted(env):
            return stand_in.StandIn()
        return Sheets(signed_in(dict(env)), spreadsheet, seconds=seconds)

    return opens


class Service:
    """What the three addresses do. ``start`` stands between it and the push, for the
    tests."""

    def __init__(self, env: Mapping[str, str]) -> None:
        self._env = env

    def _go(self, host: str) -> Api:
        env = self._env
        bypass = env.get("VERCEL_AUTOMATION_BYPASS_SECRET", "")
        return Api(api_address(env, host), env.get("JOBS_API_KEY", ""), bypass)

    def keyed(self, key: str) -> bool:
        mine = self._env.get("JOBS_API_KEY", "")
        return len(mine) >= 32 and hmac.compare_digest(mine.encode(), key.encode())

    def cron(self, authorization: str) -> bool:
        secret = self._env.get("CRON_SECRET", "")
        wanted = f"Bearer {secret}"
        return len(secret) >= 16 and hmac.compare_digest(wanted.encode(), authorization.encode())

    def push(self, asked: Mapping[str, Any], host: str) -> Outcome:
        go, opens = self._go(host), opens_from(self._env)
        claim, change = asked.get("claim"), asked.get("change")
        if isinstance(claim, str) and claim:
            done = push(go, opens, lambda: claim)
        elif isinstance(change, int):
            return push_after_saves(go, opens, change)
        else:
            return Outcome(code="jobs.bad_request")
        return self._rest(go, opens, done)

    @staticmethod
    def _rest(go: Api, opens: Opens, done: Outcome) -> Outcome:
        """What was saved while it wrote follows."""
        if done.code or not done.behind or done.change is None:
            return done
        return push_after_saves(go, opens, done.change)

    def daily(self, host: str) -> Outcome:
        """Once a day, so the journey's day is right without a save. Without a key it
        asks nobody, and without a linked sheet the Go API refuses: nothing is written
        down then."""
        if not has_key(dict(self._env)) and not stand_in.wanted(self._env):
            return Outcome(code="google.no_key")
        go, opens = self._go(host), opens_from(self._env)
        return self._rest(go, opens, push(go, opens, lambda: go.claim("daily")))

    def look(self, asked: Mapping[str, Any]) -> dict[str, str]:
        """The name of a spreadsheet, if it may be linked."""
        spreadsheet = asked.get("spreadsheet")
        if not isinstance(spreadsheet, str) or not _SPREADSHEET.fullmatch(spreadsheet):
            return {"code": "jobs.bad_request"}
        try:
            title = opens_from(self._env, _LOOK_SECONDS)(spreadsheet).layout().title
        except GoogleError as exc:
            return {"code": str(exc)}
        return {"title": title} if is_test_copy(title) else {"code": "sheet.not_the_test_copy"}

    def read(self, asked: Mapping[str, Any]) -> dict[str, Any]:
        """The Sidecontent tab, or why it can't be read."""
        spreadsheet = asked.get("spreadsheet")
        if not isinstance(spreadsheet, str) or not _SPREADSHEET.fullmatch(spreadsheet):
            return {"code": "jobs.bad_request"}
        try:
            return {"rows": side(opens_from(self._env, _LOOK_SECONDS)(spreadsheet))}
        except Exception as exc:  # noqa: BLE001 - only its code is told
            return {"code": code_of(exc)}


def _asked(environ: Mapping[str, Any]) -> dict[str, Any] | None:
    length = str(environ.get("CONTENT_LENGTH") or "0")
    size = int(length) if length.isdigit() else 0
    if not 0 < size <= _MAX_BODY:
        return None
    try:
        value = json.loads(environ["wsgi.input"].read(size))
    except ValueError:
        return None
    return value if isinstance(value, dict) else None


def _started(work: Callable[[], Outcome]) -> Iterator[bytes]:
    """Says so at once, then works. Nobody may be listening by the end: the Go API has
    the result."""
    yield b'{"started":true}\n'
    try:
        work()
    except Exception as exc:  # noqa: BLE001 - only its kind: a message can quote a value
        sys.stderr.write(f"error jobs {type(exc).__name__}\n")


def application(service: Service) -> Callable[..., Iterable[bytes]]:
    def app(environ: Mapping[str, Any], start_response: Callable[..., Any]) -> Iterable[bytes]:
        def answer(status: str, body: Iterable[bytes]) -> Iterable[bytes]:
            start_response(status, list(SECURITY.items()))
            return body

        method, path = environ.get("REQUEST_METHOD"), str(environ.get("PATH_INFO", ""))
        host = str(environ.get("HTTP_HOST", ""))
        if (method, path) == ("GET", CRON):
            if not service.cron(str(environ.get("HTTP_AUTHORIZATION", ""))):
                return answer("401 Unauthorized", [b"{}"])
            return answer("200 OK", _started(lambda: service.daily(host)))
        if method != "POST" or path not in {PREFIX + one for one in ("/push", "/look", "/read")}:
            return answer("404 Not Found", [b"{}"])
        if not service.keyed(str(environ.get("HTTP_X_JOBS_KEY", ""))):
            return answer("401 Unauthorized", [b"{}"])
        asked = _asked(environ)
        if asked is None:
            return answer("400 Bad Request", [b"{}"])
        if path.endswith("/look"):
            return answer("200 OK", [json.dumps(service.look(asked)).encode()])
        if path.endswith("/read"):
            return answer("200 OK", [json.dumps(service.read(asked)).encode()])
        return answer("200 OK", _started(lambda: service.push(asked, host)))

    return app


app = application(Service(os.environ))
