"""The cutting rules, one by one (library-sources.md, "How to cut it")."""

from __future__ import annotations

import pytest

from rezero_library import rules
from rezero_library.rules import Entry, Pile, Translation
from rezero_library.safe import LibraryError


def chain(*titles: str) -> Entry:
    """The last of these titles, each under the one before."""
    parent: Entry | None = None
    for number, title in enumerate(titles, 1):
        entry = Entry(number, title, f"{number}.xhtml", parent)
        if parent is not None:
            parent.children.append(entry)
        parent = entry
    assert parent is not None
    return parent


@pytest.mark.parametrize(
    ("titles", "pile"),
    [
        (("Cover",), Pile.PART),
        (("Table of  Contents",), Pile.PART),
        (("Ex", "Notes"), Pile.SIDE),  # only a top entry is a part of the book
        (("Birthday", "A cake"), Pile.SIDE),
        (("Birthday", "Chapter 1"), Pile.SIDE),  # outside the arcs
        (("Short Story Compendiums", "Volume 2", "Chapter 1"), Pile.SIDE),
        (("Arc 3: Something", "A tale"), Pile.SIDE),  # in an arc, not in a volume
        (("Arc 3", "Volume 9", "Bonus Short Stories", "Chapter 1"), Pile.SIDE),
        (("Arc 3", "Volume 9", "Extra Chapter – A tale"), Pile.SIDE),
        (("Arc 3", "Volume 9", "Fragment 2"), Pile.SIDE),
        (("Arc 3", "Volume 9", "Chapter 1"), Pile.MAIN),
        (("Arc 3", "Volume 9", "PROLOGUE"), Pile.MAIN),
        (("Arc 3", "Volume 9", "Interlude IV"), Pile.MAIN),
        (("Arc 3", "Volume 9", "Intermission"), Pile.MAIN),
        (("Arc 3", "Volume 9", "Epilogue"), Pile.MAIN),
        (("Arc 3", "Volume 9", "Appendix"), Pile.MAIN),
        (("Arc 3", "Volume 9", "Curtains Close"), Pile.MAIN),
        (("Arc 3", "Volume 9", "Something else"), Pile.UNCLEAR),
    ],
)
def test_the_first_rule_that_fits_wins(titles: tuple[str, ...], pile: Pile) -> None:
    assert rules.pile_of(chain(*titles)) is pile


def test_an_entry_with_others_under_it_is_a_heading() -> None:
    top = chain("Arc 1", "Chapter 1").parent
    assert top is not None
    assert rules.pile_of(top) is Pile.HEADING


@pytest.mark.parametrize(
    ("titles", "rule"),
    [
        (("IF Stories (Web Novel)", "If One"), "if"),
        (("Blu‑ray Specials", "A disc"), "blu-ray"),  # any kind of hyphen
        (("Movie Specials", "A film"), "movie"),
        (("A Long Walk II",), "ii"),
        (("A Long Walk I",), None),
        (("A Long Walk III",), None),
        (("Ex", "Ex 6 A Tale (Comic Alive)"), "ex-6"),
        (("Ex", "Ex 6 A Tale"), None),
        (("Ex", "Ex 2 A Tale (Comic Alive)"), None),
        (("Birthday", "A year"), None),
    ],
)
def test_which_headings_are_one_work(titles: tuple[str, ...], rule: str | None) -> None:
    heading = chain(*titles, "a part").parent
    assert heading is not None
    assert rules.work_rule(heading) == rule


@pytest.mark.parametrize(
    ("title", "kind"),
    [
        ("A tale", Translation.HUMAN),
        ("A tale (Edited Machine Translation)", Translation.EDITED_MACHINE),
        ("A tale (LQ AI Translation)", Translation.MACHINE),
        ("A tale (LQ MTL Translation)", Translation.MACHINE),
        ("A tale [ai translation]", Translation.MACHINE),
    ],
)
def test_the_translation_label(title: str, kind: Translation) -> None:
    assert rules.translation_of(title) is kind


def test_stories_numbered_one_and_two_stay_two_pieces() -> None:
    group = Entry(1, "Birthday", "a")
    for number, title in ((2, "Alder I"), (3, "Alder II")):
        group.children.append(Entry(number, title, "b", group))
    assert [p.work.title for p in rules.pieces([group, *group.children])] == ["Alder I", "Alder II"]


def test_a_work_is_one_piece_and_takes_its_weakest_label() -> None:
    group = Entry(1, "Movie Specials", "a")
    work = Entry(2, "A film (AI Translation)", "b", group)
    group.children.append(work)
    for number, title in ((3, "Part 1"), (4, "Part 2 (Translation Pending)")):
        work.children.append(Entry(number, title, "c", work))
    (piece,) = rules.pieces([group, work, *work.children])
    assert [p.entry.number for p in piece.parts] == [3, 4]
    assert [p.has_text for p in piece.parts] == [True, False]
    assert piece.has_text
    assert piece.translation is Translation.MACHINE


@pytest.mark.parametrize(
    ("targets", "code"),
    [
        ([], "contents.empty"),
        (["1", "nowhere"], "contents.not_in_reading_order"),
        (["1", "1"], "contents.shared_document"),
        (["1", "3", "2"], "contents.out_of_order"),
        (["2"], "contents.documents_before_first"),
    ],
)
def test_every_document_must_belong_to_one_entry(targets: list[str], code: str) -> None:
    entries = [Entry(n, "x", t) for n, t in enumerate(targets, 1)]
    with pytest.raises(LibraryError, match=code):
        rules.assign_documents(entries, ["1", "2", "3"])


def test_an_entry_owns_up_to_the_next_one() -> None:
    entries = [Entry(1, "x", "1"), Entry(2, "y", "4")]
    rules.assign_documents(entries, ["1", "2", "3", "4", "5"])
    assert [(e.first, e.count) for e in entries] == [(0, 3), (3, 2)]


def test_piles_that_dont_add_up_stop_the_run() -> None:
    entries = [Entry(1, "Cover", "1", count=1, pile=Pile.PART)]
    rules.check_totals(entries, 1)
    with pytest.raises(LibraryError, match=r"piles\.dont_add_up"):
        rules.check_totals(entries, 2)
