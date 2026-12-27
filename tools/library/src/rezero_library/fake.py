"""A made-up EPUB that covers every cutting rule, for the tests and for trying.

Every title, file name and text carries the canary marker, except the few
titles the rules compare word for word. All names are invented.
"""

from __future__ import annotations

import io
import itertools
import re
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import quote

from PIL import Image

from rezero_library.safe import CANARY, LibraryError

NAME = "made-up.epub"
_WHEN = (2020, 1, 1, 0, 0, 0)
_PLACEHOLDER = re.compile(r"\{(doc|img|note):([a-z0-9-]+)\}")


@dataclass
class Item:
    """A contents entry: its title, its documents' bodies and what is under it."""

    key: str
    title: str
    bodies: list[str] = field(default_factory=list)
    children: list[Item] = field(default_factory=list)


def _marked(text: str) -> str:
    return f"{text} {CANARY}"


def _text(words: str) -> str:
    return f"<p>{_marked(words)}</p>"


def _picture(key: str) -> str:
    return f'<p><img src="{{img:{key}}}" alt="{_marked("picture")}"/></p>'


def _item(
    key: str, title: str, *bodies: str, children: list[Item] | None = None, mark: bool = True
) -> Item:
    heading = _marked(title) if mark else title
    own = list(bodies) or [f"<h1>{heading}</h1>"]
    return Item(key, heading, own, children or [])


def _labelled(key: str, title: str, label: str, *bodies: str) -> Item:
    """An entry whose title ends in a label, the marker before it."""
    return Item(key, f"{_marked(title)} ({label})", list(bodies) or [_text(title)], [])


PICTURES = {
    "cover": (90, 128),
    "plate": (90, 128),
    "alder": (90, 128),
    "bridge": (180, 128),
    "shared": (128, 128),
}
"""Every picture's size: one page, two pages side by side, or neither."""


def picture(key: str) -> bytes:
    """A drawn picture, the same bytes every time."""
    out = io.BytesIO()
    shade = 60 + 30 * list(PICTURES).index(key)
    Image.new("RGB", PICTURES[key], (shade, 90, 120)).save(out, "PNG")
    return out.getvalue()


