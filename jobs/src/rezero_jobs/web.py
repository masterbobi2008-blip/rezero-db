"""The WSGI app Vercel runs (api/jobs.py) and the laptop serves (``python -m rezero_jobs
serve``), phase 71. The Go API, Vercel's daily clock and the laptop's own command ask
here; a page only for "Download everything".

    POST /api/v1/jobs/push   the push after a save, or one asked for (the claim comes along)
    POST /api/v1/jobs/look   opens a spreadsheet and says its name
    POST /api/v1/jobs/read   the Sidecontent tab as it stands, for Pull (phase 72)
    POST /api/v1/jobs/backup one backup, its claim comes along (phase 73)
    POST /api/v1/jobs/check  reads a stored backup and says whether it is whole (phase 74)
    GET  /api/jobs           Vercel Cron, once a day: the backup, then the push

    GET  /api/v1/jobs/export/excel, /json   the visitor's own session decides
    GET  /api/v1/jobs/backups/<id>          a backup's bytes, with the laptop's key
    GET  /api/v1/jobs/files/<sha256>        a stored file's bytes, the same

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
from functools import partial
from typing import Any

from rezero_jobs import backup, stand_in, unpack
from rezero_jobs.api import Api, ApiError, Asker
from rezero_jobs.blob import Blob, BlobError
from rezero_jobs.google import GoogleError, Sheets, has_key, signed_in
from rezero_jobs.push import (
    Opens,
    Outcome,
    Sheet,
    code_of,
    may_open,
    push,
    push_after_saves,
    side,
)

PREFIX = "/api/v1/jobs"
CRON = "/api/jobs"
_MAX_BODY = 4096
_LOOK_SECONDS = 20.0
_SPREADSHEET = re.compile(r"[A-Za-z0-9_-]{20,100}")
_SESSION = re.compile(r"(?:^|;\s*)(__Host-rezero_session=[A-Za-z0-9_-]{1,200})(?:;|$)", re.ASCII)
_BACKUP = re.compile(r"/backups/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})", re.ASCII)
_FILE = re.compile(r"/files/([0-9a-f]{64})", re.ASCII)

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


Bytes = tuple[int, Iterator[bytes]]
"""A file on its way: its size and its pieces."""


class Service:
    """What the addresses do."""

    def __init__(self, env: Mapping[str, str]) -> None:
        self._env = env
        # The laptop's copy is never the live app, whatever its settings say.
        self._live = bool(env.get("VERCEL")) and env.get("VERCEL_ENV") == "production"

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
            done = push(go, opens, lambda: claim, live=self._live)
        elif isinstance(change, int):
            return push_after_saves(go, opens, change, live=self._live)
        else:
            return Outcome(code="jobs.bad_request")
        return self._rest(go, opens, done)

    def _rest(self, go: Api, opens: Opens, done: Outcome) -> Outcome:
        """What was saved while it wrote follows."""
        if done.code or not done.behind or done.change is None:
            return done
        return push_after_saves(go, opens, done.change, live=self._live)

    def nightly(self, host: str) -> None:
        """The backup first, then the push. What goes wrong in one never stops the other."""
        for work in (self.daily_backup, self.daily):
            try:
                work(host)
            except Exception as exc:  # noqa: BLE001 - only its kind: a message can quote a value
                sys.stderr.write(f"error jobs {type(exc).__name__}\n")

    # --- Backups (phase 73) ---

    def store(self) -> backup.Store:
        if stand_in.store_wanted(self._env):
            return stand_in.StandInStore()
        # Vercel's snippet wraps the token in quotes, and a copy into .env may keep them.
        return Blob(self._env.get("BLOB_READ_WRITE_TOKEN", "").strip().strip("\"'"))

    def _back_up(self, go: Api, claim: Mapping[str, Any], kind: str) -> str | None:
        env = self._env
        make = partial(backup.make, env.get("BACKUP_DATABASE_URL", ""))
        try:
            store = self.store()
        except BlobError as exc:  # said at once, or the room waits until the claim runs out
            go.finish_backup({"claim": claim["claim"], "code": str(exc)})
            return str(exc)
        return backup.back_up(go, store, make, claim, kind, backup.environment(env))

    def daily_backup(self, host: str) -> str | None:
        """Without its settings it asks nobody: nothing is written down then."""
        env = self._env
        if not env.get("BACKUP_DATABASE_URL"):
            return "backup.not_set_up"
        if not env.get("BLOB_READ_WRITE_TOKEN") and not stand_in.store_wanted(env):
            return "backup.not_set_up"
        go = self._go(host)
        try:
            claim = go.claim_backup()
        except ApiError as exc:
            return str(exc)  # another runs, or this night's is made
        return self._back_up(go, claim, "daily")

    def backup(self, asked: Mapping[str, Any], host: str) -> str | None:
        """ "Back up now": the Go API has begun it."""
        return self._back_up(self._go(host), asked, "manual")

    def check(self, asked: Mapping[str, Any], host: str) -> None:
        """ "Check this backup": the Go API names it, and is told what was found."""
        go = self._go(host)
        result: dict[str, Any] = {"id": asked["id"]}
        try:
            unpack.check(self.store(), str(asked["name"]), str(asked["sha256"]))
        except backup.BackupError as exc:
            result["code"] = str(exc)
            if exc.count is not None:
                result["count"] = exc.count
        except Exception as exc:  # noqa: BLE001 - only its code is told
            result["code"] = backup.code_of(exc)
        go.checked_backup(result)

    def _asker(self, host: str, headers: Mapping[str, str]) -> Asker:
        bypass = self._env.get("VERCEL_AUTOMATION_BYPASS_SECRET", "")
        return Asker(api_address(self._env, host), headers, bypass)

    def stored_backup(self, one: str, key: str, host: str) -> Bytes | None:
        """A backup's bytes. The Go API says whether the key may have them."""
        row = self._asker(host, {"x-backup-key": key}).stored_one(one)
        return self.store().stream(str(row["name"]))

    def stored_file(self, sha256: str, key: str, host: str) -> Bytes | None:
        """A cover's or an attached file's bytes, for the laptop's copy."""
        self._asker(host, {"x-backup-key": key}).stored()
        found = backup.stored_key(self._env.get("BACKUP_DATABASE_URL", ""), sha256)
        return None if found is None else self.store().stream(found)

    def export(self, form: str, cookie: str, host: str) -> tuple[bytes, str]:
        """The file and what it is. The Go API answers only a signed-in visitor."""
        from rezero_jobs import export  # openpyxl takes a while to load, a push needs none

        session = _SESSION.search(cookie)
        if session is None:
            raise ApiError("api.key_refused")
        data = self._asker(host, {"cookie": session[1]}).export()
        if form == "excel":
            return export.as_excel(data), export.EXCEL
        return export.as_json(data), "application/json"

    def daily(self, host: str) -> Outcome:
        """Once a day, so the journey's day is right without a save. Without a key it
        asks nobody, and without a linked sheet the Go API refuses: nothing is written
        down then."""
        if not has_key(dict(self._env)) and not stand_in.wanted(self._env):
            return Outcome(code="google.no_key")
        go, opens = self._go(host), opens_from(self._env)
        return self._rest(go, opens, push(go, opens, lambda: go.claim("daily"), live=self._live))

    def look(self, asked: Mapping[str, Any]) -> dict[str, str]:
        """The name of a spreadsheet, if it may be linked."""
        spreadsheet = asked.get("spreadsheet")
        if not isinstance(spreadsheet, str) or not _SPREADSHEET.fullmatch(spreadsheet):
            return {"code": "jobs.bad_request"}
        try:
            title = opens_from(self._env, _LOOK_SECONDS)(spreadsheet).layout().title
        except GoogleError as exc:
            return {"code": str(exc)}
        if may_open(title, self._live):
            return {"title": title}
        return {"code": "sheet.not_the_test_copy"}

    def read(self, asked: Mapping[str, Any]) -> dict[str, Any]:
        """The Sidecontent tab, or why it can't be read."""
        spreadsheet = asked.get("spreadsheet")
        if not isinstance(spreadsheet, str) or not _SPREADSHEET.fullmatch(spreadsheet):
            return {"code": "jobs.bad_request"}
        try:
            return {"rows": side(opens_from(self._env, _LOOK_SECONDS)(spreadsheet), self._live)}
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


