"""The app's own tabs: which value goes into which cell (docs/spec/06b-sheet-layout.md).

A pure builder: the data from ``GET /sheet/data`` in, rows out. It works nothing
out and hides nothing; both are Go's. Never move, rename, add between or drop a
column or a key: Bobi's formulas read these tabs by letter and by key.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from rezero_jobs.cells import Cell, Day, Rows, day, number, words

type Row = Mapping[str, Any]
type Column = tuple[str, Callable[[Row], Cell]]

ROWS, COLUMNS = 5000, 40
"""The size of each of the app's tabs."""


@dataclass(frozen=True)
class Tab:
    """One of the app's tabs, written in full: its header and every row."""

    name: str
    header: tuple[str, ...]
    rows: Rows

    @property
    def width(self) -> int:
        return len(self.header)

    @property
    def dates(self) -> list[int]:
        """The columns that hold real dates."""
        return [i for i, name in enumerate(self.header) if (self.name, name) in _DATES]


_DATES = {
    ("app_Ratings", "Rated on"),
    ("app_Sessions", "Date"),
    ("app_Queue", "Projected date"),
    ("app_Chapters", "Finished on"),
}


def _get(key: str) -> Callable[[Row], Cell]:
    def cell(row: Row) -> Cell:
        value = row.get(key)
        # An empty text is an empty cell; a number stays a number.
        return None if value == "" else value

    return cell


def _exact(key: str) -> Callable[[Row], Cell]:
    return lambda row: number(row.get(key))


def _date(key: str) -> Callable[[Row], Cell]:
    return lambda row: day(row.get(key))


def _date_words(key: str) -> Callable[[Row], Cell]:
    return lambda row: words(day(row.get(key)))


def _names(key: str) -> Callable[[Row], Cell]:
    return lambda row: ", ".join(row[key]) or None


def _yes(key: str) -> Callable[[Row], Cell]:
    return lambda row: "Yes" if row[key] else None


def _yes_no(key: str) -> Callable[[Row], Cell]:
    return lambda row: "Yes" if row[key] else "No"


def _part(name: str) -> Callable[[Row], Cell]:
    def cell(row: Row) -> Cell:
        for part in row["parts"]:
            if part["name"] == name:
                return number(part["value"])
        return None

    return cell


def _tab(name: str, columns: Iterable[Column], rows: Iterable[Row | str]) -> Tab:
    """A text among the rows is a banner: it stands alone in column A."""
    listed = list(columns)
    out: Rows = []
    for row in rows:
        if isinstance(row, str):
            out.append([row])
        else:
            out.append([cell(row) for _, cell in listed])
    return Tab(name, tuple(header for header, _ in listed), out)


# --- The tabs ----------------------------------------------------------------------

_STORIES: tuple[Column, ...] = (
    ("Name", _get("name")),
    ("Character", _part("Character")),
    ("World", _part("World")),
    ("Reach", _part("Reach")),
    ("Craft", _part("Craft")),
    ("Score", _exact("score")),
    ("v2 Score", _exact("v2Score")),
    ("Shift", _exact("shift")),
    ("Chronological Placement", _get("period")),
    ("Reading Placement", _get("reading")),
    ("Worth it", _get("worthIt")),
    ("Status", _get("status")),
    ("Pages", _get("pages")),
    ("Safe After", lambda _: None),
    ("Read Day (overall)", _get("readDay")),
    ("Days Taken", _get("daysTaken")),
    ("Pages / Day", _exact("pagesPerDay")),
    ("Source", _get("source")),
    ("Character / Faction Focus", _get("focus")),
    ("Id", _get("id")),
    ("Arc", _get("arc")),
    ("Uncapped score", _exact("uncapped")),
    ("To confirm", _yes("toConfirm")),
    ("Camp", _get("camp")),
    ("Main characters", _names("mainCharacters")),
    ("Supporting characters", _names("supportingCharacters")),
    ("Locations", _names("locations")),
    ("Rating note", _get("ratingNote")),
    ("Notes", _get("notes")),
    ("Pages read (log)", _get("pagesRead")),
    ("Pages left", _get("pagesLeft")),
)


def _stories(stories: list[Row]) -> Tab:
    rows: list[Row | str] = []
    arc = None
    for story in stories:
        if story["arc"] != arc:
            arc = story["arc"]
            rows.append(f"Arc {arc}")
        rows.append(story)
    return _tab("app_Stories", _STORIES, rows)


_RATINGS: tuple[Column, ...] = (
    ("Rating Id", _get("id")),
    ("Story Id", _get("story")),
    ("Story", _get("storyName")),
    ("Version", _get("version")),
    ("Version status", _get("versionStatus")),
    ("Rated on", _date("ratedOn")),
    ("Component", _get("component")),
    ("Value", _exact("value")),
    ("Score", _exact("score")),
    ("Rated on (text)", _date_words("ratedOn")),
)


def _ratings(ratings: list[Row]) -> Tab:
    rows = [
        {**rating, "component": part["name"], "value": part["value"]}
        for rating in ratings
        for part in rating["parts"]
    ]
    return _tab("app_Ratings", _RATINGS, rows)


_SESSIONS: tuple[Column, ...] = (
    ("Id", _get("id")),
    ("Date", _date("date")),
    ("Overall day", _get("day")),
    ("Arc", _get("arc")),
    ("Arc day", _get("arcDay")),
    ("Type", _get("type")),
    ("Item", _get("item")),
    ("Volume", _get("volume")),
    ("Story Id", _get("story")),
    ("Pages from", _get("from")),
    ("Pages to", _get("to")),
    ("Pages read", _get("pages")),
    ("Estimated", _yes("estimated")),
    ("Notes", _get("note")),
    ("Date (text)", _date_words("date")),
)

