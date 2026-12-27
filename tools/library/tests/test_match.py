"""The list and its matches, checked against the pieces (phase 38.2)."""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

from rezero_library import cli, fake_library, listing, shelf
from rezero_library.rules import Translation
from rezero_library.safe import CANARY

Edit = Callable[[dict[str, Any]], None]


@pytest.fixture
def library(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> Path:
    """A whole made-up library folder."""
    root = tmp_path / "library"
    assert cli.main(["fake", str(root), "--library"]) == 0
    capsys.readouterr()
    return root


def change(root: Path, name: str, edit: Edit) -> None:
    path = root / name
    document = json.loads(path.read_text(encoding="utf-8"))
    edit(document)
    path.write_text(json.dumps(document), encoding="utf-8")


def run(root: Path, capsys: pytest.CaptureFixture[str]) -> tuple[int, str]:
    code = cli.main(["match", "--library", str(root)])
    captured = capsys.readouterr()
    printed = captured.out + captured.err
    assert "CANARY" not in printed
    assert "output.blocked" not in printed
    assert "Traceback" not in printed
    for word in ("Alder", "Cedar", "Holly", "Nowhere", "Nobody", ".xhtml", ".epub"):
        assert word not in printed
    return code, printed


def count(printed: str, label: str) -> int:
    found = re.search(rf"^  {re.escape(label)}\s+([\d,]+) ", printed, re.MULTILINE)
    assert found is not None, label
    return int(found.group(1))


def test_a_list_that_fits_is_counted(library: Path, capsys: pytest.CaptureFixture[str]) -> None:
    code, printed = run(library, capsys)
    assert code == 0
    assert "List: ANOTHER ONE" in printed
    wanted = {
        "rows": 11,
        "matched": 8,
        "missing": 1,
        "unsure": 1,
        "extra": 1,
        "stories": 8,
        "pieces used": 9,
        "of them from extra/": 1,
        "Arc 1": 1,
        "Arc 2": 2,
        "Arc 3": 2,
        "Arc 4": 1,
        "Arc 9": 1,
        "with no arc (hidden)": 1,
        "short stories": 4,
        "stories with chapters": 4,
        "chapters in total": 9,
        "stories that unlock in steps": 2,
        "steps of all stories together": 10,
        "already in the app": 2,
        "human translation": 6,
        "edited machine translation": 0,
        "machine translation": 2,
        "with translator's notes": 4,
    }
    assert {label: count(printed, label) for label in wanted} == wanted


def test_the_steps_of_a_story(library: Path) -> None:
    by_number = {s.number: s for s in listing.load(library / "list.json").stories}
    assert by_number[1].steps == ((1, 1),)
    assert by_number[2].steps == ((2, 2),)
    assert by_number[3].steps == ((4, 1), (5, 2))
    assert by_number[6].steps == ((None, 0),)
    assert by_number[7].steps == ((3, 2), (4, 3))


def test_a_chapter_is_a_piece_or_a_part(library: Path) -> None:
    pieces = shelf.load(library)
    by_number = {s.number: s for s in listing.load(library / "list.json").stories}
    two_pieces = listing.chapter_parts(by_number[5], pieces)
    assert [p.number for p, _ in two_pieces] == [11, 12]
    extra = listing.chapter_parts(by_number[7], pieces)
    assert [len(part.documents) for _, (part,) in extra] == [2, 1, 1]
    short = listing.chapter_parts(by_number[4], pieces)
    assert [len(parts) for _, parts in short] == [2]
    assert listing.translation(by_number[5], pieces) is Translation.MACHINE


def test_a_missing_extra_folder(library: Path, capsys: pytest.CaptureFixture[str]) -> None:
    (library / "extra").rename(library / "elsewhere")
    code, printed = run(library, capsys)
    assert code == 2
    assert "piece.unknown: 1   story=7 piece=15" in printed

    def without_it(document: dict[str, Any]) -> None:
        document["extra_index_sha256"] = None
        document["stories"] = [s for s in document["stories"] if s["story"] != 7]
        document["rows"] = [r for r in document["rows"] if r["id"] != "r7"]

    change(library, "list.json", without_it)
    assert run(library, capsys)[0] == 0


def story(number: int, **values: Any) -> Edit:
    def edit(document: dict[str, Any]) -> None:
        document["stories"][number - 1].update(values)

    return edit


def row(at: int, **values: Any) -> Edit:
    def edit(document: dict[str, Any]) -> None:
        document["rows"][at].update(values)

    return edit


def top(**values: Any) -> Edit:
    def edit(document: dict[str, Any]) -> None:
        document.update(values)

    return edit


PROBLEMS: list[tuple[str, Edit]] = [
    ("omnibus.another_edition", top(omnibus_sha256="0" * 64)),
    ("extra.another_index", top(extra_index_sha256="0" * 64)),
    ("extra.another_index", top(extra_index_sha256=None)),
    ("story.number_twice", story(2, story=1)),
    ("row.id_twice", row(1, id="r1")),
    ("story.app_title_twice", story(2, app_title="made-up ALDER")),
    ("row.unknown_status", row(0, status=CANARY)),
    ("row.unknown_story", row(0, story=99)),
    ("row.unknown_piece", row(0, pieces=[99])),
    ("story.no_pieces", story(1, pieces=[])),
    ("story.unknown_row", story(1, rows=["r77"])),
    ("piece.unknown", story(1, pieces=[99])),
    ("piece.no_text", story(1, pieces=[4])),
    ("piece.in_two_stories", story(8, pieces=[3])),
    ("story.unlocks_without_an_arc", story(6, unlock_arcs=[4])),
    ("story.first_unlock_isnt_its_arc", story(1, unlock_arcs=[2])),
    ("story.first_unlock_isnt_its_arc", story(1, unlock_arcs=[])),
    ("story.unlocks_go_down", story(3, unlock_arcs=[4, 3])),
    ("story.short_with_chapters", story(1, unlock_arcs=[1, 1])),
    ("story.unknown_kind", story(1, kind=CANARY)),
    ("story.chapters_dont_fit", story(2, chapters=["one"])),
    ("story.unlocks_dont_fit", story(2, unlock_arcs=[2])),
]


@pytest.mark.parametrize(
    ("code", "edit"), PROBLEMS, ids=[f"{i}-{c}" for i, (c, _) in enumerate(PROBLEMS)]
)
def test_a_list_that_doesnt_fit(
    code: str, edit: Edit, library: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    change(library, "list.json", edit)
    exit_code, printed = run(library, capsys)
    assert exit_code == 2
    assert f"  {code}: " in printed


def test_every_problem_has_a_case() -> None:
    source = Path(listing.__file__).read_text(encoding="utf-8")
    raised = set(re.findall(r'(?:Problem|problem)\(\s*"([a-z_.]+)"', source))
    assert raised == {code for code, _ in PROBLEMS}


def index(name: str, edit: Edit) -> Callable[[Path], None]:
    return lambda root: change(root, f"{name}/index.json", edit)


def first_piece(**values: Any) -> Edit:
    def edit(document: dict[str, Any]) -> None:
        document["pieces"][0].update(values)

    return edit


BAD_FILES: list[tuple[str, Callable[[Path], None]]] = [
    ("index.missing", lambda root: (root / "omnibus/index.json").unlink()),
    ("index.another_maker", index("extra", top(made_by=CANARY))),
    ("index.not_as_expected", index("extra", top(pieces=CANARY))),
    ("index.number_twice piece=3", index("extra", first_piece(number=3))),
    (
        "index.outside_its_folder piece=15",
        index("extra", first_piece(documents=[f"../../{CANARY}"])),
    ),
    ("index.documents_dont_fit piece=15", index("extra", first_piece(documents=["01.xhtml"]))),
    ("list.missing", lambda root: (root / "list.json").unlink()),
    ("list.another_format", lambda root: change(root, "list.json", top(format=3))),
    ("list.not_as_expected", lambda root: change(root, "list.json", story(1, title=" "))),
    ("list.not_as_expected", lambda root: change(root, "list.json", story(1, arc="one"))),
]


@pytest.mark.parametrize(
    ("code", "damage"), BAD_FILES, ids=[f"{i}-{c}" for i, (c, _) in enumerate(BAD_FILES)]
)
def test_a_file_that_cant_be_used(
    code: str,
    damage: Callable[[Path], None],
    library: Path,
    capsys: pytest.CaptureFixture[str],
) -> None:
    damage(library)
    exit_code, printed = run(library, capsys)
    assert exit_code == 2
    assert f"library: {code}" in printed


@pytest.mark.parametrize("name", ["omnibus/index.json", "list.json"])
def test_a_file_that_cant_be_read(
    name: str, library: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (library / name).unlink()
    (library / name).mkdir()
    exit_code, printed = run(library, capsys)
    assert exit_code == 2
    assert ".unreadable" in printed


def test_split_never_touches_the_extra_folder(
    library: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    before = sorted((p.name, p.stat().st_mtime_ns) for p in (library / "extra").rglob("*"))
    book = library / "made-up.epub"
    assert cli.main(["split", "--input", str(book), "--out", str(library)]) == 0
    capsys.readouterr()
    assert sorted((p.name, p.stat().st_mtime_ns) for p in (library / "extra").rglob("*")) == before
    assert run(library, capsys)[0] == 0


def test_a_newer_list_adds_without_moving_what_is_there(library: Path) -> None:
    before = listing.load(library / "list.json").stories
    fake = fake_library.stories()
    fake.append(fake[3] | {"story": 9, "pieces": [9], "title": "New"})
    fake_library.write_list(library, {"stories": fake})
    after = listing.load(library / "list.json").stories
    assert after[: len(before)] == before
    assert len(after) == len(before) + 1
