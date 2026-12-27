"""From a story's cut texts to the page the browser prints (phase 38.3).

Pure code: markup in, blocks and HTML out. The look is
docs/design/library-pdf/library-pdf-look.md; its CSS file is used as it is, and
only what the real texts need besides is added below.

A full-page picture isn't laid out with the text: an invisible link marks the
place it falls on, and its page is put in afterwards.
"""

from __future__ import annotations

import enum
import html
import re
import unicodedata
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from pathlib import Path

from rezero_library import markup
from rezero_library.markup import BLOCK_TAGS, Node

PAGE_WIDTH = 522.0
PAGE_HEIGHT = 742.4
SPARE = 2
"""A picture's page is printed this much taller and cut to size afterwards,
because the browser rounds a page's height down and would leave a white line."""
MARK = "https://mark.invalid/"
"""What an invisible link points at: this and a number."""

FONT = "Liberation Serif"
FONT_FILES = {
    "LiberationSerif-Regular.ttf": ("400", "normal"),
    "LiberationSerif-Bold.ttf": ("700", "normal"),
    "LiberationSerif-Italic.ttf": ("400", "italic"),
    "LiberationSerif-BoldItalic.ttf": ("700", "italic"),
}

MORE_CSS = """
h1 { text-transform: uppercase; }
h1.chapter { break-before: page; }
h1.first { break-before: auto; padding-top: 0; }
h1.first + p { text-indent: 0; }
p.flat, p.centre, p.right { text-indent: 0; }
p.centre { text-align: center; }
p.right { text-align: right; }
p.divider { margin: 17.25pt 0; text-align: center; text-indent: 0; }
p.gap { height: 17.25pt; }
p.gap + p { text-indent: 27pt; }
a.mark { position: absolute; width: 1pt; height: 1pt; display: inline-block; }
p.first a.mark, h1 a.mark { text-indent: 0; }
"""

_LABEL = re.compile(
    r"\s*[(\[][^()\[\]]*\b(?:translations?|translated|mtl|comic alive)\b[^()\[\]]*[)\]]\s*$",
    re.IGNORECASE,
)
_NUMBER = re.compile(r"\d{1,3}[.)]?")
_HEADINGS = frozenset({"h1", "h2", "h3", "h4", "h5", "h6"})
_HOLDERS = frozenset({"section", "div", "article", "blockquote", "figure", "main", "aside"})
_KEPT_INLINE = {"em": "em", "i": "em", "strong": "strong", "b": "strong", "u": "u"}
_KEPT_INLINE |= {"sup": "sup", "sub": "sub", "s": "s", "del": "s", "ruby": "ruby", "rt": "rt"}
_KEPT_INLINE |= {"rp": "rp"}
_SECTION_LONGEST = 80


class Kind(enum.Enum):
    TITLE = enum.auto()
    CHAPTER = enum.auto()
    SECTION = enum.auto()
    TEXT = enum.auto()
    END = enum.auto()
    DIVIDER = enum.auto()
    GAP = enum.auto()
    PICTURE = enum.auto()


@dataclass
class Block:
    """One thing on the page. `body` is safe HTML, `text` its plain words."""

    kind: Kind
    body: str = ""
    text: str = ""
    look: str = ""
    """For a paragraph: "", "centre" or "right"."""
    picture: Path | None = None


@dataclass
class Styles:
    """What the book's own stylesheet says about bold, italics and centring."""

    rules: dict[tuple[str, str], dict[str, str]] = field(default_factory=dict)

    _RULE = re.compile(r"([^{}]+)\{([^{}]*)\}")
    _COMMENT = re.compile(r"/\*.*?\*/", re.DOTALL)
    _SELECTOR = re.compile(r"([a-z][a-z0-9]*)?(?:\.([\w-]+))?")

    @classmethod
    def read(cls, css: str) -> Styles:
        out = cls()
        for selectors, body in cls._RULE.findall(cls._COMMENT.sub("", css)):
            values = _declarations(body)
            for selector in selectors.split(","):
                found = cls._SELECTOR.fullmatch(selector.strip())
                if found and selector.strip():
                    key = (found.group(1) or "", found.group(2) or "")
                    out.rules.setdefault(key, {}).update(values)
        return out

    def of(self, node: Node) -> dict[str, str]:
        """The values that hold for one element, its own style last."""
        out = dict(self.rules.get((node.tag, ""), {}))
        for name in node.attrs.get("class", "").split():
            out.update(self.rules.get(("", name), {}))
            out.update(self.rules.get((node.tag, name), {}))
        out.update(_declarations(node.attrs.get("style", "")))
        return out


