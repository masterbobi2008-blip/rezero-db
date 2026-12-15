"""Shared pieces for the move tool's tests: a made-up gen-1 backup in a temp folder."""

from __future__ import annotations

import copy
import itertools
import uuid
from collections.abc import Callable
from pathlib import Path

import pytest

from rezero_move import fake, pipeline, seeds
from rezero_move.plan import Plan
from rezero_move.report import Report
from rezero_move.seeds import Seeds


def counter_ids() -> Callable[[], uuid.UUID]:
    """IDs that count up, so two runs make the same rows."""
    numbers = itertools.count(1)
    return lambda: uuid.UUID(int=next(numbers))


@pytest.fixture
def world() -> fake.World:
    """A fresh copy of the made-up tables, to change and write."""
    built, _ = fake.make_world()
    return copy.deepcopy(built)


@pytest.fixture
def canaries() -> list[str]:
    _, marks = fake.make_world()
    return marks


@pytest.fixture
def backup(tmp_path: Path, world: fake.World) -> Path:
    """A folder holding the made-up zip and Excel download."""
    folder = tmp_path / "gen1"
    fake.write_backup(folder, world)
    return folder


def write(tmp_path: Path, world: fake.World, name: str = "changed") -> Path:
    """Writes a changed world and returns its folder."""
    folder = tmp_path / name
    fake.write_backup(folder, world)
    return folder


def translate_folder(
    folder: Path, new_id: Callable[[], uuid.UUID] | None = None
) -> tuple[Plan, Report, Seeds]:
    """Reads a folder and translates it against the standard seeds."""
    given = seeds.standard(new_id or counter_ids())
    plan, report = pipeline.plan_and_report(
        pipeline.read_inputs(folder), given, new_id or counter_ids()
    )
    assert plan is not None, report.error
    return plan, report, given
