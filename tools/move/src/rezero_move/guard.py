"""What the move may touch, and the locks that keep it off production (phase 21).

Three locks, all failing closed:

1. The login: ``rezero_move`` (migration 00013) keeps a password nobody knows
   on every branch until one is set on purpose.
2. The host: the connection string's host is compared with production's
   (``MOVE_PRODUCTION_HOST``). A run on production needs ``--production`` and
   the typed words ``move to production``. With no production host set, the
   move refuses every run.
3. Foreign rows: a database holding anything the last move didn't write (made-up
   data, or Bobi's own gen-2 edits) is refused, so a re-run can't wipe his work.

Nothing here prints a connection string or a host.
"""

from __future__ import annotations

import os
import re
from collections.abc import Callable
from dataclasses import dataclass
from urllib.parse import urlsplit

from rezero_move.safe import MoveError

CONFIRMATION = "move to production"

_SEQ_END = re.compile(r"^change_seq_end=(\d+)$", re.MULTILINE)


def endpoint(url: str) -> str:
    """A connection string's host, lower-case, without Neon's ``-pooler`` suffix
    (the pooled and direct addresses of one branch are the same database)."""
    try:
        host = urlsplit(url).hostname
    except ValueError:
        host = None
    if not host:
        raise MoveError("guard.bad_url")
    return host.lower().replace("-pooler", "")


@dataclass(frozen=True)
class Target:
    """Where the move was told to write."""

    url: str
    production: bool


def choose_target(
    environ: dict[str, str] | os._Environ[str],
    *,
    production_flag: bool,
    discard_flag: bool,
    ask: Callable[[str], str] = input,
) -> Target:
    """Reads the target from the environment and applies locks 1 and 2.

    ``ask`` is how the typed words are read (a test passes its own).
    """
    url = environ.get("MOVE_DATABASE_URL", "")
    if not url:
        raise MoveError("guard.no_database_url")
    host = environ.get("MOVE_PRODUCTION_HOST", "").strip().lower().replace("-pooler", "")
    if not host:
        raise MoveError("guard.no_production_host")
    is_production = endpoint(url) == host
    if is_production:
        if discard_flag:
            raise MoveError("guard.discard_on_production")
        if not production_flag:
            raise MoveError("guard.production_needs_flag")
        try:
            typed = ask(f"This is PRODUCTION. Type '{CONFIRMATION}' to go on: ")
        except EOFError, OSError:  # no terminal to ask on: not confirmed
            typed = ""
        if typed.strip() != CONFIRMATION:
            raise MoveError("guard.not_confirmed")
    elif production_flag:
        raise MoveError("guard.flag_on_other_branch")
    return Target(url, is_production)


def end_of_last_move(report: str) -> int | None:
    """The change counter a successful move recorded in its job-run report."""
    found = _SEQ_END.search(report)
    return int(found.group(1)) if found else None
