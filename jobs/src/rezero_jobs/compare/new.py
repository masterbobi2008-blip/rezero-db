"""What gen 2 holds, read back from its database in gen 1's names (phase 74.1).

With the login that can only read (``rezero_backup``), in one transaction, so that every
table is from the same moment. Nothing is written.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import psycopg
from psycopg.rows import dict_row

from rezero_jobs.compare.old import FIXED_CAMPS
from rezero_jobs.compare.same import CompareError, Value, folded, value_of
from rezero_jobs.compare.tables import SHAPES, Rows

_WORKS = """
WITH item AS (
    SELECT w.id, w.kind AS "What",
           CASE w.kind WHEN 'main_volume' THEN 'Volume ' || v.number ELSE w.title END AS "Item"
      FROM core.work w LEFT JOIN core.main_volume v ON v.work_id = w.id
     WHERE w.deleted_at IS NULL)
"""

_QUERIES = {
    "Arc": 'SELECT number AS "Number", name AS "Name" FROM core.arc WHERE deleted_at IS NULL',
    "Volume": """
        SELECT v.number AS "Number", v.arc_number AS "ArcId", w.pages AS "Pages",
               w.first_text_page AS "FirstTextPage", p.edition AS "Edition", w.notes AS "Notes",
               f.sha256 AS "CoverFile", p.release_date AS "ReleaseDate"
          FROM core.main_volume v
          JOIN core.work w ON w.id = v.work_id
          LEFT JOIN core.publication p ON p.id = w.publication_id
          LEFT JOIN media.file f ON f.id = p.cover_file_id
         WHERE v.deleted_at IS NULL AND w.deleted_at IS NULL""",
    "StoryPeriod": """
        SELECT sort_key AS "SortOrder", replace(kind, '_', '') AS "Kind", name AS "Name"
          FROM core.story_period WHERE deleted_at IS NULL""",
    "SourceType": """
        SELECT name AS "Name" FROM core.source_type WHERE deleted_at IS NULL ORDER BY sort_key""",
    "SourceBook": """
        SELECT p.name AS "Name", t.name AS "SourceType", p.came_with_volume AS "VolumeId",
               p.release_date AS "ReleaseDate", f.sha256 AS "CoverFile"
          FROM core.publication p
          JOIN core.source_type t ON t.id = p.source_type_id
          LEFT JOIN media.file f ON f.id = p.cover_file_id
         WHERE p.deleted_at IS NULL AND NOT EXISTS (
               SELECT FROM core.work w
                WHERE w.publication_id = p.id AND w.kind = 'main_volume')""",
    "SideStory": """
        SELECT w.title AS "Name", s.banner_arc AS "SectionArcId", s.banner_sort_key AS "SortOrder",
               e.sort_key AS "StoryPeriodId", s.placement_volume AS "PlacementVolumeId",
               s.safe_after_volume AS "SafeAfterVolumeId",
               s.read_after_override AS "ReadAroundVolumeId", s.status AS "Status",
               w.pages AS "Pages", t.name AS "SourceTypeId",
               coalesce('Volume ' || v.number, p.name) AS "SourceBookId", c.name AS "Camp",
               s.focus_note AS "FocusNote", s.rating_note AS "RatingNote", w.notes AS "Notes",
               s.confirmed_at AS "ConfirmedAt", f.sha256 AS "CoverFile",
               s.created_at AS "CreatedAt", s.updated_at AS "UpdatedAt"
          FROM core.side_story s
          JOIN core.work w ON w.id = s.work_id
          LEFT JOIN core.story_period e ON e.id = s.story_period_id
          LEFT JOIN core.source_type t ON t.id = s.source_type_id
          LEFT JOIN core.publication p ON p.id = w.publication_id
          LEFT JOIN core.work vw ON vw.publication_id = p.id AND vw.kind = 'main_volume'
          LEFT JOIN core.main_volume v ON v.work_id = vw.id
          LEFT JOIN core.entity c ON c.id = s.camp_id
          LEFT JOIN media.file f ON f.id = s.cover_file_id
         WHERE s.deleted_at IS NULL AND w.deleted_at IS NULL""",
    "RubricVersion": """
        SELECT code AS "Code", name AS "Name", status AS "Status",
               score_decimals AS "ScoreDecimals", formula AS "CalculatorKey",
               definition AS "Definition", introduced_on AS "IntroducedOn"
          FROM core.rubric_version WHERE deleted_at IS NULL""",
    "RubricComponent": """
        SELECT v.code AS "RubricVersionId", c.code AS "Code", c.name AS "Name",
               c.min_value AS "MinValue", c.max_value AS "MaxValue", c.role AS "Role",
               c.definition AS "Definition", c.position AS "SortOrder"
          FROM core.rubric_component c JOIN core.rubric_version v ON v.id = c.rubric_version_id
         WHERE c.deleted_at IS NULL""",
    "Rating": """
        SELECT w.title AS "SideStoryId", v.code AS "RubricVersionId", r.rated_on AS "RatedOn",
               r.note AS "Notes"
          FROM core.rating r
          JOIN core.work w ON w.id = r.work_id
          JOIN core.rubric_version v ON v.id = r.rubric_version_id
         WHERE r.deleted_at IS NULL""",
    "RatingValue": """
        SELECT w.title AS "SideStoryId", v.code AS "RubricVersionId",
               c.code AS "RubricComponentId", x.value AS "Value"
          FROM core.rating_value x
          JOIN core.rating r ON r.id = x.rating_id
          JOIN core.work w ON w.id = r.work_id
          JOIN core.rubric_version v ON v.id = x.rubric_version_id
          JOIN core.rubric_component c ON c.id = x.component_id
         WHERE x.deleted_at IS NULL""",
    "Typed titles": """
        SELECT title AS "Item" FROM core.work WHERE kind = 'other' AND deleted_at IS NULL""",
    "ChapterEntry": """
        SELECT m.research_key AS "ResearchKey", p.position AS "Position", p.kind AS "Kind",
               p.number AS "Number", p.label AS "Label", p.title AS "Title",
               p.start_page AS "StartPage"
          FROM core.chapter_part p JOIN core.chapter_map m ON m.id = p.chapter_map_id
         WHERE p.deleted_at IS NULL""",
    "AppSettings": """
        SELECT s.journey_start AS "StartDate", s.planning_pace AS "PlanningPace",
               s.stats_from_day AS "StatsFromDay", s.list_density AS "ListDensity",
               s.date_format AS "DateFormat", s.show_all_covers AS "ShowAllCovers",
               s.english_volumes_released AS "EnglishVolumesReleased",
               (SELECT code FROM core.rubric_version
                 WHERE status = 'current' AND deleted_at IS NULL) AS "CurrentRubricVersionId"
          FROM core.settings s""",
    "SyncRun": """
        SELECT substring(report FROM 'sync run ([0-9]+)') AS "Run",
               replace(job, 'gen1.sheet.', '') AS "Direction", started_at AS "StartedAt",
               finished_at AS "FinishedAt", status AS "Status", rows_read AS "RowsRead",
               rows_written AS "RowsWritten"
          FROM ops.job_run WHERE starts_with(job, 'gen1.sheet.')""",
    "StoryFile": """
        SELECT w.title AS "SideStoryId", f.sha256 AS "File", f.original_name AS "FileName"
          FROM core.work_attachment a
          JOIN core.work w ON w.id = a.work_id
          JOIN media.file f ON f.id = a.file_id
         WHERE a.deleted_at IS NULL
         ORDER BY w.title, a.position""",
    "Files": """
        SELECT sha256 AS "File", purpose AS "Purpose", size_bytes AS "Bytes"
          FROM media.file WHERE deleted_at IS NULL AND purpose IN ('cover', 'attachment')""",
}

_OF_ITEMS = {
    "ReadingSession": """
        SELECT s.session_date AS "Date", i."What", i."Item",
               CASE WHEN s.is_reread THEN 'reread'
                    ELSE CASE i."What" WHEN 'main_volume' THEN 'mainline'
                                       WHEN 'side_story' THEN 'sidecontent'
                                       ELSE 'other' END END AS "Kind",
               s.page_from AS "PageFrom", s.page_to AS "PageTo", s.is_estimated AS "IsEstimated",
               s.note AS "Notes"
          FROM core.reading_session s JOIN item i ON i.id = s.work_id
         WHERE s.deleted_at IS NULL
         ORDER BY s.session_date, s.logged_at, s.id""",
    "QueueItem": """
        SELECT i."What", i."Item", q.heading AS "BridgeLabel",
               q.pages_override AS "PagesOverride", q.note AS "Notes"
          FROM core.queue_entry q JOIN item i ON i.id = q.work_id
         WHERE q.deleted_at IS NULL
         ORDER BY q.sort_key, q.id""",
    "ChapterMap": """
        SELECT m.research_key AS "ResearchKey", i."Item" AS "Of", m.track_chapters AS "IsOn",
               m.research_name AS "ResearchName", m.created_at AS "CreatedAt"
          FROM core.chapter_map m LEFT JOIN item i ON i.id = m.work_id
         WHERE m.deleted_at IS NULL""",
}
"""These begin with ``_WORKS``."""

_PEOPLE = """
    SELECT e.name AS "Name", e.first_volume AS "FirstVolumeId", e.visibility AS "Shown",
           e.from_master_list AS "FromMasterList",
           (SELECT array_agg(a.alias ORDER BY a.position, a.id) FROM core.entity_alias a
             WHERE a.entity_id = e.id AND a.deleted_at IS NULL) AS "Aliases"
      FROM core.entity e WHERE e.kind = %s AND e.deleted_at IS NULL"""

_LINKS = """
    SELECT w.title AS "SideStoryId", e.name AS "Whose", l.role AS "Role", l.position AS "Position"
      FROM core.work_entity l
      JOIN core.work w ON w.id = l.work_id
      JOIN core.entity e ON e.id = l.entity_id
     WHERE l.entity_kind = %s AND l.deleted_at IS NULL"""

_CAMPS = """
    SELECT name AS "Name" FROM core.entity
     WHERE kind = 'camp' AND deleted_at IS NULL AND name <> ALL(%s)"""

# What the reference loader added has the moment of one of its runs (phase 23): both take
# the time their transaction began.
_LOADED = (
    " IN (SELECT started_at FROM ops.job_run WHERE job = 'reference' AND status = 'succeeded')"
)

_NAMES = """
    SELECT name FROM core.entity UNION SELECT alias FROM core.entity_alias
    UNION SELECT title FROM core.chapter_part UNION SELECT research_name FROM core.chapter_map
    UNION SELECT name FROM core.arc UNION SELECT name FROM core.story_period
    UNION SELECT title FROM core.work UNION SELECT name FROM core.publication
    UNION SELECT title FROM core.library_story UNION SELECT title FROM core.library_chapter"""


@dataclass(frozen=True)
class Gen2:
    rows: Mapping[str, Rows]
    names: frozenset[str]
    """Every name and title it holds, hidden ones too: for looking, never for telling."""
    loader_names: dict[tuple[str, str], int | None]
    loader_aliases: set[tuple[str, str, str]]
    loader_maps: set[str]
    library: set[str]


def _rows(conn: psycopg.Connection[dict[str, Any]], query: str, *given: object) -> Rows:
    return [
        (None, {column: value_of(value) for column, value in row.items()})
        for row in conn.execute(query.encode(), given or None).fetchall()
    ]


def read_gen2(url: str) -> Gen2:
    if not url:
        raise CompareError("compare.no_database")
    try:
        with psycopg.connect(
            url,
            connect_timeout=20,
            prepare_threshold=None,
            application_name="rezero-compare",
            row_factory=dict_row,
        ) as conn:
            conn.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
            conn.read_only = True
            return _read(conn)
    except psycopg.Error as exc:  # its text can quote a value
        raise CompareError("compare.database", exc.sqlstate or "no answer") from None


def _read(conn: psycopg.Connection[dict[str, Any]]) -> Gen2:
    rows = {name: _rows(conn, query) for name, query in _QUERIES.items()}
    rows |= {name: _rows(conn, _WORKS + query) for name, query in _OF_ITEMS.items()}
    for person in ("Character", "Location"):
        rows[person] = _rows(conn, _PEOPLE, person.lower())
        rows[f"SideStory{person}"] = [
            (number, {**values, f"{person}Id": values["Whose"]})
            for number, values in _rows(conn, _LINKS, person.lower())
        ]
    rows["Typed camps"] = _rows(conn, _CAMPS, list(FIXED_CAMPS))
    assert set(rows) == set(SHAPES)  # noqa: S101 - both lists are here in the code

    def told(query: str) -> list[dict[str, Value]]:
        return [values for _, values in _rows(conn, query)]

    names = {str(one["name"]) for one in told(_NAMES) if one["name"] is not None}
    loaded = told(
        "SELECT kind, name, first_volume FROM core.entity WHERE created_at" + _LOADED  # noqa: S608
    )
    aliases = told(
        "SELECT e.kind, e.name, a.alias FROM core.entity_alias a"  # noqa: S608
        " JOIN core.entity e ON e.id = a.entity_id WHERE a.created_at" + _LOADED
    )
    maps = told(
        "SELECT research_key FROM core.chapter_map WHERE created_at" + _LOADED  # noqa: S608
    )
    library = told(
        "SELECT w.title FROM core.side_story s JOIN core.work w ON w.id = s.work_id"
        " JOIN core.library_story l"
        " ON l.number = s.library_story OR lower(l.app_title) = lower(w.title)"
        " WHERE EXISTS (SELECT FROM core.library_chapter c WHERE c.story = l.number)"
    )

    def volume(value: Value) -> int | None:
        return None if value is None else int(str(value))

    return Gen2(
        rows,
        frozenset(names),
        {(str(one["kind"]), str(one["name"])): volume(one["first_volume"]) for one in loaded},
        {(str(one["kind"]), str(one["name"]), str(one["alias"])) for one in aliases},
        {str(one["research_key"]) for one in maps},
        {folded(str(one["title"])) for one in library},
    )
