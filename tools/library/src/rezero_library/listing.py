"""The full list of side stories and their matches: ``list.json``.

It is made in Bobi's planning chat (phase 38.2), never here. This module reads
it and checks it against the pieces. It never compares a title with a title.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from rezero_library.rules import Translation
from rezero_library.safe import LibraryError
from rezero_library.shelf import EXTRA, Shelf, ShelfPart, ShelfPiece

FORMAT = 4
STATUSES = ("matched", "missing", "unsure", "extra")
SHORT = "short"
CHAPTERS = "chapters"


@dataclass(frozen=True)
class Row:
    """One line of the full list."""

    id: str
    status: str
    pieces: tuple[int, ...]
    story: int | None


@dataclass(frozen=True)
class Story:
    """One story of the library: the pieces it is made of and when it shows."""

    number: int
    title: str
    arc: int | None
    pieces: tuple[int, ...]
    rows: tuple[str, ...]
    app_title: str | None
    kind: str
    chapters: tuple[str, ...]
    unlock_arcs: tuple[int | None, ...]

    @property
    def steps(self) -> tuple[tuple[int | None, int], ...]:
        """(arc, how many chapters are open once it is finished), in order.

        A story that shows at once has one step.
        """
        out: list[tuple[int | None, int]] = []
        for count, arc in enumerate(self.unlock_arcs, 1):
            if out and out[-1][0] == arc:
                out[-1] = (arc, count)
            else:
                out.append((arc, count))
        return tuple(out) or ((None, len(self.chapters)),)


@dataclass(frozen=True)
class Listing:
    sha256: str
    omnibus_sha256: str
    extra_index_sha256: str | None
    rows: tuple[Row, ...]
    stories: tuple[Story, ...]


@dataclass(frozen=True, order=True)
class Problem:
    """Something in the list that doesn't fit. Only numbers and a code."""

    code: str
    story: int | None = None
    piece: int | None = None


def _arc(value: Any) -> int | None:
    if value is None:
        return None
    if type(value) is not int or value < 1:
        raise ValueError
    return value


