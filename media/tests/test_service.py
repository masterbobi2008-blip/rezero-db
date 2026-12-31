"""The service with a made-up store, made-up records and a made-up Go API. No real file."""

from __future__ import annotations

import base64
import hashlib
import io
import json
import zipfile
from collections.abc import Iterator

import pytest
from PIL import Image

from rezero_media import checks, images
from rezero_media.db import New, Row
from rezero_media.service import ALLOWANCE_BYTES, Request, Response, Service
from rezero_media.web import application

KEY = "made-up-key-for-tests-only-0123456789"
HOME = {"cookie": "session=made-up", "sec-fetch-site": "same-origin", "host": "app.test"}


class Store:
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}
        self.deleted: list[str] = []
        self.reads: list[str] = []
        self.extra_bytes = 0

    def client_upload(
        self, pathname: str, content_type: str, size: int, until_ms: int
    ) -> tuple[str, dict[str, str]]:
        return "https://store.test/?pathname=" + pathname, {"x-content-type": content_type}

    def stream(self, pathname: str) -> tuple[int, Iterator[bytes]] | None:
        self.reads.append(pathname)
        data = self.files.get(pathname)
        return None if data is None else (len(data), iter([data]))

    def read(self, pathname: str, limit: int) -> bytes | None:
        self.reads.append(pathname)
        data = self.files.get(pathname)
        return None if data is None else data[: limit + 1]

    def exists(self, pathname: str) -> bool:
        return pathname in self.files

    def put(self, pathname: str, data: bytes, content_type: str) -> None:
        assert pathname not in self.files, "never overwrites"
        self.files[pathname] = data

    def delete(self, pathname: str) -> None:
        self.deleted.append(pathname)
        self.files.pop(pathname, None)

    def total_bytes(self) -> int:
        return self.extra_bytes + sum(map(len, self.files.values()))


class Records:
    def __init__(self) -> None:
        self.rows: list[Row] = []

    def get(self, file_id: str) -> Row | None:
        return next((r for r in self.rows if r.id == file_id), None)

    def by_key(self, storage_key: str) -> Row | None:
        return next((r for r in self.rows if r.storage_key == storage_key), None)

    def same(self, sha256: str, purpose: str, name: str) -> Row | None:
        return next(
            (r for r in self.rows if (r.sha256, r.purpose, r.name) == (sha256, purpose, name)), None
        )

    def add(self, new: New) -> str:
        file_id = f"00000000-0000-4000-8000-{len(self.rows) + 1:012d}"
        self.rows.append(
            Row(
                file_id,
                new.storage_key,
                new.purpose,
                new.name,
                new.content_type,
                new.size,
                new.sha256,
            )
        )
        return file_id


class Gate:
    def __init__(self) -> None:
        self.session = True
        self.hidden: set[str] = set()
        self.asked: list[str] = []

    def signed_in(self, cookie: str) -> bool:
        return self.session

    def may_show(self, cookie: str, file_id: str) -> int:
        self.asked.append(file_id)
        if not self.session:
            return 401
        return 404 if file_id in self.hidden else 204


class World:
    def __init__(self) -> None:
        self.store, self.records, self.gate = Store(), Records(), Gate()
        self.time = 1_000_000.0
        self.service = Service(self.store, self.records, self.gate, KEY, lambda: self.time)

    def call(
        self,
        method: str,
        path: str,
        body: object = None,
        headers: dict[str, str] | None = None,
        query: str = "",
    ) -> Response:
        raw = b"" if body is None else json.dumps(body).encode()
        return self.service.handle(Request(method, path, HOME | (headers or {}), raw, query))

    def start(self, name: str, size: int, purpose: str = "attachment") -> Response:
        return self.call("POST", "/uploads", {"purpose": purpose, "name": name, "size": size})

    def upload(self, name: str, data: bytes, purpose: str = "attachment") -> Response:
        """What the browser does: ask, send to the store, finish."""
        ticket = started(self.start(name, len(data), purpose))
        self.store.files[ticket["url"].split("pathname=")[1]] = data
        return self.call("POST", f"/uploads/{ticket['id']}/finish")


def raw(response: Response) -> bytes:
    return b"".join(response.body)


def document(response: Response) -> dict[str, object]:
    value: dict[str, object] = json.loads(raw(response))
    return value


def started(response: Response) -> dict[str, str]:
    value: dict[str, str] = json.loads(raw(response))
    return value


def picture(width: int = 600, height: int = 900, kind: str = "PNG") -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (40, 90, 160)).save(out, kind)
    return out.getvalue()


