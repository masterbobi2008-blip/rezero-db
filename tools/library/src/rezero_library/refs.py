"""The links and pictures a document holds, and what each one points at."""

from __future__ import annotations

import enum
import posixpath
from collections.abc import Iterator
from dataclasses import dataclass

from rezero_library import markup
from rezero_library.epub import Book, is_external, resolve
from rezero_library.markup import Node

_ATTRIBUTES = ("href", "xlink:href", "src", "poster", "data", "srcset")
_SHOWS = {("img", "src"), ("image", "href"), ("image", "xlink:href"), ("object", "data")}
"""The element and attribute that put a picture on the page."""
_PICTURE_ENDINGS = (".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg")


class Kind(enum.Enum):
    PICTURE = enum.auto()
    STYLE = enum.auto()
    DOCUMENT = enum.auto()
    OTHER = enum.auto()
    """A file that is there but is none of the above."""
    MISSING_PICTURE = enum.auto()
    MISSING = enum.auto()
    ESCAPES = enum.auto()
    """It points outside the book."""


@dataclass
class Ref:
    node: Node
    attribute: str
    kind: Kind
    target: str
    anchor: str
    shown: bool
    """It puts a picture on the page, rather than only linking to one."""


def refs(book: Book, base: str, root: Node) -> Iterator[Ref]:
    """Every link into the book that `root` holds, written in the file `base`."""
    for node in markup.walk(root):
        for attribute in _ATTRIBUTES:
            value = node.attrs.get(attribute)
            if value is None or (attribute == "data" and node.tag != "object"):
                continue
            if attribute == "srcset":
                # A second list of picture sizes; dropped, the picture's own link stays.
                yield Ref(node, attribute, Kind.OTHER, "", "", False)
                continue
            if value.startswith("#") or is_external(value):
                continue
            target, anchor = resolve(base, value)
            shown = (node.tag, attribute) in _SHOWS
            if target is None:
                kind = Kind.ESCAPES
            elif target not in book.names:
                picture = shown or target.lower().endswith(_PICTURE_ENDINGS)
                kind = Kind.MISSING_PICTURE if picture else Kind.MISSING
            else:
                kind = _kind(book.media_types.get(target, ""), target, shown)
            yield Ref(node, attribute, kind, target or "", anchor, shown)


def _kind(media_type: str, target: str, shown: bool) -> Kind:
    if media_type.startswith("image/") or shown or target.lower().endswith(_PICTURE_ENDINGS):
        return Kind.PICTURE
    if media_type == "text/css":
        return Kind.STYLE
    if media_type == "application/xhtml+xml" or posixpath.splitext(target)[1] == ".xhtml":
        return Kind.DOCUMENT
    return Kind.OTHER
