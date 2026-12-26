"""The service on the laptop, on port 8081 (the web app's dev server sends /api/v1/media here)."""

from __future__ import annotations

import sys
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIRequestHandler, WSGIServer, make_server

from rezero_media.web import app


class _Server(ThreadingMixIn, WSGIServer):
    daemon_threads = True


class _Quiet(WSGIRequestHandler):
    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        """No request line: it would hold file IDs and tickets."""


def main() -> None:
    with make_server("127.0.0.1", 8081, app, _Server, _Quiet) as server:
        sys.stdout.write("The media service is on http://127.0.0.1:8081\n")
        sys.stdout.flush()
        server.serve_forever()


if __name__ == "__main__":
    main()
