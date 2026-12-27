"""The translator's notes: cutting one note out of the book's Notes document."""

from __future__ import annotations

import re

from rezero_library import markup
from rezero_library.markup import BLOCK_TAGS, Node

_NOTE_ID = re.compile(r"^note-\d+$")
_HEADINGS = frozenset({"h1", "h2", "h3", "h4", "h5", "h6"})
# Elements that hold a whole note by themselves, and what they need around them.
_WHOLE = {
    "aside": ("", ""),
    "li": ("<ul>", "</ul>"),
    "dd": ("<dl>", "</dl>"),
    "tr": ("<table>", "</table>"),
}
_NAMED_TAGS = frozenset(
    [
        "a",
        "aside",
        "dd",
        "div",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "li",
        "p",
        "section",
        "span",
        "sup",
        "td",
        "tr",
    ]
)


class Notes:
    """The Notes documents, searched by a note's id."""

    def __init__(self, documents: list[tuple[str, str]]) -> None:
        """`documents` are (path in the book, source) pairs."""
        self._found: dict[tuple[str, str], tuple[str, Node]] = {}
        self._holding: set[Node] = set()
        """Every element that is, or holds, a note's own element."""
        for path, source in documents:
            for node in markup.walk(markup.parse(source)):
                name = node.attrs.get("id")
                if name is None:
                    continue
                self._found.setdefault((path, name), (source, node))
                if _NOTE_ID.match(name):
                    current: Node | None = node
                    while current is not None:
                        self._holding.add(current)
                        current = current.parent

    def has(self, path: str, name: str) -> bool:
        return (path, name) in self._found

    def element_kind(self, path: str, name: str) -> str:
        """The name of the element that carries the id, from a fixed list."""
        tag = self._found[(path, name)][1].tag
        return tag if tag in _NAMED_TAGS else "other"

    def cut(self, path: str, name: str) -> str:
        """The note's own markup.

        The id may sit on the note itself, on a mark inside its paragraph or on
        a heading above it, so: the block that holds the id, and, unless that
        block holds a whole note by itself, what follows it up to the next note
        or heading.
        """
        source, node = self._found[(path, name)]
        block = node
        while (
            block.tag not in BLOCK_TAGS
            and block.parent is not None
            and block.parent.tag not in ("", "body")
        ):
            block = block.parent
        if block.tag in _WHOLE:
            before, after = _WHOLE[block.tag]
            return before + source[block.start : block.end] + after
        parent = block.parent
        if parent is None:
            return source[block.start : block.end]
        siblings = parent.elements()
        end = parent.inner_end
        for sibling in siblings[siblings.index(block) + 1 :]:
            if sibling in self._holding or self._new_section(block, sibling):
                end = sibling.start
                break
        return source[block.start : max(end, block.end)].strip()

    @staticmethod
    def _new_section(block: Node, sibling: Node) -> bool:
        if sibling.tag not in _HEADINGS:
            return False
        return block.tag not in _HEADINGS or sibling.tag <= block.tag
