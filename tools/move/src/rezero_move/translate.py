"""Gen 1's rows into gen 2's model (phase 21; docs/move-translation.md).

Pure: no database, no files, no clock. The typed gen-1 rows and the seeds a
database holds come in; a ``Plan`` of rows to insert and seeded rows to fill
in comes out. Every check that can be made here is made here, so a bad file
stops the move before anything is written, and every failure is a
``MoveError`` (a code, a table, a row and a column, never a value).

"Store decisions and observations, calculate everything else" (D6): nothing
here works out a score, a day or a total. The rules are the API's.
"""

from __future__ import annotations

import uuid
from collections import Counter
from collections.abc import Callable
from datetime import UTC, datetime, time, timedelta
from decimal import Decimal

from rezero_move.cells import normal
from rezero_move.files import FileInfo, Files
from rezero_move.plan import Plan
from rezero_move.safe import MoveError
from rezero_move.seeds import Seeds, SeedVolume
from rezero_move.workbook import Gen1, Row

NewId = Callable[[], uuid.UUID]

# A source book's kind, when its stories don't agree on a source type (T2).
BOOK_KIND_SOURCE_TYPE = {
    "main_volume": "Included with LN volume",
    "ex_volume": "EX volume",
    "tanpenshuu": "Tanpenshuu",
    "bluray": "Blu-ray bonus",
    "manga_volume": "Manga volume bonus",
    "guidebook": "Guidebook / Visual book",
    "event": "Event special",
    "magazine": "Other",
    "other": "Other",
}

_TWO_PLACES = Decimal("0.01")
_ONE_PLACE = Decimal("0.1")


def _fits(value: Decimal, places: Decimal, limit: Decimal) -> bool:
    """Whether a decimal fits numeric(p, s): at most `places` decimals, under `limit`."""
    return value == value.quantize(places) and abs(value) < limit


def _id_order(row: Row) -> int:
    """A row's gen-1 ID as a number for ordering (its sheet row when it isn't one)."""
    ref = row.ref("Id") or ""
    return int(ref) if ref.isdigit() else row.number


