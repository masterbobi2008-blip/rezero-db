"""The private Vercel Blob store (D6 DB3), over plain HTTP.

The calls are the ones Vercel's own SDK makes (API version 13); Vercel documents
the SDK, not these addresses, so if a call stops working this is the one file to
look at (the move tool has its own copy of ``put`` and ``list``).

* The read-write token comes from the environment only and is never printed,
  logged or put in an error. An error is a short code.
* A browser never gets it: it gets a token for one name, one type and one size
  (``client_token``), made the way the SDK makes it.
* No redirect is followed, so a token can't be handed to another host.
* **A lost connection is tried again** (phase 45.1), an answer never is: ``_ask``.
  Setting up a new connection to Vercel hung at times from the laptop: the line opened,
  then its TLS handshake got no reply. It was the size of the opening message (``_context``).
  A connection also gets few seconds to open and is used again for the next picture.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import http.client
import json
import ssl
import threading
import time
import urllib.parse
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass
from functools import cache

API_HOST = "vercel.com"
API_PATH = "/api/blob"
API_VERSION = "13"
_CHUNK = 256 * 1024
_PAGES_AT_MOST = 100

_CONNECT_SECONDS = 3.0
"""A connection opens in a tenth of a second, or it hangs."""
PAUSES = (0.25, 0.75, 1.5)
"""Before the second, third and fourth try."""
_IDLE_SECONDS = 20.0
_IDLE_AT_MOST = 8


@dataclass(frozen=True)
class _Patience:
    """Seconds: for an answer on a kept connection and on a new one, and for all tries."""

    kept: float
    answer: float
    total: float


_READING = _Patience(kept=4, answer=10, total=15)  # a page waits for it
_WRITING = _Patience(kept=30, answer=30, total=60)  # up to 10 MB have to go up first


class BlobError(Exception):
    """A short code only: never the answer's text, never the token."""


class UnreachableError(BlobError):
    """The store gave no answer, after every try. ``step`` says where the last one ended."""

    def __init__(self, step: str) -> None:
        super().__init__(f"blob.unreachable step={step}")


@cache
def _context() -> ssl.SSLContext:
    """Python's own settings, but for an opening message that fits in one packet.

    With the post-quantum key Python offers by itself it is 1,555 bytes, two packets, and from
    the laptop 21 of 414 such connections hung; without it it is 517 bytes, and 0 of 414 did
    (28 Dec 2026, taking turns). The certificate is checked just the same.
    """
    context = ssl.create_default_context()
    context.set_alpn_protocols(["http/1.1"])
    context.set_groups("X25519:P-256")
    return context


def _dial(host: str, seconds: float) -> http.client.HTTPConnection:
    connection = http.client.HTTPSConnection(host, timeout=seconds, context=_context())
    try:
        connection.connect()
    except BaseException:
        connection.close()
        raise
    return connection


class Lines:
    """Open connections, kept a short while for the next request (one user at a time each)."""

    def __init__(
        self,
        dial: Callable[[str, float], http.client.HTTPConnection] = _dial,
        pause: Callable[[float], None] = time.sleep,
        now: Callable[[], float] = time.time,
    ) -> None:
        self.dial, self.pause, self.now = dial, pause, now
        self._lock = threading.Lock()
        self._idle: dict[str, list[tuple[float, http.client.HTTPConnection]]] = {}

    def take(self, host: str) -> http.client.HTTPConnection | None:
        """The connection used last, unless it has been idle too long."""
        with self._lock:
            idle = self._idle.get(host, [])
            fresh = [kept for kept in idle if 0 <= self.now() - kept[0] < _IDLE_SECONDS]
            old = [kept for kept in idle if kept not in fresh]
            found = fresh.pop()[1] if fresh else None
            self._idle[host] = fresh
        for _, connection in old:
            connection.close()
        return found

    def give(self, host: str, connection: http.client.HTTPConnection) -> None:
        """Keeps a connection whose answer has been read to its end."""
        if connection.sock is None:  # the store closed it with its answer
            return
        with self._lock:
            idle = self._idle.setdefault(host, [])
            if len(idle) < _IDLE_AT_MOST:
                idle.append((self.now(), connection))
                return
        connection.close()


_LINES = Lines()  # for the whole process: a Blob is made anew for every request


