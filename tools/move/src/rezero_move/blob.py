"""Putting the files into the private Blob store (phase 22; D6 DB3).

Plain HTTP with the standard library, so the tool needs no new module. The
calls are the ones Vercel's own SDK makes (``put`` and ``list``, API version
13): Vercel documents the SDK, not these addresses, so if a call ever stops
working, this is the one file to look at (the answer's code is in the error).

* **Private:** the store was made private in the Vercel dashboard; every upload
  still says so (``x-vercel-blob-access: private``).
* **By checksum:** a file's name in the store is ``gen1/<purpose>/<sha256>.<ext>``
  (``FileInfo.key``), so the same bytes are stored once and a re-run uploads
  only what the store lacks. The move never deletes or overwrites a blob.
* **The token** (``BLOB_READ_WRITE_TOKEN``, from the environment only) is never
  printed, logged or put in an error. An error is ``blob.http_<status>.<code>``,
  where the code is Vercel's own short word (``forbidden``, ``store_suspended``…),
  checked to be only letters and underscores.
* **No redirects are followed**, so the token can't be handed to another host.
"""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from http.client import HTTPMessage
from typing import IO

from rezero_move.files import FileInfo
from rezero_move.safe import MoveError

BASE_URL = "https://vercel.com/api/blob"
API_VERSION = "13"
TOKEN_VARIABLE = "BLOB_READ_WRITE_TOKEN"  # noqa: S105 - the variable's name, not a secret
ALLOWANCE_BYTES = 900 * 1024 * 1024
"""Stop before the store passes 900 MB: the free allowance is 1 GB (D6 DB3)."""
_TIMEOUT_SECONDS = 120
_PAGES_AT_MOST = 1000


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(
        self,
        req: urllib.request.Request,
        fp: IO[bytes],
        code: int,
        msg: str,
        headers: HTTPMessage,
        newurl: str,
    ) -> None:
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def _store_id(token: str) -> str:
    """The store's ID: the token's fourth word (``vercel_blob_rw_<store>_<secret>``)."""
    parts = token.split("_")
    if not token.startswith("vercel_blob_rw_") or len(parts) < 5 or not parts[3]:
        raise MoveError("blob.bad_token")
    return parts[3]


def _error_code(exc: urllib.error.HTTPError) -> str:
    """Vercel's short error word, or "unknown". Never its message."""
    try:
        document = json.loads(exc.read(4096))
        code = document["error"]["code"]
    except Exception:  # noqa: BLE001 - the answer's own text is never repeated
        return "unknown"
    return code if isinstance(code, str) and re.fullmatch(r"[a-z_]{1,40}", code) else "unknown"


def _kind(exc: OSError) -> str:
    """The failure's class name (and its cause's), never its text: ``TimeoutError``."""
    reason = getattr(exc, "reason", None)
    names = [type(exc).__name__] + (
        [type(reason).__name__] if isinstance(reason, Exception) else []
    )
    return ".".join(n for n in names if re.fullmatch(r"[A-Za-z]{1,40}", n)) or "unknown"


