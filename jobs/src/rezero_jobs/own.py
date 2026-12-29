"""Bobi's own tabs: the few cells the app keeps up to date there (phase 70, 06b).

Everything else in them is his. A row that isn't there is told, never made or guessed.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from rezero_jobs.anchors import (
    LOG,
    LOG_FIRST,
    LOG_ROWS,
    SIDE,
    TIMELINE,
    TOTAL,
    VOLUMES,
    Anchors,
    folded,
)
from rezero_jobs.cells import Block, Rows, day, number

NAMED = 50
"""How many missing rows a report names; the count is always whole."""


@dataclass(frozen=True)
class Missing:
    """Rows a tab doesn't have: volumes, blocks and settings by the sheet's own words,
    stories by ID."""

    tab: str
    count: int
    rows: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Own:
    blocks: list[Block]
    rows: dict[str, int]  # a tab → how many of its rows are written
    missing: list[Missing]


def _missing(tab: str, rows: list[str]) -> list[Missing]:
    return [Missing(tab, len(rows), rows[:NAMED])] if rows else []


def _log(sessions: list[Mapping[str, Any]]) -> Own:
    """Rows 5 to 604, oldest first. A, C to F and H; B, G and J on are his."""
    first = sessions[:LOG_ROWS]
    dates: Rows = [[day(s["date"])] for s in first]
    items: Rows = [[s["item"], s["type"], s["from"], s["to"]] for s in first]
    notes: Rows = [[s.get("note")] for s in first]
    blocks = [
        Block(LOG, LOG_FIRST, 0, LOG_ROWS, 1, dates),
        Block(LOG, LOG_FIRST, 2, LOG_ROWS, 4, items),
        Block(LOG, LOG_FIRST, 7, LOG_ROWS, 1, notes),
    ]
    over = len(sessions) - len(first)
    return Own(blocks, {LOG: len(first)}, [Missing(LOG, over)] if over else [])


def _volumes(volumes: list[Mapping[str, Any]], at: Anchors) -> Own:
    """Pages and Notes of the volumes he has reached. Go sends no pages of the others,
    so their rows keep what he typed."""
    blocks, missing, rows = [], [], 0
    for volume in volumes:
        pages, notes = volume.get("pages"), volume.get("notes")
        if pages is None and notes is None:
            continue
        row = at.volumes.get(volume["number"])
        if row is None:
            missing.append(f"Volume {volume['number']}")
            continue
        rows += 1
        if pages is not None:
            blocks.append(Block(VOLUMES, row, 1, 1, 1, [[pages]]))
        blocks.append(Block(VOLUMES, row, 6, 1, 1, [[notes]]))
    return Own(blocks, {VOLUMES: rows}, _missing(VOLUMES, missing))


def _timeline(timeline: Mapping[str, Any], at: Anchors) -> Own:
    """The days read per block, as text, and the lengths found by their words in K."""
    blocks, missing, rows = [], [], 0
    lengths = [(TOTAL, "Total days", timeline["days"])]
    for arc in timeline["arcs"]:
        lengths.append((arc["number"], f"Arc {arc['number']} length", arc["length"]))
        for block in arc["blocks"]:
            row = at.blocks.get(folded(block["name"]))
            if row is not None:
                blocks.append(Block(TIMELINE, row, 1, 1, 1, [[block.get("days")]]))
                rows += 1
            elif block.get("days"):
                missing.append(block["name"])
    for key, words, value in lengths:
        row = at.lengths.get(key)
        if row is None:
            missing.append(words)
            continue
        blocks.append(Block(TIMELINE, row, 11, 1, 1, [[value]]))
        rows += 1
    return Own(blocks, {TIMELINE: rows}, _missing(TIMELINE, missing))


def _side(stories: list[Mapping[str, Any]], at: Anchors) -> Own:
    """Status, Read Day, Days Taken and Pages / Day, only beside an App Id."""
    blocks, missing, rows = [], [], 0
    for story in stories:
        row = at.ids.get(story["id"])
        if row is None:
            missing.append(story["id"])
            continue
        reading = [story.get("readDay"), story.get("daysTaken"), number(story.get("pagesPerDay"))]
        blocks.append(Block(SIDE, row, 11, 1, 1, [[story["status"]]]))
        blocks.append(Block(SIDE, row, 14, 1, 3, [reading]))
        rows += 1
    return Own(blocks, {SIDE: rows}, _missing(SIDE, missing))


def own_tabs(data: Mapping[str, Any], at: Anchors) -> Own:
    parts = [
        _log(data["sessions"]),
        _volumes(data["volumes"], at),
        _timeline(data["timeline"], at),
        _side(data["stories"], at),
    ]
    return Own(
        [block for part in parts for block in part.blocks],
        {tab: rows for part in parts for tab, rows in part.rows.items()},
        [missing for part in parts for missing in part.missing],
    )


# --- App Ids ---------------------------------------------------------------------------


def taken(data: Mapping[str, Any], at: Anchors) -> dict[str, int]:
    """The rows Pull took (phase 72), by the story's ID: each found again by its name,
    once, and still without an App Id. A story that has its row is no longer one."""
    names = {story["id"]: folded(story["name"]) for story in data["stories"]}
    return {
        app_id: at.free[names[app_id]]
        for app_id in data["toLink"]
        if app_id not in at.ids and names.get(app_id) in at.free
    }


# --- Linking by name ---------------------------------------------------------------------


@dataclass(frozen=True)
class Links:
    """Sidecontent's App Ids, found by name. Rows are numbered as the sheet shows them."""

    blocks: list[Block]
    already: int  # rows that hold the right ID
    no_story: list[int]  # rows whose name is no story's
    twice: list[int]  # rows whose name stands twice, here or in the app
    no_row: list[str]  # stories without a row, by ID


def links(stories: list[Mapping[str, Any]], at: Anchors) -> Links:
    """Only an exact single match counts, without case and double spaces. A matched
    row's gen 1 number is replaced; every other row's X stays as it is."""
    by_name: dict[str, list[str]] = {}
    for story in stories:
        by_name.setdefault(folded(story["name"]), []).append(story["id"])
    names = [name for _, name in at.names]
    holds = {row: app_id for app_id, row in at.ids.items()}
    blocks, already, no_story, twice = [], 0, [], []
    linked = set()
    for row, name in at.names:
        ids = by_name.get(name, [])
        if not ids:
            no_story.append(row + 1)
        elif len(ids) > 1 or names.count(name) > 1:
            twice.append(row + 1)
        else:
            linked.add(ids[0])
            if holds.get(row) == ids[0]:
                already += 1
            else:
                blocks.append(Block(SIDE, row, 23, 1, 1, [[ids[0]]]))
    no_row = [story["id"] for story in stories if story["id"] not in linked]
    return Links(blocks, already, no_story, twice, no_row)
