"""The backups' own way to the private store (phase 73), against a made-up one."""

from __future__ import annotations

import http.client
import json
import threading
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import pytest

from rezero_jobs.blob import Blob, BlobError

TOKEN = "vercel_blob_rw_madeupstore_0123456789"
NAME = "backups/dev/20261230T230512Z-daily.zip"


class Server(BaseHTTPRequestHandler):
    files: dict[str, bytes]
    lose: int  # so many answers are lost after the work is done
    asked: list[str]

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        """Quiet."""

    def _say(self, status: int, body: bytes = b"{}") -> None:
        if type(self).lose > 0:
            type(self).lose -= 1
            self.connection.close()
            return
        self.send_response(status)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self) -> bytes:
        return self.rfile.read(int(self.headers.get("content-length", 0)))

    def do_GET(self) -> None:
        self.asked.append(self.path)
        assert self.headers["authorization"] == f"Bearer {TOKEN}"
        if not self.path.startswith("/api/blob"):
            data = self.files.get(self.path[1:])
            self._say(404 if data is None else 200, data or b"{}")
            return
        names = sorted(self.files)
        start = int(self.path.partition("cursor=")[2] or 0)
        page = names[start : start + 2]
        more = start + 2 < len(names)
        blobs = [{"pathname": one, "size": len(self.files[one])} for one in page]
        self._say(
            200,
            json.dumps({"blobs": blobs, "hasMore": more, "cursor": str(start + 2)}).encode(),
        )

    def do_PUT(self) -> None:
        data = self._body()
        assert self.headers["x-vercel-blob-access"] == "private"
        assert self.headers["x-allow-overwrite"] == "0"
        name = self.path.partition("pathname=")[2].replace("%2F", "/")
        if name in self.files:
            self._say(400)
            return
        self.files[name] = data
        self._say(200)

    def do_POST(self) -> None:
        for name in json.loads(self._body())["urls"]:
            self.files.pop(name, None)
        self._say(200)


@pytest.fixture
def server() -> Iterator[ThreadingHTTPServer]:
    Server.files, Server.lose, Server.asked = {}, 0, []
    with ThreadingHTTPServer(("127.0.0.1", 0), Server) as running:
        threading.Thread(target=running.serve_forever, daemon=True).start()
        yield running
        running.shutdown()


@pytest.fixture
def blob(server: ThreadingHTTPServer) -> Blob:
    def dial(host: str) -> http.client.HTTPConnection:
        assert host in {"vercel.com", "madeupstore.private.blob.vercel-storage.com"}
        return http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=5)

    return Blob(TOKEN, dial, pause=lambda _: None)


def test_put_list_stream_and_delete(blob: Blob) -> None:
    for name in (NAME, "gen1/cover/a.jpg", "up/b"):
        blob.put(name, name.encode())
    assert blob.sizes() == {one: len(one) for one in (NAME, "gen1/cover/a.jpg", "up/b")}
    assert len(Server.asked) == 2  # two pages
    found = blob.stream(NAME)
    assert found is not None
    assert (found[0], b"".join(found[1])) == (len(NAME), NAME.encode())
    blob.delete(NAME)
    assert NAME not in blob.sizes()
    assert blob.stream(NAME) is None


def test_a_lost_answer_is_tried_again(blob: Blob) -> None:
    Server.lose = 2
    blob.put(NAME, b"once")  # the second try is refused: it had arrived
    assert Server.files == {NAME: b"once"}
    Server.lose = 9
    with pytest.raises(BlobError, match=r"^blob\.unreachable$"):
        blob.sizes()


def test_nothing_is_overwritten(blob: Blob) -> None:
    blob.put(NAME, b"the first")
    with pytest.raises(BlobError, match=r"^blob\.http_400$"):
        blob.put(NAME, b"another one")
    assert Server.files == {NAME: b"the first"}


def test_the_token_never_shows(blob: Blob) -> None:
    assert TOKEN not in repr(blob)
    for bad in ("", "vercel_blob_rw_", "something else"):
        with pytest.raises(BlobError, match=r"^blob\.bad_token$"):
            Blob(bad)
