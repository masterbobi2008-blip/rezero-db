"""The covers and the attached file, read from the backup zip (phase 22).

Everything is generated here: tiny images and a made-up PDF, never a real
cover. A file's name, stored name and size must never reach the screen.
"""

from __future__ import annotations

import hashlib
import io
import struct
import zipfile
from pathlib import Path

import pytest

from rezero_move import fake, files, pipeline, report, safe, workbook
from rezero_move.safe import MoveError

from .conftest import replace_in_zip

BAD = "CANARY#777 junk"


def jpeg(width: int, height: int) -> bytes:
    """A JPEG header with its size (a picture that wouldn't open, which is fine here)."""
    app0 = b"\xff\xe0" + struct.pack(">H", 16) + b"JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
    frame = b"\xff\xc0" + struct.pack(">HBHHB", 11, 8, height, width, 1) + b"\x01\x11\x00"
    return b"\xff\xd8" + app0 + frame + b"\xff\xd9"


def zipped(entries: dict[str, bytes]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as bundle:
        for name, data in entries.items():
            bundle.writestr(name, data)
    return out.getvalue()


def test_the_three_image_kinds_give_their_type_and_pixel_size() -> None:
    assert files.classify(fake.png(220, 330), "cover") == ("image/png", "png", (220, 330))
    assert files.classify(jpeg(640, 480), "cover") == ("image/jpeg", "jpg", (640, 480))
    assert files.classify(fake.webp(300, 400), "cover") == ("image/webp", "webp", (300, 400))


def test_a_webp_of_the_other_two_kinds_gives_its_size_too() -> None:
    lossy = (
        b"VP8 " + struct.pack("<I", 20) + b"\x00\x00\x00\x9d\x01\x2a" + struct.pack("<HH", 321, 123)
    )
    lossy += b"\x00" * 10
    data = b"RIFF" + struct.pack("<I", 4 + len(lossy)) + b"WEBP" + lossy
    assert files.classify(data, "cover") == ("image/webp", "webp", (321, 123))
    extended = b"VP8X" + struct.pack("<I", 10) + b"\x00" * 4
    extended += (500 - 1).to_bytes(3, "little") + (250 - 1).to_bytes(3, "little")
    data = b"RIFF" + struct.pack("<I", 4 + len(extended)) + b"WEBP" + extended
    assert files.classify(data, "cover") == ("image/webp", "webp", (500, 250))


def test_the_type_comes_from_the_bytes_not_the_name() -> None:
    assert files.classify(b"just some text", "cover") is None
    assert files.classify(b"GIF89a....", "cover") is None
    assert files.classify(b"\x89PNG\r\n\x1a\n", "cover") is None  # a header with no size


def test_an_attachment_may_be_a_document_a_cover_may_not() -> None:
    pdf = fake.pdf("made up")
    assert files.classify(pdf, "attachment") == ("application/pdf", "pdf", None)
    assert files.classify(pdf, "cover") is None
    epub = zipped({"mimetype": b"application/epub+zip", "a.xhtml": b"x"})
    assert files.classify(epub, "attachment") == ("application/epub+zip", "epub", None)
    docx = zipped({"[Content_Types].xml": b"x", "word/document.xml": b"x"})
    assert files.classify(docx, "attachment") is not None
    assert files.classify(docx, "attachment")[1] == "docx"  # type: ignore[index]
    assert files.classify(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"x" * 20, "attachment") is not None
    assert files.classify(zipped({"other.txt": b"x"}), "attachment") is None
    assert files.classify(b"PK\x03\x04 not really a zip", "attachment") is None
    assert files.classify(fake.png(10, 10), "attachment") is not None  # images are fine too


def test_every_named_file_is_read_and_counted(backup: Path) -> None:
    inputs = pipeline.read_inputs(backup)
    found = inputs.files
    assert set(found.by_name) == {
        ("cover", "cover-0001.webp"),
        ("cover", "cover-0002.webp"),
        ("cover", "cover-0002-copy.webp"),
        ("cover", "cover-0008.webp"),
        ("attachment", "abc.pdf"),
    }
    assert found.unnamed == 1  # the cover in the zip that no row names
    assert len(found.distinct()) == 4  # the copy is the same bytes as cover 2
    cover = found.by_name[("cover", "cover-0001.webp")]
    assert (cover.width, cover.height, cover.content_type) == (300, 400, "image/webp")
    assert cover.key == f"gen1/cover/{cover.sha256}.webp"
    assert len(cover.sha256) == 64
    pdf = found.by_name[("attachment", "abc.pdf")]
    assert (pdf.content_type, pdf.width, pdf.height) == ("application/pdf", None, None)
    assert files.summary(found) == {
        "distinct cover files": 3,
        "distinct attached files": 1,
        "bytes in all of them": sum(i.size for i in found.distinct().values()),
        "named again under the same bytes": 1,
        "covers under 200 px on a side": 1,
        "zip entries no row names": 1,
    }


def test_the_bytes_read_for_the_upload_are_the_bytes_checked(backup: Path) -> None:
    inputs = pipeline.read_inputs(backup)
    info = inputs.files.by_name[("cover", "cover-0001.webp")]
    data = files.read_entry(inputs.zip_path, info)
    assert hashlib.sha256(data).hexdigest() == info.sha256
    # The zip changes after the check: what would be uploaded is no longer what was checked.
    replace_in_zip(inputs.zip_path, "covers/cover-0001.webp", fake.webp(300, 400, seed=99))
    with pytest.raises(MoveError) as caught:
        files.read_entry(inputs.zip_path, info)
    assert caught.value.code == "files.changed"


@pytest.mark.parametrize(
    ("entry", "data", "code", "table", "column"),
    [
        ("covers/cover-0001.webp", None, "files.missing", "Volume", "CoverFile"),
        ("covers/cover-0001.webp", b"", "files.empty", "Volume", "CoverFile"),
        (
            "covers/cover-0001.webp",
            b"%PDF-1.4 not a picture",
            "files.type_not_allowed",
            "Volume",
            "CoverFile",
        ),
        ("covers/cover-0008.webp", b"x" * 40, "files.type_not_allowed", "SideStory", "CoverFile"),
        ("files/abc.pdf", None, "files.missing", "StoryFile", "StoredName"),
        (
            "files/abc.pdf",
            b"plain text, no type",
            "files.type_not_allowed",
            "StoryFile",
            "StoredName",
        ),
    ],
)
def test_a_bad_file_stops_the_run_with_its_row_and_column(
    backup: Path, entry: str, data: bytes | None, code: str, table: str, column: str
) -> None:
    replace_in_zip(next(backup.glob("*.zip")), entry, data)
    with pytest.raises(MoveError) as caught:
        pipeline.read_inputs(backup)
    error = caught.value
    assert error.code == code
    assert (error.table, error.column) == (table, column)
    assert error.row is not None
    assert safe.CANARY not in str(error)
    assert "cover-" not in str(error)  # a file's name is never in an error


def test_a_file_over_its_limit_is_refused_before_it_is_read(
    backup: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(files, "MAX_COVER", 40)
    with pytest.raises(MoveError) as caught:
        pipeline.read_inputs(backup)
    assert caught.value.code == "files.too_large"
    monkeypatch.undo()
    monkeypatch.setattr(files, "MAX_ATTACHMENT", 10)
    with pytest.raises(MoveError) as caught:
        pipeline.read_inputs(backup)
    assert (caught.value.code, caught.value.table) == ("files.too_large", "StoryFile")


@pytest.mark.parametrize("name", ["../secret.webp", "a/b.webp", "a\\b.webp", ".."])
def test_a_name_that_could_leave_its_folder_is_refused(
    tmp_path: Path, world: fake.World, name: str
) -> None:
    world["Volume"][0]["CoverFile"] = name
    folder = tmp_path / "bad-name"
    fake.write_backup(folder, world)
    inputs = pipeline.read_inputs(folder, with_files=False)
    with pytest.raises(MoveError) as caught:
        pipeline.add_files(inputs)
    assert caught.value.code in {"files.bad_name", "files.missing"}
    assert (caught.value.table, caught.value.column) == ("Volume", "CoverFile")


def test_a_cell_naming_a_file_that_is_missing_prints_no_cell(
    tmp_path: Path, world: fake.World
) -> None:
    world["Volume"][0]["CoverFile"] = f"{BAD}.webp"
    folder = tmp_path / "bad"
    archive, _ = fake.write_backup(folder, world)
    replace_in_zip(archive, f"covers/{BAD}.webp", None)  # the row names a file the zip lacks
    with pytest.raises(MoveError) as caught:
        pipeline.read_inputs(folder)
    assert caught.value.code == "files.missing"
    assert safe.CANARY not in str(caught.value)


def test_the_folder_name_in_the_zip_may_be_in_any_case_or_use_backslashes(
    tmp_path: Path, world: fake.World
) -> None:
    folder = tmp_path / "windows"
    archive, _ = fake.write_backup(folder, world)
    with zipfile.ZipFile(archive) as old:
        kept = {n: old.read(n) for n in old.namelist()}
    with zipfile.ZipFile(archive, "w") as new:
        for name, data in kept.items():
            new.writestr(name.replace("covers/", "Covers\\").replace("files/", "FILES/"), data)
    found = pipeline.read_inputs(folder).files
    assert len(found.by_name) == 5
    assert found.unnamed == 1


def test_a_clean_report_names_no_file(backup: Path) -> None:
    from rezero_move import seeds

    from .conftest import counter_ids

    inputs = pipeline.read_inputs(backup)
    _, rep = pipeline.plan_and_report(inputs, seeds.standard(counter_ids()), counter_ids())
    text = report.render(rep)
    assert "distinct cover files: 3" in text
    assert "zip entries no row names: 1" in text
    for name in ("cover-0001", "abc.pdf", "webp", "sha"):
        assert name not in text
    assert workbook.zip_entry_counts(inputs.zip_path) == {"covers": 5, "files": 1}
