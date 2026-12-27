"""One PDF per story, and one per step for a story that unlocks in steps
(phase 38.3; docs/design/library-pdf/library-pdf-look.md).

Every PDF goes through every check before it is kept. A failed one is not kept,
and the report says its story number and the check's code.
"""

from __future__ import annotations

import io
import tempfile
import unicodedata
from collections import Counter
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path

import pypdf
from PIL import Image
from pypdf import Transformation
from pypdf.generic import DictionaryObject, NameObject, RectangleObject

from rezero_library import browser, layout
from rezero_library.layout import Block, Kind
from rezero_library.safe import LibraryError

# The page is this size to within a hundredth of a point.
_TOLERANCE = 0.05


@dataclass(frozen=True)
class Engine:
    """What every PDF is made with."""

    browser: Path
    fonts: Path
    css: str


@dataclass
class Made:
    """One finished PDF, as counted from the file itself."""

    data: bytes
    pages: int
    chapter_starts: list[int]
    """Each chapter's first page, from 1."""
    lines: list[int]
    """How many lines each text page has, in order."""
    turned: int = 0
    whole: int = 0
    other_font: bool = False
    """Some sign isn't in Liberation Serif and came from another font."""
    pictures: int = 0


@dataclass
class _Text:
    """The printed text pages, before the pictures' pages go in."""

    pages: list[pypdf.PageObject]
    marks: dict[int, int] = field(default_factory=dict)
    """The page, from 0, each mark is on."""


@contextmanager
def _workspace() -> Iterator[Path]:
    with tempfile.TemporaryDirectory(prefix="library-", ignore_cleanup_errors=True) as folder:
        yield Path(folder)


def _print(engine: Engine, html: str, work: Path, name: str) -> pypdf.PdfReader:
    page, out = work / f"{name}.html", work / f"{name}.pdf"
    page.write_text(html, encoding="utf-8")
    browser.print_pdf(engine.browser, page, out, work / "profile")
    try:
        return pypdf.PdfReader(io.BytesIO(out.read_bytes()))
    except OSError, pypdf.errors.PyPdfError:
        raise LibraryError("pdf.unreadable") from None


def _read_text(reader: pypdf.PdfReader) -> _Text:
    out = _Text(list(reader.pages))
    for number, page in enumerate(out.pages):
        for reference in page.get("/Annots") or []:
            action = reference.get_object().get("/A")
            address = str(action.get_object().get("/URI", "")) if action else ""
            if address.startswith(layout.MARK):
                out.marks.setdefault(int(address.removeprefix(layout.MARK)), number)
    return out


def _cut_to_size(page: pypdf.PageObject) -> None:
    """Gives a page its exact size, measured from its top edge."""
    page.add_transformation(
        Transformation().translate(0, layout.PAGE_HEIGHT - float(page.mediabox.height))
    )
    size = RectangleObject((0, 0, layout.PAGE_WIDTH, layout.PAGE_HEIGHT))
    for box in ("/MediaBox", "/CropBox", "/TrimBox", "/BleedBox", "/ArtBox"):
        if box == "/MediaBox" or box in page:
            page[NameObject(box)] = size


def _lines(page: pypdf.PageObject) -> int:
    """How many lines of words a page has."""
    heights: set[float] = set()

    def see(text: str, cm: list[float], tm: list[float], _font: object, _size: object) -> None:
        if text.strip():
            heights.add(round(tm[5] * cm[3] + cm[5], 1))

    page.extract_text(visitor_text=see)
    return len(heights)


def _fonts(page: pypdf.PageObject) -> set[str]:
    resources = page.get("/Resources")
    fonts = resources.get_object().get("/Font") if resources else None
    if not fonts:
        return set()
    return {str(f.get_object().get("/BaseFont", "")) for f in fonts.get_object().values()}


def _picture_count(page: pypdf.PageObject) -> int:
    """How many pictures a page draws, also inside the forms it draws."""

    def count(resources: object) -> int:
        if not isinstance(resources, DictionaryObject):
            return 0
        found = resources.get("/XObject")
        total = 0
        for reference in found.get_object().values() if found else ():
            item = reference.get_object()
            if item.get("/Subtype") == "/Image":
                total += 1
            elif item.get("/Subtype") == "/Form":
                inner = item.get("/Resources")
                total += count(inner.get_object() if inner else None)
        return total

    resources = page.get("/Resources")
    return count(resources.get_object() if resources else None)


def expected_text(blocks: list[Block]) -> str:
    """The characters the PDF must hold, in order."""
    out = []
    for block in blocks:
        text = layout.squeeze(block.text)
        out.append(text.upper() if block.kind in (Kind.TITLE, Kind.CHAPTER) else text)
    return "".join(out)


