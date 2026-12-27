"""A cover from a link: what is fetched, what never is, and what comes back (phase 39)."""

from __future__ import annotations

import http.client
import io
import socket
import time
from collections.abc import Callable

import pytest
from PIL import Image
from test_service import PDF, World, document, picture

from rezero_media import checks, fetch
from rezero_media.service import ALLOWANCE_BYTES

PUBLIC = "93.184.216.34"


@pytest.mark.parametrize(
    ("address", "public"),
    [
        (PUBLIC, True),
        ("2606:2800:220:1:248:1893:25c8:1946", True),
        ("127.0.0.1", False),
        ("0.0.0.0", False),  # noqa: S104 - an address to refuse
        ("10.1.2.3", False),
        ("172.16.0.1", False),
        ("192.168.1.1", False),
        ("169.254.169.254", False),
        ("100.64.0.1", False),
        ("192.0.2.1", False),
        ("198.18.0.1", False),
        ("224.0.0.1", False),
        ("240.0.0.1", False),
        ("255.255.255.255", False),
        ("::1", False),
        ("::", False),
        ("fc00::1", False),
        ("fe80::1", False),
        ("fe80::1%eth0", False),
        ("ff02::1", False),
        ("::ffff:127.0.0.1", False),
        ("::ffff:169.254.169.254", False),
        ("64:ff9b::7f00:1", False),
        ("2002:7f00:1::", False),
        ("2001:0:0:0:0:0:0:1", False),
        ("not an address", False),
    ],
)
def test_only_the_open_internet_is_public(address: str, public: bool) -> None:
    assert fetch.is_public(address) is public


class Web:
    """A made-up internet: names, addresses and answers, and what was asked."""

    def __init__(self, answers: dict[str, tuple[int, str, bytes]] | None = None) -> None:
        self.answers = answers or {}
        self.names: dict[str, list[str]] = {}
        self.asked: list[str] = []

    def resolve(self, host: str) -> list[str]:
        return self.names.get(host, [PUBLIC])

    def get(
        self, address: str, host: str, path: str, deadline: float, limit: int
    ) -> tuple[int, str, bytes]:
        assert fetch.is_public(address)
        link = f"https://{host}{path}"
        self.asked.append(link)
        status, where, data = self.answers.get(link, (404, "", b""))
        if len(data) > limit:
            raise fetch.TooBigError
        return status, where, data

    def fetch(self, link: str, limit: int = checks.LIMITS["cover"]) -> bytes:
        return fetch.fetch(link, limit, self.resolve, self.get)


@pytest.mark.parametrize(
    ("link", "words"),
    [
        ("http://pictures.test/a.png", fetch.NOT_HTTPS),
        ("ftp://pictures.test/a.png", fetch.NOT_HTTPS),
        ("file:///etc/passwd", fetch.NOT_HTTPS),
        ("pictures.test/a.png", fetch.NOT_HTTPS),
        ("", fetch.NOT_HTTPS),
        ("https://", fetch.NOT_FETCHED),
        ("https://pictures.test:8443/a.png", fetch.NOT_FETCHED),
        ("https://pictures.test:nine/a.png", fetch.NOT_FETCHED),
        ("https://user:word@pictures.test/a.png", fetch.NOT_FETCHED),
        ("https://pictures.test/a\r\nhost: b", fetch.NOT_FETCHED),
        ("https://[::1", fetch.NOT_FETCHED),
        ("https://pictures.test/" + "a" * 3000, fetch.NOT_FETCHED),
    ],
)
def test_a_link_that_is_never_asked(link: str, words: str) -> None:
    web = Web()
    with pytest.raises(fetch.RefusedError) as refused:
        web.fetch(link)
    assert refused.value.words == words
    assert web.asked == []


@pytest.mark.parametrize("found", [[], ["10.0.0.1"], [PUBLIC, "127.0.0.1"], ["::1"]])
def test_a_name_that_isnt_only_public_is_never_asked(found: list[str]) -> None:
    web = Web()
    web.names["pictures.test"] = found
    with pytest.raises(fetch.RefusedError, match="couldn't be fetched"):
        web.fetch("https://pictures.test/a.png")
    assert web.asked == []


def test_redirects_are_followed_three_times_and_checked_each_time() -> None:
    steps: dict[str, tuple[int, str, bytes]] = {
        "https://a.test/1": (302, "/2", b""),
        "https://a.test/2": (301, "https://b.test/3", b""),
        "https://b.test/3": (307, "//c.test/4", b""),
        "https://c.test/4": (200, "", b"picture"),
        "https://a.test/0": (302, "/1", b""),
        "https://a.test/plain": (302, "http://b.test/3", b""),
        "https://a.test/near": (302, "https://near.test/", b""),
        "https://a.test/nowhere": (302, "", b""),
    }
    web = Web(steps)
    web.names["near.test"] = ["192.168.0.1"]
    assert web.fetch("https://a.test/1") == b"picture"
    for link in ("https://a.test/0", "https://a.test/near", "https://a.test/nowhere"):
        with pytest.raises(fetch.RefusedError, match="couldn't be fetched"):
            web.fetch(link)
    with pytest.raises(fetch.RefusedError, match="https"):
        web.fetch("https://a.test/plain")
    assert not any("near.test" in link or link.startswith("http:") for link in web.asked)


