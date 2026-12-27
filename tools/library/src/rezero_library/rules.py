"""How the omnibus is cut: docs/design/library-pdf/library-sources.md, "How to cut it".

Pure code: the contents entries and the reading order in, piles and pieces out.
Only the rules' own words are looked for in a title, ignoring capitals and
extra spaces. The first rule that fits wins.
"""

from __future__ import annotations

import enum
import itertools
import re
from dataclasses import dataclass, field

from rezero_library.safe import LibraryError


class Pile(enum.StrEnum):
    """Where a contents entry goes."""

    MAIN = "main"
    SIDE = "side"
    HEADING = "heading"
    PART = "part"
    UNCLEAR = "unclear"


class Translation(enum.IntEnum):
    """Who translated it; a higher number is weaker."""

    HUMAN = 0
    EDITED_MACHINE = 1
    MACHINE = 2

    @property
    def label(self) -> str:
        return self.name.lower().replace("_", " ")


PARTS_OF_THE_BOOK = frozenset({"cover", "foreword", "credits", "table of contents", "notes"})
_MAIN_STARTS = (
    "chapter",
    "prologue",
    "interlude",
    "intermission",
    "epilogue",
    "appendix",
    "curtains close",
)
_SIDE_STARTS = ("extra chapter", "fragment")

# The groups whose headings each hold one work cut into chapters.
WORK_GROUPS = {
    "if stories (web novel)": "if",
    "blu-ray specials": "blu-ray",
    "movie specials": "movie",
}
# A heading outside those groups is one work too when its title ends like this.
_SECOND = " ii"
_EX_6 = re.compile(r"\bex\s*(?:volume\s*|vol\.?\s*)?6\b")
_ARC = re.compile(r"^arc\s+(\d+)\b")
_VOLUME = re.compile(r"^volume\s+(\d+)\b")
_EDITED = re.compile(r"\bedited machine translation\b")
_MACHINE = re.compile(r"\b(?:lq ai|lq mtl|ai) translation\b")


def norm(title: str) -> str:
    """A title as the rules compare it."""
    for dash in "‐‑‒–":
        title = title.replace(dash, "-")
    return " ".join(title.split()).casefold()


@dataclass(eq=False)
class Entry:
    """One entry of the contents list."""

    number: int
    """Its place in the contents list, from 1."""
    title: str
    target: str
    """The document it opens, as a path inside the book."""
    parent: Entry | None = None
    children: list[Entry] = field(default_factory=list)
    first: int = 0
    """Its first document's place in reading order, from 0."""
    count: int = 0
    """How many documents it owns."""
    pile: Pile = Pile.UNCLEAR

    def chain(self) -> list[Entry]:
        """The entry and everything above it, the top one first."""
        out: list[Entry] = []
        current: Entry | None = self
        while current is not None:
            out.append(current)
            current = current.parent
        return out[::-1]

    @property
    def level(self) -> int:
        return len(self.chain()) - 1


def assign_documents(entries: list[Entry], reading_order: list[str]) -> None:
    """Gives every entry its documents: from its own up to the next entry's.

    Afterwards every document belongs to exactly one entry; anything that would
    break that stops the run.
    """
    if not entries:
        raise LibraryError("contents.empty")
    place = {path: i for i, path in enumerate(reading_order)}
    previous = -1
    seen: set[int] = set()
    for entry in entries:
        at = place.get(entry.target)
        if at is None:
            raise LibraryError("contents.not_in_reading_order", entry=entry.number)
        if at in seen:
            raise LibraryError("contents.shared_document", entry=entry.number, document=at + 1)
        if at < previous:
            raise LibraryError("contents.out_of_order", entry=entry.number, document=at + 1)
        seen.add(at)
        entry.first = previous = at
    if entries[0].first != 0:
        raise LibraryError("contents.documents_before_first", document=1)
    for entry, following in itertools.pairwise(entries):
        entry.count = following.first - entry.first
    entries[-1].count = len(reading_order) - entries[-1].first


