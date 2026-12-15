"""The rows every gen-2 database starts with (migrations 00009 and 00010).

The move fills these in and never duplicates them (D6, phase 7). They are
recognised the way the golden page counts them: arcs and volumes by number,
story periods by their seeded sort keys, source types by name, rubric
versions and components by code, camps by their seeded names.

``Seeds`` is what a database holds right now (``load.read_seeds``); ``standard``
is the same thing made up in memory with fresh IDs, for the tests that run
without a database. A database test keeps the two in step.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal

SEEDED_CAMPS = ("Emilia", "Crusch", "Felt", "Priscilla", "Anastasia")
"""The five camps of migration 00010, shown to Bobi from the start."""

SEEDED_PERIOD_KEYS = tuple(
    Decimal(k)
    for k in ("0", "1", "1.5", "2", "2.5", "3", "4", "4.5", "5", "6", "7", "8", "9", "10", "99")
)

SOURCE_TYPES = (
    "Included with LN volume",
    "Tanpenshuu",
    "Shouhenshuu",
    "EX volume",
    "Standalone novel",
    "Web novel",
    "Shop special",
    "Comic Alive",
    "Guidebook / Visual book",
    "Blu-ray bonus",
    "Manga volume bonus",
    "Event special",
    "Other",
)

VOLUME_COUNT = 46


def arc_of_volume(number: int) -> int:
    """The arc a volume belongs to (docs/spec 01, migration 00009)."""
    for last, arc in ((1, 1), (3, 2), (9, 3), (15, 4), (20, 5), (25, 6), (33, 7), (38, 8), (43, 9)):
        if number <= last:
            return arc
    return 10


@dataclass(frozen=True)
class SeedVolume:
    """A seeded main volume with its own book."""

    number: int
    work_id: uuid.UUID
    publication_id: uuid.UUID
    arc_number: int
    first_text_page: int


@dataclass(frozen=True)
class SeedPeriod:
    id: uuid.UUID
    kind: str


@dataclass(frozen=True)
class SeedVersion:
    id: uuid.UUID
    code: str


@dataclass(frozen=True)
class SeedComponent:
    id: uuid.UUID
    version_code: str
    code: str


@dataclass(frozen=True)
class Seeds:
    """Everything the move may fill in rather than make."""

    arcs: dict[int, uuid.UUID]
    periods: dict[Decimal, SeedPeriod]
    source_types: dict[str, uuid.UUID]  # lower-case name
    volumes: dict[int, SeedVolume]
    versions: dict[str, SeedVersion]  # lower-case code
    components: dict[tuple[str, str], SeedComponent]  # (lower version code, lower code)
    camps: dict[str, uuid.UUID]  # lower-case name
    settings_id: uuid.UUID


def standard(new_id: Callable[[], uuid.UUID] = uuid.uuid4) -> Seeds:
    """The seeds as the migrations make them, with IDs from ``new_id``."""
    kinds = ["prequel", "arc", "interlude", "arc", "interlude", "arc", "arc", "interlude"]
    kinds += ["arc"] * 6 + ["if_route"]
    return Seeds(
        arcs={n: new_id() for n in range(1, 11)},
        periods={
            key: SeedPeriod(new_id(), kind)
            for key, kind in zip(SEEDED_PERIOD_KEYS, kinds, strict=True)
        },
        source_types={name.lower(): new_id() for name in SOURCE_TYPES},
        volumes={
            n: SeedVolume(n, new_id(), new_id(), arc_of_volume(n), {2: 13, 3: 14}.get(n, 1))
            for n in range(1, VOLUME_COUNT + 1)
        },
        versions={"v2": SeedVersion(new_id(), "v2"), "v3": SeedVersion(new_id(), "v3")},
        components={
            (v, c): SeedComponent(new_id(), v, c)
            for v, c in (
                ("v2", "psychology"),
                ("v2", "lore"),
                ("v2", "delivery"),
                ("v3", "character"),
                ("v3", "world"),
                ("v3", "reach"),
                ("v3", "craft"),
            )
        },
        camps={name.lower(): new_id() for name in SEEDED_CAMPS},
        settings_id=new_id(),
    )