@pytest.mark.parametrize(
    "error", [OSError("their words"), http.client.BadStatusLine("their words"), TimeoutError()]
)
def test_the_other_sites_words_never_come_out(error: Exception) -> None:
    def broken(*_: object) -> tuple[int, str, bytes]:
        raise error

    with pytest.raises(fetch.RefusedError) as refused:
        fetch.fetch("https://a.test/", 10, lambda _: [PUBLIC], broken)
    assert str(refused.value) == fetch.NOT_FETCHED


class Answer:
    def __init__(self, status: int, headers: dict[str, str], data: bytes) -> None:
        self.status, self.headers, self.data = status, headers, io.BytesIO(data)

    def getheader(self, name: str, other: str) -> str:
        return self.headers.get(name, other)

    def read1(self, size: int) -> bytes:
        return self.data.read(size)


def test_reading_stops_at_the_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    sent: dict[str, str] = {}
    answer = Answer(200, {}, b"x" * 11)
    monkeypatch.setattr(
        fetch._To, "request", lambda self, method, path, headers: sent.update(headers)
    )
    monkeypatch.setattr(fetch._To, "getresponse", lambda self: answer)
    later = time.monotonic() + 60
    with pytest.raises(fetch.TooBigError):
        fetch._get(PUBLIC, "a.test", "/", later, 10)
    assert "cookie" not in sent and "authorization" not in sent
    answer = Answer(200, {"content-length": "11"}, b"")
    with pytest.raises(fetch.TooBigError):
        fetch._get(PUBLIC, "a.test", "/", later, 10)
    answer = Answer(200, {}, b"x" * 10)
    assert fetch._get(PUBLIC, "a.test", "/", later, 10) == (200, "", b"x" * 10)
    answer = Answer(200, {}, b"x" * 10)
    with pytest.raises(TimeoutError):
        fetch._get(PUBLIC, "a.test", "/", 0, 10)
    answer = Answer(500, {}, b"their words")
    assert fetch._get(PUBLIC, "a.test", "/", later, 10) == (500, "", b"")
    answer = Answer(302, {"location": "/b", "set-cookie": "x"}, b"their words")
    assert fetch._get(PUBLIC, "a.test", "/", later, 10) == (302, "/b", b"")


def test_the_connection_goes_to_the_checked_address(monkeypatch: pytest.MonkeyPatch) -> None:
    asked = []

    def connect(where: tuple[str, int], timeout: float) -> socket.socket:
        asked.append(where)
        raise OSError("no network in a test")

    monkeypatch.setattr(socket, "create_connection", connect)
    with pytest.raises(fetch.RefusedError):
        fetch.fetch("https://name.test/a", 10, lambda _: [PUBLIC])
    assert asked == [(PUBLIC, 443)]


# The route


def linked(data: bytes | Exception) -> tuple[World, Callable[[], tuple[int, dict[str, object]]]]:
    world = World()

    def get(link: str, limit: int) -> bytes:
        assert limit == checks.LIMITS["cover"]
        if isinstance(data, Exception):
            raise data
        return data

    world.service._get = get

    def ask() -> tuple[int, dict[str, object]]:
        response = world.call("POST", "/links", {"url": "https://a.test/what it shows.png"})
        return response.status, document(response)

    return world, ask


def test_a_cover_from_a_link_is_kept_like_an_upload() -> None:
    world, ask = linked(picture(kind="JPEG"))
    status, first = ask()
    assert status == 200
    row = world.records.rows[0]
    assert (row.purpose, row.name, row.content_type) == ("cover", "cover.jpg", "image/jpeg")
    assert list(world.store.files) == [row.storage_key]
    assert row.storage_key.startswith("up/")
    assert ask() == (200, first)
    assert len(world.records.rows) == len(world.store.files) == 1


def gif() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (60, 90)).save(out, "GIF")
    return out.getvalue()


@pytest.mark.parametrize(
    ("data", "words"),
    [
        (gif(), checks.WRONG_LINK),
        (b"<!doctype html><title>their words</title>", checks.WRONG_LINK),
        (b"<svg xmlns='http://www.w3.org/2000/svg'/>", checks.WRONG_LINK),
        (PDF, checks.WRONG_LINK),
        (picture()[:60], checks.WRONG_LINK),
        (b"", checks.WRONG_LINK),
        (fetch.TooBigError(), checks.TOO_BIG["cover"]),
        (fetch.RefusedError(fetch.NOT_FETCHED), fetch.NOT_FETCHED),
    ],
)
def test_what_a_link_may_not_open(data: bytes | Exception, words: str) -> None:
    world, ask = linked(data)
    status, answer = ask()
    assert status == 422
    assert answer["detail"] == words
    assert world.store.files == {} and world.records.rows == []


def test_a_link_needs_the_sign_in_and_this_site() -> None:
    world, _ = linked(AssertionError("asked"))
    body = {"url": "https://a.test/"}
    other = world.call("POST", "/links", body, {"sec-fetch-site": "cross-site"})
    assert other.status == 403
    world.gate.session = False
    assert world.call("POST", "/links", body).status == 401


@pytest.mark.parametrize("body", [{}, {"url": 5}, [], "text", None])
def test_a_body_that_isnt_a_link(body: object) -> None:
    world, _ = linked(AssertionError("asked"))
    assert world.call("POST", "/links", body).status == 422


def test_a_full_store_takes_nothing() -> None:
    world, ask = linked(picture())
    world.store.extra_bytes = ALLOWANCE_BYTES
    assert ask()[0] == 422
    assert world.store.files == {}
