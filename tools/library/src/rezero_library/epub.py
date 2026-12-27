"""Opening an EPUB, read only: its files, reading order and contents list.

Every path here comes from inside the book and holds titles. None of them is
printed, and none is ever used to name a file on disk.
"""

from __future__ import annotations

import posixpath
import re
import zipfile
import zlib
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote

from rezero_library import markup
from rezero_library.markup import Node
from rezero_library.rules import Entry
from rezero_library.safe import LibraryError

MAX_FILE = 100 * 1024 * 1024
"""No single file in a book is read past this."""

_SCHEME = re.compile(r"^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|//)")


def is_external(reference: str) -> bool:
    """Whether a link leaves the book for the web or holds its own data."""
    return _SCHEME.match(reference) is not None


def resolve(base: str, reference: str) -> tuple[str | None, str]:
    """A link written in `base`, as a path inside the book and its anchor.

    The path is None when the link points outside the book.
    """
    path, _, anchor = reference.strip().partition("#")
    path = unquote(path.partition("?")[0])
    if not path:
        return base, anchor
    if path.startswith("/") or "\\" in path:
        return None, anchor
    joined = posixpath.normpath(posixpath.join(posixpath.dirname(base), path))
    if joined == ".." or joined.startswith("../"):
        return None, anchor
    return joined, anchor


@dataclass
class Book:
    """An open EPUB."""

    archive: zipfile.ZipFile
    names: frozenset[str]
    media_types: dict[str, str]
    """The manifest: each listed file's media type, in the manifest's order."""
    reading_order: list[str]
    entries: list[Entry]
    """The contents list, flattened in its own order."""

    def read(self, name: str, document: int | None = None) -> bytes:
        return _read(self.archive, name, document)


def _read(archive: zipfile.ZipFile, name: str, document: int | None = None) -> bytes:
    try:
        info = archive.getinfo(name)
    except KeyError:
        raise LibraryError("epub.missing_file", document=document) from None
    if info.file_size > MAX_FILE:
        raise LibraryError("epub.file_too_large", document=document)
    try:
        return archive.read(info)
    except zipfile.BadZipFile, zlib.error, OSError, NotImplementedError, RuntimeError:
        raise LibraryError("epub.unreadable_file", document=document) from None


def _xml(archive: zipfile.ZipFile, name: str) -> Node:
    return markup.parse(markup.decode(_read(archive, name)))


def _package_path(archive: zipfile.ZipFile) -> str:
    if "META-INF/container.xml" not in archive.namelist():
        raise LibraryError("epub.no_container")
    for node in markup.find(_xml(archive, "META-INF/container.xml"), "rootfile"):
        if path := node.attrs.get("full-path"):
            return path
    raise LibraryError("epub.no_package")


def _package(archive: zipfile.ZipFile) -> tuple[dict[str, str], list[str], str]:
    """The manifest, the reading order and the contents document's path."""
    package = _package_path(archive)
    root = _xml(archive, package)
    media_types: dict[str, str] = {}
    by_id: dict[str, str] = {}
    contents: str | None = None
    for item in markup.find(root, "item"):
        path, _ = resolve(package, item.attrs.get("href", ""))
        if path is None:
            continue
        media_types[path] = item.attrs.get("media-type", "")
        by_id[item.attrs.get("id", "")] = path
        if "nav" in item.attrs.get("properties", "").split():
            contents = path
    order: list[str] = []
    seen: set[str] = set()
    for number, ref in enumerate(markup.find(root, "itemref"), 1):
        path_of = by_id.get(ref.attrs.get("idref", ""))
        if path_of is None:
            raise LibraryError("epub.unknown_in_reading_order", document=number)
        if path_of in seen:
            raise LibraryError("epub.twice_in_reading_order", document=number)
        seen.add(path_of)
        order.append(path_of)
    if not order:
        raise LibraryError("epub.no_reading_order")
    if contents is None:
        contents = next(
            (p for p in media_types if posixpath.basename(p).lower() == "toc.xhtml"), None
        )
    if contents is None:
        raise LibraryError("epub.no_contents")
    return media_types, order, contents


def _contents(archive: zipfile.ZipFile, path: str) -> list[Entry]:
    """The contents list's entries, parents before their children."""
    root = _xml(archive, path)
    navs = list(markup.find(root, "nav"))
    toc = [n for n in navs if "toc" in n.attrs.get("epub:type", "").split()]
    nav = toc[0] if toc else navs[0] if len(navs) == 1 else None
    top = next((n for n in nav.elements() if n.tag == "ol"), None) if nav else None
    if top is None:
        raise LibraryError("epub.no_contents")
    entries: list[Entry] = []
    stack: list[tuple[Node, Entry | None]] = [
        (li, None) for li in reversed(top.elements()) if li.tag == "li"
    ]
    while stack:
        item, parent = stack.pop()
        number = len(entries) + 1
        label = next((n for n in item.elements() if n.tag in ("a", "span")), None)
        href = label.attrs.get("href", "") if label else ""
        target = resolve(path, href)[0] if href else None
        if label is None or target is None:
            raise LibraryError("contents.no_document", entry=number)
        entry = Entry(number, markup.text_of(label), target, parent)
        entries.append(entry)
        if parent is not None:
            parent.children.append(entry)
        below = next((n for n in item.elements() if n.tag == "ol"), None)
        if below is not None:
            stack.extend((li, entry) for li in reversed(below.elements()) if li.tag == "li")
    return entries


@contextmanager
def open_book(path: Path) -> Iterator[Book]:
    """The book, open for reading. It is never written to."""
    try:
        archive = zipfile.ZipFile(path, "r")
    except FileNotFoundError:
        raise LibraryError("input.missing") from None
    except zipfile.BadZipFile:
        raise LibraryError("epub.not_a_zip") from None
    except OSError:
        raise LibraryError("input.unreadable") from None
    with archive:
        media_types, order, contents = _package(archive)
        yield Book(
            archive,
            frozenset(archive.namelist()),
            media_types,
            order,
            _contents(archive, contents),
        )
