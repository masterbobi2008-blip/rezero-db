"""The PDFs, their counts, the notes and credits (phase 38.3).

These tests print with a real browser and Liberation Serif. Where one is
missing they are skipped, except in CI, which must have both
(LIBRARY_NEEDS_BROWSER).
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import zipfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pypdf
import pytest
from PIL import Image

from rezero_library import (
    browser,
    cli,
    convert,
    fake,
    fake_library,
    layout,
    listing,
    pdfs,
    sample,
    shelf,
    words,
)
from rezero_library.layout import Block, Kind
from rezero_library.pdfs import Engine
from rezero_library.safe import CANARY, LibraryError
from tests.conftest import tree
from tests.test_safe_output import refused, silent

ROOT = Path(__file__).parents[3]
FONTS = Path(
    os.environ.get("LIBRARY_FONTS") or ROOT / "data" / "assets" / "fonts" / "liberation-serif"
)


def _engine() -> Engine | None:
    try:
        program = browser.find()
    except LibraryError:
        return None
    if not all((FONTS / name).is_file() for name in layout.FONT_FILES):
        return None
    return Engine(program, FONTS, cli.CSS.read_text(encoding="utf-8"))


ENGINE = _engine()
printed = pytest.mark.skipif(
    ENGINE is None and not os.environ.get("LIBRARY_NEEDS_BROWSER"),
    reason="no browser or no Liberation Serif here",
)


@pytest.fixture
def engine() -> Engine:
    assert ENGINE is not None, "CI must have a browser and Liberation Serif"
    return ENGINE


def words_of(count: int, start: int = 0) -> str:
    """Made-up words, all different, so a lost or doubled line shows."""
    return " ".join(f"word{n}" for n in range(start, start + count))


def text(count: int, start: int = 0, kind: Kind = Kind.TEXT) -> Block:
    said = words_of(count, start)
    return Block(kind, said, said)


def picture(folder: Path, width: int, height: int) -> Block:
    path = folder / f"{width}x{height}.jpg"
    Image.new("RGB", (width, height), (200, 40, 40)).save(path)
    return Block(Kind.PICTURE, picture=path)


def title(said: str = "A Made-up Title") -> Block:
    return Block(Kind.TITLE, said, said)


def pages_of(data: bytes) -> list[str]:
    return [p.extract_text() for p in pypdf.PdfReader(io.BytesIO(data)).pages]


# The page


@printed
def test_a_picture_follows_the_page_it_falls_on(engine: Engine, tmp_path: Path) -> None:
    blocks = [title(), text(200), picture(tmp_path, 1440, 2048), text(900, 200)]
    made = pdfs.make(engine, blocks, "story-0001")
    pages = pages_of(made.data)
    assert made.pages == len(pages) == len(made.lines) + 1
    assert [bool(p.strip()) for p in pages[:3]] == [True, False, True]
    assert made.lines[0] > 25, "the text page before the picture is full"
    assert (made.pictures, made.turned, made.whole) == (1, 0, 0)


@printed
def test_the_file_says_nothing_but_the_storys_number(engine: Engine) -> None:
    made = pdfs.make(engine, [title(), text(5)], "story-0001")
    reader = pypdf.PdfReader(io.BytesIO(made.data))
    assert {k: str(v) for k, v in (reader.metadata or {}).items()} == {"/Title": "story-0001"}
    assert not any("/Annots" in page for page in reader.pages)
    assert b"mark.invalid" not in made.data


@printed
def test_every_chapter_starts_on_its_own_page(engine: Engine, tmp_path: Path) -> None:
    def chapter(name: str, look: str = "") -> Block:
        return Block(Kind.CHAPTER, name, name, look)

    first = [title(), chapter("One", "first"), text(700)]
    second = [picture(tmp_path, 1440, 2048), chapter("Two"), text(20, 700)]
    made = pdfs.make(engine, first + second, "story-0001")
    alone = pdfs.make(engine, first, "story-0001")
    pages = pages_of(made.data)
    assert made.chapter_starts == [1, len(pages)]
    assert pages[-1].startswith("TWO")
    assert made.chapter_starts[1] == alone.pages + 2, "after the picture's page"


@printed
def test_a_section_number_is_never_alone_at_the_bottom(engine: Engine) -> None:
    for count in range(330, 420, 30):
        blocks = [title(), text(count), Block(Kind.SECTION, "2", "2"), text(200, count)]
        for page in pages_of(pdfs.make(engine, blocks, "story-0001").data):
            assert page.strip().splitlines()[-1].strip() != "2"


@pytest.mark.parametrize(
    ("width", "height", "how"),
    [
        (1440, 2048, "fill"),
        (1400, 2048, "fill"),
        (2880, 2048, "turned"),
        (1000, 1000, "whole"),
        (3000, 1000, "whole"),
        (700, 2048, "whole"),
    ],
)
def test_how_a_picture_goes_on_its_page(width: int, height: int, how: str) -> None:
    fit = layout.picture_fit(width, height)
    assert fit == ("turned" if (width, height) == (2880, 2048) and fit == "turned" else how)


# The checks


@printed
@pytest.mark.parametrize(
    ("code", "change"),
    [
        ("pdf.text_differs", lambda b: b.append(Block(Kind.TEXT, "shown", "not shown"))),
        ("pdf.text_differs", lambda b: b.append(Block(Kind.TEXT, "", "lost"))),
        ("pdf.empty_page", lambda b: b.append(Block(Kind.TEXT, "<br>" * 80, ""))),
    ],
)
def test_a_wrong_pdf_is_refused(
    engine: Engine, code: str, change: Callable[[list[Block]], None]
) -> None:
    blocks = [title(), text(20)]
    change(blocks)
    with pytest.raises(LibraryError, match=code.replace(".", r"\.")):
        pdfs.make(engine, blocks, "story-0001")


def small(width: float = 522, height: float = 742.4, pages: int = 1) -> bytes:
    writer = pypdf.PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width, height)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


@pytest.mark.parametrize(
    ("code", "data", "words", "pictures", "starts"),
    [
        ("pdf.unreadable", b"not a pdf", "", 0, []),
        ("pdf.pages_dont_add_up", small(pages=2), "a", 0, []),
        ("pdf.page_size", small(500, 700), "a", 0, []),
        ("pdf.picture_on_a_text_page", small(), "a", 1, []),
        ("pdf.two_pictures_on_a_page", small(), "", 2, []),
        ("pdf.empty_page", small(), "", 0, []),
        ("pdf.pictures_dont_add_up", small(), "", 1, []),
        ("pdf.chapters_out_of_order", small(), "a", 0, [2, 1]),
        ("pdf.chapters_out_of_order", small(), "a", 0, [1, 1]),
    ],
)
def test_every_check_on_the_finished_file(
    code: str,
    data: bytes,
    words: str,
    pictures: int,
    starts: list[int],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(pdfs, "_picture_count", lambda _: pictures)
    monkeypatch.setattr(pypdf.PageObject, "extract_text", lambda _: words)
    made = pdfs.Made(data=data, pages=1, chapter_starts=starts, lines=[1])
    with pytest.raises(LibraryError, match=code.replace(".", r"\.")):
        pdfs._check_file(made)


@printed
def test_a_mark_that_is_lost_or_a_picture_that_is_damaged(
    engine: Engine, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    blocks = [title(), text(5), picture(tmp_path, 1440, 2048)]
    monkeypatch.setattr(layout, "MARK", "https://other.invalid/")
    with monkeypatch.context() as patched:
        patched.setattr(layout, "_marks", lambda _: "")
        with pytest.raises(LibraryError, match=r"pdf\.mark_lost"):
            pdfs.make(engine, blocks, "story-0001")
    (tmp_path / "1440x2048.jpg").write_bytes(b"damaged")
    with pytest.raises(LibraryError, match=r"pdf\.picture_unreadable"):
        pdfs.make(engine, blocks, "story-0001")


def test_a_browser_that_fails(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    page = tmp_path / "x.html"
    page.write_text("<p>x</p>", encoding="utf-8")
    with pytest.raises(LibraryError, match=r"browser\.failed"):
        browser.print_pdf(tmp_path / "none", page, tmp_path / "x.pdf", tmp_path / "profile")
    monkeypatch.setattr("subprocess.run", lambda *_, **__: None)
    with pytest.raises(LibraryError, match=r"browser\.failed"):
        browser.print_pdf(tmp_path / "none", page, tmp_path / "x.pdf", tmp_path / "profile")
    with pytest.raises(LibraryError, match=r"browser\.missing"):
        browser.find(str(tmp_path / "none"))


# The texts


def _read(body: str, css: str = "") -> list[Block]:
    return layout.read_document(f"<body>{body}</body>", Path("x"), layout.Styles.read(css))


def test_what_a_books_markup_becomes() -> None:
    css = ".b { font-weight: bold } .c { text-align: center } .i { font-style: italic }"
    blocks = _read(
        '<h3>Heading</h3><p>One <span class="i">two</span>'
        '<sup><a href="notes.xhtml#note-1">1</a></sup> three</p>'
        '<p class="b">2</p><p></p><p class="c">***</p><p class="b c">END</p>'
        '<p><img src="a.jpg"/></p><section>loose words<img src="b.jpg"/>and more</section>',
        css,
    )
    assert [(b.kind, b.text) for b in blocks] == [
        (Kind.SECTION, "Heading"),
        (Kind.TEXT, "One two three"),
        (Kind.SECTION, "2"),
        (Kind.GAP, ""),
        (Kind.DIVIDER, "***"),
        (Kind.END, "END"),
        (Kind.PICTURE, ""),
        (Kind.TEXT, "loose words"),
        (Kind.PICTURE, ""),
        (Kind.TEXT, "and more"),
    ]
    assert blocks[1].body == "One <em>two</em> three"


def test_the_heading_goes_and_a_picture_before_it_stays_before_it() -> None:
    source = '<body><p><img src="a.jpg"/></p><h3>Mine</h3><p>words</p></body>'
    lead, rest, found = layout.without_heading(
        layout.read_document(source, Path("x"), layout.Styles()), source
    )
    assert [b.kind for b in lead] == [Kind.PICTURE]
    assert [b.text for b in rest] == ["words"]
    assert found == "Mine"
    source = "<body><p>words</p><h3>Later</h3></body>"
    blocks = layout.read_document(source, Path("x"), layout.Styles())
    assert layout.without_heading(blocks, source) == ([], blocks, "")


def test_an_accent_apart_from_its_letter_is_the_same_letter() -> None:
    assert layout.squeeze("A \u0309b") == layout.squeeze("\u1ea2 b") == "\u1ea2b"


def test_empty_lines_are_kept_once_and_only_between_words() -> None:
    gap, said, plate = Block(Kind.GAP), text(1), Block(Kind.PICTURE)
    tidied = layout.tidy([gap, plate, gap, said, gap, gap, plate, gap, said, gap])
    kinds = [b.kind for b in tidied]
    assert kinds == [Kind.PICTURE, Kind.TEXT, Kind.PICTURE, Kind.GAP, Kind.TEXT]


@pytest.mark.parametrize(
    ("full", "short"),
    [
        ("Made-up (Machine Translation)", "Made-up"),
        ("Made-up (LQ MTL Translation) ", "Made-up"),
        ("Made-up (Comic Alive)", "Made-up"),
        ("Made-up (Part 2)", "Made-up (Part 2)"),
        ("(Machine Translation)", "(Machine Translation)"),
    ],
)
def test_a_title_loses_only_its_translation_label(full: str, short: str) -> None:
    assert layout.without_label(full) == short


def test_a_notes_page_becomes_plain_text() -> None:
    page = (
        '<body><ul><li id="note-1"><a href="01.xhtml#a">1</a>. A <i>door</i></li></ul>'
        '<p id="note-2">Two</p><p>goes on</p><ol><li id="note-3">Three</li>'
        '<li id="note-4">Four <a href="01.xhtml">↩</a></li></ol></body>'
    )
    assert words.notes_of(page) == {
        "note-1": ". A door",
        "note-2": "Two\ngoes on",
        "note-3": "Three",
        "note-4": "Four",
    }


# The whole command


@pytest.fixture
def library(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> Path:
    root = tmp_path / "library"
    assert cli.main(["fake", str(root), "--library"]) == 0
    silent(capsys)
    return root


@pytest.fixture
def options(engine: Engine, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """The options every run needs, with a made-up sample instead of the real one."""
    blocks = [title(), text(700), Block(Kind.END, "END", "END"), picture(tmp_path, 1440, 2048)]
    made = pdfs.make(engine, blocks, "story-0000")
    path = tmp_path / "sample.pdf"
    path.write_bytes(made.data)
    monkeypatch.setattr(sample, "LINES", made.lines)
    monkeypatch.setattr(sample, "PAGES", made.pages)
    return ["--fonts", str(FONTS), "--sample", str(path)]


def index(root: Path) -> dict[int, dict[str, Any]]:
    whole = json.loads((root / "pdf-info" / "index.json").read_text(encoding="utf-8"))
    return {s["story"]: s for s in whole["stories"]}


@printed
def test_the_whole_run(
    library: Path, options: list[str], capsys: pytest.CaptureFixture[str]
) -> None:
    assert cli.main(["pdf", "--library", str(library), *options]) == 0
    said = silent(capsys)
    assert "PDFs there now" in said
    assert "DIFFERENT" not in said.split("Words cut out")[0]
    first = tree(library / "pdf")
    assert list(first) == [
        "arc-01/story-0001.pdf",
        "arc-02/story-0002.pdf",
        "arc-02/story-0004.pdf",
        "arc-03/story-0005.pdf",
        "arc-03/story-0007-1.pdf",
        "arc-04/story-0003-1.pdf",
        "arc-04/story-0007-2.pdf",
        "arc-05/story-0003-2.pdf",
        "arc-09/story-0008.pdf",
        "no-arc/story-0006.pdf",
    ]
    made = index(library)

    # A step holds the chapters up to it and not a word of a later one.
    early = " ".join(pages_of(first["arc-03/story-0007-1.pdf"]))
    whole = " ".join(pages_of(first["arc-04/story-0007-2.pdf"]))
    assert "It rained" in early and "The rain stopped" not in early and "ENDS" not in early
    assert "The rain stopped" in whole
    assert [s["chapters"] for s in made[7]["steps"]] == [2, 3]
    assert made[7]["chapter_starts"] == [1, 2, 3]

    # The note's mark is gone, its text is beside the PDF with its chapter.
    assert "door 1" not in early and "wood" not in early
    assert made[7]["notes"] == [{"chapter": 1, "text": f"A door is made of wood {CANARY}"}]
    assert made[7]["credits"] == [{"chapter": 1, "text": f"Translated by Nobody {CANARY}"}]
    assert (made[2]["pictures"], made[2]["turned"]) == (1, 1)
    assert (made[8]["pictures"], made[8]["whole"]) == (2, 2)

    # A second run makes nothing; a damaged file and a changed text are made again.
    assert cli.main(["pdf", "--library", str(library), *options]) == 0
    assert "made in this run 0, kept from an earlier one 10" in silent(capsys)
    assert tree(library / "pdf") == first
    (library / "pdf" / "arc-01" / "story-0001.pdf").write_bytes(b"half")
    changed = library / "omnibus" / "pieces" / "0014" / "01.xhtml"
    changed.write_text(
        changed.read_text(encoding="utf-8").replace("same picture", "other picture"),
        encoding="utf-8",
    )
    assert cli.main(["pdf", "--library", str(library), *options]) == 0
    assert "made in this run 2, kept from an earlier one 8" in silent(capsys)
    again = tree(library / "pdf")
    assert {name for name in first if first[name] != again[name]} == {"arc-09/story-0008.pdf"}

    # The list says another arc: the PDF moves, and nothing else is touched.
    listed = json.loads((library / "list.json").read_text(encoding="utf-8"))
    alder = next(s for s in listed["stories"] if s["story"] == 1)
    alder["arc"], alder["unlock_arcs"] = 2, [2]
    (library / "list.json").write_text(json.dumps(listed), encoding="utf-8")
    assert cli.main(["pdf", "--library", str(library), *options]) == 0
    silent(capsys)
    moved = tree(library / "pdf")
    assert "arc-01/story-0001.pdf" not in moved
    assert moved["arc-02/story-0001.pdf"] == again["arc-01/story-0001.pdf"]
    assert len(moved) == 10


@printed
def test_a_failed_check_is_an_estimate_and_the_rest_goes_on(
    library: Path,
    options: list[str],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    real = pdfs.make

    def fail(engine: Engine, blocks: list[Block], name: str) -> pdfs.Made:
        if name.startswith("story-0007-2"):
            raise LibraryError("pdf.text_differs")
        return real(engine, blocks, name)

    monkeypatch.setattr(convert, "make", fail)
    assert cli.main(["pdf", "--library", str(library), *options]) == 1
    said = silent(capsys)
    assert "pdf.text_differs: 1   story=7" in said
    record = index(library)[7]
    assert record["estimate"] and record["pages"] >= 1
    assert not list((library / "pdf").rglob("story-0007*"))
    monkeypatch.setattr(convert, "make", real)
    assert cli.main(["pdf", "--library", str(library), *options]) == 0
    assert "made in this run 2, kept from an earlier one 8" in silent(capsys)
    assert not index(library)[7]["estimate"]


@printed
def test_a_stopped_run_carries_on(
    library: Path,
    options: list[str],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    real = pdfs.make

    def stop(engine: Engine, blocks: list[Block], name: str) -> pdfs.Made:
        if name.startswith("story-0008"):
            raise RuntimeError(CANARY)
        return real(engine, blocks, name)

    monkeypatch.setattr(convert, "make", stop)
    monkeypatch.setattr(convert, "WORKERS", 1)
    assert cli.main(["pdf", "--library", str(library), *options]) == 3
    assert "error.unexpected stage=pdf type=RuntimeError" in silent(capsys)
    monkeypatch.setattr(convert, "make", real)
    assert cli.main(["pdf", "--library", str(library), *options]) == 0
    assert "made in this run 1, kept from an earlier one 9" in silent(capsys)


@printed
def test_what_stops_a_run_before_it_starts(
    library: Path,
    options: list[str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    base = ["pdf", "--library", str(library)]
    fonts, other = options[:2], tmp_path / "other.pdf"
    refused(capsys, [*base, "--fonts", str(tmp_path)], "font.missing")
    refused(capsys, [*base, *options, "--browser", str(tmp_path / "x")], "browser.missing")
    refused(capsys, [*base, *fonts, "--sample", str(other)], "sample.missing")
    other.write_bytes(b"not a pdf")
    refused(capsys, [*base, *fonts, "--sample", str(other)], "sample.unreadable")
    with monkeypatch.context() as patched:
        patched.setattr(sample, "LINES", [1])
        refused(capsys, [*base, *options], "sample.differs")
    assert not (library / "pdf").exists()
    (library / "pdf").mkdir()
    (library / "pdf" / "mine.txt").write_text("mine", encoding="utf-8")
    refused(capsys, [*base, *options], "out.not_made_by_this_tool")
    assert [p.name for p in (library / "pdf").iterdir()] == ["mine.txt"]


@printed
def test_the_sample_command_finds_its_story(
    library: Path, options: list[str], capsys: pytest.CaptureFixture[str]
) -> None:
    assert cli.main(["sample", "--library", str(library), *options]) == 0
    assert "stories of the library with the sample's text" in silent(capsys)
    assert not (library / "pdf").exists()


@printed
def test_why_a_text_differs_says_kinds_only(
    library: Path,
    options: list[str],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    base = ["--library", str(library), *options[:2]]
    assert cli.main(["why", "1", *base]) == 0
    assert "missing" not in silent(capsys)
    monkeypatch.setattr(pdfs, "expected_text", lambda _: f"{CANARY}\u2603")
    assert cli.main(["why", "1", *base]) == 0
    said = silent(capsys)
    assert "missing: So U+2603" in said and "too many: L" in said
    refused(capsys, ["why", "99", *base], "story.unknown")


def test_a_story_without_a_word(library: Path) -> None:
    pieces = shelf.load(library)
    story = listing.load(library / "list.json").stories[0]
    page = library / "omnibus" / "pieces" / "0003" / "01.xhtml"
    page.write_text("<body><h1>Only a heading</h1></body>", encoding="utf-8")
    with pytest.raises(LibraryError, match=r"pdf\.no_text story=1 piece=3"):
        convert.Reader(pieces, library).text(story)


# The credits


def _credit(library: Path, line: str) -> list[dict[str, Any]]:
    page = library / "omnibus" / "book" / "credits.xhtml"
    page.write_text(f"<body>{line}</body>", encoding="utf-8")
    wanted = listing.load(library / "list.json")
    return words.Words(shelf.load(library), library).credits(wanted.stories[0])


ALDER = f"Story Alder {CANARY}"


@pytest.mark.parametrize(
    ("line", "text"),
    [
        (f"<p>{ALDER} - Translated by Nobody</p>", "Translated by Nobody"),
        (f"<p>{ALDER}: by <a href='x'>Nobody</a></p>", "by Nobody"),
        (f"<p>{ALDER} translated by Nobody</p>", "translated by Nobody"),
        (f"<p>{ALDER} II - Translated by Nobody</p>", None),
        (f"<p>{ALDER} - a sentence</p>", None),
        (f"<p>{ALDER} - by A</p><p>{ALDER} - by B</p>", None),
        (f"<p>{ALDER} - by A, with Story Fir {CANARY}</p>", None),
        ("<p>Another - by A</p>", None),
    ],
)
def test_a_credit_only_when_it_is_certain(library: Path, line: str, text: str | None) -> None:
    assert _credit(library, line) == ([{"chapter": 1, "text": text}] if text else [])


# The old page counts


INTO = "INSERT INTO"
COLUMNS = "`Id`,`Name`,`Notes`,`Pages`"


def backup(folder: Path, sql: str, name: str = "rezerodb-2026-12-14-120000-manual.zip") -> Path:
    folder.mkdir(exist_ok=True)
    path = folder / name
    with zipfile.ZipFile(path, "w") as bundle:
        bundle.writestr("backup.json", "{}")
        bundle.writestr("database.sql", sql)
    return path


CREATE = (
    "CREATE TABLE `sidestory` (\n  `Id` int NOT NULL,\n  `Name` varchar(200),\n"
    "  `Notes` text,\n  `Pages` int,\n  PRIMARY KEY (`Id`)\n) ENGINE=InnoDB;\n"
)


@pytest.fixture
def counted(library: Path) -> Path:
    """The library with an index, as if its PDFs were made."""
    listed = (library / "list.json").read_bytes()
    stories = [{"story": n, "pages": 9, "estimate": False, "steps": []} for n in range(1, 9)]
    whole = {"made_by": "rezero-library", "list_sha256": hashlib.sha256(listed).hexdigest()}
    (library / "pdf-info").mkdir()
    (library / "pdf-info" / "index.json").write_text(
        json.dumps(whole | {"stories": stories}), encoding="utf-8"
    )
    return library


@pytest.mark.parametrize("listed", [True, False])
def test_the_old_counts_beside_the_new_ones(
    listed: bool, counted: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    names = f" ({COLUMNS})" if listed else ""
    rows = (
        f"(1,'Made-up Alder {CANARY}','It\\'s; a (note), ''quoted''\\\\',10),\n"
        f"(2,_utf8mb4'made-up dunes {CANARY}',NULL,40),(3,'Another','NULL',NULL)"
    )
    folder = tmp_path / "gen1"
    backup(folder, "nothing", "rezerodb-2026-01-01-000000-manual.zip")
    backup(folder, f"{CREATE}{INTO} `sidestory`{names} VALUES {rows};\nUNLOCK TABLES;\n")
    stories = json.loads((counted / "list.json").read_text(encoding="utf-8"))
    for story in stories["stories"]:
        if story["app_title"]:
            story["app_title"] += f" {CANARY}"
    data = json.dumps(stories).encode()
    (counted / "list.json").write_bytes(data)
    index_path = counted / "pdf-info" / "index.json"
    whole = json.loads(index_path.read_text(encoding="utf-8"))
    whole["list_sha256"] = hashlib.sha256(data).hexdigest()
    index_path.write_text(json.dumps(whole), encoding="utf-8")

    assert cli.main(["pages", "--library", str(counted), "--backups", str(folder)]) == 0
    said = silent(capsys)
    assert "one page less now" in said
    assert "story=5 (-31)" in said and "(-31,0): 1" in said
    lines = (counted / "page-counts.csv").read_text(encoding="utf-8-sig").splitlines()
    assert lines == [
        "story,app_title,old_pages,new_pages,difference,reason",
        f"1,Made-up Alder {CANARY},10,9,-1,one page less",
        f"5,Made-up Dunes {CANARY},40,9,-31,differs by two or more",
    ]


GOOD = f"{INTO} `SideStory` ({COLUMNS}) VALUES "


@pytest.mark.parametrize(
    ("code", "sql"),
    [
        ("backup.not_as_expected", f"-- {CANARY}"),
        ("backup.not_as_expected", f"{INTO} `SideStory` (`Id`) VALUES (1); {CANARY}"),
        ("backup.not_as_expected", f"{GOOD}(1,'{CANARY}','x','ten');"),
        ("backup.not_as_expected", f"{GOOD}(1,NULL,'x',10);"),
        ("backup.not_as_expected", f"{GOOD}(1,'{CANARY}'"),
        ("backup.name_twice", f"{GOOD}(1,'{CANARY}','x',10),(2,'{CANARY}','x',10);"),
    ],
)
def test_a_backup_that_cant_be_read(
    code: str, sql: str, counted: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    backup(tmp_path / "gen1", sql)
    args = ["pages", "--library", str(counted), "--backups", str(tmp_path / "gen1")]
    refused(capsys, args, code)
    assert not (counted / "page-counts.csv").exists()


def test_no_backup_and_no_pdfs(
    counted: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    folder = tmp_path / "gen1"
    args = ["pages", "--library", str(counted), "--backups", str(folder)]
    refused(capsys, args, "backup.missing")
    folder.mkdir()
    (folder / "x.zip").write_bytes(CANARY.encode())
    refused(capsys, args, "backup.unreadable")
    with zipfile.ZipFile(folder / "x.zip", "w") as bundle:
        bundle.writestr("other.txt", CANARY)
    refused(capsys, args, "backup.no_database")
    path = counted / "pdf-info" / "index.json"
    whole = json.loads(path.read_text(encoding="utf-8"))
    backup(folder, f"{GOOD}(1,'x','x',10);", "y.zip")
    path.write_text(json.dumps(whole | {"stories": []}), encoding="utf-8")
    refused(capsys, args, "pages.no_pdf_yet")
    path.write_text(json.dumps(whole | {"list_sha256": "0"}), encoding="utf-8")
    refused(capsys, args, "pages.another_list")
    path.write_text("{}", encoding="utf-8")
    refused(capsys, args, "pages.no_index")


def test_the_survey_prints_shapes_only(library: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert cli.main(["survey", "--library", str(library)]) == 0
    assert "Stories" in silent(capsys)


def test_the_made_up_book_has_a_picture_of_each_shape() -> None:
    fits = {layout.picture_fit(*size) for size in fake.PICTURES.values()}
    assert fits == {"fill", "turned", "whole"}
    assert fake_library.EXTRA_PIECE == 15