def _declarations(body: str) -> dict[str, str]:
    out = {}
    for line in body.split(";"):
        name, _, value = line.partition(":")
        out[name.strip().lower()] = value.replace("!important", "").strip().lower()
    return out


def without_label(title: str) -> str:
    """A title without its translation label."""
    while (shorter := _LABEL.sub("", title).strip()) and shorter != title:
        title = shorter
    return title


def squeeze(text: str) -> str:
    """The characters a text is compared by: no spaces, no invisible signs.

    A PDF can hold an accented letter as the letter and its accent with a space
    between them, so the two are put together again at the end.
    """
    kept = (
        c for c in unicodedata.normalize("NFKC", text) if unicodedata.category(c)[0] not in "CZ"
    )
    return unicodedata.normalize("NFC", "".join(kept))


def is_note_link(node: Node) -> bool:
    return node.tag == "a" and node.attrs.get("href", "").partition("#")[0].endswith("notes.xhtml")


def _is_note_mark(node: Node) -> bool:
    """A note's mark: the link, or the raised element that holds only it."""
    if is_note_link(node):
        return True
    if node.tag not in ("sup", "span"):
        return False
    inside = [c for c in node.children if not isinstance(c, str) or c.strip()]
    return bool(inside) and all(isinstance(c, Node) and _is_note_mark(c) for c in inside)


def _inline(children: Iterable[Node | str], styles: Styles) -> str:
    out = []
    for child in children:
        if isinstance(child, str):
            out.append(html.escape(re.sub(r"[ \t\r\n]+", " ", child), quote=False))
        elif child.tag == "br":
            out.append("<br>")
        elif not _is_note_mark(child) and child.tag not in ("img", "image", "svg", "script"):
            out.append(_wrapped(child, _inline(child.children, styles), styles))
    return "".join(out)


def _wrapped(node: Node, inner: str, styles: Styles) -> str:
    values = styles.of(node)
    tags = [_KEPT_INLINE[node.tag]] if node.tag in _KEPT_INLINE else []
    if values.get("font-style") == "italic" and "em" not in tags:
        tags.append("em")
    if _bold(values) and "strong" not in tags:
        tags.append("strong")
    if "underline" in values.get("text-decoration", "") and node.tag not in ("a", "u"):
        tags.append("u")
    if values.get("vertical-align") == "super" and "sup" not in tags:
        tags.append("sup")
    if not inner.strip():
        return inner
    for tag in tags:
        inner = f"<{tag}>{inner}</{tag}>"
    return inner


def _bold(values: dict[str, str]) -> bool:
    return values.get("font-weight") in ("bold", "bolder", "600", "700", "800", "900")


def plain(node: Node) -> str:
    """An element's words without its note marks."""
    if _is_note_mark(node):
        return ""
    return "".join(
        c if isinstance(c, str) else " " if c.tag == "br" else plain(c) for c in node.children
    )


def _paragraph(node: Node, styles: Styles) -> Block | None:
    body = _inline(node.children, styles).strip()
    text = " ".join(plain(node).split())
    values = styles.of(node)
    centred = values.get("text-align") == "center"
    if not squeeze(text):
        return Block(Kind.GAP)
    if values.get("font-style") == "italic":
        body = f"<em>{body}</em>"
    if _bold(values):
        if centred:
            return Block(Kind.END, body, text)
        if _NUMBER.fullmatch(text) or len(text) <= _SECTION_LONGEST:
            return Block(Kind.SECTION, body, text)
        body = f"<strong>{body}</strong>"
    if centred and not any(c.isalnum() for c in text):
        return Block(Kind.DIVIDER, body, text)
    look = "centre" if centred else "right" if values.get("text-align") == "right" else ""
    return Block(Kind.TEXT, body, text, look)


