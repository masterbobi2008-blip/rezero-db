"""The kept database connections, with made-up ones."""

from __future__ import annotations

from typing import Any

import psycopg
import pytest

from rezero_media import db


class Connection:
    def __init__(self) -> None:
        self.closed = False
        self.asked = 0
        self.broken = False

    def execute(self, sql: bytes, values: tuple[object, ...]) -> Connection:
        self.asked += 1
        if self.broken:
            raise psycopg.OperationalError
        return self

    def fetchone(self) -> tuple[object, ...]:
        return ("an id",)

    def close(self) -> None:
        self.closed = True


@pytest.fixture
def opened(monkeypatch: pytest.MonkeyPatch) -> list[Connection]:
    made: list[Connection] = []

    def connect(*_: object, **__: object) -> Any:
        made.append(Connection())
        return made[-1]

    monkeypatch.setattr(psycopg, "connect", connect)
    monkeypatch.setattr(db, "_LINES", db._Lines())
    return made


def test_a_connection_is_used_again(opened: list[Connection]) -> None:
    for _ in range(3):  # a Files is made anew for every request
        db.Files("one")._one("SELECT 1", ())
    assert [c.asked for c in opened] == [3]
    db.Files("two")._one("SELECT 1", ())
    assert len(opened) == 2


def test_one_closed_while_it_waited_is_replaced(opened: list[Connection]) -> None:
    db.Files("one")._one("SELECT 1", ())
    opened[0].broken = True
    assert db.Files("one")._one("SELECT 1", ()) == ("an id",)
    assert opened[0].closed
    assert len(opened) == 2


def test_an_idle_one_is_not_trusted_for_long(
    opened: list[Connection], monkeypatch: pytest.MonkeyPatch
) -> None:
    db.Files("one")._one("SELECT 1", ())
    monkeypatch.setattr(db, "_IDLE_SECONDS", 0.0)
    db.Files("one")._one("SELECT 1", ())
    assert opened[0].closed
    assert len(opened) == 2


def test_a_connection_that_hangs_is_tried_again(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(db, "_LINES", db._Lines())
    tries: list[int] = []

    def connect(*_: object, **__: object) -> Any:
        tries.append(1)
        if len(tries) < 3:
            raise psycopg.OperationalError
        return Connection()

    monkeypatch.setattr(psycopg, "connect", connect)
    assert db.Files("one")._one("SELECT 1", ()) == ("an id",)
    assert len(tries) == 3
