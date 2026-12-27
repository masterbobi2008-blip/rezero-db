"""How the stories' texts are built, as counts (phase 38.3).

The converter's rules can't be written blind, and nobody may look inside. So
this counts shapes: element names from a fixed list, CSS values from a fixed
list, picture shapes, and where notes and credits sit. Never a word of text, a
class name or a file name.
"""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Iterable
from pathlib import Path

from PIL import Image

from rezero_library import markup
from rezero_library.listing import Listing, chapter_parts
from rezero_library.markup import BLOCK_TAGS, VOID_TAGS, Node
from rezero_library.rules import norm
from rezero_library.shelf import Shelf, ShelfPiece

_INLINE = frozenset(
    {"a", "b", "big", "code", "del", "em", "font", "i", "image", "ins", "ruby", "rt", "rp", "s"}
    | {"small", "span", "strong", "sub", "sup", "svg", "u", "strike", "center", "q", "cite"}
)
_KNOWN = BLOCK_TAGS | VOID_TAGS | _INLINE
_VALUES = {
    "text-align": {"left", "right", "center", "justify"},
    "font-style": {"italic", "normal"},
    "font-weight": {"bold", "normal", "bolder", "400", "600", "700"},
    "text-decoration": {"underline", "none", "line-through"},
    "font-variant": {"small-caps", "normal"},
    "text-transform": {"uppercase", "lowercase", "none"},
    "page-break-before": {"always", "avoid", "auto"},
    "page-break-after": {"always", "avoid", "auto"},
    "display": {"none", "block", "inline", "inline-block"},
    "white-space": {"pre", "pre-wrap", "nowrap", "normal"},
    "vertical-align": {"super", "sub", "baseline"},
}
_RULE = re.compile(r"([^{}]+)\{([^{}]*)\}")
_COMMENT = re.compile(r"/\*.*?\*/", re.DOTALL)
_SELECTOR = re.compile(r"^([a-z0-9]*)\.([\w-]+)$")
_STRICT = re.compile(
    r"^\W*(translated|translation|translator|edited|proofread)\w*\s*(by\b|:)", re.I
)
_LABEL = re.compile(r"\s*\([^()]*(translation|comic alive)[^()]*\)\s*$", re.I)
_CREDIT = re.compile(r"^\W*(translat|edit(ed|or)|proofread|credit|source|raw|tl\b|t/n|tn\b)", re.I)


def styles(css: str) -> dict[tuple[str, str], set[str]]:
    """(element or "", class) and the known values its rule sets."""
    out: dict[tuple[str, str], set[str]] = {}
    for selectors, body in _RULE.findall(_COMMENT.sub("", css)):
        values = set()
        for line in body.split(";"):
            name, _, value = line.partition(":")
            name, value = name.strip().lower(), value.replace("!important", "").strip().lower()
            if value in _VALUES.get(name, ()):
                values.add(f"{name}:{value}")
        for selector in selectors.split(","):
            text = selector.strip()
            if found := _SELECTOR.match(text):
                out.setdefault((found.group(1), found.group(2)), set()).update(values)
            elif re.fullmatch(r"[a-z][a-z0-9]*", text):
                out.setdefault((text, ""), set()).update(values)
    return out


def _name(node: Node) -> str:
    return node.tag if node.tag in _KNOWN else "other"


def _leaf_blocks(root: Node) -> Iterable[Node]:
    for node in markup.walk(root):
        if node.tag in BLOCK_TAGS - {"br", "hr", "body"} and not any(
            n.tag in BLOCK_TAGS - {"br", "hr"} for n in markup.walk(node) if n is not node
        ):
            yield node


