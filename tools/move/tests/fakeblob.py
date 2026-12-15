"""A made-up Blob store on the laptop's own loopback address, for the tests (phase 22).

It answers the two calls the tool makes (list and put) the way Vercel's SDK
describes them, keeps what it is given in memory, and remembers every call
(method, path, headers) so a test can check what was sent. It can be told to
answer the next calls with an error. Nothing here is real: the token, the store
and the file bytes are all made up.
"""

from __future__ import annotations

import json
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

TOKEN = "vercel_blob_rw_teststore_madeUpSecret"


class FakeBlob:
    """The store's state: its blobs, the calls made, and answers queued to fail."""

    def __init__(self, token: str = TOKEN) -> None:
        self.token = token
        self.blobs: dict[str, bytes] = {}
        self.types: dict[str, str] = {}
        self.calls: list[tuple[str, str, dict[str, str]]] = []
        self.failures: list[tuple[int, str, dict[str, str]]] = []  # (status, body, headers)
        self.page_size = 1000
        self.url = ""

    @property
    def puts(self) -> int:
        return sum(1 for method, _, _ in self.calls if method == "PUT")

    def handler(self) -> type[BaseHTTPRequestHandler]:
        store = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: object) -> None:  # noqa: A002
                return  # silent

            def _send(self, status: int, body: str, extra: dict[str, str] | None = None) -> None:
                data = body.encode()
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                for name, value in (extra or {}).items():
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(data)

            def _common(self) -> tuple[str, dict[str, list[str]]] | None:
                parts = urlsplit(self.path)
                headers = {k.lower(): v for k, v in self.headers.items()}
                store.calls.append((self.command, self.path, headers))
                if store.failures:
                    status, body, extra = store.failures.pop(0)
                    self._send(status, body, extra)
                    return None
                if headers.get("authorization") != f"Bearer {store.token}":
                    self._send(403, json.dumps({"error": {"code": "forbidden", "message": "no"}}))
                    return None
                return parts.path, parse_qs(parts.query)

            def do_GET(self) -> None:
                found = self._common()
                if found is None:
                    return
                _, query = found
                names = sorted(store.blobs)
                start = int(query.get("cursor", ["0"])[0])
                size = min(int(query.get("limit", ["1000"])[0]), store.page_size)
                chunk = names[start : start + size]
                more = start + size < len(names)
                self._send(
                    200,
                    json.dumps(
                        {
                            "blobs": [
                                {"pathname": n, "size": len(store.blobs[n]), "url": "x"}
                                for n in chunk
                            ],
                            "cursor": str(start + size) if more else None,
                            "hasMore": more,
                        }
                    ),
                )

            def do_PUT(self) -> None:
                length = int(self.headers.get("content-length", "0"))
                body = self.rfile.read(length)
                found = self._common()
                if found is None:
                    return
                _, query = found
                pathname = query["pathname"][0]
                overwrite = self.headers.get("x-allow-overwrite") == "1"
                if pathname in store.blobs and not overwrite:
                    self._send(
                        400, json.dumps({"error": {"code": "bad_request", "message": "exists"}})
                    )
                    return
                store.blobs[pathname] = body
                store.types[pathname] = self.headers.get("x-content-type", "")
                self._send(200, json.dumps({"pathname": pathname, "url": "x", "downloadUrl": "x"}))

        return Handler


@contextmanager
def serving(store: FakeBlob | None = None) -> Iterator[FakeBlob]:
    """Runs the fake store until the block ends; ``store.url`` is its address."""
    store = store or FakeBlob()
    server = ThreadingHTTPServer(("127.0.0.1", 0), store.handler())
    store.url = f"http://127.0.0.1:{server.server_address[1]}/api/blob"
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield store
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
