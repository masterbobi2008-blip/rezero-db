"""The shape of gen 1's Excel download: its sheets and the columns the move reads.

``TABLES`` is the one list. ``docs/move-translation.md`` holds the same list
(``move shape`` prints it) and a test keeps the two identical.

The names are gen 1's model's (EF Core's: ``SourceBookId``, ``ConfirmedAt``…).
Where gen 1 may have named a column another way, the alternatives are joined
with ``|`` and the first one found is used. ``move inspect`` says which names
a real file has, and a column this list needs but the file lacks stops the
move before anything is read.

A column is ``Name:kind``; a ``?`` after the kind means it may be empty or
missing from the file. Kinds: ``id`` (a row's own ID), ``ref(Table)`` (another
row's ID), ``int``, ``dec`` (exact decimal), ``text``, ``date`` (no time),
``ts`` (a timestamp, UTC), ``bool`` and ``enum(name)`` (words, see ``ENUMS``).
"""

from __future__ import annotations

from dataclasses import dataclass

from rezero_move.cells import normal


@dataclass(frozen=True)
class Col:
    """One column the move reads."""

    names: tuple[str, ...]
    kind: str
    target: str | None
    required: bool

    @property
    def name(self) -> str:
        """The column's own name here (the first of its names)."""
        return self.names[0]


# Every table the move reads, in the order the report lists them.
TABLES: dict[str, str] = {
    "Arc": "Id:id Number:int Name:text?",
    "Volume": (
        "Id:id Number:int ArcId:ref(Arc) Pages:int? FirstTextPage:int? Edition:text? "
        "Notes:text? CoverFile:text?"
    ),
    "StoryPeriod": "Id:id Name:text? SortOrder:dec Kind:enum(period_kind)",
    "SourceType": "Id:id Name:text SortOrder:int?",
    "SourceBook": (
        "Id:id Name:text Kind:enum(book_kind) VolumeId:ref(Volume)? ReleaseDate:date? "
        "CoverFile:text?"
    ),
    "SideStory": (
        "Id:id Name:text SectionArcId|ArcId:ref(Arc) SortOrder:dec "
        "StoryPeriodId:ref(StoryPeriod)? PlacementVolumeId|PlacementVolume:ref(Volume)? "
        "SafeAfterVolumeId|SafeAfterVolume:ref(Volume)? Status:enum(status) Pages:int? "
        "SourceTypeId:ref(SourceType)? SourceBookId:ref(SourceBook)? Camp:text? CampOther:text? "
        "FocusNote:text? RatingNote:text? Notes:text? ConfirmedAt:ts? CoverFile:text? "
        "ReadAroundVolumeId|ReadAroundVolume:ref(Volume)? CreatedAt:ts UpdatedAt:ts"
    ),
    "Character": (
        "Id:id Name:text Aliases:text? FirstVolumeId|FirstVolume:ref(Volume)? Shown:enum(shown) "
        "FromMasterList:bool"
    ),
    "Location": (
        "Id:id Name:text Aliases:text? FirstVolumeId|FirstVolume:ref(Volume)? Shown:enum(shown) "
        "FromMasterList:bool"
    ),
    "SideStoryCharacter": (
        "SideStoryId:ref(SideStory) CharacterId:ref(Character) Role:enum(role) Position:int"
    ),
    "SideStoryLocation": "SideStoryId:ref(SideStory) LocationId:ref(Location) Position:int",
    "RubricVersion": (
        "Id:id Code:text Name:text Status:enum(rubric_status) ScoreDecimals:int "
        "CalculatorKey:enum(calculator) Definition|DefinitionMarkdown:text? IntroducedOn:date?"
    ),
    "RubricComponent": (
        "Id:id RubricVersionId:ref(RubricVersion) Code:text Name:text MinValue|Min:dec "
        "MaxValue|Max:dec Role:enum(component_role) Definition:text? SortOrder:int"
    ),
    "Rating": (
        "Id:id SideStoryId:ref(SideStory) RubricVersionId:ref(RubricVersion) RatedOn:date? "
        "Notes:text?"
    ),
    "RatingValue": "RatingId:ref(Rating) RubricComponentId:ref(RubricComponent) Value:dec",
    "ReadingSession": (
        "Id:id Date:date Kind:enum(session_kind) VolumeId:ref(Volume)? "
        "SideStoryId:ref(SideStory)? OtherTitle:text? PageFrom:int PageTo:int "
        "IsEstimated:bool Notes:text? CreatedAt:ts?"
    ),
    "QueueItem": (
        "Id:id Position:int BridgeLabel:text? VolumeId:ref(Volume)? SideStoryId:ref(SideStory)? "
        "CustomTitle:text? PagesOverride:int? Notes:text?"
    ),
    "ChapterMap": (
        "Id:id VolumeId:ref(Volume)? SideStoryId:ref(SideStory)? IsOn:bool ResearchKey:text "
        "ResearchName:text? CreatedAt:ts?"
    ),
    "ChapterEntry": (
        "ChapterMapId:ref(ChapterMap) Position:int Kind:enum(part_kind) Number:int? "
        "Label:text? Title:text? StartPage:int?"
    ),
    "AppSettings": (
        "StartDate:date PlanningPace|PlanningPaceOverride:dec? StatsFromDay:int "
        "ListDensity:enum(density) DateFormat:text ShowAllCovers:bool EnglishVolumesReleased:int "
        "CurrentRubricVersionId:ref(RubricVersion)?"
    ),
    # SyncRun's long report (every fix and change, with names) is never read.
    "SyncRun": (
        "Id:id Direction:enum(direction) StartedAt:ts FinishedAt:ts? Status:enum(run_status) "
        "RowsRead:int? RowsWritten:int?"
    ),
    # The attached file (phase 22). Its size and date are worked out from the file, not read.
    "StoryFile": "Id:id SideStoryId:ref(SideStory) FileName|OriginalName:text? StoredName:text",
}

