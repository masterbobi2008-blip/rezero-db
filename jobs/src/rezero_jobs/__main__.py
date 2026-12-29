"""The jobs on the laptop (docs/runbook.md, "The Google Sheet").

    uv run --locked --project jobs python -m rezero_jobs push --check   what would change
    uv run --locked --project jobs python -m rezero_jobs push           write it

Settings come from the environment only: JOBS_API_KEY, GOOGLE_KEY_FILE (the path of
the service account's key file, outside the repository) and JOBS_API_URL (the Go
API; the laptop's own by default). Prints tab names, counts, codes and IDs only.
"""

from __future__ import annotations

import argparse
import os
import sys

from rezero_jobs.api import Api, ApiError
from rezero_jobs.google import GoogleError, Sheets, signed_in
from rezero_jobs.push import Outcome, check, push


def _say(line: str = "") -> None:
    sys.stdout.write(line + "\n")


def _tell(outcome: Outcome, dry: bool) -> int:
    if outcome.code:
        _say(f"Stopped: {outcome.code}" + (f" ({outcome.error_id})" if outcome.error_id else ""))
        return 1
    what = "cells would change" if dry else "cells written"
    for tab in outcome.tabs:
        _say(f"{tab.tab:<14}{tab.rows:>6} rows{tab.cells:>8} {what}")
    _say("Nothing was written." if dry else "The sheet is written.")
    if outcome.behind:
        _say("Something was saved meanwhile: push once more.")
    return 0


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="rezero_jobs")
    commands = parser.add_subparsers(dest="command", required=True)
    pushing = commands.add_parser("push", help="write the app's data into the linked sheet")
    pushing.add_argument("--check", action="store_true", help="only count what would change")
    chosen = parser.parse_args(arguments)
    env = dict(os.environ)
    try:
        go = Api(env.get("JOBS_API_URL", "http://127.0.0.1:8080"), env.get("JOBS_API_KEY", ""))
        session = signed_in(env)
    except (ApiError, GoogleError) as exc:
        return _tell(Outcome(code=str(exc)), dry=True)
    work = check if chosen.check else push
    return _tell(work(go, lambda spreadsheet: Sheets(session, spreadsheet)), chosen.check)


if __name__ == "__main__":
    sys.exit(main())
