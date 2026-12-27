"""Nothing from inside a book is ever printed, whatever goes wrong.

The made-up book carries the marker in its titles, file names and text. Every
command and every error code runs here, and everything printed is searched.
"""

from __future__ import annotations

import re
import sys
import zipfile
from collections.abc import Callable
from pathlib import Path

import pytest

from rezero_library import cli, cut, epub, fake, output, rules, safe
from rezero_library.safe import CANARY
from tests.conftest import Change, tree

OPF = "OEBPS/content.opf"
TOC = "OEBPS/Text/toc.xhtml"
CONTAINER = "META-INF/container.xml"
_HREF = re.compile(rb'<li><a href="([^"]*)">')


def silent(capsys: pytest.CaptureFixture[str]) -> str:
    """Everything printed, checked for the marker."""
    captured = capsys.readouterr()
    printed = captured.out + captured.err
    assert "CANARY" not in printed
    assert "output.blocked" not in printed, "something tried to print a hidden value"
    assert "Traceback" not in printed
    return printed


def edit(name: str, old: bytes, new: bytes, count: int = 1) -> Change:
    def change(files: dict[str, bytes]) -> None:
        assert old in files[name]
        files[name] = files[name].replace(old, new, count)

    return change


def delete(name: str) -> Change:
    def change(files: dict[str, bytes]) -> None:
        del files[name]

    return change


def toc_hrefs(order: Callable[[list[bytes]], list[bytes]]) -> Change:
    """Gives the contents list's links, top to bottom, in another order."""

    def change(files: dict[str, bytes]) -> None:
        wanted = iter(order(_HREF.findall(files[TOC])))
        files[TOC] = _HREF.sub(lambda _: b'<li><a href="' + next(wanted) + b'">', files[TOC])

    return change


def first_document(files: dict[str, bytes]) -> str:
    return next(n for n in files if n.startswith("OEBPS/Text/001 "))


def bad_text(files: dict[str, bytes]) -> None:
    files[first_document(files)] = b"<p>\xc3\x28 " + CANARY.encode() + b"</p>"


def no_document(files: dict[str, bytes]) -> None:
    del files[first_document(files)]


BAD_BOOKS: list[tuple[str, Change]] = [
    ("epub.no_container", delete(CONTAINER)),
    ("epub.no_package", edit(CONTAINER, b"full-path=", b"other=")),
    ("epub.missing_file", delete(OPF)),
    ("epub.missing_file", no_document),
    ("epub.unknown_in_reading_order", edit(OPF, b'idref="item1"', b'idref="CANARY#"')),
    ("epub.twice_in_reading_order", edit(OPF, b'idref="item2"', b'idref="item1"')),
    ("epub.no_reading_order", edit(OPF, b"itemref ", b"other ", 1000)),
    ("epub.no_contents", edit(TOC, b'<nav epub:type="toc"><ol>', b"<div>")),
    ("epub.not_text", bad_text),
    ("contents.no_document", edit(TOC, b"<li><a href=", b"<li><a name=")),
    ("contents.empty", edit(TOC, b"<nav ", b'<nav epub:type="toc"><ol></ol></nav><x ')),
    (
        "contents.not_in_reading_order",
        toc_hrefs(lambda h: [h[0], b"notes.xhtml%20gone", *h[2:]]),
    ),
    ("contents.shared_document", toc_hrefs(lambda h: [h[0], h[0], *h[2:]])),
    ("contents.out_of_order", toc_hrefs(lambda h: [h[0], h[2], h[1], *h[3:]])),
    ("contents.documents_before_first", toc_hrefs(lambda h: [h[0], *h[1:]])),
]


def skip_the_cover(files: dict[str, bytes]) -> None:
    start = files[TOC].index(b"<li>")
    end = files[TOC].index(b"</li>") + len(b"</li>")
    files[TOC] = files[TOC][:start] + files[TOC][end:]


BAD_BOOKS[-1] = ("contents.documents_before_first", skip_the_cover)

# The codes that come from the disk or the run itself, each with its own test below.
OTHER_CODES = {
    "input.missing",
    "input.unreadable",
    "epub.not_a_zip",
    "epub.file_too_large",
    "epub.unreadable_file",
    "piles.dont_add_up",
    "out.not_made_by_this_tool",
    "out.folder_busy",
    "out.write_failed",
    "fake.not_in_sealed",
    "fake.already_there",
}

# The codes of the pieces' index and the list, each with a case in test_match.py.
LIST_CODES = {
    "index.missing",
    "index.unreadable",
    "index.another_maker",
    "index.not_as_expected",
    "index.number_twice",
    "index.outside_its_folder",
    "index.documents_dont_fit",
    "list.missing",
    "list.unreadable",
    "list.another_format",
    "list.not_as_expected",
}

