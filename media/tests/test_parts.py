"""The store's upload token, the Go API's address, and the files Vercel reads."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from rezero_media.api import Api, ApiError
from rezero_media.blob import Blob, BlobError
from rezero_media.web import api_address

ROOT = Path(__file__).resolve().parents[2]
MADE_UP = "vercel_blob_rw_StoreId123_madeupsecret"


def test_an_upload_token_is_for_one_name_type_and_size() -> None:
    url, headers = Blob(MADE_UP).client_upload("up/a.pdf", "application/pdf", 1234, 99)
    assert url == "https://vercel.com/api/blob/?pathname=up%2Fa.pdf"
    token = headers["authorization"].removeprefix("Bearer vercel_blob_client_StoreId123_")
    signature, _, payload = base64.b64decode(token).decode().partition(".")
    assert signature == hmac.new(MADE_UP.encode(), payload.encode(), hashlib.sha256).hexdigest()
    assert json.loads(base64.b64decode(payload)) == {
        "pathname": "up/a.pdf",
        "maximumSizeInBytes": 1234,
        "allowedContentTypes": ["application/pdf"],
        "validUntil": 99,
        "addRandomSuffix": False,
        "allowOverwrite": False,
    }
    assert MADE_UP not in json.dumps(headers) + url
    assert headers["x-vercel-blob-access"] == "private"


def test_a_wrong_store_token_is_refused_without_showing_it() -> None:
    with pytest.raises(BlobError) as caught:
        Blob("something-else")
    assert str(caught.value) == "blob.bad_token"
    assert MADE_UP not in repr(Blob(MADE_UP))


def test_the_go_api_address() -> None:
    assert api_address({}, "anything") == "http://127.0.0.1:8080"
    assert api_address({"VERCEL": "1"}, "x.vercel.app") == "https://x.vercel.app"
    for host in ("evil.test", "x.vercel.app.evil.test", "a@x.vercel.app", ""):
        with pytest.raises(ApiError):
            api_address({"VERCEL": "1"}, host)
    with pytest.raises(ApiError):
        Api("http://not-this-laptop.test", "k")


def test_vercels_requirements_are_the_locked_ones() -> None:
    """Vercel installs one file for both Python functions (phase 71): this service's
    locked modules and the jobs service's, each once
    (.github/scripts/api-requirements.sh)."""
    made = {*_locked("media"), *_locked("jobs")}  # both use psycopg since phase 73
    there = (ROOT / "api" / "requirements.txt").read_text(encoding="utf-8").splitlines()
    assert sorted(there) == sorted(made)
    names = [line.partition("==")[0] for line in there]
    assert len(names) == len(set(names))


def _locked(project: str) -> list[str]:
    uv = shutil.which("uv")
    assert uv
    return subprocess.run(  # noqa: S603 - fixed command
        [
            uv,
            "export",
            "--locked",
            "--no-dev",
            "--no-emit-project",
            "--no-hashes",
            "--no-header",
            "--no-annotate",
        ],
        cwd=ROOT / project,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.splitlines()


def test_vercel_runs_the_python_the_code_is_written_for() -> None:
    """Without the file Vercel takes its own default, and the service can't even be read."""
    wanted = (ROOT / "media" / ".python-version").read_text(encoding="utf-8")
    assert (ROOT / "api" / ".python-version").read_text(encoding="utf-8") == wanted
