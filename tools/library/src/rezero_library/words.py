"""What is not in a PDF: the translator's notes and credits (phase 38.3).

Both are kept as plain text beside the PDFs, each with the chapter it belongs
to, so a story that unlocks in steps shows only the reached chapters' ones.
"""

from __future__ import annotations

import re
from functools import cached_property
from pathlib import Path
from typing import Any

from rezero_library import layout, listing, markup
from rezero_library.listing import Story
from rezero_library.markup import BLOCK_TAGS, Node
from rezero_library.shelf import OMNIBUS, Shelf, ShelfPiece

NOTES = "notes.xhtml"
_LONGEST_CREDIT = 200
_CREDITING = re.compile(r"\b(translat\w*|edit\w*|proofread\w*|by|tl|mtl)\b", re.IGNORECASE)
_SEPARATOR = re.compile(r"\s*[:–—|-]+\s*|\s+(?=(?:translat|edit|proofread|by\b))", re.IGNORECASE)
_BACK = re.compile(r"[\W\d]*")


def _lines(node: Node) -> str:
    """An element's text, one line for each block inside it."""
    out: list[str] = [""]

    def see(at: Node) -> None:
        for child in at.children:
            if isinstance(child, str):
                out[-1] += child
            elif child.tag == "a" and _BACK.fullmatch(markup.text_of(child)):
                continue  # the way back to the text, "3" or an arrow
            else:
                block = child.tag in BLOCK_TAGS
                if block:
                    out.append("")
                see(child)
                if block:
                    out.append("")

    see(node)
    return "\n".join(line for text in out if (line := " ".join(text.split())))


def notes_of(source: str) -> dict[str, str]:
    """Each note's text by its id, from a piece's notes.xhtml."""
    root = markup.parse(source)
    body = next(markup.find(root, "body"), root)
    tops = [n for n in body.children if isinstance(n, Node)]
    out: dict[str, str] = {}
    current: str | None = None
    for top in tops:
        ids = [n.attrs["id"] for n in markup.walk(top) if n.attrs.get("id", "").startswith("note-")]
        if len(ids) > 1:
            for item in markup.walk(top):
                if item.attrs.get("id") in ids:
                    out[item.attrs["id"]] = _lines(item)
            current = None
        elif ids:
            current = ids[0]
            out[current] = _lines(top)
        elif current is not None and (more := _lines(top)):
            out[current] = f"{out[current]}\n{more}".strip()
    return {k: v for k, v in out.items() if v}


def _linked(source: str) -> list[str]:
    return [
        n.attrs["href"].partition("#")[2]
        for n in markup.walk(markup.parse(source))
        if layout.is_note_link(n)
    ]


class Words:
    """The notes and credits of every story."""

    def __init__(self, shelf: Shelf, root: Path) -> None:
        self.shelf, self.root = shelf, root

    def notes(self, story: Story) -> list[dict[str, Any]]:
        """In reading order, each once: {"chapter": from 1, "text"}."""
        out = []
        seen = set()
        for chapter, (piece, parts) in enumerate(listing.chapter_parts(story, self.shelf), 1):
            if piece.folder is None or not piece.notes:
                continue
            texts = notes_of((piece.folder / NOTES).read_text(encoding="utf-8"))
            for document in (d for p in parts for d in p.documents):
                for ident in _linked(document.read_text(encoding="utf-8")):
                    if ident in texts and (piece.number, ident) not in seen:
                        seen.add((piece.number, ident))
                        out.append({"chapter": chapter, "text": texts[ident]})
        return out

    def credits(self, story: Story) -> list[dict[str, Any]]:
        """Only what is certain. One piece's credit goes with its first chapter."""
        out: list[dict[str, Any]] = []
        for chapter, (piece, _) in enumerate(listing.chapter_parts(story, self.shelf), 1):
            text = self._credit(piece)
            if text and text not in [c["text"] for c in out]:
                out.append({"chapter": chapter, "text": text})
        return out

    @cached_property
    def _credit_lines(self) -> list[str]:
        """The credits document's paragraphs, each once."""
        path = self.root / OMNIBUS / "book" / "credits.xhtml"
        if not path.exists():
            return []
        root = markup.parse(path.read_text(encoding="utf-8"))
        lines = []
        for node in markup.walk(next(markup.find(root, "body"), root)):
            if node.tag in ("p", "li") and not any(
                n is not node and n.tag in BLOCK_TAGS - {"br"} for n in markup.walk(node)
            ):
                lines.append(" ".join(markup.text_of(node).split()))
        return list(dict.fromkeys(line for line in lines if line))

    @cached_property
    def _titles(self) -> set[str]:
        """Every piece's title without its label, for telling two apart."""
        titles = {layout.without_label(p.title).casefold() for p in self.shelf.pieces.values()}
        return {t for t in titles if len(t) > 3}

    def _credit(self, piece: ShelfPiece) -> str:
        """The one credit line that is this piece's, without its title.

        Certain means: exactly one line starts with the title and a sign that
        ends it, the rest says who did something, and it names no other piece.
        """
        if piece.credit:
            return piece.credit
        title = layout.without_label(piece.title).casefold()
        found = []
        for line in self._credit_lines:
            if line.casefold().startswith(title):
                rest = line[len(title) :]
                if gap := _SEPARATOR.match(rest):
                    found.append(rest[gap.end() :].strip())
        if len(found) != 1:
            return ""
        rest = found[0]
        if len(rest) > _LONGEST_CREDIT or not _CREDITING.search(rest):
            return ""
        if any(t in rest.casefold() for t in self._titles if t != title):
            return ""
        return rest
