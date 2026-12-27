"""Fetching a picture from a link Bobi pasted (phase 39).

The server makes the request, so the link may never reach anything of the
server's own: https only, public addresses only, and both are checked again
after every redirect. The connection goes to the very address that was checked,
so a name can't answer one thing to the check and another to the request.

Nothing of the other site comes back but the bytes: no cookie is sent or kept,
and none of its words reach an answer or a log.
"""

from __future__ import annotations

import http.client
import ipaddress
import socket
import ssl
import time
import urllib.parse
from collections.abc import Callable

REDIRECTS = 3
SECONDS = 15
"""For the whole fetch, redirects and all."""
_STEP_SECONDS = 8
_LONGEST_LINK = 2048
_CHUNK = 64 * 1024
_MOVED = frozenset({301, 302, 303, 307, 308})
_NAT64 = ipaddress.ip_network("64:ff9b::/96")
_HEADERS = {
    "accept": "image/jpeg, image/png, image/webp",
    "accept-encoding": "identity",
    "connection": "close",
    "user-agent": "Mozilla/5.0 (compatible; picture-import)",
}

NOT_HTTPS = "Use a link that starts with https://"
NOT_FETCHED = "That link couldn't be fetched."


class RefusedError(Exception):
    """Why the link can't be used, in our own words."""

    def __init__(self, words: str) -> None:
        super().__init__(words)
        self.words = words


class TooBigError(Exception):
    """More bytes than the limit."""


Resolve = Callable[[str], list[str]]
Get = Callable[[str, str, str, float, int], tuple[int, str, bytes]]
"""(address, host, path, deadline, limit) -> (status, where it moved to, bytes)."""


def is_public(address: str) -> bool:
    """Whether an IP address is on the open internet, and nowhere nearer."""
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.scope_id is not None:
            return False
        inside = ip.ipv4_mapped or ip.sixtofour
        if ip in _NAT64:
            inside = ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
        if ip.teredo is not None:
            return False
        if inside is not None:
            return is_public(str(inside))
    return ip.is_global and not ip.is_multicast and not ip.is_reserved


def _addresses(host: str) -> list[str]:
    try:
        found = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except OSError, UnicodeError:
        return []
    return list(dict.fromkeys(str(entry[4][0]) for entry in found))


class _To(http.client.HTTPSConnection):
    """Connects to one checked address; the certificate must still be the host's."""

    def __init__(self, address: str, host: str, timeout: float) -> None:
        self._ssl = ssl.create_default_context()
        super().__init__(host, 443, timeout=timeout, context=self._ssl)
        self._address = address

    def connect(self) -> None:
        plain = socket.create_connection((self._address, 443), self.timeout)
        try:
            self.sock = self._ssl.wrap_socket(plain, server_hostname=self.host)
        except BaseException:
            plain.close()
            raise


def _get(address: str, host: str, path: str, deadline: float, limit: int) -> tuple[int, str, bytes]:
    connection = _To(address, host, max(0.1, min(_STEP_SECONDS, deadline - time.monotonic())))
    try:
        connection.request("GET", path, headers=_HEADERS)
        answer = connection.getresponse()
        if answer.status in _MOVED:
            return answer.status, answer.getheader("location", ""), b""
        if answer.status != 200:
            return answer.status, "", b""
        length = answer.getheader("content-length", "")
        if length.isdigit() and int(length) > limit:
            raise TooBigError
        out = bytearray()
        while piece := answer.read1(_CHUNK):
            out += piece
            if len(out) > limit:
                raise TooBigError
            if time.monotonic() > deadline:
                raise TimeoutError
        return 200, "", bytes(out)
    finally:
        connection.close()


def _parts(link: str) -> tuple[str, str]:
    """The host and the path of a link that may be fetched."""
    if len(link) > _LONGEST_LINK or any(ord(c) <= 32 or ord(c) == 127 for c in link):
        raise RefusedError(NOT_FETCHED)
    try:
        parts = urllib.parse.urlsplit(link)
        port = parts.port
        host = (parts.hostname or "").rstrip(".").encode("idna").decode("ascii")
    except ValueError:
        raise RefusedError(NOT_FETCHED) from None
    if parts.scheme != "https":
        raise RefusedError(NOT_HTTPS)
    if not host or port not in (None, 443) or "@" in parts.netloc:
        raise RefusedError(NOT_FETCHED)
    path = urllib.parse.quote(parts.path or "/", safe="/%:@!$&'()*+,;=~-._")
    if parts.query:
        path += "?" + urllib.parse.quote(parts.query, safe="/%:@!$&'()*+,;=~-._?")
    return host, path


def fetch(link: str, limit: int, resolve: Resolve = _addresses, get: Get = _get) -> bytes:
    """The bytes behind a link, at most ``limit`` of them.

    Raises ``RefusedError`` with words to show, or ``TooBigError``. The other site's own
    words, status and errors never come out.
    """
    deadline = time.monotonic() + SECONDS
    link = link.strip()
    for _ in range(REDIRECTS + 1):
        host, path = _parts(link)
        found = resolve(host)
        if not found or not all(map(is_public, found)):
            raise RefusedError(NOT_FETCHED)
        try:
            status, where, data = get(found[0], host, path, deadline, limit)
        except OSError, http.client.HTTPException, ValueError:
            raise RefusedError(NOT_FETCHED) from None
        if status == 200:
            return data
        if status not in _MOVED or not where or time.monotonic() > deadline:
            raise RefusedError(NOT_FETCHED)
        try:
            link = urllib.parse.urljoin(f"https://{host}{path}", where)
        except ValueError:
            raise RefusedError(NOT_FETCHED) from None
    raise RefusedError(NOT_FETCHED)
