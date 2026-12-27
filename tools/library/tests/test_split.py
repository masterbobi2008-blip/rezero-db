"""The made-up book, end to end: piles, pieces, files, links and the index."""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from pathlib import Path
from typing import TypedDict, cast

import pytest

from rezero_library import cli, fake, report
from rezero_library.safe import CANARY
from tests.conftest import tree


class Piece(TypedDict):
    number: int
    title: str
    parts: list[dict[str, object]]
    headings: list[str]
    arc: int | None
    volume: int | None
    text: bool
    translation: str
    words: int
    text_sha256: str | None
    folder: str | None
    documents: list[str]
    picture_files: list[str]
    notes: list[str]


class Index(TypedDict):
    made_by: str
    documents: int
    pieces: list[Piece]
    entries: list[dict[str, object]]


class Split(TypedDict):
    out: Path
    index: Index
    printed: str


@pytest.fixture
def split(book: Callable[..., Path], tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> Split:
    out = tmp_path / "out"
    assert cli.main(["split", "--input", str(book()), "--out", str(out)]) == 0
    folder = out / "omnibus"
    index = json.loads((folder / "index.json").read_text(encoding="utf-8"))
    return Split(out=folder, index=cast(Index, index), printed=capsys.readouterr().out)


def got(printed: str, section: str, label: str) -> str:
    """The number printed for a line under a section heading."""
    block = printed.split(f"\n{section}\n", 1)[1].split("\n\n", 1)[0]
    found = re.search(rf"^  {re.escape(label)}\s+(.+?)(?:\s{{3}}expected|$)", block, re.MULTILINE)
    assert found is not None, label
    return found.group(1).strip()


@pytest.mark.parametrize(
    ("section", "entries", "documents", "pictures"),
    [
        ("Main web novel", "2", "4", "1"),
        ("Side stories", "19", "20", "4"),
        ("Headings", "13", "13", "0"),
        ("Parts of the book", "5", "5", "1"),
        ("Unclear", "1", "1", "0"),
    ],
)
def test_the_piles(split: Split, section: str, entries: str, documents: str, pictures: str) -> None:
    assert got(split["printed"], section, "entries") == entries
    assert got(split["printed"], section, "documents") == documents
    assert got(split["printed"], section, "pictures used") == pictures


@pytest.mark.parametrize(
    ("section", "label", "number"),
    [
        ("The book", "contents entries", "40"),
        ("The book", "documents", "43"),
        ("Side stories", "different picture files", "3"),
        ("Side stories", "links to notes", "5"),
        ("Side-story pieces", "pieces", "14"),
        ("Side-story pieces", "with text", "13"),
        ("Side-story pieces", "without text", "1"),
        ("Side-story pieces", "with more than one part", "5"),
        ("Side-story pieces", "with text, human translation", "9"),
        ("Side-story pieces", "with text, edited machine translation", "1"),
        ("Side-story pieces", "with text, machine translation", "3"),
        ("Headings that are one work cut into chapters", "a heading whose title ends in II", "1"),
        ("Headings that are one work cut into chapters", "Ex 6 (Comic Alive)", "1"),
    ],
)
def test_the_counts(split: Split, section: str, label: str, number: str) -> None:
    assert got(split["printed"], section, label) == number


def test_broken_and_escaping_links_are_counted_with_their_piece(split: Split) -> None:
    printed = split["printed"]
    assert "links to a picture that isn't there: 1   pieces 0013" in printed
    assert "links to a note that isn't there: 1   pieces 0013" in printed
    assert "other links to a file that isn't there: 1   pieces 0013" in printed
    assert "links pointing outside the book: 2   pieces 0013" in printed
    assert "links taken out of copies (they lead to something not copied): 2" in printed
    assert "a=1 aside=2 p=1" in printed


def test_the_folders_hold_only_neutral_names(split: Split) -> None:
    neutral = re.compile(
        r"index\.json|book/(credits|notes)\.xhtml|book/style-01\.css|book/asset-01\.ttf"
        r"|pieces/\d{4}/(\d\d\.xhtml|notes\.xhtml|picture-\d\d\.png)"
    )
    for name in tree(split["out"]):
        assert neutral.fullmatch(name), name.replace(CANARY, "marker")
    folders = {p.name for p in (split["out"] / "pieces").iterdir()}
    assert folders == {f"{n:04d}" for n in range(1, 15)} - {"0004"}


def test_every_link_in_a_copy_leads_somewhere(split: Split) -> None:
    out = split["out"]
    checked = 0
    for name, data in tree(out).items():
        if not name.endswith((".xhtml", ".css")):
            continue
        for link in re.findall(r'(?:href|src)="([^"]*)"|url\("([^"]*)"\)', data.decode()):
            target = (link[0] or link[1]).partition("#")[0]
            if not target or target.startswith("https:"):
                continue
            assert ((out / name).parent / target).is_file(), f"{name}: a link leads nowhere"
            checked += 1
    assert checked > 20


def test_a_piece_keeps_its_pictures_links_and_notes(split: Split) -> None:
    out = split["out"]
    alder = (out / "pieces/0003/01.xhtml").read_text(encoding="utf-8")
    assert 'src="picture-01.png"' in alder
    assert 'href="notes.xhtml#note-1"' in alder
    assert 'href="../0013/01.xhtml#start"' in alder
    assert 'href="https://example.com/a"' in alder
    assert "<a>see the chapter</a> <a>see Birch</a>" in alder
    cedar = (out / "pieces/0007/notes.xhtml").read_text(encoding="utf-8")
    assert "A cedar is a tree" in cedar and "and it goes on" in cedar
    assert "Fir has needles" not in cedar and "The mill" not in cedar
    fir = (out / "pieces/0013/notes.xhtml").read_text(encoding="utf-8")
    assert 'href="01.xhtml#start"' in fir
    credits_page = (out / "book/credits.xhtml").read_text(encoding="utf-8")
    assert 'href="../pieces/0003/01.xhtml"' in credits_page


def test_a_picture_page_between_two_parts_stays_with_the_story(split: Split) -> None:
    piece = split["index"]["pieces"][5]
    assert piece["title"] == f"A Long Walk {CANARY} II"
    assert piece["documents"] == ["01.xhtml", "02.xhtml", "03.xhtml"]
    assert len(piece["parts"]) == 2
    assert piece["picture_files"] == ["picture-01.png"]


def test_the_index(split: Split) -> None:
    index = split["index"]
    assert index["made_by"] == "rezero-library"
    assert index["documents"] == 43
    assert len(index["entries"]) == 40
    assert [p["number"] for p in index["pieces"]] == list(range(1, 15))
    alder, birch = index["pieces"][2], index["pieces"][3]
    assert (alder["arc"], alder["volume"]) == (1, 1)
    assert len(alder["headings"]) == 3
    assert alder["notes"] == ["note-1"]
    assert alder["text_sha256"] is not None and len(alder["text_sha256"]) == 64
    assert (birch["text"], birch["folder"], birch["text_sha256"]) == (False, None, None)
    main = [e for e in index["entries"] if e["pile"] == "main"]
    assert len(main) == 2 and all(e["piece"] is None for e in main)


def test_the_main_story_is_not_copied(split: Split) -> None:
    copied = b"".join(v for k, v in tree(split["out"]).items() if k != "index.json")
    assert b"The first chapter begins" not in copied
    assert b"Once upon a made up time" not in copied


def test_inspect_prints_the_same_and_writes_nothing(
    book: Callable[..., Path], tmp_path: Path, capsys: pytest.CaptureFixture[str], split: Split
) -> None:
    path = book()
    before = sorted(tmp_path.rglob("*"))
    assert cli.main(["inspect", "--input", str(path)]) == 0
    printed = capsys.readouterr().out
    assert sorted(tmp_path.rglob("*")) == before
    assert printed.split("\nNothing")[0] == split["printed"].split("\nWritten")[0]


def test_two_runs_give_the_same_bytes_and_the_book_is_unchanged(
    book: Callable[..., Path], tmp_path: Path
) -> None:
    path = book()
    original = path.read_bytes()
    args = ["split", "--input", str(path), "--out", str(tmp_path / "out")]
    assert cli.main(args) == 0
    first = tree(tmp_path / "out")
    assert cli.main(args) == 0
    assert tree(tmp_path / "out") == first
    assert path.read_bytes() == original


def test_the_made_up_book_is_the_same_every_time(tmp_path: Path) -> None:
    one, two = fake.write(tmp_path / "one"), fake.write(tmp_path / "two")
    assert one.read_bytes() == two.read_bytes()


def test_nothing_is_written_outside_the_output(book: Callable[..., Path], tmp_path: Path) -> None:
    def hostile(files: dict[str, bytes]) -> None:
        files["../escaped.png"] = b"outside"
        files["OEBPS/content.opf"] = files["OEBPS/content.opf"].replace(
            b"<manifest>",
            b'<manifest><item id="bad" href="../../escaped.png" media-type="image/png"/>',
        )

    path = book(hostile)
    assert cli.main(["split", "--input", str(path), "--out", str(tmp_path / "a/b/out")]) == 0
    inside = (tmp_path / "a/b/out/omnibus").resolve()
    for made in tmp_path.rglob("*"):
        if made.is_file() and made != path:
            assert made.resolve().is_relative_to(inside)


def test_the_expected_edition_is_named(
    book: Callable[..., Path], monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    path = book()
    assert cli.main(["inspect", "--input", str(path)]) == 0
    assert "ANOTHER EDITION" in capsys.readouterr().out
    monkeypatch.setattr(report, "EXPECTED_SHA256", cli._checksum(path))
    assert cli.main(["inspect", "--input", str(path)]) == 0
    assert "the expected edition" in capsys.readouterr().out


def test_the_default_paths(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    library = tmp_path / "data" / "sealed" / "library"
    library.mkdir(parents=True)
    fake.save(library / "omnibus.epub", fake.members())
    assert cli.main(["split"]) == 0
    assert (library / "omnibus" / "index.json").is_file()
    assert cli.main(["inspect"]) == 0
    capsys.readouterr()
