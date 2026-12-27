"""What `library match` prints: counts and numbers, nothing else (phase 38.2)."""

from __future__ import annotations

from rezero_library.listing import CHAPTERS, SHORT, STATUSES, Listing, Problem, translation
from rezero_library.report import number
from rezero_library.rules import Translation
from rezero_library.shelf import EXTRA, Shelf

EXPECTED_LIST = "6e23873a35de3253bf49338f61efacc2d567c4bd758ca5a3b2e1421a9b4e2a33"

_ROWS = {"matched": 339, "missing": 24, "unsure": 3, "extra": 13}
_BY_ARC = {1: 6, 2: 56, 3: 41, 4: 58, 5: 11, 6: 12, 7: 37, 8: 27, 9: 11, 10: 11, None: 1}
_TRANSLATIONS = {
    Translation.HUMAN: 210,
    Translation.EDITED_MACHINE: 16,
    Translation.MACHINE: 45,
}
_SHOWN = 20


def render(listing: Listing, shelf: Shelf) -> str:
    """The list's counts beside the ones the planning chat gave."""
    rows, stories = listing.rows, listing.stories
    out = ["The full list"]
    out.append(number("rows", len(rows), 379))
    for status in STATUSES:
        out.append(number(status, sum(r.status == status for r in rows), _ROWS[status]))

    out.extend(("", "Stories"))
    pieces = [p for s in stories for p in s.pieces]
    out.append(number("stories", len(stories), 271))
    out.append(number("pieces used", len(pieces), 301))
    out.append(
        number("of them from extra/", sum(shelf.pieces[p].source == EXTRA for p in pieces), 1)
    )
    arcs = sorted({s.arc for s in stories if s.arc is not None} | {a for a in _BY_ARC if a})
    for arc in [*arcs, None]:
        label = "with no arc (hidden)" if arc is None else f"Arc {arc}"
        out.append(number(label, sum(s.arc == arc for s in stories), _BY_ARC.get(arc, 0)))

    out.extend(("", "Chapters"))
    out.append(number("short stories", sum(s.kind == SHORT for s in stories), 245))
    out.append(number("stories with chapters", sum(s.kind == CHAPTERS for s in stories), 26))
    out.append(number("chapters in total", sum(len(s.chapters) for s in stories), 150))
    out.append(
        number("stories that unlock in steps", sum(len(s.steps) > 1 for s in stories), 5),
    )
    out.append(number("steps of all stories together", sum(len(s.steps) for s in stories), 276))

    out.extend(("", "In the app, translations and notes"))
    out.append(number("already in the app", sum(s.app_title is not None for s in stories), 99))
    for kind, want in _TRANSLATIONS.items():
        got = sum(translation(s, shelf) is kind for s in stories)
        out.append(number(f"{kind.label} translation", got, want))
    noted = sum(any(shelf.pieces[p].notes for p in s.pieces) for s in stories)
    out.append(number("with translator's notes", noted, 13))
    return "\n".join(out) + "\n"


def render_problems(found: list[Problem]) -> str:
    """One line for each kind of problem, with the numbers it is about."""
    out = [f"The list doesn't fit the pieces: {len(found):,} problems."]
    for code in dict.fromkeys(p.code for p in found):
        mine = [p for p in found if p.code == code]
        where = [
            " ".join(
                part
                for part in (
                    f"story={p.story}" if p.story is not None else "",
                    f"piece={p.piece}" if p.piece is not None else "",
                )
                if part
            )
            for p in mine
        ]
        shown = ", ".join(w for w in where[:_SHOWN] if w)
        more = " and more" if len(where) > _SHOWN else ""
        out.append(f"  {code}: {len(mine):,}   {shown}{more}".rstrip())
    return "\n".join(out) + "\n"
