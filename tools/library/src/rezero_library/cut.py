"""Cutting a book: sorting, counting and writing the pieces and their index.

`inspect` and `split` run exactly the same code; only the writer differs.
"""

from __future__ import annotations

import functools
import hashlib
import json
import posixpath
import re
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field

from rezero_library import markup, rules
from rezero_library.epub import Book, is_external, resolve
from rezero_library.markup import Node
from rezero_library.notes import Notes
from rezero_library.output import INDEX, MADE_BY, Writer
from rezero_library.refs import Kind, Ref, refs
from rezero_library.rules import Entry, Piece, Pile

_EXTENSIONS = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "image/svg+xml": "svg",
    "font/ttf": "ttf",
    "font/otf": "otf",
    "font/woff": "woff",
    "font/woff2": "woff2",
    "application/vnd.ms-opentype": "otf",
    "application/x-font-ttf": "ttf",
    "application/font-woff": "woff",
}
_CSS_LINK = re.compile(
    r"""(?P<before>url\(\s*|@import\s+)(?P<quote>["']?)(?P<link>[^"')\s;]+)(?P=quote)"""
)
_NOTES_PAGE = """<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Notes</title>{styles}</head>
<body>
{notes}
</body>
</html>
"""


@dataclass
class DocumentFacts:
    """What one document holds, as counted."""

    text: str = ""
    words: int = 0
    pictures: list[str] = field(default_factory=list)
    """The picture shown, once for each time."""
    note_links: list[tuple[str, str]] = field(default_factory=list)
    """(Notes document, id) once for each link."""
    broken_pictures: int = 0
    broken_notes: int = 0
    broken_links: int = 0
    escaping_links: int = 0


@dataclass
class Result:
    """Everything the report counts. No title or name is in it."""

    entries: list[Entry]
    pieces: list[Piece]
    documents: list[DocumentFacts]
    picture_files: int
    removed_links: int = 0
    empty_notes: int = 0
    note_kinds: Counter[str] = field(default_factory=Counter)
    missing_style_files: int = 0
    written_pieces: int = 0
    written_documents: int = 0
    written_pictures: int = 0

    def documents_of(self, entry: Entry) -> list[DocumentFacts]:
        return self.documents[entry.first : entry.first + entry.count]


class _Folder:
    """One output folder and the neutral names given to the files copied into it."""

    def __init__(self, book: Book, writer: Writer, path: str, prefix: str) -> None:
        self.path = path
        self.names: dict[str, str] = {}
        self._book = book
        self._writer = writer
        self._prefix = prefix

    def copy(self, source: str) -> str:
        """The file's name in this folder, copying it the first time."""
        name = self.names.get(source)
        if name is None:
            ending = _EXTENSIONS.get(self._book.media_types.get(source, ""), "bin")
            name = f"{self._prefix}{len(self.names) + 1:02d}.{ending}"
            self.names[source] = name
            self._writer.write(f"{self.path}/{name}", self._book.read(source))
        return name


def _relative(destination: str, here: str, anchor: str = "") -> str:
    link = posixpath.relpath(destination, posixpath.dirname(here))
    return f"{link}#{anchor}" if anchor else link


