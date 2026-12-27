"""The library tool's command line (phases 38.1 to 38.3).

    library inspect       read the omnibus and print the counts; writes nothing
    library split         the same, then write the pieces
    library match         check the full list and its matches against the pieces
    library survey        count how the stories' texts are built (shapes only)
    library sample        make the settled sample again and compare its pages
    library pdf           make every story's PDFs, their page counts and notes
    library why STORY     what kind of sign differs in a story that failed
    library pages         compare gen 1's page counts with the counted ones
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

from rezero_library import (
    browser,
    convert,
    epub,
    fake,
    fake_library,
    layout,
    listing,
    matching,
    oldpages,
    report,
    sample,
    shelf,
    survey,
)
from rezero_library.cut import Result, cut
from rezero_library.output import NullWriter, Writer, replace_folder
from rezero_library.pdfs import Engine, Made, difference, make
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
FONTS = "data/assets/fonts/liberation-serif"
CSS = Path(__file__).parents[4] / "docs" / "design" / "library-pdf" / "library-pdf.css"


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
    look = commands.add_parser("survey", help="count how the texts are built; writes nothing")
    look.add_argument("--library", default=DEFAULT_OUT, help="the library folder")
    for name, text in (
        ("sample", "make the sample again and compare its pages; writes nothing"),
        ("pdf", "make every story's PDFs; carries on where a run stopped"),
    ):
        command = commands.add_parser(name, help=text)
        command.add_argument("--library", default=DEFAULT_OUT, help="the library folder")
        command.add_argument("--fonts", default=FONTS, help="Liberation Serif's folder")
        command.add_argument("--sample", default=sample.DEFAULT, help="the settled sample")
        command.add_argument("--browser", help="the browser's program (default: Edge)")
        if name == "pdf":
            command.add_argument("--again", action="store_true", help="make every PDF again")
    why = commands.add_parser("why", help="what kind of sign differs in a failed story")
    why.add_argument("story", type=int, help="the story's number")
    why.add_argument("--library", default=DEFAULT_OUT, help="the library folder")
    why.add_argument("--fonts", default=FONTS, help="Liberation Serif's folder")
    why.add_argument("--browser", help="the browser's program (default: Edge)")
    pages = commands.add_parser("pages", help="compare gen 1's page counts with the new ones")
    pages.add_argument("--library", default=DEFAULT_OUT, help="the library folder")
    pages.add_argument("--backups", default=oldpages.BACKUPS, help="the folder with gen 1's backup")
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


def _survey(args: argparse.Namespace) -> int:
    root = Path(args.library)
    wanted, pieces, problems = _checked_list(root)
    if problems:
        say(matching.render_problems(problems).rstrip("\n"))
        return 2
    stage("survey")
    say(survey.Survey(wanted, pieces, root).run().rstrip("\n"))
    return 0


def _engine(args: argparse.Namespace) -> Engine:
    fonts = Path(args.fonts)
    if any(not (fonts / name).is_file() for name in layout.FONT_FILES):
        raise LibraryError("font.missing")
    return Engine(browser.find(args.browser), fonts, CSS.read_text(encoding="utf-8"))


def _same_sample(engine: Engine, path: Path) -> None:
    """The settled sample must come out as settled, or nothing is converted."""
    stage("sample")

    def look(made: Made) -> None:
        say("The sample, made again")
        say(report.number("pages", made.pages, sample.PAGES))
        for page, (got, want) in enumerate(zip(made.lines, sample.LINES, strict=False), 1):
            say(report.number(f"lines on text page {page}", got, want))
        say()

    sample.run(engine, path, look)


def _sample(args: argparse.Namespace) -> int:
    engine = _engine(args)
    _same_sample(engine, Path(args.sample))
    root = Path(args.library)
    wanted, pieces, problems = _checked_list(root)
    if problems:
        say(matching.render_problems(problems).rstrip("\n"))
        return 2
    stage("sample's own piece")
    reader = convert.Reader(pieces, root)
    found = sample.find(Path(args.sample), [(s, reader.text(s)) for s in wanted.stories])
    say(report.number("stories of the library with the sample's text", len(found), 1))
    for story, text, same, all_of_them in found:
        made = make(engine, text.blocks(len(text.chapters)), "story-0000")
        gaps = sum(b.kind is layout.Kind.GAP for _, blocks in text.chapters for b in blocks)
        say(f"  story={story.number}: {same:,} of {all_of_them:,} paragraphs are the same")
        say(report.number("  empty lines between its paragraphs", gaps))
        say(report.number("  its pages from the omnibus", made.pages, sample.PAGES))
        say(f"  its lines on each text page: {' '.join(str(n) for n in made.lines)}")
    return 0


def _pdf(args: argparse.Namespace) -> int:
    root = Path(args.library)
    wanted, pieces, problems = _checked_list(root)
    if problems:
        say(matching.render_problems(problems).rstrip("\n"))
        return 2
    engine = _engine(args)
    _same_sample(engine, Path(args.sample))
    stage("pdf")

    def told(done: int, waiting: int) -> None:
        if done % 25 == 0 or done == waiting:
            say(f"  {done:,} of {waiting:,} stories")

    totals = convert.Converter(wanted, pieces, root, engine).run(told, again=args.again)
    say()
    say(convert.render(totals, wanted).rstrip("\n"))
    say()
    say("Written: the PDFs in pdf/, and their counts, notes and credits in pdf-info/.")
    return 1 if totals.failed else 0


def _why(args: argparse.Namespace) -> int:
    root = Path(args.library)
    wanted, pieces, _ = _checked_list(root)
    story = next((s for s in wanted.stories if s.number == args.story), None)
    if story is None:
        raise LibraryError("story.unknown", story=args.story)
    stage("why")
    text = convert.Reader(pieces, root).text(story)
    found = difference(_engine(args), text.blocks(len(text.chapters)))
    say(report.number("signs in the text", found.expected))
    say(report.number("signs in the PDF", found.found))
    say(report.number("the first page that differs", found.first_page))
    for label, kinds in (("missing", found.missing), ("too many", found.extra)):
        for kind, count in kinds.most_common(12):
            say(report.number(f"  {label}: {kind}", count))
    return 0


def _pages(args: argparse.Namespace) -> int:
    root = Path(args.library)
    wanted, _, problems = _checked_list(root)
    if problems:
        say(matching.render_problems(problems).rstrip("\n"))
        return 2
    records = convert.records(root, wanted)
    stage("backup")
    old = oldpages.old_counts(oldpages.newest_backup(Path(args.backups)))
    stage("compare")
    counts, table = oldpages.compare(wanted, records, old)
    convert.write_whole(root / oldpages.OUT, table.encode("utf-8-sig"))
    say(counts.render().rstrip("\n"))
    say()
    say(f"Written: {oldpages.OUT}. Nothing in the app changed.")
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


_COMMANDS = {
    "inspect": _inspect,
    "split": _split,
    "match": _match,
    "survey": _survey,
    "sample": _sample,
    "pdf": _pdf,
    "why": _why,
    "pages": _pages,
    "fake": _fake,
}


def main(argv: Sequence[str] | None = None) -> int:
    """Runs one command and returns the exit code (0 fine, 1 some
    PDFs failed a check, 2 a refusal or a bad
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