class Blob:
    """One private store, reached with its read-write token."""

    def __init__(
        self,
        token: str,
        base_url: str | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._token = token
        self._store = _store_id(token)
        self._base = (base_url or BASE_URL).rstrip("/")
        self._sleep = sleep
        parts = urllib.parse.urlsplit(self._base)
        loopback = parts.hostname in {"127.0.0.1", "localhost"}
        if parts.scheme != "https" and not (parts.scheme == "http" and loopback):
            raise MoveError("blob.bad_address")

    def __repr__(self) -> str:  # the token never shows, not even in a failed assertion
        return "Blob(...)"

    def _call(self, method: str, url: str, headers: Mapping[str, str], body: bytes | None) -> bytes:
        for attempt in range(2):
            request = urllib.request.Request(url, data=body, method=method)  # noqa: S310
            request.add_header("authorization", f"Bearer {self._token}")
            request.add_header("x-api-version", API_VERSION)
            request.add_header("x-vercel-blob-store-id", self._store)
            for name, value in headers.items():
                request.add_header(name, value)
            try:
                with _OPENER.open(request, timeout=_TIMEOUT_SECONDS) as answer:
                    body_read: bytes = answer.read()
                    return body_read
            except urllib.error.HTTPError as exc:
                if exc.code == 429 and attempt == 0:  # rate limited: wait once, then try again
                    wait = exc.headers.get("retry-after", "") if exc.headers else ""
                    self._sleep(min(float(wait), 30.0) if wait.isdigit() else 5.0)
                    continue
                raise MoveError(f"blob.http_{exc.code}.{_error_code(exc)}") from None
            except OSError as exc:  # no network, a timeout, a refused or dropped connection
                raise MoveError(f"blob.unreachable.{_kind(exc)}") from None
        raise MoveError("blob.unreachable.unknown")  # not reached: the loop returns or raises

    def sizes(self) -> dict[str, int]:
        """Every blob in the store with its size (one call per 1,000 blobs)."""
        found: dict[str, int] = {}
        cursor: str | None = None
        for _ in range(_PAGES_AT_MOST):
            query = {"limit": "1000", "mode": "expanded"}
            if cursor:
                query["cursor"] = cursor
            raw = self._call("GET", f"{self._base}?{urllib.parse.urlencode(query)}", {}, None)
            try:
                document = json.loads(raw)
                for item in document["blobs"]:
                    pathname, size = item["pathname"], item["size"]
                    if not isinstance(pathname, str) or not isinstance(size, int):
                        raise TypeError
                    found[pathname] = size
                more = bool(document.get("hasMore"))
                cursor = document.get("cursor")
            except Exception:  # noqa: BLE001 - the answer's own text is never repeated
                raise MoveError("blob.bad_answer") from None
            if not more or not isinstance(cursor, str):
                return found
        raise MoveError("blob.bad_answer")

    def put(self, pathname: str, data: bytes, content_type: str) -> None:
        """Stores one file privately, under exactly this name; never overwrites."""
        query = urllib.parse.urlencode({"pathname": pathname})
        headers = {
            "x-vercel-blob-access": "private",
            "x-add-random-suffix": "0",
            "x-allow-overwrite": "0",
            "x-content-type": content_type,
            "content-type": "application/octet-stream",
        }
        raw = self._call("PUT", f"{self._base}/?{query}", headers, data)
        try:
            if json.loads(raw)["pathname"] != pathname:
                raise ValueError
        except Exception:  # noqa: BLE001
            raise MoveError("blob.bad_answer") from None


def from_environment(env: Mapping[str, str], base_url: str | None = None) -> Blob:
    """The store the token in the environment opens (never printed)."""
    # Vercel's .env.local snippet wraps the value in quotes, and a copy may keep them.
    token = env.get(TOKEN_VARIABLE, "").strip().strip("\"'").strip()
    if not token:
        raise MoveError("blob.no_token")
    return Blob(token, base_url)


@dataclass(frozen=True)
class Stored:
    """What a sync did, in counts and bytes."""

    already: int  # files the store already held
    sent: int  # files uploaded (or, in a rehearsal, that would be)
    bytes_sent: int
    store_bytes: int  # everything the store held before this run


def sync(
    store: Blob,
    uploads: Mapping[str, FileInfo],
    read: Callable[[FileInfo], bytes],
    *,
    rehearsal: bool,
) -> Stored:
    """Uploads the files the store lacks. A rehearsal only counts them.

    Stops (before uploading anything) when the store would pass the allowance,
    or when a blob of the same name has another size: the name holds the
    checksum, so that blob is damaged and is never overwritten.
    """
    held = store.sizes()
    missing = {key: info for key, info in uploads.items() if key not in held}
    if any(held[key] != info.size for key, info in uploads.items() if key in held):
        raise MoveError("blob.size_mismatch")
    incoming = sum(info.size for info in missing.values())
    if sum(held.values()) + incoming > ALLOWANCE_BYTES:
        raise MoveError("blob.allowance")
    if not rehearsal:
        for key, info in missing.items():
            store.put(key, read(info), info.content_type)
    return Stored(len(uploads) - len(missing), len(missing), incoming, sum(held.values()))
