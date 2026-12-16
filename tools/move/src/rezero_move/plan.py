"""What the translation produces: rows to insert, seeded rows to fill in, and counts.

Rows are plain dicts keyed by gen 2's column names, so ``load`` can write any
of them with one piece of SQL and a test can compare them without a database.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from rezero_move.files import FileInfo
from rezero_move.safe import MoveError

Values = dict[str, object]

FILES_TABLE = "media.file"
"""Goes in before the seeded rows are filled in: a publication's cover points at it."""

# Tables in the order rows go in (parents first).
INSERT_ORDER: tuple[str, ...] = (
    FILES_TABLE,
    "core.rubric_version",
    "core.rubric_component",
    "core.entity",
    "core.publication",
    "core.work",
    "core.side_story",
    "core.work_attachment",
    "core.entity_alias",
    "core.work_entity",
    "core.rating",
    "core.rating_value",
    "core.reading_session",
    "core.queue_entry",
    "core.chapter_map",
    "core.chapter_part",
    "ops.job_run",
)


@dataclass(frozen=True)
class Update:
    """A seeded row to fill in (never a new row)."""

    table: str
    key_column: str
    key: object
    values: Values


@dataclass
class Outcome:
    """What became of one gen-1 table, for the report."""

    read: int = 0
    to: dict[str, int] = field(default_factory=dict)  # gen-2 table → rows, one per gen-1 row
    extra: dict[str, int] = field(default_factory=dict)  # made from these rows, not one each
    filled: int = 0
    merged: int = 0
    note: str = ""

    def accounted(self) -> int:
        """Rows that went somewhere: written once, filled in, or merged."""
        written = max(self.to.values(), default=0)
        return written + self.filled + self.merged


@dataclass
class Plan:
    """The whole translation."""

    inserts: dict[str, list[Values]] = field(default_factory=lambda: {t: [] for t in INSERT_ORDER})
    updates: list[Update] = field(default_factory=list)
    outcomes: dict[str, Outcome] = field(default_factory=dict)
    counters: dict[str, int] = field(default_factory=dict)
    uploads: dict[str, FileInfo] = field(default_factory=dict)  # Blob key → the file to put there
    _claims: set[tuple[str, object]] = field(default_factory=set)
    _filled: dict[tuple[str, object], Update] = field(default_factory=dict)

    def add(self, table: str, row: Values) -> None:
        self.inserts[table].append(row)

    def fill(self, table: str, key_column: str, key: object, values: Values) -> None:
        """Fills in a seeded row; a second fill of the same row joins the first."""
        found = self._filled.get((table, key))
        if found is not None:
            found.values.update(values)
            return
        update = Update(table, key_column, key, dict(values))
        self._filled[(table, key)] = update
        self.updates.append(update)

    def outcome(self, gen1_table: str) -> Outcome:
        return self.outcomes.setdefault(gen1_table, Outcome())

    def count(self, name: str, by: int = 1) -> None:
        self.counters[name] = self.counters.get(name, 0) + by

    def claim(self, rule: str, key: object, table: str, row: int, column: str) -> None:
        """Takes a unique key; a second claim of it is an error (the database's
        own unique index would refuse the row later, without saying which)."""
        item = (rule, key)
        if item in self._claims:
            raise MoveError("dup.key", table, row, column)
        self._claims.add(item)

    def inserted(self) -> dict[str, int]:
        """Rows to insert per gen-2 table (only the tables that get any)."""
        return {t: len(rows) for t, rows in self.inserts.items() if rows}