def contents() -> list[Item]:
    """The made-up contents list."""
    volume = _item(
        "volume",
        "Volume 1",
        children=[
            _item("prologue", "Prologue", _text("Once upon a made up time"), _picture("plate")),
            _item(
                "chapter",
                "Chapter 1",
                _text("The first chapter begins"),
                _text("continued from before"),
            ),
            _item("extra", "Extra Chapter", _text("An extra walk")),
            _item("fragment", "Fragment", _text("A short piece")),
            _item("mystery", "Mystery", _text("Nobody knows what this is")),
            _item(
                "bonus",
                "Bonus Short Stories",
                children=[
                    _item(
                        "alder",
                        "Story Alder",
                        _text("Alder <em>walked</em> to the mill")
                        + _picture("alder")
                        + '<p><a href="{note:1}">1</a></p>'
                        + '<p><a href="{doc:chapter}">see the chapter</a> '
                        + '<a href="{doc:birch}">see Birch</a> '
                        + '<a href="{doc:fir}#start">see Fir</a> '
                        + '<a href="https://example.com/a">outside</a></p>',
                    ),
                    Item(
                        "birch",
                        f"{_marked('Story Birch')} (Translation Pending)",
                        [_text("Translation pending")],
                    ),
                ],
            ),
        ],
    )
    arc = _item(
        "arc",
        "Arc 1",
        children=[volume, _item("aside", "A side story of the arc", _text("Aside words"))],
    )
    walk = Item(
        "walk",
        f"{_marked('A Long Walk')} II",
        [f"<h1>{_marked('A Long Walk')}</h1>"],
        [
            _item("walk1", "Part 1", _text("Morning came"), _picture("bridge")),
            _item("walk2", "Part 2", _text("Evening came")),
        ],
    )
    if_stories = _item(
        "ifgroup",
        "IF Stories (Web Novel)",
        mark=False,
        children=[
            _item(
                "cedar",
                "If Cedar",
                children=[
                    _item(
                        "cedar1",
                        "Part 1",
                        _text("Cedar part one")
                        + '<p><a href="{doc:cedar2}">on</a> <a href="{note:2}">2</a></p>',
                    ),
                    _item("cedar2", "Part 2", _text("Cedar part two")),
                ],
            )
        ],
    )
    blu_ray = _item(
        "bluray",
        "Blu-ray Specials",
        mark=False,
        children=[
            _item(
                "disc",
                "Disc Story",
                children=[
                    _labelled("disc1", "Disc Part 1", "AI Translation"),
                    _item("disc2", "Disc Part 2", _text("Disc two")),
                ],
            )
        ],
    )
    film = Item(
        "film",
        f"{_marked('Film Story')} (LQ MTL Translation)",
        [f"<h1>{_marked('Film Story')}</h1>"],
        [
            _item("film1", "Film Part 1", _text("Film one")),
            _item("film2", "Film Part 2", _text("Film two")),
        ],
    )
    movie = _item("moviegroup", "Movie Specials", mark=False, children=[film])
    ex = _item(
        "ex",
        "Ex",
        children=[
            Item(
                "ex6",
                f"{_marked('Ex 6 Tale')} (Comic Alive)",
                [f"<h1>{_marked('Ex 6 Tale')}</h1>"],
                [
                    _item("ex61", "Episode 1", _text("Episode one")),
                    _item("ex62", "Episode 2", _text("Episode two")),
                ],
            )
        ],
    )
    collections = _item(
        "collections",
        "Short Story Collections",
        children=[
            _labelled("dune", "Story Dune", "Edited Machine Translation"),
            _labelled("elm", "Story Elm", "LQ AI Translation"),
            _item(
                "fir",
                "Story Fir",
                f'<p id="start">{_marked("Fir begins")}</p>'
                + '<p><img src="../Images/'
                + quote(_marked("gone"))
                + '.png" alt=""/>'
                + '<a href="{note:99}">99</a> <a href="{note:1}">1</a> <a href="{note:3}">3</a>'
                + '<img src="../../../'
                + quote(_marked("escape"))
                + '.png" alt=""/>'
                + '<a href="../../../../'
                + quote(_marked("escape"))
                + '.xhtml">out</a>'
                + '<a href="'
                + quote(_marked("nowhere"))
                + '.xhtml">gone</a></p>',
            ),
            _item(
                "gorse",
                "Story Gorse",
                _text("Gorse saw the same picture") + _picture("shared") + _picture("shared"),
            ),
        ],
    )
    return [
        _item("cover", "Cover", _picture("cover"), mark=False),
        _item("foreword", "Foreword", _text("A word before"), mark=False),
        _item(
            "credits",
            "Credits",
            _text("Translated by nobody") + '<p><a href="{doc:alder}">Alder</a></p>',
            mark=False,
        ),
        _item("tableofcontents", "Table of Contents", mark=False),
        arc,
        walk,
        if_stories,
        blu_ray,
        movie,
        ex,
        collections,
        _item(
            "notes",
            "Notes",
            f"<h2>{_marked('Notes for Alder')}</h2>"
            + f'<aside id="note-1"><p>{_marked("The mill is invented")}</p></aside>'
            + f'<p id="note-2">{_marked("A cedar is a tree")}</p>'
            + f"<p>{_marked('and it goes on')}</p>"
            + f"<h2>{_marked('Notes for Fir')}</h2>"
            + '<p><a id="note-3" href="{doc:fir}#start">3</a> '
            + f"{_marked('Fir has needles')}</p>",
            mark=False,
        ),
    ]


def _flatten(items: list[Item]) -> list[Item]:
    out: list[Item] = []
    for item in items:
        out.append(item)
        out.extend(_flatten(item.children))
    return out


def _page(title: str, body: str) -> str:
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n'
        '<html xmlns="http://www.w3.org/1999/xhtml" '
        'xmlns:epub="http://www.idpf.org/2007/ops">\n'
        f"<head><title>{title}</title>"
        f'<link rel="stylesheet" type="text/css" href="../Styles/{quote(_marked("style"))}.css"/>'
        f"</head>\n<body>\n{body}\n</body>\n</html>\n"
    )


