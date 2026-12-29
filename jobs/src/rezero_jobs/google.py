"""Google's side: one read of the layout, one read of values, one write (phase 69).

Plain HTTPS to the Sheets API with ``requests``; ``google-auth`` signs in with the
service account. An error is a short code: neither Google's words nor the
spreadsheet's ID ever leave this file.
"""

from __future__ import annotations

import json
import time
import urllib.parse
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import google.auth.exceptions
import requests
from google.auth.transport.requests import AuthorizedSession
from google.oauth2 import service_account

SHEETS = "https://sheets.googleapis.com/v4/spreadsheets/"
_SCOPE = "https://www.googleapis.com/auth/spreadsheets"
_LAYOUT = "properties.title,sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))"
_TIMEOUT = (10, 45)
_WAITS = (1.0, 5.0, 15.0)
"""Seconds before each new try of a call that wasn't answered well."""


class GoogleError(Exception):
    """A short code only."""


@dataclass(frozen=True)
class TabInfo:
    sheet_id: int
    rows: int
    columns: int


@dataclass(frozen=True)
class Layout:
    title: str
    tabs: dict[str, TabInfo]


_KEYED = ("GOOGLE_SERVICE_ACCOUNT", "GOOGLE_KEY_FILE")


def has_key(env: dict[str, str]) -> bool:
    return any(env.get(name) for name in _KEYED)


def signed_in(env: dict[str, str]) -> requests.Session:
    """A session signed in as the service account: the key's JSON on the server,
    the path of its file on the laptop."""
    text, path = (env.get(name, "") for name in _KEYED)
    if not text and not path:
        raise GoogleError("google.no_key")
    try:
        info = json.loads(text or Path(path).read_text(encoding="utf-8"))
        if not isinstance(info, dict):
            raise ValueError
        # google-auth's constructors carry no types.
        credentials = service_account.Credentials.from_service_account_info(  # type: ignore[no-untyped-call]
            info, scopes=[_SCOPE]
        )
    except OSError, ValueError, KeyError, TypeError, google.auth.exceptions.GoogleAuthError:
        raise GoogleError("google.bad_key") from None
    session: requests.Session = AuthorizedSession(credentials)  # type: ignore[no-untyped-call]
    return session


class Sheets:
    """One spreadsheet of the Sheets API, with a time by which it must be done."""

    def __init__(
        self,
        session: requests.Session,
        spreadsheet: str,
        *,
        seconds: float = 170,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._session = session
        self._address = SHEETS + urllib.parse.quote(spreadsheet, safe="")
        self._clock = clock
        self._sleep = sleep
        self._until = clock() + seconds

    def __repr__(self) -> str:  # the ID never shows
        return "Sheets(...)"

    def _ask(self, method: str, path: str, **what: Any) -> Any:
        """Asks again after no answer, "too many" and Google's own errors. Every call
        here may run twice: a push writes the same cells again."""
        code = "google.no_answer"
        for wait in (0.0, *_WAITS):
            if self._clock() + wait >= self._until:
                raise GoogleError("google.out_of_time" if wait == 0.0 else code)
            if wait:
                self._sleep(wait)
            try:
                answer = self._session.request(
                    method, self._address + path, timeout=_TIMEOUT, allow_redirects=False, **what
                )
            except google.auth.exceptions.RefreshError:
                raise GoogleError("google.key_refused") from None
            except requests.RequestException, google.auth.exceptions.TransportError:
                code = "google.no_answer"
                continue
            match answer.status_code:
                case 200:
                    try:
                        return answer.json()
                    except ValueError:
                        code = "google.no_answer"
                case 401 | 403:
                    raise GoogleError("google.refused")
                case 404:
                    raise GoogleError("google.not_found")
                case 429:
                    code = "google.too_many"
                case status if status >= 500:
                    code = "google.server"
                case status:
                    raise GoogleError(f"google.http_{status}")
        raise GoogleError(code)

    def layout(self) -> Layout:
        """The title and the tabs with their sizes; no cell is read."""
        answer = self._ask("GET", "", params={"fields": _LAYOUT})
        tabs = {}
        for sheet in answer.get("sheets", []):
            facts = sheet["properties"]
            grid = facts.get("gridProperties", {})
            tabs[facts["title"]] = TabInfo(
                # Google leaves a 0 out of its answers: the first tab's ID can be one.
                facts.get("sheetId", 0),
                grid.get("rowCount", 0),
                grid.get("columnCount", 0),
            )
        return Layout(answer.get("properties", {}).get("title", ""), tabs)

    def read(self, ranges: Sequence[str]) -> list[list[list[Any]]]:
        """Each range's rows as plain values (a date is its number)."""
        params = {
            "ranges": list(ranges),
            "majorDimension": "ROWS",
            "valueRenderOption": "UNFORMATTED_VALUE",
            "dateTimeRenderOption": "SERIAL_NUMBER",
        }
        answer = self._ask("GET", "/values:batchGet", params=params)
        return [part.get("values", []) for part in answer.get("valueRanges", [])]

    def write(self, changes: list[dict[str, Any]]) -> None:
        """All of them or none: Google applies one batchUpdate as a whole."""
        self._ask("POST", ":batchUpdate", json={"requests": changes})