def _started(work: Callable[[], object]) -> Iterator[bytes]:
    """Says so at once, then works. Nobody may be listening by the end: the Go API has
    the result."""
    yield b'{"started":true}\n'
    try:
        work()
    except Exception as exc:  # noqa: BLE001 - only its kind: a message can quote a value
        sys.stderr.write(f"error jobs {type(exc).__name__}\n")


def application(service: Service) -> Callable[..., Iterable[bytes]]:
    def app(environ: Mapping[str, Any], start_response: Callable[..., Any]) -> Iterable[bytes]:
        def answer(
            status: str, body: Iterable[bytes], more: Mapping[str, str] | None = None
        ) -> Iterable[bytes]:
            start_response(status, list({**SECURITY, **(more or {})}.items()))
            return body

        def download() -> Iterable[bytes]:
            """The addresses that send a file; whatever is wrong says no more than that."""
            asked, key = path.removeprefix(PREFIX), str(environ.get("HTTP_X_BACKUP_KEY", ""))
            try:
                if asked in {"/export/excel", "/export/json"}:
                    cookie = str(environ.get("HTTP_COOKIE", ""))
                    data, kind = service.export(asked.rpartition("/")[2], cookie, host)
                    return answer(
                        "200 OK", [data], {"content-type": kind, "content-length": str(len(data))}
                    )
                found = None
                if one := _BACKUP.fullmatch(asked):
                    found = service.stored_backup(one[1], key, host)
                elif one := _FILE.fullmatch(asked):
                    found = service.stored_file(one[1], key, host)
            except (ApiError, BlobError, backup.BackupError) as exc:
                if str(exc) == "api.key_refused":
                    return answer("401 Unauthorized", [b"{}"])
                if str(exc) != "api.not_found":
                    sys.stderr.write(f"error jobs {exc}\n")
                    return answer("502 Bad Gateway", [b"{}"])
                found = None
            if found is None:
                return answer("404 Not Found", [b"{}"])
            size, pieces = found
            return answer(
                "200 OK",
                pieces,
                {"content-type": "application/octet-stream", "content-length": str(size)},
            )

        method, path = environ.get("REQUEST_METHOD"), str(environ.get("PATH_INFO", ""))
        host = str(environ.get("HTTP_HOST", ""))
        if (method, path) == ("GET", CRON):
            if not service.cron(str(environ.get("HTTP_AUTHORIZATION", ""))):
                return answer("401 Unauthorized", [b"{}"])
            return answer("200 OK", _started(lambda: service.nightly(host)))
        if method == "GET" and path.startswith(PREFIX + "/"):
            return download()
        posts = ("/push", "/look", "/read", "/backup", "/check")
        if method != "POST" or path not in {PREFIX + one for one in posts}:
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
        if path.endswith("/backup"):
            return answer("200 OK", _started(lambda: service.backup(asked, host)))
        if path.endswith("/check"):
            return answer("200 OK", _started(lambda: service.check(asked, host)))
        return answer("200 OK", _started(lambda: service.push(asked, host)))

    return app


app = application(Service(os.environ))