def _bucket(width: int, height: int) -> str:
    small = "small" if width < 500 and height < 500 else "large"
    ratio = width * 1000 // height
    page = 703
    for turned, shape in ((ratio, "tall"), (1_000_000 // max(ratio, 1), "wide")):
        if turned <= 1000:
            trim = abs(turned - page) * 100 // max(turned, page)
            step = next(s for s in (2, 5, 8, 12, 20, 100) if trim <= s)
            return f"{small} {shape}, trim up to {step}%"
    return f"{small} square"


def _shape(text: str) -> str | None:
    if not text:
        return "empty"
    if re.fullmatch(r"\d{1,2}[.)]?", text):
        return "a number alone"
    if re.fullmatch(r"(part|chapter|section)\s+\S{1,8}", text, re.I):
        return "part, chapter or section and a word"
    if re.fullmatch(r"[^\w]+", text):
        return "signs only"
    if re.fullmatch(r"\W*(the )?end\W*", text, re.I):
        return "END"
    if _CREDIT.match(text) and len(text) < 200:
        return "starts like a credit"
    return None


class Survey:
    def __init__(self, listing: Listing, shelf: Shelf, root: Path) -> None:
        self.listing, self.shelf, self.root = listing, shelf, root
        self.count: dict[str, Counter[str]] = {}
        self.style = {
            source: styles(self._css(source))
            for source in {p.source for p in shelf.pieces.values()}
        }

    def _css(self, source: str) -> str:
        return "\n".join(
            p.read_text(encoding="utf-8")
            for p in sorted((self.root / source / "book").glob("*.css"))
        )

    def add(self, section: str, label: str) -> None:
        self.count.setdefault(section, Counter())[label] += 1

    def _shapes(self) -> None:
        for story in self.listing.stories:
            pieces = [self.shelf.pieces[n] for n in story.pieces]
            parts = "several parts" if any(len(p.parts) > 1 for p in pieces) else "one part"
            many = "several pieces" if len(pieces) > 1 else "one piece"
            self.add("Stories", f"{story.kind}, {many}, {parts}")

    def run(self) -> str:
        self._shapes()
        for story in self.listing.stories:
            for piece, parts in chapter_parts(story, self.shelf):
                for part in parts:
                    for at, path in enumerate(part.documents):
                        self._document(piece, part.title, at, path)
        self._credits()
        out = []
        for section, counts in self.count.items():
            out.append(section)
            out.extend(f"  {label:<60}{n:>8,}" for label, n in counts.most_common(45))
            out.append("")
        return "\n".join(out)

    def _values(self, piece: ShelfPiece, node: Node) -> set[str]:
        rules = self.style[piece.source]
        out: set[str] = set()
        for name in ["", *node.attrs.get("class", "").split()]:
            out |= rules.get((node.tag, name), set())
            if name:
                out |= rules.get(("", name), set())
        for line in node.attrs.get("style", "").lower().split(";"):
            key, value = (part.strip() for part in line.partition(":")[::2])
            if value in _VALUES.get(key, ()):
                out.add(f"{key}:{value}")
        return out

    def _document(self, piece: ShelfPiece, title: str, at: int, path: Path) -> None:
        root = markup.parse(path.read_text(encoding="utf-8"))
        body = next(markup.find(root, "body"), root)
        words = len(markup.text_of(body).split())
        pictures = [n for n in markup.walk(body) if n.tag in ("img", "image")]
        kind = "first" if at == 0 else "later"
        self.add(
            "Documents",
            f"{kind}, {'text' if words > 30 else 'few words' if words else 'no text'}, "
            f"{'pictures' if pictures else 'no picture'}",
        )
        for node in markup.walk(body):
            if node.tag == "body":
                continue
            self.add("Elements", _name(node))
            if node.tag in _KNOWN:
                for value in self._values(piece, node):
                    self.add("CSS on elements", f"{node.tag} {value}")
            if node.tag == "a" and "notes.xhtml" in node.attrs.get("href", ""):
                up = node.parent.tag if node.parent and node.parent.tag in _KNOWN else "other"
                inside = ",".join(sorted({_name(c) for c in node.elements()})) or "text"
                holds = "digits" if re.fullmatch(r"\W*\d+\W*", markup.text_of(node)) else "words"
                self.add("Note marks", f"in {up}, holding {inside}, {holds}")
            elif node.tag == "a":
                self.add("Other links", "href" if "href" in node.attrs else "no href")
        blocks = list(_leaf_blocks(body))
        for number, block in enumerate(blocks):
            text = markup.text_of(block)
            has_picture = any(n.tag in ("img", "image") for n in markup.walk(block))
            values = self._values(piece, block)
            bold = "bold" if "font-weight:bold" in values else "not bold"
            centred = "centred" if "text-align:center" in values else "not centred"
            if block.tag == "p" and (bold == "bold" or centred == "centred"):
                self.add("Bold or centred lines", f"{_shape(text) or 'words'}, {bold}, {centred}")
            elif _shape(text) == "a number alone":
                self.add("Bold or centred lines", "a number alone, neither")
            if _STRICT.match(text):
                self.add("Lines that are a credit", f"{'short' if len(text) < 200 else 'long'}")
            if block.tag == "p" and not text and not has_picture:
                inside = "a break" if any(n.tag == "br" for n in markup.walk(block)) else "nothing"
                before = (
                    _shape(markup.text_of(blocks[number - 1])) or "words" if number else "start"
                )
                after = (
                    _shape(markup.text_of(blocks[number + 1])) or "words"
                    if number + 1 < len(blocks)
                    else "end"
                )
                self.add("Empty lines", f"holding {inside}, between {before} and {after}")
            if shape := _shape(text):
                if shape == "empty" and has_picture:
                    shape = "only a picture"
                place = "first" if number == 0 else "last" if number == len(blocks) - 1 else "inner"
                self.add("Special blocks", f"{_name(block)}, {shape}, {place}")
        texts = [b for b in blocks if markup.text_of(b)]
        if texts and at == 0:
            head = norm(markup.text_of(texts[0]))
            wanted = norm(re.sub(r"\([^()]*\)\s*$", "", title))
            if head in (norm(title), wanted):
                same = "is the title"
            elif head.startswith(wanted[:12]):
                same = "starts like the title"
            else:
                same = "is something else"
            self.add("First block of a part", f"{_name(texts[0])} {same}")
        elif texts:
            self.add("First block of a later document", _name(texts[0]))
        if any(isinstance(c, str) and c.strip() for c in body.children):
            self.add("Documents", "text straight in the body")
        for picture in pictures:
            self._picture(path, picture, "own document" if words <= 30 else "among text")

    def _picture(self, path: Path, picture: Node, page: str) -> None:
        link = next(
            (picture.attrs[k] for k in ("src", "href", "xlink:href") if k in picture.attrs), ""
        )
        block: Node | None = picture.parent
        while block and block.tag not in BLOCK_TAGS:
            block = block.parent
        alone = "alone" if block and not markup.text_of(block) else "in text"
        try:
            with Image.open(path.parent / link) as image:
                self.add("Pictures", f"{_bucket(*image.size)}, {alone}, {page}")
                self.add("Picture kinds", f"{image.format} {image.mode}")
        except OSError, ValueError:
            self.add("Pictures", "not readable")

    def _credits(self) -> None:
        path = self.root / "omnibus" / "book" / "credits.xhtml"
        if not path.exists():
            self.add("Credits", "no document")
            return
        root = markup.parse(path.read_text(encoding="utf-8"))
        for node in markup.find(root, "a"):
            found = re.search(r"pieces/(\d{4})/", node.attrs.get("href", ""))
            if not found:
                self.add("Credits", "link to something else")
                continue
            up = node.parent.tag if node.parent and node.parent.tag in _KNOWN else "other"
            block: Node = node
            while block.tag not in BLOCK_TAGS and block.parent:
                block = block.parent
            rest = len(markup.text_of(block)) - len(markup.text_of(node))
            self.add("Credits", f"link in {up}, {'more words beside it' if rest > 3 else 'alone'}")
        for node in markup.walk(next(markup.find(root, "body"), root)):
            self.add("Credits elements", _name(node))
        lines = [
            (norm(markup.text_of(b)), [norm(markup.text_of(a)) for a in markup.find(b, "a")])
            for b in _leaf_blocks(root)
        ]
        for text, links in lines:
            self.add("Credit lines", f"{len(links)} links, {'words' if text else 'empty'}")
        for number in sorted({n for s in self.listing.stories for n in s.pieces}):
            title = norm(_LABEL.sub("", self.shelf.pieces[number].title))
            exact = sum(title in links for _, links in lines)
            starts = sum(text.startswith(title) for text, _ in lines)
            holds = sum(title in text for text, _ in lines)
            self.add(
                "A piece's title in the credits",
                f"{min(exact, 3)} as a link, {min(starts, 3)} at the start, "
                f"{min(holds, 3)} anywhere",
            )
