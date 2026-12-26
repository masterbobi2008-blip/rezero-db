"""Asking the Go API (D8 A4): is this person signed in, and may this file be shown?

The service never decides either: the sign-in and the cover rule live in Go.
The person's own cookies are passed on (on a preview that also carries them
past Vercel's sign-in wall).
"""

from __future__ import annotations

import http.client
import urllib.parse

_TIMEOUT_SECONDS = 30


class ApiError(Exception):
    """A short code only."""


class Api:
    def __init__(self, base_url: str, key: str, bypass: str = "") -> None:
        parts = urllib.parse.urlsplit(base_url)
        local = parts.hostname in {"127.0.0.1", "localhost"}
        if not parts.hostname or (
            parts.scheme != "https" and not (parts.scheme == "http" and local)
        ):
            raise ApiError("api.bad_address")
        self._https = parts.scheme == "https"
        self._host = parts.hostname
        self._port = parts.port
        self._key = key
        self._bypass = bypass

    def __repr__(self) -> str:  # the key never shows
        return "Api(...)"

    def _status(self, path: str, cookie: str, extra: dict[str, str]) -> int:
        kind = http.client.HTTPSConnection if self._https else http.client.HTTPConnection
        connection = kind(self._host, self._port, timeout=_TIMEOUT_SECONDS)
        headers = {"cookie": cookie, "user-agent": "rezero-media", **extra}
        if self._bypass:
            headers["x-vercel-protection-bypass"] = self._bypass
        try:
            connection.request("GET", "/api/v1" + path, headers=headers)
            answer = connection.getresponse()
            answer.read()
            return answer.status
        except OSError, http.client.HTTPException, ValueError:
            raise ApiError("api.unreachable") from None
        finally:
            connection.close()

    def signed_in(self, cookie: str) -> bool:
        status = self._status("/session", cookie, {})
        if status not in (200, 401):
            raise ApiError(f"api.http_{status}")
        return status == 200

    def may_show(self, cookie: str, file_id: str) -> int:
        """204 it may be shown, 404 it may not, 401 not signed in."""
        status = self._status(
            f"/media-access/{urllib.parse.quote(file_id, safe='')}",
            cookie,
            {"x-media-key": self._key},
        )
        if status not in (204, 401, 404):
            raise ApiError(f"api.http_{status}")
        return status
