"""The pass in a picture's address (phase 78, Part 3): Go's word that this session may see it."""

from __future__ import annotations

import pytest
from test_service import World, document, picture

from rezero_media.service import Response

FILE = "00000000-0000-4000-8000-000000000001"
UNTIL = 1798717200
PASS = "b83629dc3773e1a56dfef7796713143a9142541deda4f7978f4fe6c8d42d6b20"
"""Go's own test makes the same words (server/internal/views/pictures_test.go), from
test_service's KEY."""
SESSION = {"cookie": "other=1; __Host-rezero_session=made-up-session-token"}
QUERY = f"until={UNTIL}&pass={PASS}"


def shown() -> World:
    """One cover, the first file, a second before its pass ends; Go would refuse it."""
    world = World()
    assert document(world.upload("a.png", picture(), "cover"))["file"] == FILE
    world.gate.hidden.add(FILE)
    world.time = UNTIL - 1
    return world


def ask(world: World, query: str = QUERY, what: str = "/thumb", file: str = FILE) -> Response:
    return world.call("GET", f"/files/{file}{what}", headers=SESSION, query=query)


def test_a_good_pass_is_enough() -> None:
    world = shown()
    got = ask(world)
    assert got.status == 200
    assert got.headers["cache-control"] == "private, max-age=31536000, immutable"
    assert world.gate.asked == []


def test_hidden_again_it_is_refused_once_the_pass_is_too_old() -> None:
    world = shown()
    world.time = UNTIL
    assert ask(world).status == 404
    assert world.gate.asked == [FILE]


def test_an_old_pass_for_a_picture_still_shown_asks_go() -> None:
    world = shown()
    world.gate.hidden.clear()
    world.time = UNTIL + 86_400
    assert ask(world).status == 200
    assert world.gate.asked == [FILE]


@pytest.mark.parametrize(
    "query",
    [
        "",
        f"until={UNTIL}",
        f"pass={PASS}",
        f"until={UNTIL + 600}&pass={PASS}",
        f"until={UNTIL}&pass={PASS[:-1]}",
        f"until={UNTIL}&pass={'0' * 64}",
        f"until={UNTIL}&pass=%C3%A9",
        f"until=-1&pass={PASS}",
        f"until=%D9%A1&pass={PASS}",
    ],
)
def test_anything_else_decides_nothing(query: str) -> None:
    world = shown()
    assert ask(world, query).status == 404
    assert world.gate.asked == [FILE]


@pytest.mark.parametrize("cookie", ["", "__Host-rezero_session=", "__Host-rezero_session=another"])
def test_a_pass_is_one_sessions_own(cookie: str) -> None:
    world = shown()
    got = world.call("GET", f"/files/{FILE}/thumb", headers={"cookie": cookie}, query=QUERY)
    assert got.status == 404
    assert world.gate.asked == [FILE]


def test_a_pass_is_for_one_picture_and_its_small_copy_only() -> None:
    world = shown()
    other = str(document(world.upload("b.png", picture(300, 400), "cover"))["file"])
    world.gate.hidden.add(other)
    assert ask(world, file=other).status == 404
    assert ask(world, what="").status == 404
    assert ask(world, what="/status").status == 404
    assert world.gate.asked == [other, FILE, FILE]


def test_without_a_pass_the_browser_asks_every_time() -> None:
    world = shown()
    world.gate.hidden.clear()
    assert ask(world, "").headers["cache-control"] == "private, no-cache"
