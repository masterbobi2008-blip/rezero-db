"""Which app a command on the laptop works with: its own on ``dev``, or the live one (phase
78). Everything fails closed.

- Without ``--production`` only an app on the laptop itself is asked, never another address,
  and what it answers must not be the live app's data.
- With ``--production`` the settings are others (``LIVE_API_URL``, ``LIVE_JOBS_API_KEY``,
  ``LIVE_BACKUP_DATABASE_URL``), the words must be typed, and the app that answers must say
  itself that it is the live one (``live`` in ``GET /sheet/data``).
- The comparison also reads the database: its host is held against production's
  (``MOVE_PRODUCTION_HOST``), as the move and the restore do.

Prints codes only, never an address, a host or a key.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

LAPTOP = "http://127.0.0.1:8080"
_LAPTOPS = {"127.0.0.1", "localhost"}


class LiveError(Exception):
    """A short code only."""


@dataclass(frozen=True, repr=False)
class Where:
    """The app to ask, and the database it stands on."""

    api: str
    key: str
    database: str
    live: bool

    def checked(self, data: Mapping[str, Any]) -> None:
        """Holds the app's own word against what was asked for."""
        if (data.get("live") is True) is not self.live:
            raise LiveError("live.not_the_live_app" if self.live else "live.production_needs_flag")


def _host(url: str, code: str) -> str:
    """Lower-case, without Neon's ``-pooler``: both addresses are one database."""
    try:
        host = urlsplit(url).hostname
    except ValueError:
        host = None
    if not host:
        raise LiveError(code)
    return host.lower().replace("-pooler", "")


def words_for(command: str) -> str:
    return "compare with production" if command == "compare" else f"{command} to production"


def where(
    env: Mapping[str, str], command: str, production: bool, ask: Callable[[str], str] = input
) -> Where:
    """Where ``command`` may work. ``ask`` reads the typed words."""
    before = "LIVE_" if production else ""
    api = env.get(before + "API_URL", "") if production else env.get("JOBS_API_URL", LAPTOP)
    if production and not api:
        raise LiveError("live.no_address")
    on_laptop = _host(api, "live.bad_address") in _LAPTOPS
    if on_laptop is production:
        raise LiveError("live.not_the_live_app" if production else "live.production_needs_flag")
    key = env.get(before + "JOBS_API_KEY", "")
    if production and not key:
        raise LiveError("live.no_key")
    database = ""
    if command == "compare":
        database = env.get(before + "BACKUP_DATABASE_URL", "")
        if production and not database:
            raise LiveError("live.no_database")
        if database:
            theirs = env.get("MOVE_PRODUCTION_HOST", "").strip().lower().replace("-pooler", "")
            if not theirs:
                raise LiveError("live.no_production_host")
            if (_host(database, "live.bad_database") == theirs) is not production:
                raise LiveError(
                    "live.not_production" if production else "live.production_needs_flag"
                )
    if production:
        words = words_for(command)
        try:
            typed = ask(f"This is PRODUCTION. Type '{words}' to go on: ")
        except EOFError, OSError:  # no window to ask in: not confirmed
            typed = ""
        if typed.strip() != words:
            raise LiveError("live.not_confirmed")
    return Where(api, key, database, production)
