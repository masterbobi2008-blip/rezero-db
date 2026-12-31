"""The jobs on the laptop (docs/runbook.md, "The Google Sheet").

    uv run --locked --project jobs python -m rezero_jobs push --check   what would change
    uv run --locked --project jobs python -m rezero_jobs push           write it
    uv run --locked --project jobs python -m rezero_jobs link --check   App Ids by name: what fits
    uv run --locked --project jobs python -m rezero_jobs link           write them into Sidecontent
        push, link and compare take --production for the live app (live.py)
    uv run --locked --project jobs python -m rezero_jobs serve          pushes when the app asks
    uv run --locked --project jobs python -m rezero_jobs backup fetch   copy the backups here
    uv run --locked --project jobs python -m rezero_jobs backup restore FILE [--check]
                                                                        put one back
    uv run --locked --project jobs python -m rezero_jobs compare        gen 1 and gen 2, held
                                                                        against each other

Settings come from the environment only: JOBS_API_KEY, GOOGLE_KEY_FILE (the path of
the service account's key file, outside the repository) and JOBS_API_URL (the Go
API; the laptop's own by default). With ``--production`` they are LIVE_API_URL,
LIVE_JOBS_API_KEY and LIVE_BACKUP_DATABASE_URL instead (docs/switch.md). ``backup fetch``
(docs/runbook.md, "Backups") has its own: BACKUP_FETCH_KEY, BACKUP_FOLDER and
BACKUP_API_URL. ``backup restore`` ("Put a backup back") writes only to
RESTORE_DATABASE_URL, an empty database (restore.py). ``compare`` ("The comparison") asks
the Go API like a push, reads BACKUP_DATABASE_URL and writes only its own file; it never
talks to Google. Prints tab and column names, row and volume numbers, counts, codes and
IDs only.
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIRequestHandler, WSGIServer, make_server

from rezero_jobs.api import Api, ApiError
from rezero_jobs.google import GoogleError, Sheets, signed_in
from rezero_jobs.live import LiveError, Where, where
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


def _fetch(folder: str) -> int:
    from rezero_jobs.fetch import FetchError, fetch, folder_from, source_from

    try:
        got = fetch(source_from(os.environ), folder_from(folder), _say)
    except (FetchError, ApiError) as exc:
        _say(f"Stopped: {exc}")
        return 1
    _say(f"Backups here: {got.backups}, new: {got.new}")
    _say(f"Covers and files: {got.files}, new: {got.new_files}")
    _say(f"Fetched: {got.size / 1_000_000:.1f} MB")
    if got.newest:
        day, clock = got.newest[:8], got.newest[9:13]
        _say(f"The newest is from {day[:4]}-{day[4:6]}-{day[6:]}, {clock[:2]}:{clock[2:]} UTC")
    if got.trouble:
        _say("Not everything arrived. Run it again; what is here stays as it is.")
        return 1
    return 0


def _restore(file: str, dry: bool, production: bool) -> int:
    from rezero_jobs.backup import BackupError
    from rezero_jobs.restore import restore, target_from
    from rezero_jobs.unpack import Backup

    try:
        url = target_from(os.environ, production)
        backup = Backup(Path(file))
        head = backup.head
        _say(
            f"A {head.kind} backup of {head.environment} from {head.started:%Y-%m-%d, %H:%M} UTC, "
            f"app {head.app}, migration {head.migration}"
        )
        done = restore(url, backup, dry=dry)
    except BackupError as exc:
        many = f" ({exc.count})" if exc.count is not None else ""
        _say(f"Stopped: {exc}{many}")
        _say("Nothing was written.")
        return 1
    _say(f"{done.tables} tables, {done.rows:,} rows: every count and every checksum is the zip's.")
    _say("Nothing was written (--check)." if dry else "The database is restored.")
    return 0


def _compare(chosen: argparse.Namespace, place: Where) -> int:
    from rezero_jobs.compare.run import Asked, run, say

    asked = Asked(
        Path(chosen.sheet), Path(chosen.gen1), Path(chosen.out), chosen.zip or "", chosen.xlsx or ""
    )

    def ask_go() -> dict[str, object]:
        data = Api(place.api, place.key).data()
        place.checked(data)
        return data

    return run(asked, ask_go, place.database, say)


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="rezero_jobs")
    commands = parser.add_subparsers(dest="command", required=True)
    pushing = commands.add_parser("push", help="write the app's data into the linked sheet")
    pushing.add_argument("--check", action="store_true", help="only count what would change")
    linking = commands.add_parser("link", help="write each story's App Id beside its name")
    linking.add_argument("--check", action="store_true", help="only say what fits")
    commands.add_parser("serve", help="the jobs service on the laptop, for Settings' room")
    backups = commands.add_parser("backup", help="the laptop's copies of the backups")
    kinds = backups.add_subparsers(dest="what", required=True)
    fetching = kinds.add_parser("fetch", help="take the backups the folder doesn't have")
    fetching.add_argument("--folder", help="where to (else BACKUP_FOLDER)")
    restoring = kinds.add_parser("restore", help="put a backup into an empty, migrated database")
    restoring.add_argument("file", help="the zip")
    restoring.add_argument("--check", action="store_true", help="do it all and take it back")
    restoring.add_argument("--production", action="store_true", help="the live database")
    comparing = commands.add_parser("compare", help="gen 1 and gen 2, held against each other")
    comparing.add_argument("--sheet", default="data/sealed/compare", help="folder of the sheet")
    comparing.add_argument("--gen1", default="data/sealed/gen1", help="folder of gen 1's files")
    comparing.add_argument("--zip", help="which backup, when the folder has several")
    comparing.add_argument("--xlsx", help="which Excel download, when it has several")
    comparing.add_argument("--out", default="data/compare", help="where the values go")
    for one in (pushing, linking, comparing):
        one.add_argument("--production", action="store_true", help="the live app")
    chosen = parser.parse_args(arguments)
    if chosen.command == "serve":
        return _serve()
    if chosen.command == "backup" and chosen.what == "restore":
        return _restore(chosen.file, chosen.check, chosen.production)
    if chosen.command == "backup":
        return _fetch(chosen.folder or os.environ.get("BACKUP_FOLDER", ""))
    env = dict(os.environ)
    try:
        place = where(env, chosen.command, chosen.production, input)
        if chosen.command == "compare":
            return _compare(chosen, place)
        go = Api(place.api, place.key)
        session = signed_in(env)
        place.checked(go.data())  # before the sheet is taken, so a wrong app keeps no trace
    except (ApiError, GoogleError, LiveError) as exc:
        return _tell(Outcome(code=str(exc)), dry=True)
    works = {"push": (push, check), "link": (link, check_link)}
    work = works[chosen.command][chosen.check]
    return _tell(
        work(go, lambda spreadsheet: Sheets(session, spreadsheet), live=place.live), chosen.check
    )


if __name__ == "__main__":
    sys.exit(main())
