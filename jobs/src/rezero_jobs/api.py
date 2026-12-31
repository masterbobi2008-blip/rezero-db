"""Asking the Go API (D8 A4): what to write, may I now, and how it ended.

The push has no database login. The jobs key opens the /sheet routes and a backup's
beginning and end (phase 73), nothing else. ``Asker`` asks with somebody else's right:
the visitor's session for the export, the laptop's key for a stored backup.
"""

from __future__ import annotations

import urllib.parse
from collections.abc import Mapping
from typing import Any

import requests

_TIMEOUT = (10, 45)
_REFUSED = {
    "urn:rezero-db:problem:sheet-busy": "sheet.busy",
    "urn:rezero-db:problem:sheet-not-linked": "sheet.not_linked",
    "urn:rezero-db:problem:sheet-claim-over": "sheet.claim_over",
    "urn:rezero-db:problem:sheet-nothing-to-do": "sheet.nothing_to_do",
    "urn:rezero-db:problem:backup-busy": "backup.busy",
    "urn:rezero-db:problem:backup-made": "backup.made",
    "urn:rezero-db:problem:backup-over": "backup.over",
}


class ApiError(Exception):
    """A short code only."""


class Asker:
    """One Go API, asked with the headers given."""

    def __init__(
        self,
        base_url: str,
        headers: Mapping[str, str],
        bypass: str = "",
        session: requests.Session | None = None,
    ) -> None:
        parts = urllib.parse.urlsplit(base_url)
        local = parts.hostname in {"127.0.0.1", "localhost"}
        if not parts.hostname or (
            parts.scheme != "https" and not (parts.scheme == "http" and local)
        ):
            raise ApiError("api.bad_address")
        self._base = f"{parts.scheme}://{parts.netloc}/api/v1"
        self._headers = {**headers, "user-agent": "rezero-jobs"}
        if bypass:  # past Vercel's sign-in wall, on a preview
            self._headers["x-vercel-protection-bypass"] = bypass
        self._session = session or requests.Session()

    def __repr__(self) -> str:  # no key and no cookie shows
        return f"{type(self).__name__}(...)"

    def _ask(self, method: str, path: str, body: Mapping[str, Any] | None = None) -> Any:
        try:
            answer = self._session.request(
                method,
                self._base + path,
                headers=self._headers,
                json=body,
                timeout=_TIMEOUT,
                allow_redirects=False,
            )
            value = answer.json() if answer.status_code != 204 else None
        except requests.RequestException, ValueError:
            raise ApiError("api.unreachable") from None
        if answer.status_code in {200, 204}:
            return value
        if answer.status_code == 401:
            raise ApiError("api.key_refused")
        if answer.status_code == 404:
            raise ApiError("api.not_found")
        if answer.status_code == 409 and isinstance(value, dict):
            raise ApiError(_REFUSED.get(value.get("type", ""), "api.http_409"))
        raise ApiError(f"api.http_{answer.status_code}")

    def export(self) -> dict[str, Any]:
        """Everything the app shows whoever asks, as tables."""
        value: dict[str, Any] = self._ask("GET", "/export")
        return value

    def stored(self) -> list[dict[str, Any]]:
        """The finished backups, newest first."""
        value: list[dict[str, Any]] = self._ask("GET", "/backups/stored")["backups"]
        return value

    def stored_one(self, backup: str) -> dict[str, Any]:
        value: dict[str, Any] = self._ask("GET", f"/backups/stored/{backup}")
        return value

    def arrived(self, backup: str) -> None:
        self._ask("POST", f"/backups/stored/{backup}/arrived", {})


class Api(Asker):
    """The Go API, asked with the jobs service's own key."""

    def __init__(
        self, base_url: str, key: str, bypass: str = "", session: requests.Session | None = None
    ) -> None:
        super().__init__(base_url, {"x-jobs-key": key}, bypass, session)
        if len(key) < 32:
            raise ApiError("api.no_key")

    def claim_backup(self) -> dict[str, Any]:
        """The night's backup may begin."""
        value: dict[str, Any] = self._ask("POST", "/backups/claim", {})
        return value

    def finish_backup(self, result: Mapping[str, Any]) -> dict[str, Any]:
        value: dict[str, Any] = self._ask("POST", "/backups/finish", result)
        return value

    def checked_backup(self, result: Mapping[str, Any]) -> None:
        """How a check ended: without a code all is right."""
        self._ask("POST", "/backups/checked", result)

    def data(self) -> dict[str, Any]:
        """Everything a push writes, every name already through the reveal rules."""
        value: dict[str, Any] = self._ask("GET", "/sheet/data")
        return value

    def claim(self, why: str, change: int | None = None) -> str:
        """The sheet for one push. After a save, ``change`` is the one it answers."""
        body: dict[str, Any] = {"why": why}
        if change is not None:
            body["change"] = change
        return str(self._ask("POST", "/sheet/push/claim", body)["claim"])

    def finish(self, result: Mapping[str, Any]) -> dict[str, Any]:
        value: dict[str, Any] = self._ask("POST", "/sheet/push/finish", result)
        return value
