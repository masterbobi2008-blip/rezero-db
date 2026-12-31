"""The WSGI app Vercel runs (api/media.py) and the laptop serves (``python -m rezero_media``).

Settings come from the environment only: MEDIA_DATABASE_URL (login rezero_media),
MEDIA_API_KEY, BLOB_READ_WRITE_TOKEN, and on the laptop MEDIA_API_URL.
A failure is logged as a code and an error ID, never a value.
"""

from __future__ import annotations

import os
import secrets
import sys
from collections.abc import Callable, Iterable, Mapping
from http import HTTPStatus
from typing import Any

from rezero_media.api import Api, ApiError
from rezero_media.blob import Blob, BlobError
from rezero_media.db import Files
from rezero_media.service import Request, Response, Service, problem

PREFIX = "/api/v1/media"
_MAX_BODY = 4096
_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

# The same headers Go sends with its answers (SEC-3). No Content-Security-Policy on a
# file: the browser's own PDF viewer must be able to draw it; nosniff keeps its type.
SECURITY = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "permissions-policy": "accelerometer=(), browsing-topics=(), camera=(), geolocation=(), "
    "gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()",
    "x-frame-options": "DENY",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-resource-policy": "same-origin",
    "x-robots-tag": "noindex",
}


def api_address(env: Mapping[str, str], host: str) -> str:
    """Where the Go API is: this very deployment on Vercel, else the laptop's server."""
    if env.get("VERCEL"):
        if not host.endswith(".vercel.app") or "/" in host or "@" in host:
            raise ApiError("api.bad_host")
        return "https://" + host
    return env.get("MEDIA_API_URL", "http://127.0.0.1:8080")


def service_from(env: Mapping[str, str], host: str) -> Service:
    key = env.get("MEDIA_API_KEY", "")
    database = env.get("MEDIA_DATABASE_URL", "")
    if len(key) < 32 or not database:
        raise ApiError("media.not_set_up")
    token = env.get("BLOB_READ_WRITE_TOKEN", "").strip().strip("\"'")
    return Service(
        Blob(token),
        Files(database),
        Api(api_address(env, host), key, env.get("VERCEL_AUTOMATION_BYPASS_SECRET", "")),
        key,
    )


def _request(environ: Mapping[str, Any]) -> Request:
    headers = {
        name[5:].replace("_", "-").lower(): str(value)
        for name, value in environ.items()
        if name.startswith("HTTP_")
    }
    path = str(environ.get("PATH_INFO", ""))
    length = str(environ.get("CONTENT_LENGTH") or "0")
    size = int(length) if length.isdigit() else 0
    body = environ["wsgi.input"].read(size) if 0 < size <= _MAX_BODY else b""
    return Request(
        str(environ.get("REQUEST_METHOD", "")),
        path.removeprefix(PREFIX),
        headers,
        body,
        str(environ.get("QUERY_STRING", "")),
    )


def _failed(code: str) -> Response:
    error_id = "E-" + "".join(secrets.choice(_ALPHABET) for _ in range(6))
    sys.stderr.write(f"error {error_id} media {code}\n")
    return problem(500, "Something went wrong.", errorId=error_id)


def application(
    make: Callable[[str], Service],
) -> Callable[[Mapping[str, Any], Callable[..., Any]], Iterable[bytes]]:
    def app(environ: Mapping[str, Any], start_response: Callable[..., Any]) -> Iterable[bytes]:
        try:
            request = _request(environ)
            host = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
            response = make(host).handle(request)
        except (ApiError, BlobError) as exc:
            response = _failed(str(exc))
        except Exception as exc:  # noqa: BLE001 - only the class's name: a message can quote a value
            response = _failed(type(exc).__name__)
        headers = {**SECURITY, "cache-control": "private, no-store", **response.headers}
        status = HTTPStatus(response.status)
        start_response(f"{status.value} {status.phrase}", list(headers.items()))
        return response.body

    return app


app = application(lambda host: service_from(os.environ, host))