def _text(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError
    return value.strip()


def load(path: Path) -> Listing:
    """Reads the list. Anything not as phase 38.2 describes stops the run."""
    try:
        data = path.read_bytes()
    except FileNotFoundError:
        raise LibraryError("list.missing") from None
    except OSError:
        raise LibraryError("list.unreadable") from None
    try:
        raw = json.loads(data)
        if raw["format"] != FORMAT:
            raise LibraryError("list.another_format")
        rows = tuple(
            Row(
                id=str(r["id"]),
                status=r["status"],
                pieces=tuple(int(p) for p in r["pieces"]),
                story=r["story"],
            )
            for r in raw["rows"]
        )
        stories = tuple(
            Story(
                number=int(s["story"]),
                title=_text(s["title"]),
                arc=_arc(s["arc"]),
                pieces=tuple(int(p) for p in s["pieces"]),
                rows=tuple(str(r) for r in s["rows"]),
                app_title=None if s["app_title"] is None else _text(s["app_title"]),
                kind=s["kind"],
                chapters=tuple(_text(c) for c in s["chapters"]),
                unlock_arcs=tuple(_arc(a) for a in s["unlock_arcs"]),
            )
            for s in raw["stories"]
        )
        omnibus, extra = raw["omnibus_sha256"], raw.get("extra_index_sha256")
    except ValueError, KeyError, TypeError, AttributeError:
        raise LibraryError("list.not_as_expected") from None
    return Listing(hashlib.sha256(data).hexdigest(), omnibus, extra, rows, stories)


def chapter_parts(story: Story, shelf: Shelf) -> list[tuple[ShelfPiece, tuple[ShelfPart, ...]]]:
    """What each chapter is made of; for a short story, its whole text once.

    Several pieces are one chapter each; one piece is one chapter per part.
    """
    pieces = [shelf.pieces[number] for number in story.pieces]
    if story.kind == CHAPTERS and len(pieces) == 1:
        return [(pieces[0], (part,)) for part in pieces[0].parts]
    return [(piece, piece.parts) for piece in pieces]


def translation(story: Story, shelf: Shelf) -> Translation:
    """The weakest of its pieces'."""
    return max(shelf.pieces[number].translation for number in story.pieces)


def problems(listing: Listing, shelf: Shelf) -> list[Problem]:
    """Everything in the list that doesn't fit the pieces, or itself."""
    out: list[Problem] = []
    if listing.omnibus_sha256 != shelf.omnibus_sha256:
        out.append(Problem("omnibus.another_edition"))
    needs_extra = any(
        shelf.pieces[p].source == EXTRA
        for s in listing.stories
        for p in s.pieces
        if p in shelf.pieces
    )
    if listing.extra_index_sha256 != shelf.extra_index_sha256 and (
        needs_extra or listing.extra_index_sha256 is not None
    ):
        out.append(Problem("extra.another_index"))

    numbers = [s.number for s in listing.stories]
    row_ids = [r.id for r in listing.rows]
    if len(set(numbers)) != len(numbers):
        out.append(Problem("story.number_twice"))
    if len(set(row_ids)) != len(row_ids):
        out.append(Problem("row.id_twice"))
    app_titles = [s.app_title for s in listing.stories if s.app_title is not None]
    if len({t.casefold() for t in app_titles}) != len(app_titles):
        out.append(Problem("story.app_title_twice"))
    out.extend(_row_problems(listing, shelf))

    owner: dict[int, int] = {}
    for story in listing.stories:
        out.extend(_story_problems(story, shelf, set(row_ids)))
        for piece in story.pieces:
            if piece in owner:
                out.append(Problem("piece.in_two_stories", story.number, piece))
            owner[piece] = story.number
    return sorted(set(out), key=lambda p: (p.code, p.story or 0, p.piece or 0))


def _row_problems(listing: Listing, shelf: Shelf) -> Iterator[Problem]:
    numbers = {s.number for s in listing.stories}
    for row in listing.rows:
        if row.status not in STATUSES:
            yield Problem("row.unknown_status")
        if row.story is not None and row.story not in numbers:
            yield Problem("row.unknown_story")
        for piece in row.pieces:
            if piece not in shelf.pieces:
                yield Problem("row.unknown_piece", piece=piece)


def _story_problems(story: Story, shelf: Shelf, rows: set[str]) -> Iterator[Problem]:
    def problem(code: str, piece: int | None = None) -> Problem:
        return Problem(code, story.number, piece)

    if not story.pieces:
        yield problem("story.no_pieces")
        return
    if any(r not in rows for r in story.rows):
        yield problem("story.unknown_row")
    known = True
    for number in story.pieces:
        piece = shelf.pieces.get(number)
        if piece is None:
            known = False
            yield problem("piece.unknown", number)
        elif not piece.has_text or not piece.folder:
            yield problem("piece.no_text", number)
    arcs = story.unlock_arcs
    if story.arc is None:
        if any(a is not None for a in arcs):
            yield problem("story.unlocks_without_an_arc")
    elif any(a is None for a in arcs) or not arcs or arcs[0] != story.arc:
        yield problem("story.first_unlock_isnt_its_arc")
    numbers = [a for a in arcs if a is not None]
    if numbers != sorted(numbers):
        yield problem("story.unlocks_go_down")
    if story.kind == SHORT:
        if story.chapters or len(story.pieces) > 1 or len(arcs) > 1:
            yield problem("story.short_with_chapters")
    elif story.kind != CHAPTERS:
        yield problem("story.unknown_kind")
    elif known:
        chapters = len(chapter_parts(story, shelf))
        if len(story.chapters) != chapters:
            yield problem("story.chapters_dont_fit")
        if story.arc is not None and len(arcs) != chapters:
            yield problem("story.unlocks_dont_fit")
