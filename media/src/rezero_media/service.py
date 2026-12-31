"""The media service's routes (phase 38; contract/openapi.yaml, the "media" ones).

Every answer about a file comes after the Go API said it may be shown: with the pass in the
address it wrote (a picture's small copy), or asked here. The only
thing ever deleted from the store is an upload that failed its check: a fresh
random name from a ticket this service signed, with no row in the database.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
import time
import urllib.parse
import uuid
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field, replace
from typing import Protocol

from rezero_media import checks, fetch, images
from rezero_media.checks import FileRefusedError
from rezero_media.db import New, Row

ALLOWANCE_BYTES = 900 * checks.MB
"""Uploads stop before the store passes 900 MB of the free 1 GB (D6 DB3)."""
_TICKET_SECONDS = 600
_SESSION_COOKIE = "__Host-rezero_session"
_KEEP_SECONDS = 365 * 24 * 60 * 60
"""How long a browser may keep a small picture: a file's row and its bytes never change."""
_UPLOAD_KEY = re.compile(r"up/[0-9a-f]{32}\.[a-z]{3,4}")
_NOT_ARRIVED = "The upload didn't arrive. Try again."


class Store(Protocol):
    def client_upload(
        self, pathname: str, content_type: str, size: int, until_ms: int
    ) -> tuple[str, dict[str, str]]: ...
    def stream(self, pathname: str) -> tuple[int, Iterable[bytes]] | None: ...
    def read(self, pathname: str, limit: int) -> bytes | None: ...
    def exists(self, pathname: str) -> bool: ...
    def put(self, pathname: str, data: bytes, content_type: str) -> None: ...
    def delete(self, pathname: str) -> None: ...
    def total_bytes(self) -> int: ...


class Records(Protocol):
    def get(self, file_id: str) -> Row | None: ...
    def by_key(self, storage_key: str) -> Row | None: ...
    def same(self, sha256: str, purpose: str, name: str) -> Row | None: ...
    def add(self, new: New) -> str: ...


class Gate(Protocol):
    def signed_in(self, cookie: str) -> bool: ...
    def may_show(self, cookie: str, file_id: str) -> int: ...


@dataclass(frozen=True)
class Request:
    method: str
    path: str  # after /api/v1/media
    headers: dict[str, str]  # names in lower case
    body: bytes = b""
    query: str = ""


@dataclass
class Response:
    status: int
    headers: dict[str, str] = field(default_factory=dict)
    body: Iterable[bytes] = ()


def _json(status: int, value: object, kind: str = "application/json") -> Response:
    data = json.dumps(value, separators=(",", ":")).encode()
    return Response(status, {"content-type": kind, "content-length": str(len(data))}, [data])


def problem(status: int, title: str, **extra: str) -> Response:
    kind = {401: "signed-out", 403: "cross-site", 404: "not-found", 422: "refused"}.get(
        status, "server-error"
    )
    return _json(
        status,
        {"type": f"urn:rezero-db:problem:{kind}", "title": title, "status": status, **extra},
        "application/problem+json",
    )


def not_found() -> Response:
    return problem(404, "Not found.")


def signed_out() -> Response:
    return problem(401, "Sign in first.")


def refused(words: str) -> Response:
    return problem(422, "That file can't be used.", detail=words)


def _same_site(headers: dict[str, str]) -> bool:
    """A write from this site only, as the Go API checks it (the cookie is SameSite=Strict too)."""
    site = headers.get("sec-fetch-site")
    if site is not None:
        return site in ("same-origin", "none")
    origin = headers.get("origin")
    return origin is None or urllib.parse.urlsplit(origin).netloc == headers.get("host")


def _session(cookie: str) -> str:
    """The session's token in a cookie header, "" without one (the first of the name, as in Go)."""
    for part in cookie.split(";"):
        name, _, value = part.strip().partition("=")
        if name == _SESSION_COOKIE:
            return value
    return ""


def _file_id(text: str) -> str | None:
    try:
        return str(uuid.UUID(text)) if len(text) == 36 else None
    except ValueError:
        return None


