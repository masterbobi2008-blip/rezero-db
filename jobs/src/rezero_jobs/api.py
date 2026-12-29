"""Asking the Go API (D8 A4): what to write, may I now, and how it ended.

The jobs service has no database login. Its key opens the /sheet routes only.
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
}


class ApiError(Exception):
    """A short code only."""


class Api:
    def __init__(
        self, base_url: str, key: str, bypass: str = "", session: requests.Session | None = None
    ) -> None:
        parts = urllib.parse.urlsplit(base_url)
        local = parts.hostname in {"127.0.0.1", "localhost"}
        if not parts.hostname or (
            parts.scheme != "https" and not (parts.scheme == "http" and local)
        ):
            raise ApiError("api.bad_address")
        if len(key) < 32:
            raise ApiError("api.no_key")
        self._base = f"{parts.scheme}://{parts.netloc}/api/v1"
        self._headers = {"x-jobs-key": key, "user-agent": "rezero-jobs"}
        if bypass:  # past Vercel's sign-in wall, on a preview
            self._headers["x-vercel-protection-bypass"] = bypass
        self._session = session or requests.Session()

    def __repr__(self) -> str:  # the key never shows
        return "Api(...)"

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
            value = answer.json()
        except requests.RequestException, ValueError:
            raise ApiError("api.unreachable") from None
        if answer.status_code == 200:
            return value
        if answer.status_code == 401:
            raise ApiError("api.key_refused")
        if answer.status_code == 409 and isinstance(value, dict):
            raise ApiError(_REFUSED.get(value.get("type", ""), "api.http_409"))
        raise ApiError(f"api.http_{answer.status_code}")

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