class _Cut:
    def __init__(self, book: Book, writer: Writer) -> None:
        self.book = book
        self.writer = writer
        rules.assign_documents(book.entries, book.reading_order)
        self.pieces = rules.pieces(book.entries)
        rules.check_totals(book.entries, len(book.reading_order))

        self.homes: dict[str, str] = {}
        """Where each copied document goes."""
        for piece in self.pieces:
            if piece.has_text:
                paths = self._paths(p.entry for p in piece.parts)
                width = max(2, len(str(len(paths))))
                for number, path in enumerate(paths, 1):
                    self.homes[path] = f"pieces/{piece.folder}/{number:0{width}d}.xhtml"
        self.book_documents: list[str] = []
        notes_documents: list[str] = []
        for entry in book.entries:
            title = rules.norm(entry.title)
            if entry.pile is Pile.PART and title in ("credits", "notes"):
                for number, path in enumerate(self._paths([entry]), 1):
                    suffix = "" if number == 1 else f"-{number:02d}"
                    self.homes[path] = f"book/{title}{suffix}.xhtml"
                    self.book_documents.append(path)
                    if title == "notes":
                        notes_documents.append(path)
        self.notes_documents = frozenset(notes_documents)
        self.notes = Notes([(p, self._source(p)) for p in notes_documents])

        self.styles = {
            path: f"book/style-{number:02d}.css"
            for number, path in enumerate(
                (p for p, t in book.media_types.items() if t == "text/css" and p in book.names), 1
            )
        }
        self.result = Result(
            entries=book.entries,
            pieces=self.pieces,
            documents=[],
            picture_files=sum(1 for t in book.media_types.values() if t.startswith("image/")),
        )

    def _paths(self, entries: Iterable[Entry]) -> list[str]:
        return [
            path
            for entry in entries
            for path in self.book.reading_order[entry.first : entry.first + entry.count]
        ]

    def _source(self, path: str) -> str:
        number = self.book.reading_order.index(path) + 1
        return markup.decode(self.book.read(path, number), number)

    # Counting

    def count(self) -> None:
        for number, path in enumerate(self.book.reading_order, 1):
            source = markup.decode(self.book.read(path, number), number)
            root = markup.parse(source)
            facts = DocumentFacts(text=markup.text_of(root))
            facts.words = len(facts.text.split())
            for ref in refs(self.book, path, root):
                self._count_ref(facts, ref)
            self.result.documents.append(facts)

    def _count_ref(self, facts: DocumentFacts, ref: Ref) -> None:
        match ref.kind:
            case Kind.PICTURE if ref.shown:
                facts.pictures.append(ref.target)
            case Kind.MISSING_PICTURE:
                facts.broken_pictures += 1
            case Kind.MISSING:
                facts.broken_links += 1
            case Kind.ESCAPES:
                facts.escaping_links += 1
            case Kind.DOCUMENT if ref.target in self.notes_documents and ref.anchor:
                if ref.node.tag != "a":
                    return
                facts.note_links.append((ref.target, ref.anchor))
                if not self.notes.has(ref.target, ref.anchor):
                    facts.broken_notes += 1
            case _:
                pass

    # Writing

    def rewrite(
        self,
        source: str,
        base: str,
        here: str,
        folder: _Folder,
        notes_page: str | None,
    ) -> str:
        """`source`, written in the book's `base`, as it reads at `here`."""
        root = markup.parse(source)
        changes: dict[Node, dict[str, str | None]] = {}
        for ref in refs(self.book, base, root):
            new = self._new_link(ref, here, folder, notes_page)
            changes.setdefault(ref.node, {})[ref.attribute] = new
        return markup.rewrite(source, list(changes.items()))

    def _new_link(self, ref: Ref, here: str, folder: _Folder, notes_page: str | None) -> str | None:
        """The link's new value, or None to take the link away."""
        if ref.attribute == "srcset":
            return None
        match ref.kind:
            case Kind.PICTURE:
                return _relative(f"{folder.path}/{folder.copy(ref.target)}", here, ref.anchor)
            case Kind.STYLE if ref.target in self.styles:
                return _relative(self.styles[ref.target], here)
            case Kind.DOCUMENT:
                if ref.target in self.notes_documents and ref.anchor and notes_page:
                    if not self.notes.has(ref.target, ref.anchor):
                        return None
                    return _relative(notes_page, here, ref.anchor)
                if home := self.homes.get(ref.target):
                    return _relative(home, here, ref.anchor)
                self.result.removed_links += 1
                return None
            case Kind.OTHER:
                self.result.removed_links += 1
                return None
            case _:
                return None

    def write_piece(self, piece: Piece) -> dict[str, object]:
        """Writes one piece's folder and returns what the index says of its files."""
        path = f"pieces/{piece.folder}"
        folder = _Folder(self.book, self.writer, path, "picture-")
        notes_page = f"{path}/notes.xhtml"
        documents = self._paths(p.entry for p in piece.parts)
        wanted: dict[tuple[str, str], None] = {}
        for source_path in documents:
            number = self.book.reading_order.index(source_path)
            wanted.update(dict.fromkeys(self.result.documents[number].note_links))
        for source_path in documents:
            here = self.homes[source_path]
            text = self.rewrite(self._source(source_path), source_path, here, folder, notes_page)
            self.writer.write(here, text.encode("utf-8"))
            self.result.written_documents += 1

        cut: list[str] = []
        included: list[str] = []
        for source_path, name in wanted:
            if not self.notes.has(source_path, name):
                continue
            note = self.notes.cut(source_path, name)
            self.result.note_kinds[self.notes.element_kind(source_path, name)] += 1
            if len(markup.text_of(markup.parse(note)).split()) <= 1:
                self.result.empty_notes += 1
            cut.append(self.rewrite(note, source_path, notes_page, folder, notes_page))
            included.append(name)
        if cut:
            styles = "".join(
                f'<link rel="stylesheet" type="text/css" href="{_relative(s, notes_page)}"/>'
                for s in self.styles.values()
            )
            page = _NOTES_PAGE.format(styles=styles, notes="\n".join(cut))
            self.writer.write(notes_page, page.encode("utf-8"))

        self.result.written_pieces += 1
        self.result.written_pictures += len(folder.names)
        return {
            "folder": path,
            "documents": [self.homes[p].removeprefix(f"{path}/") for p in documents],
            "picture_files": list(folder.names.values()),
            "notes": included,
        }

    def write_book(self) -> None:
        """The Credits and Notes documents and the stylesheets."""
        folder = _Folder(self.book, self.writer, "book", "picture-")
        for source_path in self.book_documents:
            here = self.homes[source_path]
            text = self.rewrite(self._source(source_path), source_path, here, folder, None)
            self.writer.write(here, text.encode("utf-8"))
        assets = _Folder(self.book, self.writer, "book", "asset-")
        for source_path, here in self.styles.items():
            css = markup.decode(self.book.read(source_path))
            replace = functools.partial(self._css_link, base=source_path, here=here, assets=assets)
            text = _CSS_LINK.sub(replace, css)
            self.writer.write(here, text.encode("utf-8"))

    def _css_link(self, found: re.Match[str], base: str, here: str, assets: _Folder) -> str:
        link = found.group("link")
        if link.startswith("#") or is_external(link):
            return found.group()
        target, _ = resolve(base, link)
        if target is None or target not in self.book.names:
            self.result.missing_style_files += 1
            return found.group()
        new = self.styles.get(target) or f"{assets.path}/{assets.copy(target)}"
        quote = found.group("quote")
        return f"{found.group('before')}{quote}{_relative(new, here)}{quote}"

    # The index

    def index(self, files: dict[int, dict[str, object]], checksum: str) -> bytes:
        piece_of = {p.entry.number: piece.number for piece in self.pieces for p in piece.parts}
        entries = [
            {
                "number": e.number,
                "title": e.title,
                "level": e.level,
                "parent": e.parent.number if e.parent else None,
                "pile": e.pile.value,
                "first_document": e.first + 1,
                "documents": e.count,
                "piece": piece_of.get(e.number),
            }
            for e in self.book.entries
        ]
        index = {
            "made_by": MADE_BY,
            "format": 1,
            "source_sha256": checksum,
            "documents": len(self.book.reading_order),
            "pieces": [self._index_piece(p, files.get(p.number)) for p in self.pieces],
            "entries": entries,
        }
        return (json.dumps(index, ensure_ascii=False, indent=1) + "\n").encode("utf-8")

    def _index_piece(self, piece: Piece, files: dict[str, object] | None) -> dict[str, object]:
        documents = [d for p in piece.parts for d in self.result.documents_of(p.entry)]
        text = " ".join(d.text for d in documents if d.text)
        arc, volume = rules.arc_and_volume(piece.work)
        return {
            "number": piece.number,
            "title": piece.work.title,
            "parts": [
                {
                    "entry": p.entry.number,
                    "title": p.entry.title,
                    "text": p.has_text,
                    "translation": p.translation.label,
                }
                for p in piece.parts
            ],
            "headings": [e.title for e in piece.work.chain()[:-1]],
            "arc": arc,
            "volume": volume,
            "order": piece.parts[0].entry.first + 1,
            "text": piece.has_text,
            "translation": piece.translation.label,
            "words": sum(d.words for d in documents),
            "picture_uses": sum(len(d.pictures) for d in documents),
            "note_links": sum(len(d.note_links) for d in documents),
            "text_sha256": (
                hashlib.sha256(text.encode("utf-8")).hexdigest() if piece.has_text else None
            ),
            **(files or {"folder": None, "documents": [], "picture_files": [], "notes": []}),
        }


def cut(book: Book, writer: Writer, checksum: str) -> Result:
    """Sorts the book, checks that it adds up, then writes the pieces and the index."""
    job = _Cut(book, writer)
    job.count()
    files = {p.number: job.write_piece(p) for p in job.pieces if p.has_text}
    job.write_book()
    writer.write(INDEX, job.index(files, checksum))
    return job.result