def make(engine: Engine, blocks: list[Block], name: str) -> Made:
    """Prints one story, puts its pictures' pages in, and checks the result."""
    composed = layout.compose(blocks, engine.css, engine.fonts, name)
    with _workspace() as work:
        text = _read_text(_print(engine, composed.html, work, "text"))
        fits = [(path, _fit(path)) for _, path in composed.pictures]
        plates: list[pypdf.PageObject] = []
        if fits:
            plates = list(_print(engine, layout.picture_html(fits, name), work, "pictures").pages)
        if len(plates) != len(fits):
            raise LibraryError("pdf.pictures_dont_add_up")
        _check_text(text, blocks)

        after: dict[int, list[pypdf.PageObject]] = {}
        starts_with = {text.marks.get(mark): None for mark in composed.chapters}
        if None in starts_with or any(m and m not in text.marks for m, _ in composed.pictures):
            raise LibraryError("pdf.mark_lost")
        for (mark, _), plate in zip(composed.pictures, plates, strict=True):
            after.setdefault(-1 if mark is None else text.marks[mark], []).append(plate)

        writer = pypdf.PdfWriter()
        place: dict[int, int] = {}
        for plate in after.get(-1, []):
            writer.add_page(plate)
        for number, page in enumerate(text.pages):
            place[number] = len(writer.pages)
            writer.add_page(page)
            for plate in after.get(number, []):
                writer.add_page(plate)
        for made_page in writer.pages:
            _cut_to_size(made_page)
            for key in ("/Annots", "/StructParents", "/Tabs"):
                made_page.pop(NameObject(key), None)
        writer.metadata = None
        writer.add_metadata({"/Title": name})
        out = io.BytesIO()
        writer.write(out)

    fonts = set().union(*(_fonts(p) for p in text.pages))
    made = Made(
        data=out.getvalue(),
        pages=len(text.pages) + len(plates),
        chapter_starts=[place[text.marks[mark]] + 1 for mark in composed.chapters],
        lines=[_lines(p) for p in text.pages],
        turned=sum(how == "turned" for _, how in fits),
        whole=sum(how == "whole" for _, how in fits),
        other_font=any("LiberationSerif" not in f for f in fonts),
        pictures=len(fits),
    )
    _check_file(made)
    return made


def _fit(path: Path) -> str:
    try:
        with Image.open(path) as image:
            return layout.picture_fit(*image.size)
    except OSError, ValueError, Image.DecompressionBombError:
        raise LibraryError("pdf.picture_unreadable") from None


@dataclass
class Difference:
    """How a printed text differs from its own, without a word of it."""

    expected: int
    found: int
    first_page: int
    missing: Counter[str]
    extra: Counter[str]


def difference(engine: Engine, blocks: list[Block]) -> Difference:
    """For a text that failed its check: the kinds of sign that differ. A sign's
    kind is its Unicode category, or its code point when it is no letter."""
    with _workspace() as work:
        page = layout.compose(blocks, engine.css, engine.fonts, "story-0000")
        text = _read_text(_print(engine, page.html, work, "text"))
    pages = [layout.squeeze(p.extract_text()) for p in text.pages]
    found, want = "".join(pages), layout.squeeze(expected_text(blocks))
    same = next((n for n, (a, b) in enumerate(zip(found, want, strict=False)) if a != b), 0)
    at, first = 0, len(pages)
    for number, words in enumerate(pages, 1):
        at += len(words)
        if at > same:
            first = number
            break

    def kinds(signs: Counter[str]) -> Counter[str]:
        out: Counter[str] = Counter()
        for sign, count in signs.items():
            kind = unicodedata.category(sign)
            out[kind if kind[0] == "L" else f"{kind} U+{ord(sign):04X}"] += count
        return out

    have, need = Counter(found), Counter(want)
    return Difference(len(want), len(found), first, kinds(need - have), kinds(have - need))


def _check_text(text: _Text, blocks: list[Block]) -> None:
    """Every character is there, and nothing else is."""
    found = layout.squeeze("".join(p.extract_text() for p in text.pages))
    if found != layout.squeeze(expected_text(blocks)):
        raise LibraryError("pdf.text_differs")


def _check_file(made: Made) -> None:
    """The checks that look at the finished file, not at how it was made."""
    try:
        reader = pypdf.PdfReader(io.BytesIO(made.data))
        pages = list(reader.pages)
    except pypdf.errors.PyPdfError:
        raise LibraryError("pdf.unreadable") from None
    if len(pages) != made.pages:
        raise LibraryError("pdf.pages_dont_add_up")
    plates = 0
    for page in pages:
        width, height = float(page.mediabox.width), float(page.mediabox.height)
        if (
            abs(width - layout.PAGE_WIDTH) > _TOLERANCE
            or abs(height - layout.PAGE_HEIGHT) > _TOLERANCE
        ):
            raise LibraryError("pdf.page_size")
        pictures = _picture_count(page)
        words = bool(page.extract_text().strip())
        if words and pictures:
            raise LibraryError("pdf.picture_on_a_text_page")
        if pictures > 1:
            raise LibraryError("pdf.two_pictures_on_a_page")
        if not words and not pictures:
            raise LibraryError("pdf.empty_page")
        plates += pictures
    if plates != made.pictures:
        raise LibraryError("pdf.pictures_dont_add_up")
    if made.chapter_starts != sorted(set(made.chapter_starts)):
        raise LibraryError("pdf.chapters_out_of_order")
