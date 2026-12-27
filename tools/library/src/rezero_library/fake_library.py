"""A made-up library folder: the made-up book cut into pieces, a made-up extra
book, and a list with its matches (phase 38.2). For the tests and for trying.

Every title carries the canary marker, and every name is invented.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

from rezero_library import epub
from rezero_library.cut import cut
from rezero_library.output import replace_folder
from rezero_library.safe import CANARY

EXTRA_PIECE = 15
"""The first number after the made-up book's pieces."""

_PAGE = (
    '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n'
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{title}</title></head>\n'
    "<body>\n{body}\n</body></html>\n"
)


def _marked(text: str) -> str:
    return f"{text} {CANARY}"


def _dump(value: object) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def write_extra(root: Path) -> None:
    """One extra book: 3 parts in 4 documents, a picture's page and a note."""
    folder = root / "extra" / "pieces" / f"{EXTRA_PIECE:04d}"
    folder.mkdir(parents=True)
    (root / "extra" / "book").mkdir()
    (root / "extra" / "book" / "style-01.css").write_text("p { margin: 0 }\n", encoding="utf-8")
    (root / "extra" / "source").mkdir()
    (root / "extra" / "source" / "holly.epub").write_bytes(b"made up")
    titles = [_marked(t) for t in ("Holly begins", "Holly goes on", "Holly ends")]
    bodies = [
        f"<h1>{titles[0]}</h1><p>{_marked('Holly opened the door')}"
        '<a href="notes.xhtml#note-1"><sup>1</sup></a>.</p>',
        f"<p>{_marked('and looked out')}</p>",
        f"<h1>{titles[1]}</h1><p>{_marked('It rained')}</p>",
        f"<h1>{titles[2]}</h1><p>{_marked('The rain stopped')}</p>",
    ]
    names = []
    for number, body in enumerate(bodies, 1):
        names.append(f"{number:02d}.xhtml")
        page = _PAGE.format(title=_marked("page"), body=body)
        (folder / names[-1]).write_text(page, encoding="utf-8")
    note = f'<ul><li id="note-1">{_marked("A door is made of wood")}</li></ul>'
    (folder / "notes.xhtml").write_text(_PAGE.format(title="Notes", body=note), encoding="utf-8")
    first = 9001
    counts = (2, 1, 1)
    entries: list[dict[str, Any]] = [
        {"number": first, "title": _marked("Holly"), "level": 0, "parent": None}
        | {"pile": "heading", "first_document": 0, "documents": 0, "piece": EXTRA_PIECE}
    ]
    at = 1
    for number, (title, count) in enumerate(zip(titles, counts, strict=True), first + 1):
        entries.append(
            {"number": number, "title": title, "level": 1, "parent": first, "pile": "side"}
            | {"first_document": at, "documents": count, "piece": EXTRA_PIECE}
        )
        at += count
    piece = {
        "number": EXTRA_PIECE,
        "title": _marked("Holly"),
        "parts": [
            {"entry": e["number"], "title": e["title"], "text": True, "translation": "human"}
            for e in entries[1:]
        ],
        "headings": [],
        "arc": None,
        "volume": None,
        "order": 1,
        "text": True,
        "translation": "human",
        "words": 20,
        "picture_uses": 0,
        "note_links": 1,
        "text_sha256": "0" * 64,
        "folder": f"pieces/{EXTRA_PIECE:04d}",
        "documents": names,
        "picture_files": [],
        "notes": ["note-1"],
        "source": "source/holly.epub",
        "source_sha256": hashlib.sha256(b"made up").hexdigest(),
        "credit": _marked("Translated by Nobody"),
    }
    index = {"made_by": "planning-chat", "format": 1, "documents": len(names)}
    (root / "extra" / "index.json").write_bytes(
        _dump(index | {"pieces": [piece]} | {"entries": entries})
    )


def _story(
    number: int,
    title: str,
    arc: int | None,
    pieces: Sequence[int],
    unlocks: Sequence[int | None],
    chapters: Sequence[str] = (),
    app: str | None = None,
) -> dict[str, Any]:
    return {
        "story": number,
        "title": _marked(title),
        "arc": arc,
        "pieces": list(pieces),
        "rows": [f"r{number}"],
        "app_title": app,
        "kind": "chapters" if chapters else "short",
        "chapters": [_marked(c) for c in chapters],
        "unlock_arcs": list(unlocks),
    }


def stories() -> list[dict[str, Any]]:
    """The made-up list's stories: every shape the real one has."""
    return [
        _story(1, "Alder", 1, [3], [1], app="Made-up Alder"),
        _story(2, "The Long Walk", 2, [6], [2, 2], ["Morning", "Evening"]),
        _story(3, "Cedar", 4, [7], [4, 5], ["Cedar one", "Cedar two"]),
        _story(4, "The Disc", 2, [8], [2]),
        _story(5, "Two Dunes", 3, [11, 12], [3, 3], ["Dune", "Elm"], app="Made-up Dunes"),
        _story(6, "Fir", None, [13], []),
        _story(7, "Holly", 3, [EXTRA_PIECE], [3, 3, 4], ["Begins", "Goes on", "Ends"]),
        _story(8, "Gorse", 9, [14], [9]),
    ]


def write_list(root: Path, changes: Mapping[str, Any] | None = None) -> None:
    """Writes ``list.json`` for the pieces already in `root`."""
    omnibus = json.loads((root / "omnibus" / "index.json").read_text(encoding="utf-8"))
    extra = root / "extra" / "index.json"
    chosen = stories()
    rows = [
        {"id": f"r{s['story']}", "title": s["title"], "arc": s["arc"], "ln_volume": 3}
        | {"status": "matched", "pieces": s["pieces"], "story": s["story"]}
        for s in chosen
    ]
    for ident, status in (("r90", "missing"), ("r91", "unsure"), ("r92", "extra")):
        rows.append(
            {"id": ident, "title": _marked("Nowhere"), "arc": None, "ln_volume": None}
            | {"status": status, "pieces": [], "story": None, "note": _marked("a note")}
        )
    document = {
        "made_by": "planning-chat",
        "format": 4,
        "omnibus_sha256": omnibus["source_sha256"],
        "extra_index_sha256": (
            hashlib.sha256(extra.read_bytes()).hexdigest() if extra.exists() else None
        ),
        "rows": rows,
        "stories": chosen,
    }
    (root / "list.json").write_bytes(_dump(document | dict(changes or {})))


def write(root: Path, book: Path) -> None:
    """Cuts the made-up book into `root` and adds the extra book and the list."""
    with epub.open_book(book) as opened:
        checksum = hashlib.sha256(book.read_bytes()).hexdigest()
        replace_folder(root, "omnibus", lambda writer: cut(opened, writer, checksum))
    write_extra(root)
    write_list(root)
