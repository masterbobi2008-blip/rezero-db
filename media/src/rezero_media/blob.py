"""The private Vercel Blob store (D6 DB3), over plain HTTP.

The calls are the ones Vercel's own SDK makes (API version 13); Vercel documents
the SDK, not these addresses, so if a call stops working this is the one file to
look at (the move tool has its own copy of ``put`` and ``list``).

* The read-write token comes from the environment only and is never printed,
  logged or put in an error. An error is a short code.
* A browser never gets it: it gets a token for one name, one type and one size
  (``client_token``), made the way the SDK makes it.
* No redirect is followed, so a token can't be handed to another host.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import http.client
import json
import urllib.parse
from collections.abc import Iterator, Mapping

API_HOST = "vercel.com"
API_PATH = "/api/blob"
API_VERSION = "13"
_TIMEOUT_SECONDS = 60
_CHUNK = 256 * 1024
_PAGES_AT_MOST = 100


class BlobError(Exception):
    """A short code only: never the answer's text, never the token."""


class Blob:
    """One private store, reached with its read-write token."""

    def __init__(self, token: str) -> None:
        parts = token.split("_")
        if not token.startswith("vercel_blob_rw_") or len(parts) < 5 or not parts[3]:
            raise BlobError("blob.bad_token")
        self._token = token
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

    def _open(
        self, method: str, host: str, target: str, headers: Mapping[str, str], body: bytes | None
    ) -> tuple[http.client.HTTPSConnection, http.client.HTTPResponse]:
        connection = http.client.HTTPSConnection(host, timeout=_TIMEOUT_SECONDS)
        try:
            connection.request(
                method,
                target,
                body=body,
                headers={"authorization": f"Bearer {self._token}", **headers},
            )
            return connection, connection.getresponse()
        except OSError, http.client.HTTPException:
            connection.close()
            raise BlobError("blob.unreachable") from None

    def _api(
        self, method: str, target: str, headers: Mapping[str, str], body: bytes | None
    ) -> tuple[int, bytes]:
        connection, answer = self._open(
            method,
            API_HOST,
            API_PATH + target,
            {"x-api-version": API_VERSION, "x-vercel-blob-store-id": self.store, **headers},
            body,
        )
        try:
            return answer.status, answer.read()
        except OSError, http.client.HTTPException:
            raise BlobError("blob.unreachable") from None
        finally:
            connection.close()

    def stream(self, pathname: str) -> tuple[int, Iterator[bytes]] | None:
        """A file's size and its bytes in pieces; None when the store doesn't hold it."""
        connection, answer = self._open(
            "GET",
            f"{self.store.lower()}.private.blob.vercel-storage.com",
            "/" + urllib.parse.quote(pathname),
            {},
            None,
        )
        if answer.status == 404:
            connection.close()
            return None
        length = answer.getheader("content-length", "")
        if answer.status != 200 or not length.isdigit():
            connection.close()
            raise BlobError(f"blob.http_{answer.status}")

        def pieces() -> Iterator[bytes]:
            try:
                while piece := answer.read(_CHUNK):
                    yield piece
            finally:
                connection.close()

        return int(length), pieces()

    def read(self, pathname: str, limit: int) -> bytes | None:
        """A whole file, or None. One longer than ``limit`` comes back cut at limit+1."""
        found = self.stream(pathname)
        if found is None:
            return None
        out = bytearray()
        for piece in found[1]:
            out += piece
            if len(out) > limit:
                return bytes(out[: limit + 1])
        return bytes(out)

    def exists(self, pathname: str) -> bool:
        status, _ = self._api("GET", "/?" + urllib.parse.urlencode({"url": pathname}), {}, None)
        if status == 404:
            return False
        if status != 200:
            raise BlobError(f"blob.http_{status}")
        return True

    def put(self, pathname: str, data: bytes, content_type: str) -> None:
        """Stores a file privately under this name; never overwrites."""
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
        if status != 200:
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
