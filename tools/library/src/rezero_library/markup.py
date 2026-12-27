"""Reading XHTML and XML with the standard library's HTML parser.

It keeps every element's place in the source, so a document can be copied byte
for byte with only the changed attributes rewritten. It never fails on odd
markup and fetches nothing.
"""

from __future__ import annotations

import html
import re
from collections.abc import Iterator, Mapping
from html.parser import HTMLParser

from rezero_library.safe import LibraryError

VOID_TAGS = frozenset(
    [
        "area",
        "base",
        "br",
        "col",
        "embed",
        "hr",
        "img",
        "input",
        "link",
        "meta",
        "source",
        "track",
        "wbr",
    ]
)
"""Elements HTML never closes."""

BLOCK_TAGS = frozenset(
    [
        "address",
        "article",
        "aside",
        "blockquote",
        "body",
        "br",
        "caption",
        "dd",
        "div",
        "dl",
        "dt",
        "figcaption",
        "figure",
        "footer",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "header",
        "hr",
        "li",
        "main",
        "nav",
        "ol",
        "p",
        "pre",
        "section",
        "table",
        "tbody",
        "td",
        "tfoot",
        "th",
        "thead",
        "tr",
        "ul",
    ]
)
"""Elements whose edges separate words."""

_UNREAD = frozenset({"head", "script", "style"})

_TAG_NAME = re.compile(r"<[^\s/>]+")
_ATTRIBUTE = re.compile(
    r"""(?P<space>\s+)(?P<name>[^\s"'=<>/]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?"""
)


class Node:
    """One element: its name, attributes, children and place in the source."""

    __slots__ = ("attrs", "children", "end", "inner_end", "open_end", "parent", "start", "tag")

    def __init__(
        self,
        tag: str,
        attrs: dict[str, str],
        start: int,
        open_end: int,
        parent: Node | None,
    ) -> None:
        self.tag = tag
        self.attrs = attrs
        self.start = start
        self.open_end = open_end
        self.inner_end = open_end
        self.end = open_end
        self.parent = parent
        self.children: list[Node | str] = []

    def elements(self) -> list[Node]:
        """The child elements, without the text between them."""
        return [c for c in self.children if isinstance(c, Node)]


class _Builder(HTMLParser):
    def __init__(self, source: str) -> None:
        super().__init__(convert_charrefs=True)
        self._source = source
        self._lines = [0]
        self._lines.extend(m.end() for m in re.finditer("\n", source))
        self.root = Node("", {}, 0, 0, None)
        self.root.inner_end = self.root.end = len(source)
        self._open = [self.root]

    def _here(self) -> int:
        line, column = self.getpos()
        return self._lines[line - 1] + column

    def _add(self, tag: str, attrs: list[tuple[str, str | None]]) -> Node:
        start = self._here()
        raw = self.get_starttag_text() or ""
        parent = self._open[-1]
        node = Node(tag, {k: v or "" for k, v in attrs}, start, start + len(raw), parent)
        parent.children.append(node)
        return node

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        node = self._add(tag, attrs)
        if tag not in VOID_TAGS:
            node.inner_end = node.end = len(self._source)
            self._open.append(node)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._add(tag, attrs)

    def handle_endtag(self, tag: str) -> None:
        for i in range(len(self._open) - 1, 0, -1):
            if self._open[i].tag == tag:
                here = self._here()
                close = self._source.find(">", here)
                end = len(self._source) if close < 0 else close + 1
                for unclosed in self._open[i + 1 :]:
                    unclosed.inner_end = unclosed.end = here
                self._open[i].inner_end = here
                self._open[i].end = end
                del self._open[i:]
                return

    def handle_data(self, data: str) -> None:
        self._open[-1].children.append(data)


def parse(source: str) -> Node:
    """The document's tree. The root is a nameless node around everything."""
    builder = _Builder(source)
    builder.feed(source)
    builder.close()
    return builder.root


def decode(data: bytes, document: int | None = None) -> str:
    """A document's text. EPUB allows UTF-8 and UTF-16 only."""
    encoding = "utf-16" if data[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8"
    try:
        return data.decode(encoding)
    except UnicodeError:
        raise LibraryError("epub.not_text", document=document) from None


def walk(node: Node) -> Iterator[Node]:
    """The node and every element under it, in reading order."""
    stack = [node]
    while stack:
        current = stack.pop()
        yield current
        stack.extend(reversed(current.elements()))


def find(node: Node, tag: str) -> Iterator[Node]:
    """Every element with this name, ignoring a namespace prefix."""
    return (n for n in walk(node) if n.tag == tag or n.tag.endswith(":" + tag))


def text_of(node: Node) -> str:
    """The words a reader sees, single spaces between them.

    A block's edges separate words; an inline element's don't, so a drop
    capital in its own element stays part of its word.
    """
    out: list[str] = []
    stack: list[Node | str] = [node]
    while stack:
        item = stack.pop()
        if isinstance(item, str):
            out.append(item)
            continue
        if item.tag in _UNREAD:
            continue
        if item.tag in BLOCK_TAGS:
            out.append(" ")
            stack.append(" ")
        stack.extend(reversed(item.children))
    return " ".join("".join(out).replace("\ufeff", "").split())


def rewrite_start_tag(raw: str, changes: Mapping[str, str | None]) -> str:
    """A start tag with these attributes given new values, or removed (None)."""
    name = _TAG_NAME.match(raw)
    if name is None:
        return raw
    out = [name.group()]
    at = name.end()
    while (found := _ATTRIBUTE.match(raw, at)) is not None:
        key = found.group("name")
        if key.lower() not in changes:
            out.append(found.group())
        else:
            value = changes[key.lower()]
            if value is not None:
                out.append(f'{found.group("space")}{key}="{html.escape(value)}"')
        at = found.end()
    out.append(raw[at:])
    return "".join(out)


def rewrite(source: str, changes: list[tuple[Node, Mapping[str, str | None]]]) -> str:
    """The source with some start tags rewritten and everything else as it was."""
    out: list[str] = []
    at = 0
    for node, attributes in sorted(changes, key=lambda c: c[0].start):
        out.append(source[at : node.start])
        out.append(rewrite_start_tag(source[node.start : node.open_end], attributes))
        at = node.open_end
    out.append(source[at:])
    return "".join(out)