class Blob:
    """One private store, reached with its read-write token."""

    def __init__(self, token: str, lines: Lines = _LINES) -> None:
        parts = token.split("_")
        if not token.startswith("vercel_blob_rw_") or len(parts) < 5 or not parts[3]:
            raise BlobError("blob.bad_token")
        self._token = token
        self._lines = lines
        self.store = parts[3]

    def __repr__(self) -> str:  # the token never shows
        return "Blob(...)"

    @property
    def upload_url(self) -> str:
        return f"https://{API_HOST}{API_PATH}/"

    def client_upload(
        self, pathname: str, content_type: str, size: int, until_ms: int
    ) -> tuple[str, dict[str, str]]:
        """The address and headers for one browser upload, the SDK's client token."""
        payload = base64.b64encode(
            json.dumps(
                {
                    "pathname": pathname,
                    "maximumSizeInBytes": size,
                    "allowedContentTypes": [content_type],
                    "validUntil": until_ms,
                    "addRandomSuffix": False,
                    "allowOverwrite": False,
                },
                separators=(",", ":"),
            ).encode()
        ).decode()
        signature = hmac.new(self._token.encode(), payload.encode(), hashlib.sha256).hexdigest()
        secured = base64.b64encode(f"{signature}.{payload}".encode()).decode()
        headers = {
            "authorization": f"Bearer vercel_blob_client_{self.store}_{secured}",
            "x-api-version": API_VERSION,
            "x-vercel-blob-store-id": self.store,
            "x-vercel-blob-access": "private",
            "x-content-type": content_type,
        }
        return f"{self.upload_url}?{urllib.parse.urlencode({'pathname': pathname})}", headers

    def _ask[T](
        self,
        host: str,
        patience: _Patience,
        do: Callable[[http.client.HTTPConnection], T],
    ) -> T:
        """Runs one request, again after a lost connection, until there is an answer.

        ``do`` sends it and reads what it needs; whatever the store answers is final. It may
        run more than once, so it only holds requests that change nothing the second time.
        """
        start = self._lines.now()
        kept = self._lines.take(host)
        if kept is not None:
            try:
                kept.sock.settimeout(patience.kept)
                return do(kept)
            except OSError, http.client.HTTPException:
                kept.close()  # most likely closed while it waited: not counted as a try
        step = "connect"
        for number in range(len(PAUSES) + 1):
            if number > 0:
                self._lines.pause(PAUSES[number - 1])
            left = patience.total - (self._lines.now() - start)
            if left <= 0:
                break
            connection = None
            step = "connect"
            try:
                connection = self._lines.dial(host, min(_CONNECT_SECONDS, left))
                step = "answer"
                connection.sock.settimeout(min(patience.answer, left))
                return do(connection)
            except (OSError, http.client.HTTPException) as exc:
                if connection is not None:
                    connection.close()
                if isinstance(exc, ssl.SSLCertVerificationError):
                    raise BlobError("blob.bad_certificate") from None
        raise UnreachableError(step)

    def _headers(self, more: Mapping[str, str]) -> dict[str, str]:
        return {"authorization": f"Bearer {self._token}", **more}

    def _api(
        self, method: str, target: str, headers: Mapping[str, str], body: bytes | None
    ) -> tuple[int, bytes]:
        def do(connection: http.client.HTTPConnection) -> tuple[int, bytes]:
            connection.request(
                method,
                API_PATH + target,
                body=body,
                headers=self._headers(
                    {"x-api-version": API_VERSION, "x-vercel-blob-store-id": self.store, **headers}
                ),
            )
            answer = connection.getresponse()
            said = answer.status, answer.read()
            self._lines.give(API_HOST, connection)
            return said

        return self._ask(API_HOST, _READING if body is None else _WRITING, do)

    @property
    def _files_host(self) -> str:
        return f"{self.store.lower()}.private.blob.vercel-storage.com"

    def _get(
        self, connection: http.client.HTTPConnection, pathname: str
    ) -> tuple[int, http.client.HTTPResponse] | None:
        """A file's size and its answer, still to be read; None when it isn't there."""
        connection.request("GET", "/" + urllib.parse.quote(pathname), headers=self._headers({}))
        answer = connection.getresponse()
        length = answer.getheader("content-length", "")
        if answer.status == 200 and length.isdigit():
            return int(length), answer
        connection.close()
        if answer.status == 404:
            return None
        raise BlobError(f"blob.http_{answer.status}")

    def stream(self, pathname: str) -> tuple[int, Iterator[bytes]] | None:
        """A file's size and its bytes in pieces; None when the store doesn't hold it.

        Tried again only until the first byte: after that the browser has part of it.
        """

        def do(
            connection: http.client.HTTPConnection,
        ) -> tuple[int, Iterator[bytes]] | None:
            found = self._get(connection, pathname)
            return None if found is None else (found[0], self._pieces(connection, *found))

        return self._ask(self._files_host, _READING, do)

    def _pieces(
        self, connection: http.client.HTTPConnection, length: int, answer: http.client.HTTPResponse
    ) -> Iterator[bytes]:
        whole = False
        try:
            while piece := answer.read(_CHUNK):
                length -= len(piece)
                yield piece
            whole = length == 0
        except OSError, http.client.HTTPException:
            pass
        finally:
            if whole:
                self._lines.give(self._files_host, connection)
            else:
                connection.close()
        if not whole:
            raise UnreachableError("body")

    def read(self, pathname: str, limit: int) -> bytes | None:
        """A whole file, or None. One longer than ``limit`` comes back cut at limit+1."""

        def do(connection: http.client.HTTPConnection) -> bytes | None:
            found = self._get(connection, pathname)
            if found is None:
                return None
            length, answer = found
            if length > limit:
                data = answer.read(limit + 1)
                connection.close()
                length = limit + 1
            else:
                data = answer.read()
            if len(data) != length:
                raise http.client.IncompleteRead(b"")
            self._lines.give(self._files_host, connection)
            return data

        return self._ask(self._files_host, _READING, do)

    def _look_up(self, pathname: str) -> bytes | None:
        """What the store says about a file; None when it doesn't hold it."""
        status, raw = self._api("GET", "/?" + urllib.parse.urlencode({"url": pathname}), {}, None)
        if status == 404:
            return None
        if status != 200:
            raise BlobError(f"blob.http_{status}")
        return raw

    def exists(self, pathname: str) -> bool:
        return self._look_up(pathname) is not None

    def _holds(self, pathname: str, size: int) -> bool:
        raw = self._look_up(pathname)
        try:
            return raw is not None and json.loads(raw)["size"] == size
        except Exception:  # noqa: BLE001 - the answer's own text is never repeated
            raise BlobError("blob.bad_answer") from None

    def put(self, pathname: str, data: bytes, content_type: str) -> None:
        """Stores a file privately under this name; never overwrites.

        Safe to try again: one name holds one file. When an answer was lost but the file had
        arrived, the next try is refused, and the file being there whole means it is stored.
        """
        status, _ = self._api(
            "PUT",
            "/?" + urllib.parse.urlencode({"pathname": pathname}),
            {
                "x-vercel-blob-access": "private",
                "x-add-random-suffix": "0",
                "x-allow-overwrite": "0",
                "x-content-type": content_type,
                "content-type": "application/octet-stream",
            },
            data,
        )
        if status == 200 or (400 <= status < 500 and self._holds(pathname, len(data))):
            return
        raise BlobError(f"blob.http_{status}")

    def delete(self, pathname: str) -> None:
        status, _ = self._api(
            "POST",
            "/delete",
            {"content-type": "application/json"},
            json.dumps({"urls": [pathname]}).encode(),
        )
        if status != 200:
            raise BlobError(f"blob.http_{status}")

    def total_bytes(self) -> int:
        """Everything the store holds (one list call per 1,000 files)."""
        total, cursor = 0, ""
        for _ in range(_PAGES_AT_MOST):
            query = {"limit": "1000"} | ({"cursor": cursor} if cursor else {})
            status, raw = self._api("GET", "?" + urllib.parse.urlencode(query), {}, None)
            if status != 200:
                raise BlobError(f"blob.http_{status}")
            try:
                document = json.loads(raw)
                total += sum(int(item["size"]) for item in document["blobs"])
                cursor = document.get("cursor") or ""
                if not document.get("hasMore") or not cursor:
                    return total
            except Exception:  # noqa: BLE001 - the answer's own text is never repeated
                raise BlobError("blob.bad_answer") from None
        raise BlobError("blob.bad_answer")