# The codes of the PDFs and the page counts, each with a case in test_pdf.py.
PDF_CODES = {
    "backup.missing",
    "backup.name_twice",
    "backup.no_database",
    "backup.not_as_expected",
    "backup.unreadable",
    "browser.failed",
    "browser.missing",
    "font.missing",
    "pages.another_list",
    "pages.no_index",
    "pages.no_pdf_yet",
    "pdf.chapters_out_of_order",
    "pdf.empty_page",
    "pdf.mark_lost",
    "pdf.no_text",
    "pdf.page_size",
    "pdf.pages_dont_add_up",
    "pdf.picture_on_a_text_page",
    "pdf.picture_unreadable",
    "pdf.pictures_dont_add_up",
    "pdf.text_differs",
    "pdf.two_pictures_on_a_page",
    "pdf.unreadable",
    "sample.differs",
    "sample.missing",
    "sample.unreadable",
    "story.unknown",
}


def test_every_error_code_has_a_case() -> None:
    sources = Path(__file__).parent.parent / "src" / "rezero_library"
    raised = set()
    for source in sources.glob("*.py"):
        text = source.read_text(encoding="utf-8")
        raised.update(re.findall(r'LibraryError\(\s*"([a-z_.0-9]+)"', text))
    assert raised == OTHER_CODES | LIST_CODES | PDF_CODES | {code for code, _ in BAD_BOOKS}


@pytest.mark.parametrize("command", ["inspect", "split"])
def test_a_good_run_prints_no_title_name_or_text(
    command: str, book: Callable[..., Path], capsys: pytest.CaptureFixture[str]
) -> None:
    assert cli.main([command, "--input", str(book())]) == 0
    printed = silent(capsys)
    for title in ("Story", "Cedar", "Fir", "walked", "Chapter 1", ".xhtml", ".png"):
        assert title not in printed


@pytest.mark.parametrize("command", ["inspect", "split"])
@pytest.mark.parametrize(
    ("code", "change"), BAD_BOOKS, ids=[f"{i}-{code}" for i, (code, _) in enumerate(BAD_BOOKS)]
)
def test_a_bad_book_stops_with_a_code_and_writes_nothing(
    command: str,
    code: str,
    change: Change,
    book: Callable[..., Path],
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
) -> None:
    args = [command, "--input", str(book(change))]
    out = tmp_path / "out"
    if command == "split":
        args += ["--out", str(out)]
    assert cli.main(args) == 2
    assert f"library: {code}" in silent(capsys)
    assert not out.exists() or not any(out.iterdir())


def refused(capsys: pytest.CaptureFixture[str], args: list[str], code: str) -> None:
    assert cli.main(args) == 2
    assert f"library: {code}" in silent(capsys)


def test_no_input(capsys: pytest.CaptureFixture[str], tmp_path: Path) -> None:
    refused(capsys, ["inspect"], "input.missing")
    refused(capsys, ["split", "--input", str(tmp_path)], "input.unreadable")


def test_not_a_zip(capsys: pytest.CaptureFixture[str], tmp_path: Path) -> None:
    path = tmp_path / "x.epub"
    path.write_text(f"not a zip {CANARY}", encoding="utf-8")
    refused(capsys, ["inspect", "--input", str(path)], "epub.not_a_zip")


def test_the_book_vanishes_before_it_is_opened(tmp_path: Path) -> None:
    with pytest.raises(safe.LibraryError, match=r"input\.missing"), epub.open_book(tmp_path / "no"):
        pass