def members() -> dict[str, bytes]:
    """Every file of the made-up book, by its path inside it."""
    items = _flatten(contents())
    documents: dict[str, list[str]] = {}
    number = 0
    for item in items:
        paths = []
        for _ in item.bodies:
            number += 1
            paths.append(f"Text/{number:03d} {CANARY}{number}.xhtml")
        documents[item.key] = paths
    # The rules name these two by their entry; the real book calls them this.
    documents["notes"] = ["Text/notes.xhtml"]
    documents["tableofcontents"] = ["Text/toc.xhtml"]
    pictures = {key: f"Images/{_marked(key)}.png" for key in PICTURES}

    def link(found: re.Match[str]) -> str:
        kind, key = found.groups()
        if kind == "doc":
            return quote(documents[key][0].removeprefix("Text/"))
        if kind == "img":
            return "../" + quote(pictures[key])
        return f"notes.xhtml#note-{key}"

    out: dict[str, bytes] = {}
    manifest: list[str] = []
    spine: list[str] = []

    def add(path: str, data: bytes, media_type: str, extra: str = "") -> str:
        out[f"OEBPS/{path}"] = data
        ident = f"item{len(manifest) + 1}"
        manifest.append(
            f'<item id="{ident}" href="{quote(path)}" media-type="{media_type}"{extra}/>'
        )
        return ident

    def nav_list(entries: list[Item]) -> str:
        rows = []
        for item in entries:
            href = quote(documents[item.key][0].removeprefix("Text/"))
            below = nav_list(item.children) if item.children else ""
            rows.append(f'<li><a href="{href}">{item.title}</a>{below}</li>')
        return "<ol>" + "".join(rows) + "</ol>"

    toc = _page(_marked("Contents"), f'<nav epub:type="toc">{nav_list(contents())}</nav>')
    for item in items:
        for path, body in zip(documents[item.key], item.bodies, strict=True):
            if item.key == "tableofcontents":
                data, extra = toc, ' properties="nav"'
            else:
                data, extra = _page(_marked("page"), _PLACEHOLDER.sub(link, body)), ""
            spine.append(add(path, data.encode("utf-8"), "application/xhtml+xml", extra))
    for key, path in pictures.items():
        add(path, picture(key), "image/png")
    font = f"Fonts/{_marked('font')}.ttf"
    add(font, b"made-up font", "font/ttf")
    css = f'/* {CANARY} */\n@font-face {{ src: url("../{quote(font)}"); }}\n'
    add(f"Styles/{_marked('style')}.css", css.encode("utf-8"), "text/css")

    opf = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0">\n'
        f"<metadata><title>{_marked('A Made-up Book')}</title></metadata>\n"
        f"<manifest>{''.join(manifest)}</manifest>\n"
        f"<spine>{''.join(f'<itemref idref="{i}"/>' for i in spine)}</spine>\n"
        "</package>\n"
    )
    container = (
        '<?xml version="1.0"?>\n'
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
        '<rootfiles><rootfile full-path="OEBPS/content.opf" '
        'media-type="application/oebps-package+xml"/></rootfiles></container>\n'
    )
    return {
        "mimetype": b"application/epub+zip",
        "META-INF/container.xml": container.encode("utf-8"),
        "OEBPS/content.opf": opf.encode("utf-8"),
        **out,
    }


def save(path: Path, files: dict[str, bytes]) -> None:
    """Zips the files, the same bytes every time."""
    with zipfile.ZipFile(path, "w") as archive:
        for name, data in files.items():
            info = zipfile.ZipInfo(name, date_time=_WHEN)
            info.compress_type = zipfile.ZIP_STORED if name == "mimetype" else zipfile.ZIP_DEFLATED
            archive.writestr(info, data)


def write(folder: Path) -> Path:
    """Writes the made-up book into `folder`. Never near the real one."""
    parts = [p.casefold() for p in folder.resolve().parts]
    if any(a == "data" and b == "sealed" for a, b in itertools.pairwise(parts)):
        raise LibraryError("fake.not_in_sealed")
    target = folder / NAME
    if target.exists():
        raise LibraryError("fake.already_there")
    try:
        folder.mkdir(parents=True, exist_ok=True)
        save(target, members())
    except OSError:
        raise LibraryError("out.write_failed") from None
    return target
