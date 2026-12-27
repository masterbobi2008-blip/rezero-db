"""The test every converting run starts with (library-pdf-look.md, "How it was
tested"): the sample story, laid out again from its own words, must break its
lines and pages exactly as the settled sample does.

The sample is the one story Bobi gave for this; it is private all the same, so
only counts are printed.
"""

from __future__ import annotations

import io
import tempfile
from collections.abc import Callable
from pathlib import Path

import pypdf

from rezero_library.convert import Text
from rezero_library.layout import Block, Kind, squeeze
from rezero_library.listing import Story
from rezero_library.pdfs import Engine, Made, make
from rezero_library.safe import LibraryError

DEFAULT = "data/assets/library-pdf-sample/Rems Latte Art - fixed sample.pdf"
LINES = [28, 35, 36, 36, 36, 35, 37, 30]
PAGES = 9

_INDENTED = 50.0
_TITLE_SIZE = 20.0


def _read(path: Path) -> pypdf.PdfReader:
    try:
        return pypdf.PdfReader(io.BytesIO(path.read_bytes()))
    except FileNotFoundError:
        raise LibraryError("sample.missing") from None
    except OSError, pypdf.errors.PyPdfError:
        raise LibraryError("sample.unreadable") from None


def blocks_of(reader: pypdf.PdfReader) -> list[Block]:
    """The sample's paragraphs, put together again from its lines."""
    out: list[Block] = []
    fresh = [False]

    def see(
        text: str, cm: list[float], tm: list[float], font: dict[str, object] | None, size: float
    ) -> None:
        words = text.replace("\n", "")
        if not words.strip():
            return
        left = tm[4] * cm[0] + cm[4]
        bold = "Bold" in str((font or {}).get("/BaseFont", ""))
        if size * abs(cm[3]) * abs(tm[3]) > _TITLE_SIZE:
            out.append(Block(Kind.TITLE, text=words.strip()))
        elif bold:
            out.append(Block(Kind.END if left > _INDENTED * 2 else Kind.SECTION, text=words))
        elif fresh[0] or left > _INDENTED or not out:
            out.append(Block(Kind.TEXT, text=words))
        else:
            out[-1].text += ("" if out[-1].text[-1:] in " -—–" else " ") + words
        fresh[0] = bold

    for page in reader.pages:
        page.extract_text(visitor_text=see)
    for block in out:
        block.text = block.text.strip()
        block.body = block.text.replace("&", "&amp;").replace("<", "&lt;")
    return out


def run(engine: Engine, path: Path, look: Callable[[Made], None] = lambda _: None) -> Made:
    """Makes the sample again. Anything but the settled result stops the run."""
    reader = _read(path)
    blocks = blocks_of(reader)
    with tempfile.TemporaryDirectory(prefix="library-", ignore_cleanup_errors=True) as folder:
        for number, page in enumerate(reader.pages):
            for image in page.images:
                picture = Path(folder) / f"{number}.img"
                picture.write_bytes(image.data or b"")
                blocks.append(Block(Kind.PICTURE, picture=picture))
        made = make(engine, blocks, "story-0000")
    look(made)
    if made.lines != LINES or made.pages != PAGES:
        raise LibraryError("sample.differs")
    return made


def find(path: Path, stories: list[tuple[Story, Text]]) -> list[tuple[Story, Text, int, int]]:
    """The library's stories with (nearly) the sample's text: how many of the
    sample's paragraphs each has, and how many there are."""
    paragraphs = {squeeze(b.text) for b in blocks_of(_read(path)) if b.kind is Kind.TEXT}
    out = []
    for story, text in stories:
        mine = {squeeze(b.text) for _, blocks in text.chapters for b in blocks}
        same = len(paragraphs & mine)
        if same * 2 > len(paragraphs):
            out.append((story, text, same, len(paragraphs)))
    return out
