"""The private Vercel Blob store (D6 DB3), as far as the backups need it (phase 73).

The calls are those of ``media/src/rezero_media/blob.py``, which says why they look like
this; this is the jobs service's own copy, as the move tool has one, because Vercel
installs the two services apart. The token comes from the environment only and is never
printed, logged or put in an error: an error is a short code. No redirect is followed. A
lost connection is tried again, an answer never is, so only requests go through ``_ask``
that change nothing the second time.
"""

from __future__ import annotations

import http.client
import json
import ssl
import time
import urllib.parse
from collections.abc import Callable, Iterator, Mapping
from functools import cache

API_HOST = "vercel.com"
API_PATH = "/api/blob"
API_VERSION = "13"
PAUSES = (0.5, 1.5, 3.0)
_CONNECT_SECONDS = 5.0
_ANSWER_SECONDS = 45.0
_CHUNK = 256 * 1024
_PAGES_AT_MOST = 100


class BlobError(Exception):
    """A short code only: never the answer's text, never the token."""


@cache
def _context() -> ssl.SSLContext:
    """An opening message that fits in one packet (media's blob.py has the numbers)."""
    context = ssl.create_default_context()
    context.set_alpn_protocols(["http/1.1"])
    context.set_groups("X25519:P-256")
    return context


def _dial(host: str) -> http.client.HTTPConnection:
    connection = http.client.HTTPSConnection(host, timeout=_CONNECT_SECONDS, context=_context())
    try:
        connection.connect()
        connection.sock.settimeout(_ANSWER_SECONDS)
    except BaseException:
        connection.close()
        raise
    return connection


class Blob:
    """One private store, reached with its read-write token."""

    lasting = True

    def __init__(
        self,
        token: str,
        dial: Callable[[str], http.client.HTTPConnection] = _dial,
        pause: Callable[[float], None] = time.sleep,
    ) -> None:
        parts = token.split("_")
        if not token.startswith("vercel_blob_rw_") or len(parts) < 5 or not parts[3]:
            raise BlobError("blob.bad_token")
        self._token = token
        self._store = parts[3]
        self._dial = dial
        self._pause = pause

    def __repr__(self) -> str:  # the token never shows
        return "Blob(...)"

    def _ask[T](self, host: str, do: Callable[[http.client.HTTPConnection], T]) -> T:
        for number in range(len(PAUSES) + 1):
            if number > 0:
                self._pause(PAUSES[number - 1])
            connection = None
            try:
                connection = self._dial(host)
                return do(connection)
            except (OSError, http.client.HTTPException) as exc:
                if connection is not None:
                    connection.close()
                if isinstance(exc, ssl.SSLCertVerificationError):
                    raise BlobError("blob.bad_certificate") from None
        raise BlobError("blob.unreachable")

    def _api(
        self, method: str, target: str, headers: Mapping[str, str], body: bytes | None
    ) -> tuple[int, bytes]:
        def do(connection: http.client.HTTPConnection) -> tuple[int, bytes]:
            connection.request(
                method,
                API_PATH + target,
                body=body,
                headers={
                    "authorization": f"Bearer {self._token}",
                    "x-api-version": API_VERSION,
                    "x-vercel-blob-store-id": self._store,
                    **headers,
                },
            )
            answer = connection.getresponse()
            said = answer.status, answer.read()
            connection.close()
            return said

        return self._ask(API_HOST, do)

    def sizes(self) -> dict[str, int]:
        """Every file the store holds, with its size (one call per 1,000 files)."""
        found: dict[str, int] = {}
        cursor = ""
        for _ in range(_PAGES_AT_MOST):
            query = {"limit": "1000"} | ({"cursor": cursor} if cursor else {})
            status, raw = self._api("GET", "?" + urllib.parse.urlencode(query), {}, None)
            if status != 200:
                raise BlobError(f"blob.http_{status}")
            try:
                document = json.loads(raw)
                found |= {str(item["pathname"]): int(item["size"]) for item in document["blobs"]}
                cursor = document.get("cursor") or ""
                if not document.get("hasMore") or not cursor:
                    return found
            except Exception:  # noqa: BLE001 - the answer's own text is never repeated
                raise BlobError("blob.bad_answer") from None
        raise BlobError("blob.bad_answer")

    def put(self, pathname: str, data: bytes) -> None:
        """Stores a file privately under this name; never overwrites. When an answer was
        lost but the file had arrived, the next try is refused, and the file being there
        whole means that it is stored."""
        status, _ = self._api(
            "PUT",
            "/?" + urllib.parse.urlencode({"pathname": pathname}),
            {
                "x-vercel-blob-access": "private",
                "x-add-random-suffix": "0",
                "x-allow-overwrite": "0",
                "x-content-type": "application/zip",
                "content-type": "application/octet-stream",
            },
            data,
        )
        if status == 200 or (400 <= status < 500 and self.sizes().get(pathname) == len(data)):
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

    def stream(self, pathname: str) -> tuple[int, Iterator[bytes]] | None:
        """A file's size and its bytes in pieces; None when the store doesn't hold it."""

        def do(connection: http.client.HTTPConnection) -> tuple[int, Iterator[bytes]] | None:
            connection.request(
                "GET",
                "/" + urllib.parse.quote(pathname),
                headers={"authorization": f"Bearer {self._token}"},
            )
            answer = connection.getresponse()
            length = answer.getheader("content-length", "")
            if answer.status == 200 and length.isdigit():
                return int(length), _pieces(connection, int(length), answer)
            connection.close()
            if answer.status == 404:
                return None
            raise BlobError(f"blob.http_{answer.status}")

        return self._ask(f"{self._store.lower()}.private.blob.vercel-storage.com", do)


def _pieces(
    connection: http.client.HTTPConnection, length: int, answer: http.client.HTTPResponse
) -> Iterator[bytes]:
    try:
        while piece := answer.read(_CHUNK):
            length -= len(piece)
            yield piece
    except OSError, http.client.HTTPException:
        length = -1
    finally:
        connection.close()
    if length != 0:
        raise BlobError("blob.cut_short")
