"""What `inspect` and `split` print: counts and piece numbers, nothing else.

The expected numbers are from docs/design/library-pdf/library-sources.md. A
DIFFERENT line is not an error: it says the file, or a rule, isn't as expected.
"""

from __future__ import annotations

from collections.abc import Callable

from rezero_library import rules
from rezero_library.cut import DocumentFacts, Result
from rezero_library.rules import Pile, Translation

EXPECTED_SHA256 = "0a470862e97ea712d7e8aac9353fbb21e7f128a6f7f65fb9c12c8cf3562e7909"

_WORDS_TOLERANCE = 0.01
_SHOWN_PIECES = 20

# (entries, documents, pictures used) for each pile.
_PILES: dict[Pile, tuple[str, tuple[int, int, int]]] = {
    Pile.MAIN: ("main web novel", (785, 1493, 425)),
    Pile.SIDE: ("side stories", (516, 850, 223)),
    Pile.HEADING: ("headings", (168, 168, 0)),
    Pile.PART: ("parts of the book", (5, 5, 1)),
    Pile.UNCLEAR: ("unclear", (0, 0, 0)),
}
_WORDS = {Pile.MAIN: 4_320_000, Pile.SIDE: 2_810_000}


def _line(label: str, got: str, expected: str | None = None, ok: bool | None = None) -> str:
    if expected is None:
        return f"  {label:<44}{got:>20}"
    mark = "OK" if ok else "DIFFERENT"
    return f"  {label:<44}{got:>20}   expected {expected:<20}{mark}"


def _number(label: str, got: int, expected: int | None = None) -> str:
    if expected is None:
        return _line(label, f"{got:,}")
    return _line(label, f"{got:,}", f"{expected:,}", got == expected)


def _about(words: int) -> str:
    return f"about {words / 1_000_000:.2f} million"


def render(result: Result) -> str:
    out = ["The book"]
    entries = result.entries
    out.append(_number("contents entries", len(entries), 1474))
    out.append(_number("documents", len(result.documents), 2516))
    out.append(_number("picture files", result.picture_files, 606))
    arcs = {arc for e in entries if (arc := rules.arc_and_volume(e)[0]) is not None}
    volumes = {v for e in entries if (v := rules.arc_and_volume(e)[1]) is not None}
    out.append(_number("arcs found", len(arcs), 10))
    out.append(_number("volumes found", len(volumes), 47))

    for pile, (name, (want_entries, want_documents, want_pictures)) in _PILES.items():
        mine = [e for e in entries if e.pile is pile]
        documents = [d for e in mine for d in result.documents_of(e)]
        pictures = [p for d in documents for p in d.pictures]
        out.extend(("", name.capitalize()))
        out.append(_number("entries", len(mine), want_entries))
        out.append(_number("documents", len(documents), want_documents))
        out.append(_number("pictures used", len(pictures), want_pictures))
        if pile in (Pile.MAIN, Pile.SIDE):
            out.append(
                _number(
                    "different picture files",
                    len(set(pictures)),
                    180 if pile is Pile.SIDE else None,
                )
            )
            out.append(
                _number(
                    "links to notes",
                    sum(len(d.note_links) for d in documents),
                    68 if pile is Pile.SIDE else None,
                )
            )
            words = sum(d.words for d in documents)
            want = _WORDS[pile]
            out.append(
                _line(
                    "words",
                    _about(words),
                    _about(want),
                    abs(words - want) <= want * _WORDS_TOLERANCE,
                )
            )

    pieces = result.pieces
    out.extend(("", "Side-story pieces"))
    out.append(_number("pieces", len(pieces), 428))
    out.append(_number("with text", sum(p.has_text for p in pieces), 370))
    out.append(_number("without text", sum(not p.has_text for p in pieces), 58))
    out.append(_number("with more than one part", sum(len(p.parts) > 1 for p in pieces), 16))
    pending = sum(rules.is_pending(e.title) for e in entries if e.pile is Pile.SIDE)
    out.append(_number("entries marked Translation Pending", pending, 58))
    for kind in Translation:
        count = sum(p.has_text and p.translation is kind for p in pieces)
        out.append(_number(f"with text, {kind.label} translation", count))

    out.extend(("", "Headings that are one work cut into chapters"))
    works = [rules.work_rule(e) for e in entries]
    out.append(_number("under IF Stories (Web Novel)", works.count("if")))
    out.append(_number("under Blu-ray Specials", works.count("blu-ray")))
    out.append(_number("under Movie Specials", works.count("movie")))
    out.append(_number("a heading whose title ends in II", works.count("ii"), 1))
    out.append(_number("Ex 6 (Comic Alive)", works.count("ex-6"), 1))

    out.extend(("", "Links and notes"))
    out.extend(_problems(result))
    return "\n".join(out) + "\n"


def _problems(result: Result) -> list[str]:
    def where(count: Callable[[DocumentFacts], int]) -> str:
        total = sum(count(d) for d in result.documents)
        numbers = [
            p.folder
            for p in result.pieces
            if any(count(d) for part in p.parts for d in result.documents_of(part.entry))
        ]
        if not numbers:
            return f"{total:,}"
        shown = " ".join(numbers[:_SHOWN_PIECES])
        more = "" if len(numbers) <= _SHOWN_PIECES else " and more"
        return f"{total:,}   pieces {shown}{more}"

    kinds = " ".join(f"{k}={n}" for k, n in sorted(result.note_kinds.items())) or "none"
    return [
        f"  links to a picture that isn't there: {where(lambda d: d.broken_pictures)}",
        f"  links to a note that isn't there: {where(lambda d: d.broken_notes)}",
        f"  other links to a file that isn't there: {where(lambda d: d.broken_links)}",
        f"  links pointing outside the book: {where(lambda d: d.escaping_links)}",
        "  links taken out of copies (they lead to something not copied): "
        f"{result.removed_links:,}",
        f"  notes that came out empty: {result.empty_notes:,}",
        f"  stylesheet files that aren't there: {result.missing_style_files:,}",
        f"  notes copied, by the element that carries them: {kinds}",
    ]