def _picture(node: Node, folder: Path) -> Block:
    link = next((node.attrs[k] for k in ("src", "href", "xlink:href") if k in node.attrs), "")
    return Block(Kind.PICTURE, picture=folder / link)


def _blocks(node: Node, folder: Path, styles: Styles) -> Iterator[Block]:
    """The blocks under a container, in reading order."""
    loose: list[Node | str] = []

    def flush() -> Iterator[Block]:
        if any(not isinstance(c, str) or c.strip() for c in loose):
            holder = Node("p", {}, 0, 0, None)
            holder.children = list(loose)
            if squeeze(plain(holder)):
                block = _paragraph(holder, styles)
                if block is not None:
                    yield block
        loose.clear()

    for child in node.children:
        if isinstance(child, str) or (child.tag not in BLOCK_TAGS and child.tag != "img"):
            pictures = [] if isinstance(child, str) else _pictures(child)
            if pictures:
                yield from flush()
                yield from (_picture(p, folder) for p in pictures)
            loose.append(child)
        elif child.tag == "br":
            loose.append(child)
        elif child.tag == "img":
            yield from flush()
            yield _picture(child, folder)
        elif child.tag == "hr":
            yield from flush()
            yield Block(Kind.GAP)
        elif _holds_blocks(child) or (child.tag in _HOLDERS and _pictures(child)):
            yield from flush()
            yield from _blocks(child, folder, styles)
        else:
            yield from flush()
            pictures = _pictures(child)
            yield from (_picture(p, folder) for p in pictures)
            if pictures and not squeeze(plain(child)):
                continue
            if child.tag in _HEADINGS:
                text = " ".join(plain(child).split())
                if squeeze(text):
                    yield Block(Kind.SECTION, _inline(child.children, styles).strip(), text)
            elif (block := _paragraph(child, styles)) is not None:
                yield block
    yield from flush()


def _pictures(node: Node) -> list[Node]:
    return [n for n in markup.walk(node) if n.tag in ("img", "image")]


def _holds_blocks(node: Node) -> bool:
    return any(
        n is not node and n.tag in BLOCK_TAGS and n.tag not in ("br", "hr")
        for n in markup.walk(node)
    )


def read_document(source: str, folder: Path, styles: Styles) -> list[Block]:
    """One cut document's blocks."""
    root = markup.parse(source)
    return list(_blocks(next(markup.find(root, "body"), root), folder, styles))


def without_heading(blocks: list[Block], source: str) -> tuple[list[Block], list[Block], str]:
    """The pictures before a part's own heading, what follows it, and its words.

    The part's first heading is its title, which the list gives instead.
    """
    root = markup.parse(source)
    body = next(markup.find(root, "body"), root)
    heading = next((n for n in markup.walk(body) if n.tag in _HEADINGS), None)
    if heading is None:
        return [], blocks, ""
    words = " ".join(plain(heading).split())
    for at, block in enumerate(blocks):
        if block.kind is Kind.PICTURE:
            continue
        if block.kind is Kind.SECTION and block.text == words:
            return blocks[:at], blocks[at + 1 :], words
        break
    return [], blocks, ""


def tidy(blocks: list[Block]) -> list[Block]:
    """One empty line at most, and none at the start or the end."""
    out: list[Block] = []
    waiting = False
    for block in blocks:
        if block.kind is Kind.GAP:
            waiting = any(b.kind is not Kind.PICTURE for b in out)
            continue
        if waiting and block.kind is not Kind.PICTURE:
            out.append(Block(Kind.GAP))
            waiting = False
        out.append(block)
    return out


# The page


def _marks(numbers: Iterable[int]) -> str:
    return "".join(f'<a class="mark" href="{MARK}{n}"></a>' for n in numbers)


def _element(block: Block, marks: str) -> str:
    match block.kind:
        case Kind.TITLE:
            return f"<h1>{block.body}{marks}</h1>"
        case Kind.CHAPTER:
            return f'<h1 class="chapter {block.look}">{block.body}{marks}</h1>'
        case Kind.SECTION:
            return f"<h2>{block.body}{marks}</h2>"
        case Kind.END:
            return f'<p class="end">{block.body}{marks}</p>'
        case Kind.DIVIDER:
            return f'<p class="divider">{block.body}{marks}</p>'
        case Kind.GAP:
            return f'<p class="gap">{marks}</p>'
        case _:
            look = f' class="{block.look}"' if block.look else ""
            return f"<p{look}>{block.body}{marks}</p>"