_VOLUMES: tuple[Column, ...] = (
    ("Volume", _get("number")),
    ("Arc", _get("arc")),
    ("Pages", _get("pages")),
    ("First text page", _get("firstTextPage")),
    ("Edition", _get("edition")),
    ("Started (day)", _get("started")),
    ("Finished (day)", _get("finished")),
    ("Days read", _get("daysRead")),
    ("Pages read", _get("pagesRead")),
    ("Pages / Day", _exact("pagesPerDay")),
    ("Notes", _get("notes")),
)

_QUEUE: tuple[Column, ...] = (
    ("#", _get("place")),
    ("Bridge", _get("heading")),
    ("Item", _get("item")),
    ("Kind", _get("kind")),
    ("Volume", _get("volume")),
    ("Story Id", _get("story")),
    ("Status", _get("status")),
    ("Score", _exact("score")),
    ("Pages", _get("pages")),
    ("Pages read", _get("pagesRead")),
    ("Pages left", _get("pagesLeft")),
    ("Counted", _yes_no("counted")),
    ("Days needed", _exact("daysNeeded")),
    ("Cumulative days", _exact("cumulativeDays")),
    ("Projected day", _get("day")),
    ("Projected date", _date("date")),
    ("Notes", _get("note")),
    ("Projected date (text)", _date_words("date")),
)

_INDEX: tuple[Column, ...] = (
    ("Kind", _get("kind")),
    ("Name", _get("name")),
    ("Aliases", _names("aliases")),
    ("Story Id", _get("id")),
    ("Story", _get("story")),
    ("Role", _get("role")),
)


def _index(names: list[Row]) -> Tab:
    rows: list[Row] = []
    for name in names:
        own = {key: name[key] for key in ("kind", "name", "aliases")}
        stories = name["stories"]
        rows += [
            {**own, "id": story["id"], "story": story["name"], "role": story.get("role")}
            for story in stories
        ] or [own]
    return _tab("app_Index", _INDEX, rows)


_META: tuple[Column, ...] = (
    ("Pushed at", _get("pushedAt")),
    ("Journey start date", _get("journeyStart")),
    ("Journey day today", _get("today")),
    ("Last logged day", _get("lastLoggedDay")),
    ("Volumes finished", _get("volumesFinished")),
    ("Last finished volume", _get("lastFinishedVolume")),
    ("Mainline pages read", _get("mainlinePages")),
    ("Average days per volume", _exact("daysPerVolume")),
    ("Mainline pages per reading day", _exact("pagesPerMainlineDay")),
    ("Entries", _get("stories")),
    ("Entries to confirm", _get("toConfirm")),
    ("Side pages read", _get("sidePages")),
    ("Side pages still to read", _get("sidePagesLeft")),
    ("Still to read, worth it", _get("worthReading")),
    ("Pages in those", _get("worthReadingPages")),
    ("Total pages read", _get("totalPages")),
    ("Pages per day", _exact("pagesPerDay")),
    ("Side content share", _exact("sideShare")),
)
"""The keys, in their order: the formulas look them up by name, so every letter counts."""


def _meta(meta: Row) -> Tab:
    return Tab("app_Meta", ("Key", "Value"), [[key, value(meta)] for key, value in _META])


_CHAPTERS: tuple[Column, ...] = (
    ("Book", _get("book")),
    ("Book type", _get("type")),
    ("Volume", _get("volume")),
    ("Story Id", _get("story")),
    ("Part", _get("place")),
    ("Kind", _get("kind")),
    ("Chapter", _get("chapter")),
    ("Name", _get("name")),
    ("Title", _get("title")),
    ("Start page", _get("start")),
    ("End page", _get("end")),
    ("Pages", _get("pages")),
    ("Pages read (log)", _get("pagesRead")),
    ("Reading days", _exact("days")),
    ("Pages / Day", _exact("pagesPerDay")),
    ("Finished on", _date("finishedOn")),
    ("Map", _get("map")),
    ("Finished on (text)", _date_words("finishedOn")),
)


def _chapters(books: list[Row]) -> Tab:
    rows = [
        {**{k: v for k, v in book.items() if k != "parts"}, **part, "place": place}
        for book in books
        for place, part in enumerate(book["parts"], 1)
    ]
    return _tab("app_Chapters", _CHAPTERS, rows)


def app_tabs(data: Row) -> list[Tab]:
    """Every tab of the app, in full."""
    return [
        _stories(data["stories"]),
        _ratings(data["ratings"]),
        _tab("app_Sessions", _SESSIONS, data["sessions"]),
        _tab("app_Volumes", _VOLUMES, data["volumes"]),
        _tab(
            "app_Queue",
            _QUEUE,
            [{**item, "place": place} for place, item in enumerate(data["queue"], 1)],
        ),
        _index(data["index"]),
        _meta(data["meta"]),
        _chapters(data["chapters"]),
    ]


APP_TABS = (
    "app_Stories",
    "app_Ratings",
    "app_Sessions",
    "app_Volumes",
    "app_Queue",
    "app_Index",
    "app_Meta",
    "app_Chapters",
)

__all__ = ["APP_TABS", "COLUMNS", "ROWS", "Day", "Tab", "app_tabs"]
