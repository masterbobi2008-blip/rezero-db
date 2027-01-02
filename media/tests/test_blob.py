"""The Blob store's calls against a made-up store on this machine that loses connections."""

from __future__ import annotations

import http.client
import json
import ssl
import threading
import urllib.parse
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from test_service import World, document, picture, raw
from test_spines import Linked

from rezero_media import blob, spines
from rezero_media.blob import PAUSES, Blob, BlobError, Lines, UnreachableError
from rezero_media.service import Service

TOKEN = "vercel_blob_rw_StoreId123_madeupsecret"
DATA = b"made-up bytes " * 1000


class Shop(ThreadingHTTPServer):
    """A made-up store. ``faults`` says what goes wrong with the next requests, in order."""

    daemon_threads = True

    def __init__(self) -> None:
        super().__init__(("127.0.0.1", 0), Handler)
        self.files: dict[str, bytes] = {}
        self.faults: list[str] = []
        self.asked: list[str] = []

    def handle_error(self, request: object, client_address: object) -> None:
        pass  # the client hung up: that is what these tests are about


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server: Shop

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        pass

    def answer(self, status: int, data: bytes, cut: bool = False) -> None:
        self.send_response(status)
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data[: len(data) // 2] if cut else data)
        self.close_connection = self.close_connection or cut

    def _handle(self) -> None:
        body = self.rfile.read(int(self.headers.get("content-length", 0)))
        shop = self.server
        shop.asked.append(self.command)
        fault = shop.faults.pop(0) if shop.faults else ""
        where = urllib.parse.urlsplit(self.path)
        query = urllib.parse.parse_qs(where.query)
        if fault == "drop":
            self.close_connection = True
        elif fault.isdigit():
            self.answer(int(fault), b"{}")
        elif self.command == "PUT":
            name = query["pathname"][0]
            taken = name in shop.files
            shop.files.setdefault(name, body)
            if fault == "stored, then lost":
                self.close_connection = True
            else:
                self.answer(400 if taken else 200, b"{}")
        elif where.path.startswith("/api/blob") and "url" not in query:
            sizes = [{"size": len(data)} for data in shop.files.values()]
            self.answer(200, json.dumps({"blobs": sizes, "hasMore": False}).encode())
        elif where.path.startswith("/api/blob"):
            found = shop.files.get(query["url"][0])
            size = b"{}" if found is None else json.dumps({"size": len(found)}).encode()
            self.answer(404 if found is None else 200, size)
        else:
            found = shop.files.get(urllib.parse.unquote(where.path[1:]))
            self.answer(404 if found is None else 200, found or b"", cut=fault == "cut")

    do_GET = do_PUT = do_POST = _handle  # noqa: N815 - the names http.server asks for


class Net:
    """The way to the made-up store: which connections fail to open, and what was waited."""

    def __init__(self, shop: Shop) -> None:
        self.shop = shop
        self.time = 0.0
        self.waits: list[float] = []
        self.dials = 0
        self.closed = 0  # how many of the next connections don't open
        self.hangs = 0.0  # how long each of those takes to say so

    def dial(self, host: str, seconds: float) -> http.client.HTTPConnection:
        self.dials += 1
        if self.closed > 0:
            self.closed -= 1
            self.time += min(self.hangs, seconds)
            raise TimeoutError
        port = self.shop.server_address[1]
        connection = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        connection.connect()
        return connection

    def pause(self, seconds: float) -> None:
        self.waits.append(seconds)
        self.time += seconds

    def blob(self) -> Blob:
        return Blob(TOKEN, Lines(self.dial, self.pause, lambda: self.time))


@pytest.fixture
def net() -> Iterator[Net]:
    shop = Shop()
    threading.Thread(target=shop.serve_forever, args=(0.01,), daemon=True).start()
    yield Net(shop)
    shop.shutdown()
    shop.server_close()


def test_a_store_that_fails_once_is_asked_again(net: Net) -> None:
    net.shop.files["a"] = DATA
    net.closed = 1
    assert net.blob().read("a", 10**6) == DATA
    assert net.waits == [PAUSES[0]]
    assert net.dials == 2


@pytest.mark.parametrize("fault", ["drop", "cut"])
def test_an_answer_that_breaks_off_is_asked_for_again(net: Net, fault: str) -> None:
    net.shop.files["a"] = DATA
    net.shop.faults = [fault]
    assert net.blob().read("a", 10**6) == DATA
    assert net.shop.asked == ["GET", "GET"]


def test_a_store_that_always_fails_stops_after_a_few_tries(net: Net) -> None:
    net.closed = 1000
    with pytest.raises(UnreachableError, match=r"blob\.unreachable step=connect") as caught:
        net.blob().read("a", 10)
    assert net.waits == list(PAUSES)
    assert "madeupsecret" not in str(caught.value)


def test_a_page_never_waits_long(net: Net) -> None:
    net.closed, net.hangs = 1000, 1000.0
    with pytest.raises(UnreachableError):
        net.blob().stream("a")
    assert net.time <= 15


@pytest.mark.parametrize("status", ["403", "429", "500", "503"])
def test_an_answer_is_never_asked_for_again(net: Net, status: str) -> None:
    net.shop.faults = [status]
    with pytest.raises(BlobError, match=f"blob.http_{status}"):
        net.blob().read("a", 10)
    assert (net.shop.asked, net.waits) == (["GET"], [])


def test_a_missing_file_is_asked_for_once(net: Net) -> None:
    assert net.blob().read("a", 10) is None
    assert net.blob().stream("a") is None
    assert not net.blob().exists("a")
    assert (net.shop.asked, net.waits) == (["GET"] * 3, [])


def test_one_connection_carries_many_pictures(net: Net) -> None:
    net.shop.files["a"] = DATA
    store = net.blob()
    for _ in range(5):
        assert store.read("a", 10**6) == DATA
        found = store.stream("a")
        assert found is not None
        assert b"".join(found[1]) == DATA
    assert net.dials == 1
    net.time += 60  # idle too long: not trusted any more
    assert store.read("a", 10**6) == DATA
    assert net.dials == 2


def test_a_kept_connection_the_store_closed_costs_no_wait(net: Net) -> None:
    net.shop.files["a"] = DATA
    store = net.blob()
    assert store.read("a", 10**6) == DATA
    net.shop.faults = ["drop"]
    assert store.read("a", 10**6) == DATA
    assert (net.waits, net.dials) == ([], 2)


def test_a_file_that_breaks_off_on_its_way_out_is_not_passed_as_whole(net: Net) -> None:
    net.shop.files["a"] = DATA
    net.shop.faults = ["cut"]
    found = net.blob().stream("a")
    assert found is not None
    with pytest.raises(UnreachableError, match="step=body"):
        b"".join(found[1])


def test_a_long_file_is_cut(net: Net) -> None:
    net.shop.files["a"] = DATA
    assert net.blob().read("a", 10) == DATA[:11]


@pytest.mark.parametrize("fault", ["drop", "stored, then lost"])
def test_a_file_put_again_is_stored_once(net: Net, fault: str) -> None:
    net.shop.faults = [fault]
    net.blob().put("up/a.png", DATA, "image/png")
    assert net.shop.files == {"up/a.png": DATA}


def test_a_name_that_holds_another_file_is_refused(net: Net) -> None:
    net.shop.files["up/a.png"] = b"other"
    with pytest.raises(BlobError, match=r"blob\.http_400"):
        net.blob().put("up/a.png", DATA, "image/png")
    assert net.shop.files == {"up/a.png": b"other"}


def test_a_wrong_certificate_is_not_tried_again(net: Net) -> None:
    def dial(host: str, seconds: float) -> http.client.HTTPConnection:
        net.dials += 1
        raise ssl.SSLCertVerificationError

    with pytest.raises(BlobError, match=r"blob\.bad_certificate"):
        Blob(TOKEN, Lines(dial, net.pause, lambda: net.time)).read("a", 10)
    assert net.dials == 1


def test_the_opening_message_fits_in_one_packet_and_the_certificate_is_checked() -> None:
    context = blob._context()
    assert context.verify_mode is ssl.CERT_REQUIRED
    assert context.check_hostname
    sent = ssl.MemoryBIO()
    side = context.wrap_bio(ssl.MemoryBIO(), sent, server_hostname="a" * 60 + ".test")
    with pytest.raises(ssl.SSLWantReadError):
        side.do_handshake()
    assert len(sent.read()) < 1200


def served(net: Net) -> tuple[World, str]:
    """The service with the made-up store behind it, and one cover in it."""
    world = World()
    world.service = Service(net.blob(), world.records, world.gate, "k" * 40)
    return world, world.service.keep("cover", "", picture())


def test_a_picture_comes_through_a_bad_moment(net: Net) -> None:
    world, file_id = served(net)
    net.shop.faults = ["drop", "drop"]
    shown = world.call("GET", f"/files/{file_id}/thumb")
    assert (shown.status, shown.headers["content-type"]) == (200, "image/webp")
    assert raw(shown)[:4] == b"RIFF"


def test_a_hidden_cover_asks_the_store_nothing(net: Net) -> None:
    world, file_id = served(net)
    world.gate.hidden.add(file_id)
    net.shop.asked.clear()
    assert world.call("GET", f"/files/{file_id}/thumb").status == 404
    assert net.shop.asked == []


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    for number in (1, 2, 3):
        (tmp_path / f"{number}.png").write_bytes(picture(80 + number, 900))
    return tmp_path


def test_the_import_goes_on_past_a_bad_moment(
    net: Net, folder: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    world, linked, waits = World(), Linked(), list[float]()
    world.service = Service(net.blob(), world.records, world.gate, "k" * 40)
    net.closed = len(PAUSES) + 1  # all the first picture's tries
    assert spines.run(folder, lambda: (world.service, linked), waits.append) == 0
    assert set(linked.files) == {"Volume 1", "Volume 2", "Volume 3"}
    assert len(net.shop.files) == 3
    assert waits == [spines.ROUNDS[0]]
    assert "Volume 1: the file store couldn't be reached." in capsys.readouterr().out


def test_a_picture_whose_answer_was_lost_in_every_try_is_stored_once(
    net: Net, folder: Path
) -> None:
    world, linked = World(), Linked()
    world.service = Service(net.blob(), world.records, world.gate, "k" * 40)
    # Its size check gets through; then the store takes the file and every answer is lost.
    net.shop.faults = ["", "stored, then lost", *["drop"] * (len(PAUSES) + 1)]
    assert spines.run(folder, lambda: (world.service, linked), lambda _: None) == 0
    assert set(linked.files) == {"Volume 1", "Volume 2", "Volume 3"}
    assert len(net.shop.files) == 3


def test_an_import_that_stopped_carries_on(
    net: Net, folder: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    world, linked = World(), Linked()
    world.service = Service(net.blob(), world.records, world.gate, "k" * 40)
    net.closed = 1000
    assert spines.run(folder, lambda: (world.service, linked), lambda _: None) == 1
    assert "Not in yet: 3. Run it again" in capsys.readouterr().out
    net.closed = 0
    assert spines.run(folder, lambda: (world.service, linked), lambda _: None) == 0
    assert set(linked.files) == {"Volume 1", "Volume 2", "Volume 3"}
    assert document(world.call("GET", f"/files/{linked.files['Volume 1']}/status")) == {
        "missing": False
    }