def zipped(entries: dict[str, str]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as made:
        for name, text in entries.items():
            made.writestr(name, text)
    return out.getvalue()


PDF = b"%PDF-1.7\nmade-up\n%%EOF\n"


@pytest.mark.parametrize(
    ("data", "content_type"),
    [
        (PDF, "application/pdf"),
        (zipped({"mimetype": "application/epub+zip"}), "application/epub+zip"),
        (zipped({"word/document.xml": "<w/>"}), checks.NAMED["attachment"]["docx"]),
        (picture(kind="PNG"), "image/png"),
        (picture(kind="JPEG"), "image/jpeg"),
        (picture(kind="WEBP"), "image/webp"),
        (zipped({"notes.txt": "x"}), None),
        (b"just some text", None),
        (b"<svg xmlns='http://www.w3.org/2000/svg'/>", None),
        (b"PK\x03\x04 broken", None),
    ],
)
def test_the_type_comes_from_the_bytes(data: bytes, content_type: str | None) -> None:
    assert checks.sniff(data, "attachment") == content_type


def test_a_cover_is_only_a_picture() -> None:
    assert checks.sniff(PDF, "cover") is None
    assert checks.claimed_type("cover", "a.pdf") is None
    assert checks.claimed_type("cover", "a.JPG") == "image/jpeg"


def test_a_good_pdf_is_kept_under_its_own_name() -> None:
    world = World()
    done = world.upload("folder\\My notes.pdf", PDF)
    assert done.status == 200
    row = world.records.rows[0]
    assert (row.name, row.content_type, row.size) == ("My notes.pdf", "application/pdf", len(PDF))
    assert row.sha256 == hashlib.sha256(PDF).hexdigest()
    assert world.store.deleted == []


def test_a_covers_file_name_is_not_kept() -> None:
    world = World()
    assert world.upload("what it shows.png", picture(), "cover").status == 200
    assert world.records.rows[0].name == "cover.png"


@pytest.mark.parametrize(
    ("name", "data", "purpose"),
    [
        ("text renamed.pdf", b"just some text", "attachment"),
        ("text renamed.png", b"just some text", "cover"),
        ("broken.png", picture()[:60], "cover"),
        ("a pdf.png", PDF, "cover"),
    ],
)
def test_a_fake_file_is_removed_and_never_recorded(name: str, data: bytes, purpose: str) -> None:
    world = World()
    done = world.upload(name, data, purpose)
    assert done.status == 422
    assert document(done)["detail"] == checks.WRONG_TYPE[purpose]
    assert world.records.rows == []
    assert world.store.files == {}
    assert len(world.store.deleted) == 1


@pytest.mark.parametrize(
    ("name", "size", "purpose"),
    [
        ("a.exe", 10, "attachment"),
        ("no extension", 10, "attachment"),
        ("a.pdf", 10, "cover"),
        ("a.pdf", 0, "attachment"),
        ("a.pdf", 50 * checks.MB + 1, "attachment"),
        ("a.png", 10 * checks.MB + 1, "cover"),
    ],
)
def test_no_token_for_the_wrong_type_or_size(name: str, size: int, purpose: str) -> None:
    assert World().start(name, size, purpose).status == 422


def test_no_token_past_the_free_allowance() -> None:
    world = World()
    world.store.extra_bytes = ALLOWANCE_BYTES
    assert world.start("a.pdf", 10).status == 422


def test_an_upload_that_never_arrived() -> None:
    world = World()
    ticket = started(world.start("a.pdf", len(PDF)))
    assert world.call("POST", f"/uploads/{ticket['id']}/finish").status == 422
    assert world.records.rows == []


def test_an_upload_cut_short_is_removed() -> None:
    world = World()
    ticket = started(world.start("a.pdf", len(PDF)))
    world.store.files[ticket["url"].split("pathname=")[1]] = PDF[:5]
    assert world.call("POST", f"/uploads/{ticket['id']}/finish").status == 422
    assert world.store.files == {}


def test_a_forged_or_old_ticket_does_nothing() -> None:
    world = World()
    ticket = started(world.start("a.pdf", len(PDF)))
    body, _, signature = ticket["id"].partition(".")
    claim = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    forged = base64.urlsafe_b64encode(json.dumps(claim | {"size": 1}).encode()).decode()
    world.store.files["gen1/attachment/kept.pdf"] = PDF
    assert world.call("POST", f"/uploads/{forged}.{signature}/finish").status == 422
    world.time += 601
    assert world.call("POST", f"/uploads/{ticket['id']}/finish").status == 422
    assert world.store.deleted == []


def test_finishing_twice_gives_the_same_file_and_deletes_nothing() -> None:
    world = World()
    ticket = started(world.start("a.pdf", len(PDF)))
    world.store.files[ticket["url"].split("pathname=")[1]] = PDF
    first = document(world.call("POST", f"/uploads/{ticket['id']}/finish"))
    second = document(world.call("POST", f"/uploads/{ticket['id']}/finish"))
    assert first == second
    assert world.store.deleted == []


def test_the_same_file_again_reuses_the_first_one() -> None:
    world = World()
    first = document(world.upload("a.pdf", PDF))
    kept = world.records.rows[0].storage_key
    assert document(world.upload("a.pdf", PDF)) == first
    assert list(world.store.files) == [kept]
    assert len(world.records.rows) == 1


@pytest.mark.parametrize("path", ["", "/thumb", "/status"], ids=["file", "thumbnail", "status"])
def test_a_hidden_cover_sends_nothing(path: str) -> None:
    world = World()
    file_id = str(document(world.upload("a.png", picture(), "cover"))["file"])
    world.gate.hidden.add(file_id)
    world.store.reads.clear()
    hidden = world.call("GET", f"/files/{file_id}{path}")
    unknown = world.call("GET", f"/files/00000000-0000-4000-8000-999999999999{path}")
    assert hidden.status == unknown.status == 404
    assert raw(hidden) == raw(unknown)
    assert world.store.reads == []


def test_a_cached_copy_is_asked_about_again() -> None:
    world = World()
    file_id = str(document(world.upload("a.png", picture(), "cover"))["file"])
    first = world.call("GET", f"/files/{file_id}/thumb")
    seen = {"if-none-match": first.headers["etag"]}
    assert world.call("GET", f"/files/{file_id}/thumb", headers=seen).status == 304
    world.gate.hidden.add(file_id)
    assert world.call("GET", f"/files/{file_id}/thumb", headers=seen).status == 404


def test_nothing_without_sign_in() -> None:
    world = World()
    file_id = str(document(world.upload("a.pdf", PDF))["file"])
    world.gate.session = False
    assert world.call("GET", f"/files/{file_id}").status == 401
    assert world.start("a.pdf", 10).status == 401


def test_a_write_from_another_site_is_refused() -> None:
    world = World()
    body = {"purpose": "attachment", "name": "a.pdf", "size": 10}
    assert world.call("POST", "/uploads", body, {"sec-fetch-site": "cross-site"}).status == 403


def test_a_file_opens_with_its_name_and_type() -> None:
    world = World()
    file_id = str(document(world.upload("Å notes.pdf", PDF))["file"])
    got = world.call("GET", f"/files/{file_id}")
    assert raw(got) == PDF
    assert got.headers["content-type"] == "application/pdf"
    assert got.headers["content-disposition"] == "inline; filename*=UTF-8''%C3%85%20notes.pdf"


def test_a_thumbnail_is_made_once() -> None:
    world = World()
    file_id = str(document(world.upload("a.png", picture(1000, 1500), "cover"))["file"])
    small = raw(world.call("GET", f"/files/{file_id}/thumb"))
    with Image.open(io.BytesIO(small)) as image:
        assert (image.format, image.size) == ("WEBP", (images.THUMB_WIDTH, 630))
    assert raw(world.call("GET", f"/files/{file_id}/thumb")) == small
    assert sum(key.startswith("thumb/") for key in world.store.files) == 1


def test_a_missing_file() -> None:
    world = World()
    file_id = str(document(world.upload("a.pdf", PDF))["file"])
    assert document(world.call("GET", f"/files/{file_id}/status")) == {"missing": False}
    world.store.files.clear()
    assert document(world.call("GET", f"/files/{file_id}/status")) == {"missing": True}
    assert world.call("GET", f"/files/{file_id}").status == 404


def test_a_failure_says_a_code_and_no_value(capsys: pytest.CaptureFixture[str]) -> None:
    def broken(host: str) -> Service:
        raise RuntimeError("secret-looking text " + KEY)

    sent: list[str] = []
    body = b"".join(application(broken)({"REQUEST_METHOD": "GET"}, lambda s, h: sent.append(s)))
    assert sent == ["500 Internal Server Error"]
    logged = capsys.readouterr().err
    assert "RuntimeError" in logged
    assert KEY not in logged + body.decode()
