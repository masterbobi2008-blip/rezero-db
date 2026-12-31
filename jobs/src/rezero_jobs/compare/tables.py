"""The tables both apps hold, column by column, in gen 1's names (phase 74.1).

``old.py`` makes these rows from gen 1's Excel download, ``new.py`` from gen 2's database,
each by itself. What stands for a thing (a story, a book, a volume) is always its name or
number, never an ID. docs/move-translation.md is the list this follows.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from rezero_jobs.compare.same import Key, Line, Table, Value, folded

type Rows = list[tuple[int | None, dict[str, Value]]]
"""Each row with its number in the Excel file."""


@dataclass(frozen=True)
class Shape:
    columns: tuple[str, ...]
    keys: tuple[tuple[str, ...], ...]
    """What a row is known by, the surest first; ``~`` before a name: without case."""
    ordered: bool = False
    shown: bool = False
    """Whether the file with both values may show it: things he sees in the app anyway.
    Everything else is only counted."""


def _words(text: str) -> tuple[str, ...]:
    return tuple(text.split())


_PERSON = Shape(_words("Name FirstVolumeId Shown FromMasterList Aliases"), (("Name",),))
_SESSION = ("Date", "Item", "PageFrom", "PageTo")

SHAPES: dict[str, Shape] = {
    "Arc": Shape(_words("Number Name"), (("Number",),)),
    "Volume": Shape(
        _words("Number ArcId Pages FirstTextPage Edition Notes CoverFile ReleaseDate"),
        (("Number",),),
        shown=True,
    ),
    "StoryPeriod": Shape(_words("SortOrder Kind Name"), (("SortOrder",),)),
    "SourceType": Shape(_words("Name"), (("Name",), ("~Name",)), ordered=True, shown=True),
    "SourceBook": Shape(
        _words("Name SourceType VolumeId ReleaseDate CoverFile"),
        (("Name",), ("~Name",)),
    ),
    "SideStory": Shape(
        _words(
            "Name SectionArcId SortOrder StoryPeriodId PlacementVolumeId SafeAfterVolumeId "
            "ReadAroundVolumeId Status Pages SourceTypeId SourceBookId Camp FocusNote "
            "RatingNote Notes ConfirmedAt CoverFile CreatedAt UpdatedAt"
        ),
        (("Name",), ("~Name",)),
        shown=True,
    ),
    "Character": _PERSON,
    "Location": _PERSON,
    "Typed camps": Shape(_words("Name"), (("~Name",),), shown=True),
    "SideStoryCharacter": Shape(
        _words("SideStoryId CharacterId Role Position"), (("SideStoryId", "CharacterId"),)
    ),
    "SideStoryLocation": Shape(
        _words("SideStoryId LocationId Position"), (("SideStoryId", "LocationId"),)
    ),
    "RubricVersion": Shape(
        _words("Code Name Status ScoreDecimals CalculatorKey Definition IntroducedOn"),
        (("Code",),),
        shown=True,
    ),
    "RubricComponent": Shape(
        _words("RubricVersionId Code Name MinValue MaxValue Role Definition SortOrder"),
        (("RubricVersionId", "~Code"),),
        shown=True,
    ),
    "Rating": Shape(
        _words("SideStoryId RubricVersionId RatedOn Notes"),
        (("SideStoryId", "RubricVersionId"),),
        shown=True,
    ),
    "RatingValue": Shape(
        _words("SideStoryId RubricVersionId RubricComponentId Value"),
        (("SideStoryId", "RubricVersionId", "~RubricComponentId"),),
        shown=True,
    ),
    "ReadingSession": Shape(
        _words("Date What Item Kind PageFrom PageTo IsEstimated Notes"),
        (_SESSION, ("Date", "~Item", "PageFrom", "PageTo"), _SESSION[1:], _SESSION[:2]),
        ordered=True,
        shown=True,
    ),
    "QueueItem": Shape(
        _words("What Item BridgeLabel PagesOverride Notes"),
        (("What", "Item"), ("What", "~Item")),
        ordered=True,
        shown=True,
    ),
    "Typed titles": Shape(_words("Item"), (("~Item",),), shown=True),
    "ChapterMap": Shape(
        _words("ResearchKey Of IsOn ResearchName CreatedAt"),
        (("ResearchKey",), ("~ResearchKey",)),
    ),
    "ChapterEntry": Shape(
        _words("ResearchKey Position Kind Number Label Title StartPage"),
        (("ResearchKey", "Position"),),
    ),
    "AppSettings": Shape(
        _words(
            "StartDate PlanningPace StatsFromDay ListDensity DateFormat ShowAllCovers "
            "EnglishVolumesReleased CurrentRubricVersionId"
        ),
        ((),),
        shown=True,
    ),
    "SyncRun": Shape(
        _words("Run Direction StartedAt FinishedAt Status RowsRead RowsWritten"),
        (("Run",),),
        shown=True,
    ),
    "StoryFile": Shape(_words("SideStoryId File FileName"), (("SideStoryId", "File"),), True, True),
    "Files": Shape(_words("File Purpose Bytes"), (("File", "Purpose"),)),
}
"""``Typed camps``, ``Typed titles`` and ``Files`` are no tables of gen 1: gen 2 makes them
from what its rows say, and here they are counted so that nothing is made twice."""

NEEDED = _words(
    "Arc Volume StoryPeriod SourceType SideStory Character Location RubricVersion "
    "RubricComponent Rating RatingValue ReadingSession AppSettings"
)
"""Tables that can't be empty: an empty one was not read."""


def _keys(shape: Shape, values: Mapping[str, Value]) -> tuple[Key, ...]:
    def part(name: str) -> object:
        if name.startswith("~"):
            value = values[name[1:]]
            return folded(value) if isinstance(value, str) else value
        return values[name]

    return tuple(tuple(part(name) for name in level) for level in shape.keys)


def data_tables(old: Mapping[str, Rows], new: Mapping[str, Rows]) -> list[Table]:
    def lines(name: str, rows: Sequence[tuple[int | None, dict[str, Value]]]) -> list[Line]:
        return [Line(number, values, _keys(SHAPES[name], values)) for number, values in rows]

    return [
        Table(name, shape.columns, lines(name, old[name]), lines(name, new[name]), shape.ordered)
        for name, shape in SHAPES.items()
    ]