class _Translator:
    def __init__(self, gen1: Gen1, seeds: Seeds, new_id: NewId, files: Files) -> None:
        self.gen1 = gen1
        self.seeds = seeds
        self.new_id = new_id
        self.files = files
        self.plan = Plan()
        # Blob key → its media.file row; publication → the cover it was given
        self.media: dict[str, uuid.UUID] = {}
        self.publication_cover: dict[uuid.UUID, uuid.UUID] = {}
        # gen-1 ID → row, per table
        self.by_id: dict[str, dict[str, Row]] = {}
        # gen-1 ID → what it became
        self.arc_number: dict[str, int] = {}
        self.period: dict[str, uuid.UUID] = {}
        self.source_type: dict[str, uuid.UUID] = {}
        self.volume_number: dict[str, int] = {}
        self.book: dict[str, uuid.UUID] = {}
        self.story_work: dict[str, uuid.UUID] = {}
        self.camps: dict[str, uuid.UUID] = dict(seeds.camps)
        self.characters: dict[str, uuid.UUID] = {}
        self.locations: dict[str, uuid.UUID] = {}
        self.version: dict[str, tuple[uuid.UUID, str, bool]] = {}  # id → (gen-2 id, code, seeded)
        self.component: dict[str, tuple[uuid.UUID, str, Decimal, Decimal]] = {}
        self.rating: dict[str, tuple[uuid.UUID, str]] = {}  # → (gen-2 id, version gen-1 id)
        self.map: dict[str, uuid.UUID] = {}
        self.others: dict[str, uuid.UUID] = {}
        self.story_names: set[str] = set()

    # ---- helpers -----------------------------------------------------------------

    def index(self) -> None:
        for table, rows in self.gen1.items():
            ids: dict[str, Row] = {}
            for row in rows:
                key = row.values.get("Id")
                if isinstance(key, str):
                    if key in ids:
                        raise MoveError("dup.id", table, row.number, "Id")
                    ids[key] = row
            self.by_id[table] = ids

    def target(self, row: Row, column: str, table: str) -> Row | None:
        """The row another row points at, or None for an empty reference."""
        ref = row.ref(column)
        if ref is None:
            return None
        found = self.by_id[table].get(ref)
        if found is None:
            raise MoveError("ref.missing", row.table, row.number, column)
        return found

    def need_target(self, row: Row, column: str, table: str) -> Row:
        found = self.target(row, column, table)
        if found is None:
            raise MoveError("value.missing", row.table, row.number, column)
        return found

    def volume(self, row: Row, column: str) -> int | None:
        """A volume reference as the volume's number, or None for an empty one."""
        ref = row.ref(column)
        if ref is None:
            return None
        if ref.startswith("number:"):
            number = int(ref.removeprefix("number:"))
        else:
            number = self.volume_number.get(ref, 0)
        if number not in self.seeds.volumes:
            raise MoveError("ref.missing", row.table, row.number, column)
        return number

    def need_volume(self, row: Row, column: str) -> int:
        number = self.volume(row, column)
        if number is None:
            raise MoveError("value.missing", row.table, row.number, column)
        return number

    def seeded_volume(self, number: int) -> SeedVolume:
        return self.seeds.volumes[number]

    # ---- files (phase 22) ------------------------------------------------------------

    def media_file(self, info: FileInfo, original_name: str) -> uuid.UUID:
        """The ``media.file`` row for a file: one per Blob key, so the same bytes
        named twice share it (the first name given is the one kept)."""
        found = self.media.get(info.key)
        if found is not None:
            return found
        media = self.new_id()
        self.media[info.key] = media
        self.plan.uploads[info.key] = info
        self.plan.add(
            "media.file",
            {
                "id": media,
                "storage_key": info.key,
                "purpose": info.purpose,
                "original_name": original_name,
                "content_type": info.content_type,
                "size_bytes": info.size,
                "sha256": info.sha256,
                "width": info.width,
                "height": info.height,
            },
        )
        return media

    def cover_of(self, row: Row) -> uuid.UUID | None:
        """The media row of the cover a row names, or None for no cover."""
        name = row.text("CoverFile")
        if name is None:
            return None
        info = self.files.get("cover", name, row, "CoverFile")
        return self.media_file(info, f"cover.{info.extension}")

    def set_publication_cover(
        self, publication: uuid.UUID, cover: uuid.UUID, row: Row
    ) -> dict[str, object]:
        """A seeded book's cover, from its volume or from its source book. Both may
        name one; they must name the same file."""
        have = self.publication_cover.get(publication)
        if have is not None and have != cover:
            raise MoveError("files.cover_conflict", row.table, row.number, "CoverFile")
        self.publication_cover[publication] = cover
        return {"cover_file_id": cover}

    # ---- the story world: seeds filled in -----------------------------------------

    def arcs(self) -> None:
        outcome = self.plan.outcome("Arc")
        for row in self.gen1["Arc"]:
            number = row.need_int("Number")
            if number not in self.seeds.arcs:
                raise MoveError("seed.missing", "Arc", row.number, "Number")
            self.arc_number[row.need_ref("Id")] = number
            self.plan.claim("arc", number, "Arc", row.number, "Number")
            self.plan.fill("core.arc", "number", number, {"name": row.text("Name")})
            outcome.read += 1
            outcome.filled += 1

    def periods(self) -> None:
        outcome = self.plan.outcome("StoryPeriod")
        for row in self.gen1["StoryPeriod"]:
            key = row.need_dec("SortOrder")
            seeded = self.seeds.periods.get(key)
            if seeded is None:
                raise MoveError("seed.missing", "StoryPeriod", row.number, "SortOrder")
            if seeded.kind != row.need_enum("Kind"):
                raise MoveError("seed.mismatch", "StoryPeriod", row.number, "Kind")
            self.plan.claim("period", key, "StoryPeriod", row.number, "SortOrder")
            self.period[row.need_ref("Id")] = seeded.id
            self.plan.fill("core.story_period", "id", seeded.id, {"name": row.text("Name")})
            outcome.read += 1
            outcome.filled += 1

    def source_types(self) -> None:
        outcome = self.plan.outcome("SourceType")
        for row in self.gen1["SourceType"]:
            seeded = self.seeds.source_types.get(row.need_text("Name").lower())
            if seeded is None:
                raise MoveError("seed.unknown", "SourceType", row.number, "Name")
            self.source_type[row.need_ref("Id")] = seeded
            outcome.read += 1
            outcome.filled += 1

    def volumes(self) -> None:
        outcome = self.plan.outcome("Volume")
        for row in self.gen1["Volume"]:
            number = row.need_int("Number")
            seeded = self.seeds.volumes.get(number)
            if seeded is None:
                raise MoveError("seed.missing", "Volume", row.number, "Number")
            self.plan.claim("volume", number, "Volume", row.number, "Number")
            arc = self.arc_number.get(row.need_ref("ArcId"))
            if arc is None:
                raise MoveError("ref.missing", "Volume", row.number, "ArcId")
            if arc != seeded.arc_number:
                raise MoveError("seed.mismatch", "Volume", row.number, "ArcId")
            pages = row.int_("Pages")
            first = row.int_("FirstTextPage")
            if pages is not None and pages < 1:
                raise MoveError("value.range", "Volume", row.number, "Pages")
            if first is not None and first < 1:
                raise MoveError("value.range", "Volume", row.number, "FirstTextPage")
            if pages is not None and (first or seeded.first_text_page) > pages:
                raise MoveError("value.range", "Volume", row.number, "FirstTextPage")
            changes: dict[str, object] = {"pages": pages, "notes": row.text("Notes")}
            if first is not None:
                changes["first_text_page"] = first
                if first != seeded.first_text_page:
                    self.plan.count("volume_first_text_page_differs")
            self.plan.fill("core.work", "id", seeded.work_id, changes)
            book: dict[str, object] = {"edition": row.text("Edition")}
            cover = self.cover_of(row)
            if cover is not None:
                book.update(self.set_publication_cover(seeded.publication_id, cover, row))
                self.plan.count("covers_on_volumes")
            self.plan.fill("core.publication", "id", seeded.publication_id, book)
            self.volume_number[row.need_ref("Id")] = number
            outcome.read += 1
            outcome.filled += 1

    # ---- books ---------------------------------------------------------------------

    def books(self) -> None:
        """SourceBook → publication (T2, T3)."""
        outcome = self.plan.outcome("SourceBook")
        # What each book's stories say their source type is (T2).
        votes: dict[str, Counter[uuid.UUID]] = {}
        for story in self.gen1["SideStory"]:
            book_ref = story.ref("SourceBookId")
            type_ref = story.ref("SourceTypeId")
            if book_ref is None or type_ref is None:
                continue
            found = self.by_id["SourceType"].get(type_ref)
            if found is None:
                raise MoveError("ref.missing", "SideStory", story.number, "SourceTypeId")
            votes.setdefault(book_ref, Counter())[self.source_type[type_ref]] += 1
        # Seeded books' names are taken.
        for number in self.seeds.volumes:
            self.plan.claim("publication_name", f"re:zero volume {number}", "SourceBook", 0, "Name")
        merged_volumes: set[int] = set()
        for row in self.gen1["SourceBook"]:
            outcome.read += 1
            kind = row.need_enum("Kind")
            if kind == "main_volume":
                number = self.need_volume(row, "VolumeId")
                if number in merged_volumes:
                    raise MoveError("dup.key", "SourceBook", row.number, "VolumeId")
                merged_volumes.add(number)
                seeded = self.seeded_volume(number)
                self.book[row.need_ref("Id")] = seeded.publication_id
                merged: dict[str, object] = {"release_date": row.day("ReleaseDate")}
                merged_cover = self.cover_of(row)
                if merged_cover is not None:
                    merged.update(
                        self.set_publication_cover(seeded.publication_id, merged_cover, row)
                    )
                    self.plan.count("covers_on_merged_books")
                self.plan.fill("core.publication", "id", seeded.publication_id, merged)
                outcome.merged += 1
                self.plan.count("books_merged_into_seeded")
                continue
            name = row.need_text("Name")
            self.plan.claim("publication_name", name.lower(), "SourceBook", row.number, "Name")
            counted = votes.get(row.need_ref("Id"), Counter())
            if len(counted) == 1:
                type_id = next(iter(counted))
                self.plan.count("books_source_type_from_stories")
            else:
                fallback = self.seeds.source_types.get(BOOK_KIND_SOURCE_TYPE[kind].lower())
                if fallback is None:
                    raise MoveError("seed.missing", "SourceBook", row.number, "Kind")
                type_id = fallback
                self.plan.count(
                    "books_source_type_disagree" if counted else "books_source_type_by_kind"
                )
            publication = self.new_id()
            self.book[row.need_ref("Id")] = publication
            came_with = self.volume(row, "VolumeId")
            book_cover = self.cover_of(row)
            if book_cover is not None:
                self.plan.count("covers_on_books")
            self.plan.add(
                "core.publication",
                {
                    "id": publication,
                    "name": name,
                    "source_type_id": type_id,
                    "number": None,
                    "came_with_volume": came_with,
                    "release_date": row.day("ReleaseDate"),
                    "edition": None,
                    "cover_file_id": book_cover,
                },
            )
        outcome.to["core.publication"] = len(self.plan.inserts["core.publication"])

    # ---- people, places and camps ----------------------------------------------------

    def entities(self, table: str, kind: str, into: dict[str, uuid.UUID]) -> None:
        outcome = self.plan.outcome(table)
        aliases = 0
        for row in self.gen1[table]:
            outcome.read += 1
            name = row.need_text("Name")
            self.plan.claim(f"entity_{kind}", name.lower(), table, row.number, "Name")
            entity = self.new_id()
            into[row.need_ref("Id")] = entity
            self.plan.add(
                "core.entity",
                {
                    "id": entity,
                    "kind": kind,
                    "name": name,
                    "first_volume": self.volume(row, "FirstVolumeId"),
                    "visibility": row.need_enum("Shown"),
                    "from_master_list": row.need_flag("FromMasterList"),
                },
            )
            aliases += self.split_aliases(row.text("Aliases"), entity)
        outcome.to["core.entity"] = len(self.gen1[table])
        outcome.extra["core.entity_alias"] = aliases

    def split_aliases(self, text: str | None, entity: uuid.UUID) -> int:
        """Gen 1 kept aliases as comma-separated text; each becomes a row (D6).

        Pieces are trimmed; empty pieces and repeats (case ignored) are dropped
        and counted. Returns how many alias rows were made.
        """
        seen: set[str] = set()
        made = 0
        for piece in (text or "").split(","):
            piece = piece.strip()
            if not piece:
                if (text or "").strip():
                    self.plan.count("alias_pieces_empty")
                continue
            if piece.lower() in seen:
                self.plan.count("alias_pieces_repeated")
                continue
            seen.add(piece.lower())
            self.plan.add(
                "core.entity_alias",
                {"id": self.new_id(), "entity_id": entity, "alias": piece, "position": made},
            )
            made += 1
        return made

    def camp_of(self, story: Row) -> uuid.UUID | None:
        """A story's camp: a seeded one by name, or a typed one (T4)."""
        camp = story.text("Camp")
        if camp is None or normal(camp) in ("none", "nocamp"):
            return None
        if normal(camp) == "other":
            typed = story.text("CampOther")
            if typed is None or not typed.strip():
                self.plan.count("camp_other_without_name")
                return None
            typed = typed.strip()
            found = self.camps.get(typed.lower())
            if found is not None:
                return found
            entity = self.new_id()
            self.camps[typed.lower()] = entity
            self.plan.claim("entity_camp", typed.lower(), "SideStory", story.number, "CampOther")
            self.plan.add(
                "core.entity",
                {
                    "id": entity,
                    "kind": "camp",
                    "name": typed,
                    "first_volume": None,
                    "visibility": "met",
                    "from_master_list": False,
                },
            )
            self.plan.count("typed_camps")
            return entity
        found = self.camps.get(camp.strip().lower())
        if found is None:
            raise MoveError("seed.unknown", "SideStory", story.number, "Camp")
        return found

    # ---- side stories ----------------------------------------------------------------

    def stories(self) -> None:
        outcome = self.plan.outcome("SideStory")
        for row in self.gen1["SideStory"]:
            outcome.read += 1
            name = row.need_text("Name")
            self.plan.claim("work_title_side_story", name.lower(), "SideStory", row.number, "Name")
            self.story_names.add(name.strip().lower())
            work = self.new_id()
            self.story_work[row.need_ref("Id")] = work
            pages = row.int_("Pages")
            if pages is not None and pages < 1:
                raise MoveError("value.range", "SideStory", row.number, "Pages")
            book = self.target(row, "SourceBookId", "SourceBook")
            created, updated = row.need_ts("CreatedAt"), row.need_ts("UpdatedAt")
            arc = self.arc_number.get(self.need_target(row, "SectionArcId", "Arc").need_ref("Id"))
            period = self.target(row, "StoryPeriodId", "StoryPeriod")
            source = self.target(row, "SourceTypeId", "SourceType")
            own_cover = self.cover_of(row)
            if own_cover is not None:
                self.plan.count("covers_on_side_stories")
            self.plan.add(
                "core.work",
                {
                    "id": work,
                    "kind": "side_story",
                    "title": name,
                    "pages": pages,
                    "first_text_page": 1,
                    "publication_id": self.book[book.need_ref("Id")] if book else None,
                    "notes": row.text("Notes"),
                    "created_at": created,
                    "updated_at": updated,
                },
            )
            self.plan.add(
                "core.side_story",
                {
                    "work_id": work,
                    "status": row.need_enum("Status"),
                    "banner_arc": arc,
                    "banner_sort_key": row.need_dec("SortOrder"),
                    "story_period_id": self.period[period.need_ref("Id")] if period else None,
                    "placement_volume": self.volume(row, "PlacementVolumeId"),
                    "safe_after_volume": self.volume(row, "SafeAfterVolumeId"),
                    "read_after_override": self.volume(row, "ReadAroundVolumeId"),
                    "source_type_id": self.source_type[source.need_ref("Id")] if source else None,
                    "camp_id": self.camp_of(row),
                    "focus_note": row.text("FocusNote"),
                    "rating_note": row.text("RatingNote"),
                    "confirmed_at": row.ts("ConfirmedAt"),
                    "cover_file_id": own_cover,
                    "created_at": created,
                    "updated_at": updated,
                },
            )
        count = len(self.gen1["SideStory"])
        outcome.to["core.work"] = count
        outcome.to["core.side_story"] = count

    def attachments(self) -> None:
        """StoryFile → a media file and a link from the story's work (phase 22)."""
        outcome = self.plan.outcome("StoryFile")
        rows = sorted(self.gen1["StoryFile"], key=lambda r: (_id_order(r), r.number))
        per_work: Counter[uuid.UUID] = Counter()
        for row in rows:
            outcome.read += 1
            story = self.need_target(row, "SideStoryId", "SideStory")
            work = self.story_work[story.need_ref("Id")]
            info = self.files.get("attachment", row.need_text("StoredName"), row, "StoredName")
            original = row.text("OriginalName")  # a name: it goes to the file's row, never out
            media = self.media_file(
                info, original if original and original.strip() else f"file.{info.extension}"
            )
            self.plan.claim("work_attachment", (work, media), "StoryFile", row.number, "StoredName")
            self.plan.add(
                "core.work_attachment",
                {
                    "id": self.new_id(),
                    "work_id": work,
                    "file_id": media,
                    "position": per_work[work],
                },
            )
            per_work[work] += 1
        outcome.to["core.work_attachment"] = len(rows)

    def links(self, table: str, column: str, kind: str, people: dict[str, uuid.UUID]) -> None:
        outcome = self.plan.outcome(table)
        for row in self.gen1[table]:
            outcome.read += 1
            story = self.need_target(row, "SideStoryId", "SideStory")
            who = self.need_target(row, column, "Character" if kind == "character" else "Location")
            work = self.story_work[story.need_ref("Id")]
            entity = people[who.need_ref("Id")]
            self.plan.claim("work_entity", (work, entity), table, row.number, column)
            position = row.need_int("Position")
            if position < 0:
                raise MoveError("value.range", table, row.number, "Position")
            self.plan.add(
                "core.work_entity",
                {
                    "id": self.new_id(),
                    "work_id": work,
                    "entity_id": entity,
                    "entity_kind": kind,
                    "role": row.need_enum("Role") if kind == "character" else None,
                    "position": position,
                },
            )
        outcome.to["core.work_entity"] = len(self.gen1[table])

    # ---- ratings -----------------------------------------------------------------------

    def rubrics(self) -> None:
        versions = self.plan.outcome("RubricVersion")
        components = self.plan.outcome("RubricComponent")
        current = 0
        seen_components: set[tuple[str, str]] = set()
        for row in self.gen1["RubricVersion"]:
            versions.read += 1
            code = row.need_text("Code")
            self.plan.claim("rubric_code", code.lower(), "RubricVersion", row.number, "Code")
            decimals = row.need_int("ScoreDecimals")
            if not 0 <= decimals <= 4:
                raise MoveError("value.range", "RubricVersion", row.number, "ScoreDecimals")
            status = row.need_enum("Status")
            current += status == "current"
            fields: dict[str, object] = {
                "name": row.need_text("Name"),
                "status": status,
                "score_decimals": decimals,
                "formula": row.need_enum("CalculatorKey"),
                "definition": row.text("Definition") or "",
                "introduced_on": row.day("IntroducedOn"),
            }
            seeded = self.seeds.versions.get(code.lower())
            if seeded is not None:
                self.version[row.need_ref("Id")] = (seeded.id, code.lower(), True)
                self.plan.fill("core.rubric_version", "id", seeded.id, fields)
                versions.filled += 1
            else:
                version = self.new_id()
                self.version[row.need_ref("Id")] = (version, code.lower(), False)
                self.plan.add("core.rubric_version", {"id": version, "code": code, **fields})
        versions.to["core.rubric_version"] = len(self.plan.inserts["core.rubric_version"])
        absent = [c for c in self.seeds.versions if c not in {v[1] for v in self.version.values()}]
        if absent:
            raise MoveError("seed.absent", "RubricVersion")
        if current != 1:
            raise MoveError("rubric.current_count", "RubricVersion")
        for row in self.gen1["RubricComponent"]:
            components.read += 1
            owner_row = self.need_target(row, "RubricVersionId", "RubricVersion")
            version, version_code, _ = self.version[owner_row.need_ref("Id")]
            code = row.need_text("Code")
            low, high = row.need_dec("MinValue"), row.need_dec("MaxValue")
            if not low < high or not (
                _fits(low, _TWO_PLACES, Decimal(1000)) and _fits(high, _TWO_PLACES, Decimal(1000))
            ):
                raise MoveError("value.range", "RubricComponent", row.number, "MinValue")
            self.plan.claim(
                "component_code", (version, code.lower()), "RubricComponent", row.number, "Code"
            )
            position = row.need_int("SortOrder")
            if position < 0:
                raise MoveError("value.range", "RubricComponent", row.number, "SortOrder")
            fields = {
                "name": row.need_text("Name"),
                "min_value": low,
                "max_value": high,
                "role": row.need_enum("Role"),
                "definition": row.text("Definition") or "",
                "position": position,
            }
            seen_components.add((version_code, code.lower()))
            seeded_component = self.seeds.components.get((version_code, code.lower()))
            if seeded_component is not None:
                component = seeded_component.id
                self.plan.fill("core.rubric_component", "id", component, fields)
                components.filled += 1
            else:
                component = self.new_id()
                self.plan.add(
                    "core.rubric_component",
                    {"id": component, "rubric_version_id": version, "code": code, **fields},
                )
            self.component[row.need_ref("Id")] = (component, owner_row.need_ref("Id"), low, high)
        if set(self.seeds.components) - seen_components:
            raise MoveError("seed.absent", "RubricComponent")
        components.to["core.rubric_component"] = len(self.plan.inserts["core.rubric_component"])

    def ratings(self) -> None:
        outcome = self.plan.outcome("Rating")
        for row in self.gen1["Rating"]:
            outcome.read += 1
            story = self.need_target(row, "SideStoryId", "SideStory")
            version_row = self.need_target(row, "RubricVersionId", "RubricVersion")
            version = self.version[version_row.need_ref("Id")][0]
            work = self.story_work[story.need_ref("Id")]
            self.plan.claim("rating", (work, version), "Rating", row.number, "RubricVersionId")
            rating = self.new_id()
            self.rating[row.need_ref("Id")] = (rating, version_row.need_ref("Id"))
            self.plan.add(
                "core.rating",
                {
                    "id": rating,
                    "work_id": work,
                    "rubric_version_id": version,
                    "rated_on": row.day("RatedOn"),
                    "note": row.text("Notes"),
                },
            )
        outcome.to["core.rating"] = len(self.gen1["Rating"])

    def rating_values(self) -> None:
        outcome = self.plan.outcome("RatingValue")
        filled: dict[str, int] = {}
        for row in self.gen1["RatingValue"]:
            outcome.read += 1
            rating_row = self.need_target(row, "RatingId", "Rating")
            rating, version_ref = self.rating[rating_row.need_ref("Id")]
            component_row = self.need_target(row, "RubricComponentId", "RubricComponent")
            component, owner_ref, low, high = self.component[component_row.need_ref("Id")]
            if owner_ref != version_ref:
                raise MoveError("ref.mismatch", "RatingValue", row.number, "RubricComponentId")
            value = row.need_dec("Value")
            if not _fits(value, _TWO_PLACES, Decimal(1000)):
                raise MoveError("value.too_precise", "RatingValue", row.number, "Value")
            if not low <= value <= high:
                raise MoveError("value.range", "RatingValue", row.number, "Value")
            self.plan.claim(
                "rating_value", (rating, component), "RatingValue", row.number, "RubricComponentId"
            )
            filled[rating_row.need_ref("Id")] = filled.get(rating_row.need_ref("Id"), 0) + 1
            self.plan.add(
                "core.rating_value",
                {
                    "id": self.new_id(),
                    "rating_id": rating,
                    "rubric_version_id": self.version[version_ref][0],
                    "component_id": component,
                    "value": value,
                },
            )
        # Every component of a rating is filled, or none (02).
        per_version = Counter(owner for _, owner, _, _ in self.component.values())
        for rating_row in self.gen1["Rating"]:
            have = filled.get(rating_row.need_ref("Id"), 0)
            version_ref = self.rating[rating_row.need_ref("Id")][1]
            if have not in (0, per_version[version_ref]):
                raise MoveError("rating.incomplete", "Rating", rating_row.number)
            if have == 0:
                self.plan.count("ratings_without_values")
        outcome.to["core.rating_value"] = len(self.gen1["RatingValue"])

    # ---- reading ---------------------------------------------------------------------------

    def other_work(self, title: str) -> uuid.UUID:
        """The one work of kind "other" for a typed title (case and outer spaces ignored)."""
        key = title.strip().lower()
        found = self.others.get(key)
        if found is not None:
            return found
        work = self.new_id()
        self.others[key] = work
        self.plan.add(
            "core.work",
            {
                "id": work,
                "kind": "other",
                "title": title.strip(),
                "pages": None,
                "first_text_page": 1,
                "publication_id": None,
                "notes": None,
            },
        )
        if key in self.story_names:
            self.plan.count("other_titles_equal_a_story")
        return work

    def work_of(
        self, row: Row, volume_col: str, story_col: str, title_col: str
    ) -> tuple[uuid.UUID, str]:
        """The work a session or a queue item points at, and which of the three it was."""
        volume = self.volume(row, volume_col)
        story = self.target(row, story_col, "SideStory")
        title = row.text(title_col)
        if (volume is not None) + (story is not None) + (title is not None) != 1:
            raise MoveError("link.not_exactly_one", row.table, row.number)
        if volume is not None:
            return self.seeded_volume(volume).work_id, "volume"
        if story is not None:
            return self.story_work[story.need_ref("Id")], "story"
        if title is None:  # unreachable: exactly one was checked above
            raise MoveError("link.not_exactly_one", row.table, row.number)
        return self.other_work(title), "title"

    def sessions(self) -> None:
        outcome = self.plan.outcome("ReadingSession")
        rows = self.gen1["ReadingSession"]
        # A day's sessions keep gen 1's order (T5): by date, then by gen-1 ID.
        order = sorted(rows, key=lambda r: (r.need_day("Date"), _id_order(r), r.number))
        rank: dict[int, int] = {}
        per_day: Counter[object] = Counter()
        for row in order:
            day = row.need_day("Date")
            rank[row.number] = per_day[day]
            per_day[day] += 1
        for row in rows:
            outcome.read += 1
            kind = row.need_enum("Kind")
            work, linked = self.work_of(row, "VolumeId", "SideStoryId", "OtherTitle")
            expected = {"mainline": "volume", "side_content": "story", "other": "title"}.get(kind)
            if expected is not None and expected != linked:
                raise MoveError("session.kind_mismatch", "ReadingSession", row.number, "Kind")
            first, last = row.need_int("PageFrom"), row.need_int("PageTo")
            if first < 0 or last < first:
                raise MoveError("value.range", "ReadingSession", row.number, "PageTo")
            logged = row.ts("CreatedAt")
            if logged is None:
                start = datetime.combine(row.need_day("Date"), time(17, 0), tzinfo=UTC)
                logged = start + timedelta(seconds=rank[row.number])
            self.plan.add(
                "core.reading_session",
                {
                    "id": self.new_id(),
                    "session_date": row.need_day("Date"),
                    "work_id": work,
                    "page_from": first,
                    "page_to": last,
                    "is_reread": kind == "reread",
                    "is_estimated": row.need_flag("IsEstimated"),
                    "note": row.text("Notes"),
                    "logged_at": logged,
                },
            )
        outcome.to["core.reading_session"] = len(rows)

    def queue(self) -> None:
        outcome = self.plan.outcome("QueueItem")
        for row in self.gen1["QueueItem"]:
            outcome.read += 1
            work, _ = self.work_of(row, "VolumeId", "SideStoryId", "CustomTitle")
            position = row.need_int("Position")
            self.plan.claim("queue_position", position, "QueueItem", row.number, "Position")
            override = row.int_("PagesOverride")
            if override is not None and override < 1:
                raise MoveError("value.range", "QueueItem", row.number, "PagesOverride")
            self.plan.add(
                "core.queue_entry",
                {
                    "id": self.new_id(),
                    "work_id": work,
                    "sort_key": Decimal(position) * 1000,
                    "heading": row.text("BridgeLabel"),
                    "pages_override": override,
                    "note": row.text("Notes"),
                },
            )
        outcome.to["core.queue_entry"] = len(self.gen1["QueueItem"])

    # ---- chapters --------------------------------------------------------------------------

    def chapter_maps(self) -> None:
        outcome = self.plan.outcome("ChapterMap")
        for row in self.gen1["ChapterMap"]:
            outcome.read += 1
            volume = self.volume(row, "VolumeId")
            story = self.target(row, "SideStoryId", "SideStory")
            if volume is not None and story is not None:
                raise MoveError("link.not_exactly_one", "ChapterMap", row.number)
            work: uuid.UUID | None = None
            if volume is not None:
                work = self.seeded_volume(volume).work_id
            elif story is not None:
                work = self.story_work[story.need_ref("Id")]
            else:
                self.plan.count("parked_maps")
            if work is not None:
                self.plan.claim("map_work", work, "ChapterMap", row.number, "VolumeId")
            key = row.need_text("ResearchKey")
            self.plan.claim("map_key", key.lower(), "ChapterMap", row.number, "ResearchKey")
            created = row.ts("CreatedAt")
            identifier = self.new_id()
            self.map[row.need_ref("Id")] = identifier
            values: dict[str, object] = {
                "id": identifier,
                "work_id": work,
                "track_chapters": row.need_flag("IsOn"),
                "research_key": key,
                "research_name": row.text("ResearchName"),
            }
            if created is not None:
                values["created_at"] = created
            self.plan.add("core.chapter_map", values)
        outcome.to["core.chapter_map"] = len(self.gen1["ChapterMap"])

    def chapter_parts(self) -> None:
        outcome = self.plan.outcome("ChapterEntry")
        for row in self.gen1["ChapterEntry"]:
            outcome.read += 1
            owner = self.need_target(row, "ChapterMapId", "ChapterMap")
            chapter_map = self.map[owner.need_ref("Id")]
            position = row.need_int("Position")
            if position < 0:
                raise MoveError("value.range", "ChapterEntry", row.number, "Position")
            self.plan.claim(
                "part_position", (chapter_map, position), "ChapterEntry", row.number, "Position"
            )
            kind = row.need_enum("Kind")
            number, label, start = row.int_("Number"), row.text("Label"), row.int_("StartPage")
            if number is not None and (kind != "chapter" or number < 0):
                raise MoveError("chapter.number", "ChapterEntry", row.number, "Number")
            if label is not None and kind != "other":
                raise MoveError("chapter.label", "ChapterEntry", row.number, "Label")
            if start is not None and start < 1:
                raise MoveError("value.range", "ChapterEntry", row.number, "StartPage")
            self.plan.add(
                "core.chapter_part",
                {
                    "id": self.new_id(),
                    "chapter_map_id": chapter_map,
                    "position": position,
                    "kind": kind,
                    "number": number,
                    "label": label,
                    "title": row.text("Title"),
                    "start_page": start,
                },
            )
        outcome.to["core.chapter_part"] = len(self.gen1["ChapterEntry"])

    # ---- settings and the sync history ---------------------------------------------------------

    def settings(self) -> None:
        outcome = self.plan.outcome("AppSettings")
        rows = self.gen1["AppSettings"]
        if len(rows) != 1:
            raise MoveError("settings.rows", "AppSettings")
        row = rows[0]
        outcome.read = 1
        outcome.filled = 1
        pace = row.dec("PlanningPace")
        if pace is not None and not (
            _fits(pace, _ONE_PLACE, Decimal(1000)) and pace >= Decimal("0.1")
        ):
            raise MoveError("value.range", "AppSettings", row.number, "PlanningPace")
        stats_from = row.need_int("StatsFromDay")
        english = row.need_int("EnglishVolumesReleased")
        if stats_from < 1:
            raise MoveError("value.range", "AppSettings", row.number, "StatsFromDay")
        if not 1 <= english <= 46:
            raise MoveError("value.range", "AppSettings", row.number, "EnglishVolumesReleased")
        current = self.target(row, "CurrentRubricVersionId", "RubricVersion")
        if current is not None and current.need_enum("Status") != "current":
            raise MoveError(
                "settings.rubric_mismatch", "AppSettings", row.number, "CurrentRubricVersionId"
            )
        self.plan.fill(
            "core.settings",
            "id",
            self.seeds.settings_id,
            {
                "journey_start": row.need_day("StartDate"),
                "planning_pace": pace,
                "stats_from_day": stats_from,
                "list_density": row.need_enum("ListDensity"),
                "date_format": row.need_text("DateFormat"),
                "show_all_covers": row.need_flag("ShowAllCovers"),
                "english_volumes_released": english,
            },
        )

    def sync_runs(self) -> None:
        """SyncRun → job runs (T6): no report text is moved, only the gen-1 run's number."""
        outcome = self.plan.outcome("SyncRun")
        for row in self.gen1["SyncRun"]:
            outcome.read += 1
            started = row.need_ts("StartedAt")
            finished = row.ts("FinishedAt")
            status = row.need_enum("Status")
            if status == "running":
                status, finished = "failed", started
                self.plan.count("syncruns_still_running_closed")
            elif finished is None:
                finished = started
            elif finished < started:
                finished = started
                self.plan.count("syncruns_end_before_start_fixed")
            number = row.ref("Id") or ""
            label = number if number.isdigit() else f"row {row.number}"
            for column in ("RowsRead", "RowsWritten"):
                value = row.int_(column)
                if value is not None and value < 0:
                    raise MoveError("value.range", "SyncRun", row.number, column)
            self.plan.add(
                "ops.job_run",
                {
                    "job": f"gen1.sheet.{row.need_enum('Direction')}",
                    "started_at": started,
                    "finished_at": finished,
                    "status": status,
                    "rows_read": row.int_("RowsRead"),
                    "rows_written": row.int_("RowsWritten"),
                    "report": f"Moved from gen 1 (sync run {label})",
                },
            )
        outcome.to["ops.job_run"] = len(self.gen1["SyncRun"])

    def run(self) -> Plan:
        self.index()
        self.arcs()
        self.periods()
        self.source_types()
        self.volumes()
        self.entities("Character", "character", self.characters)
        self.entities("Location", "location", self.locations)
        self.books()
        self.stories()
        self.attachments()
        self.links("SideStoryCharacter", "CharacterId", "character", self.characters)
        self.links("SideStoryLocation", "LocationId", "location", self.locations)
        self.rubrics()
        self.ratings()
        self.rating_values()
        self.sessions()
        self.queue()
        self.chapter_maps()
        self.chapter_parts()
        self.settings()
        self.sync_runs()
        self.plan.count("other_works", len(self.others))
        return self.plan


def translate(
    gen1: Gen1, seeds: Seeds, new_id: NewId = uuid.uuid4, files: Files | None = None
) -> Plan:
    """Translates gen 1's rows into a plan (docs/move-translation.md).

    ``files`` is what ``files.read_files`` made of the covers and attached files
    the rows name (checked, with their checksums); with none given, a row that
    names a file is an error.
    """
    return _Translator(gen1, seeds, new_id, files or Files()).run()