# Counted, never read: the sheet's memory has no home yet
# (docs/move-translation.md); EF's own bookkeeping.
COUNT_ONLY: tuple[str, ...] = (
    "SheetLink",
    "SheetPullMemory",
    "__EFMigrationsHistory",
)

# Words in a gen-1 enum column (case, spaces and underscores ignored) and the
# text gen 2 stores.
ENUMS: dict[str, dict[str, str]] = {
    "period_kind": {
        "prequel": "prequel",
        "arc": "arc",
        "interlude": "interlude",
        "ifroute": "if_route",
    },
    "book_kind": {
        "mainvolume": "main_volume",
        "exvolume": "ex_volume",
        "tanpenshuu": "tanpenshuu",
        "bluray": "bluray",
        "mangavolume": "manga_volume",
        "guidebook": "guidebook",
        "magazine": "magazine",
        "event": "event",
        "other": "other",
    },
    "status": {
        "upcoming": "upcoming",
        "reading": "reading",
        "completed": "completed",
        "bypassed": "bypassed",
        "dropped": "dropped",
    },
    "shown": {"auto": "auto", "met": "met", "hidden": "hidden"},
    "role": {"main": "main", "supporting": "supporting"},
    "rubric_status": {"draft": "draft", "current": "current", "archived": "archived"},
    "calculator": {"v2": "v2", "v3": "v3", "sum": "sum"},
    "component_role": {"yield": "yield", "modifier": "modifier", "additive": "additive"},
    "session_kind": {
        "mainline": "mainline",
        "sidecontent": "side_content",
        "reread": "reread",
        "other": "other",
    },
    "part_kind": {
        "prologue": "prologue",
        "chapter": "chapter",
        "interlude": "interlude",
        "epilogue": "epilogue",
        "other": "other",
    },
    "density": {"comfortable": "comfortable", "compact": "compact"},
    "direction": {"import": "import", "push": "push", "pull": "pull", "cutover": "cutover"},
    "run_status": {"running": "running", "succeeded": "succeeded", "failed": "failed"},
}


def parse_column(spec: str) -> Col:
    """Reads one ``Name|Other:kind?`` item."""
    names_part, kind_part = spec.split(":", 1)
    required = not kind_part.endswith("?")
    kind_part = kind_part.removesuffix("?")
    target: str | None = None
    if "(" in kind_part:
        kind_part, target = kind_part.removesuffix(")").split("(", 1)
    return Col(tuple(names_part.split("|")), kind_part, target, required)


def columns(table: str) -> tuple[Col, ...]:
    """The columns the move reads in one table."""
    return tuple(parse_column(item) for item in TABLES[table].split())


def enum_value(enum: str, word: str) -> str | None:
    """The gen-2 text for a gen-1 enum word, or None for a word nobody knows."""
    return ENUMS[enum].get(normal(word))


def render() -> str:
    """The list as the document shows it: one line per table."""
    return (
        "\n".join(f"{table}: {TABLES[table]}" for table in TABLES)
        + "\n"
        + ("Counted only: " + " ".join(COUNT_ONLY) + "\n")
    )