def test_a_file_too_large(
    book: Callable[..., Path],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.setattr(epub, "MAX_FILE", 10)
    refused(capsys, ["inspect", "--input", str(book())], "epub.file_too_large")


def test_a_damaged_file_inside(
    book: Callable[..., Path],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    path = book()

    def damaged(*_: object) -> bytes:
        raise zipfile.BadZipFile(f"Bad CRC-32 for file '{CANARY}.xhtml'")

    monkeypatch.setattr(zipfile.ZipFile, "read", damaged)
    refused(capsys, ["inspect", "--input", str(path)], "epub.unreadable_file")


def test_piles_that_dont_add_up(
    book: Callable[..., Path],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    real = rules.assign_documents

    def lose_one(entries: list[rules.Entry], order: list[str]) -> None:
        real(entries, order)
        entries[-1].count -= 1

    monkeypatch.setattr(rules, "assign_documents", lose_one)
    refused(capsys, ["split", "--input", str(book())], "piles.dont_add_up")


def test_a_folder_the_tool_didnt_make_is_left_alone(
    book: Callable[..., Path], tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    mine = tmp_path / "out" / "omnibus"
    mine.mkdir(parents=True)
    (mine / "keep.txt").write_text("mine", encoding="utf-8")
    args = ["split", "--input", str(book()), "--out", str(tmp_path / "out")]
    refused(capsys, args, "out.not_made_by_this_tool")
    (mine / "index.json").write_text('{"made_by": "someone else"}', encoding="utf-8")
    refused(capsys, args, "out.not_made_by_this_tool")
    assert (mine / "keep.txt").read_text(encoding="utf-8") == "mine"


@pytest.fixture
def made(
    book: Callable[..., Path], tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> tuple[list[str], dict[str, bytes]]:
    """A finished split: the command that made it, and what it made."""
    args = ["split", "--input", str(book()), "--out", str(tmp_path / "out")]
    assert cli.main(args) == 0
    silent(capsys)
    return args, tree(tmp_path / "out")


@pytest.mark.parametrize(
    ("method", "code"),
    [
        ("write_bytes", "out.write_failed"),
        ("rename", "out.folder_busy"),
        ("mkdir", "out.folder_busy"),
    ],
)
def test_a_failed_write_keeps_the_last_result(
    method: str,
    code: str,
    made: tuple[list[str], dict[str, bytes]],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    args, before = made

    def fail(*_: object, **__: object) -> None:
        raise PermissionError(f"denied: {CANARY}")

    monkeypatch.setattr(output, "RENAME_WAIT", 0)
    with monkeypatch.context() as patched:
        patched.setattr(Path, method, fail)
        refused(capsys, args, code)
    assert tree(tmp_path / "out") == before


@pytest.mark.parametrize(
    ("error", "exit_code", "line"),
    [
        (ValueError(f"bad value {CANARY}"), 3, "error.unexpected stage=cut type=ValueError"),
        (KeyboardInterrupt(), 130, "library: interrupted"),
    ],
)
def test_a_stopped_run_keeps_the_last_result(
    error: BaseException,
    exit_code: int,
    line: str,
    made: tuple[list[str], dict[str, bytes]],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    args, before = made
    real = cut.cut

    def stop(*a: object) -> None:
        real(*a)  # type: ignore[arg-type]
        raise error

    monkeypatch.setattr(cli, "cut", stop)
    assert cli.main(args) == exit_code
    assert line in silent(capsys)
    assert tree(tmp_path / "out") == before


def test_a_run_stopped_between_the_two_renames_recovers(
    made: tuple[list[str], dict[str, bytes]],
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
) -> None:
    args, before = made
    out = tmp_path / "out"
    (out / "omnibus").rename(out / ".omnibus.old")
    (out / ".omnibus.new").mkdir()
    (out / ".omnibus.new" / "half").write_text("half", encoding="utf-8")
    assert cli.main(args) == 0
    silent(capsys)
    assert tree(out) == before
    assert [p.name for p in out.iterdir()] == ["omnibus"]


def test_a_folder_locked_for_a_moment_is_tried_again(
    made: tuple[list[str], dict[str, bytes]],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    args, before = made
    real = Path.rename
    locked = [True, True, True]

    def rename(source: Path, target: Path) -> Path:
        if locked:
            locked.pop()
            raise PermissionError(f"in use: {CANARY}")
        return real(source, target)

    monkeypatch.setattr(output, "RENAME_WAIT", 0)
    monkeypatch.setattr(Path, "rename", rename)
    assert cli.main(args) == 0
    silent(capsys)
    assert not locked
    assert tree(tmp_path / "out") == before


def test_the_fake_command(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert cli.main(["fake", "made"]) == 0
    silent(capsys)
    refused(capsys, ["fake", "made"], "fake.already_there")
    refused(capsys, ["fake", "data/sealed/library"], "fake.not_in_sealed")
    refused(capsys, ["fake", "made/../Data/Sealed"], "fake.not_in_sealed")
    assert not (tmp_path / "data").exists()


def test_the_fake_command_when_the_disk_refuses(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def fail(*_: object) -> None:
        raise OSError(CANARY)

    monkeypatch.setattr(fake, "save", fail)
    refused(capsys, ["fake", "made"], "out.write_failed")


def test_the_printer_refuses_a_hidden_value(capsys: pytest.CaptureFixture[str]) -> None:
    safe.say(f"a title {CANARY}1")
    safe.say_error(f"a title {CANARY}2")
    captured = capsys.readouterr()
    assert CANARY not in captured.out + captured.err
    assert captured.err.count("output.blocked") == 2


def test_an_uncaught_error_prints_only_its_name(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(sys, "excepthook", sys.excepthook)
    safe.install_excepthook()
    safe.stage("read")
    sys.excepthook(KeyError, KeyError(f"{CANARY}.xhtml"), None)
    assert "error.unexpected stage=read type=KeyError" in silent(capsys)
