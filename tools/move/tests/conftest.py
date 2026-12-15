"""Shared pieces for the move tool's tests: a made-up gen-1 backup in a temp folder."""

from __future__ import annotations

import copy
import itertools
import uuid
import zipfile
from collections.abc import Callable, Iterator
from pathlib import Path

import pytest

from rezero_move import blob, fake, pipeline, seeds
from rezero_move.plan import Plan
from rezero_move.report import Report
from rezero_move.seeds import Seeds

from . import fakeblob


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


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> Iterator[fakeblob.FakeBlob]:
    """A made-up Blob store, and the environment that points the tool at it."""
    with fakeblob.serving() as served:
        monkeypatch.setenv(blob.TOKEN_VARIABLE, served.token)
        monkeypatch.setattr(blob, "BASE_URL", served.url)
        yield served


def replace_in_zip(path: Path, entry: str, data: bytes | None) -> None:
    """Rewrites a zip with one entry changed (None takes it out)."""
    with zipfile.ZipFile(path) as old:
        kept = {n: old.read(n) for n in old.namelist() if n != entry}
    if data is not None:
        kept[entry] = data
    with zipfile.ZipFile(path, "w") as new:
        for name, content in kept.items():
            new.writestr(name, content)