class Service:
    def __init__(
        self,
        store: Store,
        records: Records,
        gate: Gate,
        secret: str,
        now: Callable[[], float] = time.time,
        get: Callable[[str, int], bytes] = fetch.fetch,
    ) -> None:
        self._store = store
        self._records = records
        self._gate = gate
        self._secret = ("ticket:" + secret).encode()
        # Go knows this service's key only by its hash, so that signs the passes.
        self._passes = ("picture:" + hashlib.sha256(secret.encode()).hexdigest()).encode()
        self._now = now
        self._get = get

    def handle(self, request: Request) -> Response:
        parts = [p for p in request.path.split("/") if p]
        match request.method, parts:
            case "POST", ["uploads"]:
                return self._write(request, self._start)
            case "POST", ["uploads", ticket, "finish"]:
                return self._write(request, lambda _: self._finish(ticket))
            case "POST", ["links"]:
                return self._write(request, self._from_link)
            case "GET", ["files", file_id]:
                return self._file(request, file_id, self._whole)
            case "GET", ["files", file_id, "thumb"]:
                return self._file(request, file_id, self._thumb)
            case "GET", ["files", file_id, "status"]:
                return self._file(request, file_id, self._status)
        return not_found()

    def _write(self, request: Request, do: Callable[[Request], Response]) -> Response:
        if not _same_site(request.headers):
            return problem(403, "That request came from another site.")
        if not self._gate.signed_in(request.headers.get("cookie", "")):
            return signed_out()
        return do(request)

    def _file(
        self, request: Request, text: str, do: Callable[[Request, Row], Response]
    ) -> Response:
        file_id = _file_id(text)
        if file_id is None:
            return not_found()
        if do != self._thumb or not self._passed(request, file_id):
            allowed = self._gate.may_show(request.headers.get("cookie", ""), file_id)
            if allowed == 401:
                return signed_out()
            if allowed != 204:
                return not_found()
        row = self._records.get(file_id)
        return not_found() if row is None else do(request, row)

    def _passed(self, request: Request, file_id: str) -> bool:
        """Whether the address carries Go's own word that this session may see the picture now.

        Written by views.SignPictures, for the picture's small copy only. One that is too old, or
        isn't right, decides nothing: Go is asked, as for an address without a pass.
        """
        query = urllib.parse.parse_qs(request.query)
        until, given = query.get("until", [""])[0], query.get("pass", [""])[0]
        session = _session(request.headers.get("cookie", ""))
        if not session or not re.fullmatch(r"[0-9]{1,12}", until) or int(until) <= self._now():
            return False
        said = f"{file_id}\n{until}\n{hashlib.sha256(session.encode()).hexdigest()}"
        want = hmac.new(self._passes, said.encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(want.encode(), given.encode())

    # --- uploading ------------------------------------------------------------------

    def _sign(self, data: dict[str, object]) -> str:
        packed = base64.urlsafe_b64encode(json.dumps(data, separators=(",", ":")).encode())
        raw = packed.decode().rstrip("=")  # the ticket is part of an address
        return raw + "." + hmac.new(self._secret, raw.encode(), hashlib.sha256).hexdigest()

    def _ticket(self, text: str) -> tuple[str, str, str, int] | None:
        """(store name, purpose, file name, size) of a ticket this service signed, still valid."""
        raw, _, signature = text.partition(".")
        want = hmac.new(self._secret, raw.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(want.encode(), signature.encode()):
            return None
        data = json.loads(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)))
        if data["until"] < self._now() or not _UPLOAD_KEY.fullmatch(data["key"]):
            return None
        return data["key"], data["purpose"], data["name"], data["size"]

    def _start(self, request: Request) -> Response:
        try:
            ask = json.loads(request.body)
            purpose, name, size = ask["purpose"], ask["name"], ask["size"]
            if purpose not in checks.LIMITS or not isinstance(name, str) or type(size) is not int:
                return refused("That file couldn't be read. Try again.")
        except ValueError, TypeError, KeyError:
            return refused("That file couldn't be read. Try again.")
        name = checks.clean_name(name)
        content_type = checks.claimed_type(purpose, name)
        if content_type is None:
            return refused(checks.WRONG_TYPE[purpose])
        if size < 1:
            return refused("That file is empty.")
        if size > checks.LIMITS[purpose]:
            return refused(checks.TOO_BIG[purpose])
        if self._store.total_bytes() + size > ALLOWANCE_BYTES:
            return refused("The file store is full. Nothing was added.")
        key = f"up/{secrets.token_hex(16)}.{checks.EXTENSIONS[content_type]}"
        until = self._now() + _TICKET_SECONDS
        url, headers = self._store.client_upload(key, content_type, size, int(until * 1000))
        ticket = self._sign(
            {"key": key, "purpose": purpose, "name": name, "size": size, "until": int(until)}
        )
        return _json(200, {"id": ticket, "url": url, "headers": headers})

    def _discard(self, key: str, words: str) -> Response:
        """Removes an upload that failed: nothing has ever pointed to it."""
        if _UPLOAD_KEY.fullmatch(key) and self._records.by_key(key) is None:
            self._store.delete(key)
        return refused(words)

    def _finish(self, text: str) -> Response:
        ticket = self._ticket(text)
        if ticket is None:
            return refused("This upload took too long. Try again.")
        key, purpose, name, size = ticket
        done = self._records.by_key(key)
        if done is not None:
            return _json(200, {"file": done.id})
        data = self._store.read(key, size)
        if data is None:
            return refused(_NOT_ARRIVED)
        if len(data) != size:
            return self._discard(key, _NOT_ARRIVED)
        try:
            new = self._checked(key, purpose, name, data)
        except FileRefusedError as exc:
            return self._discard(key, exc.words)
        twin = self._twin(new)
        if twin is not None:
            self._store.delete(key)
            return _json(200, {"file": twin.id})
        return _json(200, {"file": self._records.add(new)})

    def _checked(self, key: str, purpose: str, name: str, data: bytes) -> New:
        """What a file is, by its bytes; FileRefusedError when its purpose doesn't allow it."""
        content_type, width, height = checks.check(purpose, data)
        # A picture's own file name is not kept (it can say what the picture shows).
        kept = name if purpose == "attachment" else f"{purpose}.{checks.EXTENSIONS[content_type]}"
        sha256 = hashlib.sha256(data).hexdigest()
        return New(key, purpose, kept, content_type, len(data), sha256, width, height)

    def _twin(self, new: New) -> Row | None:
        """The same file, kept already and still in the store."""
        twin = self._records.same(new.sha256, new.purpose, new.name)
        return twin if twin is not None and self._store.exists(twin.storage_key) else None

    def _from_link(self, request: Request) -> Response:
        """A cover from a link (phase 39): fetched here, then checked as an upload is."""
        try:
            link = json.loads(request.body)["url"]
            if not isinstance(link, str):
                return refused(fetch.NOT_FETCHED)
        except ValueError, TypeError, KeyError:
            return refused(fetch.NOT_FETCHED)
        try:
            data = self._get(link, checks.LIMITS["cover"])
        except fetch.RefusedError as exc:
            return refused(exc.words)
        except fetch.TooBigError:
            return refused(checks.TOO_BIG["cover"])
        try:
            return _json(200, {"file": self.keep("cover", "", data)})
        except FileRefusedError as exc:
            wrong_type = exc.words == checks.WRONG_TYPE["cover"]
            return refused(checks.WRONG_LINK if wrong_type else exc.words)

    def keep(self, purpose: str, name: str, data: bytes, token: str = "") -> str:
        """Checks and stores bytes the server holds itself; the file's ID.

        ``token`` is 32 hex characters for its name in the store. A caller that comes back
        with the same file after a lost connection gives the same one, so it is stored once.
        """
        new = self._checked("", purpose, name, data)
        twin = self._twin(new)
        if twin is not None:
            return twin.id
        if self._store.total_bytes() + new.size > ALLOWANCE_BYTES:
            raise FileRefusedError("The file store is full. Nothing was added.")
        key = f"up/{token or secrets.token_hex(16)}.{checks.EXTENSIONS[new.content_type]}"
        self._store.put(key, data, new.content_type)
        return self._records.add(replace(new, storage_key=key))

    # --- serving --------------------------------------------------------------------

    def _cached(
        self, request: Request, etag: str, keep: str = "private, no-cache"
    ) -> Response | None:
        """The browser's copy is still good: it asked, it was allowed, nothing is sent again."""
        if request.headers.get("if-none-match") != etag:
            return None
        return Response(304, {"etag": etag, "cache-control": keep})

    def _whole(self, request: Request, row: Row) -> Response:
        etag = f'"{row.sha256[:32]}"'
        if (kept := self._cached(request, etag)) is not None:
            return kept
        found = self._store.stream(row.storage_key)
        if found is None:
            return not_found()
        length, pieces = found
        inline = row.content_type == "application/pdf" or row.content_type.startswith("image/")
        disposition = "inline" if inline else "attachment"
        return Response(
            200,
            {
                "content-type": row.content_type,
                "content-length": str(length),
                "content-disposition": f"{disposition}; filename*=UTF-8''"
                + urllib.parse.quote(row.name, safe=""),
                "cache-control": "private, no-cache",
                "etag": etag,
            },
            pieces,
        )

    def _thumb(self, request: Request, row: Row) -> Response:
        if not row.content_type.startswith("image/"):
            return not_found()
        etag = f'"{row.sha256[:32]}-t"'
        # An address with a pass is only ever on a page that may show the picture, so the device
        # may keep it. The plain address stands for the file itself and is asked for every time.
        keep = "private, no-cache"
        if "pass" in urllib.parse.parse_qs(request.query):
            keep = f"private, max-age={_KEEP_SECONDS}, immutable"
        if (kept := self._cached(request, etag, keep)) is not None:
            return kept
        # Named by the picture's checksum, so dev and production share one copy.
        width = images.SPINE_WIDTH if row.purpose == "spine" else images.THUMB_WIDTH
        key = f"thumb/{row.sha256}-{width}.webp"
        small = self._store.read(key, checks.LIMITS["cover"])
        if small is None:
            original = self._store.read(row.storage_key, checks.LIMITS["attachment"])
            if original is None:
                return not_found()
            small = images.thumbnail(original, width)
            if not self._store.exists(key):
                self._store.put(key, small, "image/webp")
        return Response(
            200,
            {
                "content-type": "image/webp",
                "content-length": str(len(small)),
                "cache-control": keep,
                "etag": etag,
            },
            [small],
        )

    def _status(self, _: Request, row: Row) -> Response:
        return _json(200, {"missing": not self._store.exists(row.storage_key)})
