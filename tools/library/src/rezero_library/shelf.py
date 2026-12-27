"""The pieces as they were cut, read back for matching and for the PDFs.

They come from two folders with the same layout: ``omnibus/``, which `split`
writes, and ``extra/``, books that are not in the omnibus, cut in the planning
chat (docs/design/library-pdf/library-sources.md). They are read as one set.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from rezero_library.output import INDEX, MADE_BY
from rezero_library.rules import Translation
from rezero_library.safe import LibraryError

OMNIBUS = "omnibus"
EXTRA = "extra"
_MAKERS = {OMNIBUS: MADE_BY, EXTRA: "planning-chat"}
_LABELS = {t.label: t for t in Translation}


@dataclass(frozen=True)
class ShelfPart:
    """One part of a piece: its title and the documents it owns."""

    title: str
    has_text: bool
    documents: tuple[Path, ...]


@dataclass(frozen=True)
class ShelfPiece:
    """One piece, wherever it was cut from. Nothing in it is ever printed but
    its number."""

    number: int
    title: str
    source: str
    """``omnibus`` or ``extra``."""
    has_text: bool
    translation: Translation
    parts: tuple[ShelfPart, ...]
    folder: Path | None
    picture_uses: int
    notes: tuple[str, ...]
    """The notes it links to, by their id in its notes.xhtml, in order."""
    credit: str = ""
    """Who translated it, when the index says so for certain (extra books)."""


@dataclass
class Shelf:
    """Both folders' pieces, by number, and what the list checks them against."""

    pieces: dict[int, ShelfPiece] = field(default_factory=dict)
    omnibus_sha256: str = ""
    extra_index_sha256: str | None = None
    """None when there is no extra/ folder."""


def _read(path: Path) -> bytes:
    try:
        return path.read_bytes()
    except FileNotFoundError:
        raise LibraryError("index.missing") from None
    except OSError:
        raise LibraryError("index.unreadable") from None


def _pieces(root: Path, source: str, index: Any) -> list[ShelfPiece]:
    base = root / source
    documents = {e["number"]: int(e["documents"]) for e in index["entries"]}
    out = []
    for raw in index["pieces"]:
        number = int(raw["number"])
        folder = base / raw["folder"] if raw["folder"] else None
        paths = [folder / name for name in raw["documents"]] if folder else []
        if any(base not in p.parents or ".." in p.parts for p in paths):
            raise LibraryError("index.outside_its_folder", piece=number)
        parts = []
        at = 0
        for part in raw["parts"]:
            count = documents[part["entry"]] if folder else 0
            parts.append(
                ShelfPart(part["title"], bool(part["text"]), tuple(paths[at : at + count]))
            )
            at += count
        if at != len(paths):
            raise LibraryError("index.documents_dont_fit", piece=number)
        credit = raw.get("credit")
        out.append(
            ShelfPiece(
                number=number,
                title=raw["title"],
                source=source,
                has_text=bool(raw["text"]),
                translation=_LABELS[raw["translation"]],
                parts=tuple(parts),
                folder=folder,
                picture_uses=int(raw["picture_uses"]),
                notes=tuple(raw["notes"]),
                credit=credit if isinstance(credit, str) else "",
            )
        )
    return out


def load(root: Path) -> Shelf:
    """Reads both indexes in the library folder. ``extra/`` may be missing."""
    shelf = Shelf()
    for source in (OMNIBUS, EXTRA):
        path = root / source / INDEX
        if source == EXTRA and not path.exists():
            continue
        data = _read(path)
        try:
            index = json.loads(data)
            if index["made_by"] != _MAKERS[source]:
                raise LibraryError("index.another_maker")
            pieces = _pieces(root, source, index)
            if source == OMNIBUS:
                shelf.omnibus_sha256 = index["source_sha256"]
            else:
                shelf.extra_index_sha256 = hashlib.sha256(data).hexdigest()
        except ValueError, KeyError, TypeError, AttributeError:
            raise LibraryError("index.not_as_expected") from None
        for piece in pieces:
            if piece.number in shelf.pieces:
                raise LibraryError("index.number_twice", piece=piece.number)
            shelf.pieces[piece.number] = piece
    return shelf
