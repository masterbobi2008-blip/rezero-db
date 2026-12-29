"""The jobs on the laptop (docs/runbook.md, "The Google Sheet").

    uv run --locked --project jobs python -m rezero_jobs push --check   what would change
    uv run --locked --project jobs python -m rezero_jobs push           write it
    uv run --locked --project jobs python -m rezero_jobs link --check   App Ids by name: what fits
    uv run --locked --project jobs python -m rezero_jobs link           write them into Sidecontent
    uv run --locked --project jobs python -m rezero_jobs serve          pushes when the app asks

Settings come from the environment only: JOBS_API_KEY, GOOGLE_KEY_FILE (the path of
the service account's key file, outside the repository) and JOBS_API_URL (the Go
API; the laptop's own by default). Prints tab names, row and volume numbers, counts,
codes and IDs only.
"""

from __future__ import annotations

import argparse
import os
import sys
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIRequestHandler, WSGIServer, make_server

from rezero_jobs.api import Api, ApiError
from rezero_jobs.google import GoogleError, Sheets, signed_in
from rezero_jobs.own import Links
from rezero_jobs.push import Outcome, check, check_link, link, push


def _say(line: str = "") -> None:
    sys.stdout.write(line + "\n")


def _tell(outcome: Outcome, dry: bool) -> int:
    if outcome.code:
        _say(f"Stopped: {outcome.code}" + (f" ({outcome.error_id})" if outcome.error_id else ""))
        return 1
    what = "cells would change" if dry else "cells written"
    for tab in outcome.tabs:
        _say(f"{tab.tab:<17}{tab.rows:>6} rows{tab.cells:>8} {what}")
    if outcome.links:
        _tell_links(outcome.links)
    for missing in outcome.missing:
        rows = ": " + ", ".join(missing.rows) if missing.rows else ""
        more = " and more" if missing.rows and missing.count > len(missing.rows) else ""
        _say(f"No row in {missing.tab} for {missing.count}{rows}{more}")
    _say("Nothing was written." if dry else "The sheet is written.")
    if outcome.behind:
        _say("Something was saved meanwhile: push once more.")
    return 0


def _tell_links(links: Links) -> None:
    _say(f"Already right: {links.already} rows")
    for words, rows in (("no story has this name", links.no_story), ("twice", links.twice)):
        if rows:
            _say(f"Left alone, {words}: rows {', '.join(map(str, rows))}")


class _Server(ThreadingMixIn, WSGIServer):
    daemon_threads = True


class _Quiet(WSGIRequestHandler):
    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        """No request line."""


def _serve() -> int:
    from rezero_jobs.web import app

    with make_server("127.0.0.1", 8082, app, _Server, _Quiet) as server:
        _say("The jobs service is on http://127.0.0.1:8082")
        sys.stdout.flush()
        server.serve_forever()
    return 0


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="rezero_jobs")
    commands = parser.add_subparsers(dest="command", required=True)
    pushing = commands.add_parser("push", help="write the app's data into the linked sheet")
    pushing.add_argument("--check", action="store_true", help="only count what would change")
    linking = commands.add_parser("link", help="write each story's App Id beside its name")
    linking.add_argument("--check", action="store_true", help="only say what fits")
    commands.add_parser("serve", help="the jobs service on the laptop, for Settings' room")
    chosen = parser.parse_args(arguments)
    if chosen.command == "serve":
        return _serve()
    env = dict(os.environ)
    try:
        go = Api(env.get("JOBS_API_URL", "http://127.0.0.1:8080"), env.get("JOBS_API_KEY", ""))
        session = signed_in(env)
    except (ApiError, GoogleError) as exc:
        return _tell(Outcome(code=str(exc)), dry=True)
    works = {"push": (push, check), "link": (link, check_link)}
    work = works[chosen.command][chosen.check]
    return _tell(work(go, lambda spreadsheet: Sheets(session, spreadsheet)), chosen.check)


if __name__ == "__main__":
    sys.exit(main())
