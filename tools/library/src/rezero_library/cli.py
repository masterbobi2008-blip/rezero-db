"""The library tool's command line (phases 38.1 to 38.3).

    library inspect       read the omnibus and print the counts; writes nothing
    library split         the same, then write the pieces
    library match         check the full list and its matches against the pieces
    library fake OUTDIR   write a made-up EPUB (for trying the tool and its tests);
                          with --library, a whole made-up library folder

Run it from the repository's root in PowerShell (docs/runbook.md, "The library
tool"). Everything printed goes through ``safe``: counts, piece numbers and
short codes, never a title, a file name from inside a book or a line of text.
"""

from __future__ import annotations

import argparse
import hashlib
import warnings
from collections.abc import Sequence
from pathlib import Path

from rezero_library import epub, fake, fake_library, listing, matching, report, shelf
from rezero_library.cut import Result, cut
from rezero_library.output import NullWriter, Writer, replace_folder
from rezero_library.safe import (
    LibraryError,
    crash_line,
    install_excepthook,
    say,
    say_error,
    stage,
)

DEFAULT_INPUT = "data/sealed/library/omnibus.epub"
DEFAULT_OUT = "data/sealed/library"
OUT_NAME = "omnibus"
LIST_NAME = "list.json"


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="library", description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)
    inspect = commands.add_parser("inspect", help="the counts; writes nothing")
    inspect.add_argument("--input", default=DEFAULT_INPUT, help="the omnibus")
    split = commands.add_parser("split", help="the counts, then write the pieces")
    split.add_argument("--input", default=DEFAULT_INPUT, help="the omnibus")
    split.add_argument(
        "--out", default=DEFAULT_OUT, help=f"the folder the {OUT_NAME}/ folder goes in"
    )
    match = commands.add_parser("match", help="check the list against the pieces; writes nothing")
    match.add_argument("--library", default=DEFAULT_OUT, help="the library folder")
    fake_cmd = commands.add_parser("fake", help="write a made-up EPUB")
    fake_cmd.add_argument("outdir")
    fake_cmd.add_argument("--library", action="store_true", help="cut it and add a made-up list")
    return parser


def _checksum(path: Path) -> str:
    try:
        with path.open("rb") as handle:
            return hashlib.file_digest(handle, "sha256").hexdigest()
    except FileNotFoundError:
        raise LibraryError("input.missing") from None
    except OSError:
        raise LibraryError("input.unreadable") from None


def _cut(path: Path, checksum: str, writer: Writer) -> Result:
    stage("read")
    with epub.open_book(path) as book:
        stage("cut")
        return cut(book, writer, checksum)


def _edition(checksum: str) -> None:
    if checksum == report.EXPECTED_SHA256:
        say("Input: the expected edition.")
    else:
        say("Input: ANOTHER EDITION (its checksum differs), so the expected counts may not fit.")
    say()


def _inspect(args: argparse.Namespace) -> int:
    stage("checksum")
    path = Path(args.input)
    checksum = _checksum(path)
    _edition(checksum)
    result = _cut(path, checksum, NullWriter())
    say(report.render(result).rstrip("\n"))
    say()
    say("Nothing was written.")
    return 0


def _split(args: argparse.Namespace) -> int:
    stage("checksum")
    path = Path(args.input)
    checksum = _checksum(path)
    _edition(checksum)
    result = replace_folder(Path(args.out), OUT_NAME, lambda writer: _cut(path, checksum, writer))
    say(report.render(result).rstrip("\n"))
    say()
    say(
        f"Written: {result.written_pieces:,} piece folders, "
        f"{result.written_documents:,} documents, {result.written_pictures:,} pictures, "
        "the book folder and index.json."
    )
    return 0


def _checked_list(root: Path) -> tuple[listing.Listing, shelf.Shelf, list[listing.Problem]]:
    stage("pieces")
    pieces = shelf.load(root)
    stage("list")
    wanted = listing.load(root / LIST_NAME)
    if wanted.sha256 == matching.EXPECTED_LIST:
        say("List: the expected one.")
    else:
        say("List: ANOTHER ONE (its checksum differs), so the expected counts may not fit.")
    say()
    return wanted, pieces, listing.problems(wanted, pieces)


def _match(args: argparse.Namespace) -> int:
    wanted, pieces, problems = _checked_list(Path(args.library))
    if problems:
        say(matching.render_problems(problems).rstrip("\n"))
        return 2
    say(matching.render(wanted, pieces).rstrip("\n"))
    say()
    say("The list fits the pieces. Nothing was written.")
    return 0


def _fake(args: argparse.Namespace) -> int:
    stage("fake")
    folder = Path(args.outdir)
    book = fake.write(folder)
    say(f"Made-up book written: {fake.NAME}")
    if args.library:
        fake_library.write(folder, book)
        say("Made-up library written: omnibus, extra and list.json")
    return 0


_COMMANDS = {"inspect": _inspect, "split": _split, "match": _match, "fake": _fake}


def main(argv: Sequence[str] | None = None) -> int:
    """Runs one command and returns the exit code (0 fine, 2 a refusal or a bad
    file, 3 something unexpected, 130 interrupted)."""
    install_excepthook()
    warnings.simplefilter("ignore")  # a warning's text could quote the book
    args = _parser().parse_args(argv)
    try:
        return _COMMANDS[args.command](args)
    except LibraryError as exc:
        say_error(f"library: {exc}")
        return 2
    except KeyboardInterrupt:
        say_error("library: interrupted")
        return 130
    except Exception as exc:  # noqa: BLE001 - the one place that says "unexpected", and only a class name
        say_error(crash_line(type(exc)))
        return 3