def arc_and_volume(entry: Entry) -> tuple[int | None, int | None]:
    """The arc it is in, and the volume inside that arc."""
    arc: int | None = None
    for each in entry.chain():
        title = norm(each.title)
        if arc is None:
            if found := _ARC.match(title):
                arc = int(found.group(1))
        elif found := _VOLUME.match(title):
            return arc, int(found.group(1))
    return arc, None


def _under_bonus(entry: Entry) -> bool:
    return any(norm(e.title).startswith("bonus short stories") for e in entry.chain()[:-1])


def pile_of(entry: Entry) -> Pile:
    """The pile an entry belongs to."""
    title = norm(entry.title)
    if entry.parent is None and title in PARTS_OF_THE_BOOK:
        return Pile.PART
    if entry.children:
        return Pile.HEADING
    arc, volume = arc_and_volume(entry)
    if arc is None or volume is None or _under_bonus(entry):
        return Pile.SIDE
    if title.startswith(_SIDE_STARTS):
        return Pile.SIDE
    if title.startswith(_MAIN_STARTS):
        return Pile.MAIN
    return Pile.UNCLEAR


def work_rule(entry: Entry) -> str | None:
    """Which rule makes this heading one work, if any does."""
    if not entry.children:
        return None
    title = norm(entry.title)
    if entry.parent is not None and (group := WORK_GROUPS.get(norm(entry.parent.title))):
        return group
    if title.endswith(_SECOND):
        return "ii"
    if title.endswith("(comic alive)") and _EX_6.search(title):
        return "ex-6"
    return None


def work_of(entry: Entry) -> Entry:
    """The heading this entry is a part of, or the entry itself."""
    for above in entry.chain()[:-1]:
        if work_rule(above) is not None:
            return above
    return entry


def translation_of(title: str) -> Translation:
    """The translation kind a title's label says."""
    title = norm(title)
    if _EDITED.search(title):
        return Translation.EDITED_MACHINE
    if _MACHINE.search(title):
        return Translation.MACHINE
    return Translation.HUMAN


def is_pending(title: str) -> bool:
    """Whether the title says there is no text yet."""
    return "translation pending" in norm(title)


@dataclass
class Part:
    """One side entry of a piece."""

    entry: Entry
    translation: Translation
    has_text: bool


@dataclass
class Piece:
    """One side story as it is cut: a single entry, or a work's chapters."""

    number: int
    work: Entry
    parts: list[Part]

    @property
    def folder(self) -> str:
        return f"{self.number:04d}"

    @property
    def has_text(self) -> bool:
        return any(p.has_text for p in self.parts)

    @property
    def translation(self) -> Translation:
        """The weakest of its parts'."""
        return max(p.translation for p in self.parts)


def pieces(entries: list[Entry]) -> list[Piece]:
    """The side pieces, numbered in reading order. Sorts the entries first."""
    for entry in entries:
        entry.pile = pile_of(entry)
    out: dict[int, Piece] = {}
    for entry in entries:
        if entry.pile is not Pile.SIDE:
            continue
        work = work_of(entry)
        piece = out.get(work.number)
        if piece is None:
            piece = out[work.number] = Piece(len(out) + 1, work, [])
        piece.parts.append(
            Part(
                entry,
                max(translation_of(entry.title), translation_of(work.title)),
                not (is_pending(entry.title) or is_pending(work.title)),
            )
        )
    return list(out.values())


def check_totals(entries: list[Entry], documents: int) -> None:
    """The piles add up, or nothing is written."""
    by_pile = [sum(e.count for e in entries if e.pile is pile) for pile in Pile]
    counted = [sum(1 for e in entries if e.pile is pile) for pile in Pile]
    if sum(by_pile) != documents or sum(counted) != len(entries):
        raise LibraryError("piles.dont_add_up")