@dataclass
class Page:
    """The HTML to print, and what each invisible link stands for."""

    html: str
    pictures: list[tuple[int | None, Path]]
    """(the mark whose page it follows, or None for before everything)."""
    chapters: list[int]
    """The mark in each chapter's heading, in order."""


def compose(blocks: list[Block], css: str, fonts: Path, name: str) -> Page:
    """Puts the blocks on one page to print. `name` becomes the PDF's title."""
    marks: list[list[int]] = [[] for _ in blocks]
    pictures: list[tuple[int | None, Path]] = []
    chapters: list[int] = []
    count = 0
    last: int | None = None
    for at, block in enumerate(blocks):
        if block.kind is Kind.PICTURE:
            if block.picture is None:
                continue
            if last is None:
                pictures.append((None, block.picture))
                continue
            count += 1
            marks[last].append(count)
            pictures.append((count, block.picture))
            continue
        last = at
        if block.kind is Kind.CHAPTER:
            count += 1
            marks[at].append(count)
            chapters.append(count)
    body = "\n".join(
        _element(block, _marks(marks[at]))
        for at, block in enumerate(blocks)
        if block.kind is not Kind.PICTURE
    )
    page = (
        '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">'
        f"<title>{html.escape(name)}</title>\n<style>\n{_font_faces(fonts)}{css}{MORE_CSS}</style>"
        f"</head>\n<body>\n{body}\n</body></html>\n"
    )
    return Page(page, pictures, chapters)


def _font_faces(fonts: Path) -> str:
    out = []
    for name, (weight, style) in FONT_FILES.items():
        source = (fonts / name).resolve().as_uri()
        out.append(
            f'@font-face {{ font-family: "{FONT}"; src: url("{source}"); '
            f"font-weight: {weight}; font-style: {style}; }}\n"
        )
    return "".join(out)


def picture_html(pictures: list[tuple[Path, str]], name: str) -> str:
    """One page for each picture: ``fill``, ``turned`` or ``whole``."""
    pages = "\n".join(
        f'<div class="page {how}"><img src="{path.resolve().as_uri()}" alt=""></div>'
        for path, how in pictures
    )
    return (
        '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">'
        f"<title>{html.escape(name)}</title>\n<style>\n"
        f"@page {{ size: {PAGE_WIDTH}pt {PAGE_HEIGHT + SPARE}pt; margin: 0; }}\n"
        "html, body { margin: 0; }\n"
        f".page {{ position: relative; width: {PAGE_WIDTH}pt; height: {PAGE_HEIGHT}pt; "
        "overflow: hidden; break-after: page; break-inside: avoid; }\n"
        ".page:last-child { break-after: auto; }\n"
        "img { display: block; width: 100%; height: 100%; object-fit: cover; }\n"
        ".whole img { object-fit: contain; }\n"
        f".turned img {{ position: absolute; width: {PAGE_HEIGHT}pt; height: {PAGE_WIDTH}pt; "
        f"left: {(PAGE_WIDTH - PAGE_HEIGHT) / 2}pt; top: {(PAGE_HEIGHT - PAGE_WIDTH) / 2}pt; "
        "transform: rotate(90deg); }\n"
        f"</style></head>\n<body>\n{pages}\n</body></html>\n"
    )


MOST_TRIMMED = 0.08


def picture_fit(width: int, height: int) -> str:
    """How a picture goes on its page (library-pdf-look.md, "Pictures")."""

    def trimmed(w: int, h: int) -> float:
        mine, page = w / h, PAGE_WIDTH / PAGE_HEIGHT
        return 1 - min(mine, page) / max(mine, page)

    if trimmed(width, height) <= MOST_TRIMMED:
        return "fill"
    if width > height and trimmed(height, width) <= MOST_TRIMMED:
        return "turned"
    return "whole"
