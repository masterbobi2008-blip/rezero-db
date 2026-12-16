"""Gen 1's cover files and attached files, read from the backup zip (phase 22).

The rows name the files (``Volume.CoverFile``, ``SourceBook.CoverFile``,
``SideStory.CoverFile``, ``StoryFile.StoredName``); the zip holds them under
``covers/`` and ``files/``. This module opens only the entries a row names,
checks each one (a missing entry, a type that isn't allowed, a size over the
limit, all stop the move before anything is uploaded or written) and works out
what ``media.file`` needs: the SHA-256, the size, the type by its first bytes
(never by its name) and, for an image, its pixel size.

Nothing here prints. A file's name, stored name and size per file never leave
this module: the report holds counts and a total (D8). An error is a
``MoveError`` with the table, the row and the column of the cell that names the
file.
"""

from __future__ import annotations

import hashlib
import io
import struct
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

from rezero_move.safe import MoveError
from rezero_move.workbook import Gen1, Row

MAX_COVER = 10 * 1024 * 1024
"""A cover is at most 10 MB (docs/spec 02)."""
MAX_ATTACHMENT = 100 * 1024 * 1024
"""An attached file is at most 100 MB (docs/spec 07)."""
SMALL_COVER_SIDE = 200
"""Gen 1 asked for covers of at least 200 x 200 px on import (02); only counted here."""

# (gen-1 table, the column that names the file, what the file is for)
NAMED: tuple[tuple[str, str, str], ...] = (
    ("Volume", "CoverFile", "cover"),
    ("SourceBook", "CoverFile", "cover"),
    ("SideStory", "CoverFile", "cover"),
    ("StoryFile", "StoredName", "attachment"),
)
COVER_COLUMNS = {table: column for table, column, purpose in NAMED if purpose == "cover"}
"""The three gen-1 columns that name a cover."""

FOLDERS = {"cover": "covers", "attachment": "files"}
"""Where the zip keeps each kind."""


@dataclass(frozen=True)
class FileInfo:
    """One file as ``media.file`` will hold it."""

    entry: str  # the entry's own name in the zip (never printed)
    purpose: str  # "cover" or "attachment"
    sha256: str
    size: int
    content_type: str
    extension: str
    width: int | None
    height: int | None

    @property
    def key(self) -> str:
        """Its place in the Blob store: by checksum, so the same bytes are stored once."""
        return f"gen1/{self.purpose}/{self.sha256}.{self.extension}"


@dataclass
class Files:
    """Every file the rows name, read and checked."""

    by_name: dict[tuple[str, str], FileInfo] = field(default_factory=dict)  # (purpose, name)
    unnamed: int = 0  # zip entries under covers/ and files/ that no row names

    def get(self, purpose: str, name: str, row: Row, column: str) -> FileInfo:
        found = self.by_name.get((purpose, name))
        if found is None:  # the rows were read without their files: a programming mistake
            raise MoveError("files.not_read", row.table, row.number, column)
        return found

    def distinct(self) -> dict[str, FileInfo]:
        """The files by their Blob key: the same bytes named twice count once."""
        return {info.key: info for info in self.by_name.values()}


# ---- what a file is, by its first bytes ---------------------------------------------------


def _png_size(data: bytes) -> tuple[int, int] | None:
    if len(data) < 24 or data[12:16] != b"IHDR":
        return None
    width, height = struct.unpack(">II", data[16:24])
    return int(width), int(height)


# JPEG start-of-frame markers (the ones that carry the size).
_JPEG_FRAMES = frozenset(
    {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
)


def _jpeg_size(data: bytes) -> tuple[int, int] | None:
    at = 2
    while at + 4 <= len(data):
        if data[at] != 0xFF:
            return None
        marker = data[at + 1]
        if marker == 0xFF:  # padding
            at += 1
            continue
        if marker == 0x01 or 0xD0 <= marker <= 0xD8:  # markers with no length
            at += 2
            continue
        if marker == 0xD9:
            return None
        (length,) = struct.unpack(">H", data[at + 2 : at + 4])
        if length < 2:
            return None
        if marker in _JPEG_FRAMES:
            if at + 9 > len(data):
                return None
            height, width = struct.unpack(">HH", data[at + 5 : at + 9])
            return int(width), int(height)
        at += 2 + length
    return None


def _webp_size(data: bytes) -> tuple[int, int] | None:
    chunk, body = data[12:16], data[20:]
    if chunk == b"VP8 ":  # lossy
        if len(body) < 10 or body[3:6] != b"\x9d\x01\x2a":
            return None
        width, height = struct.unpack("<HH", body[6:10])
        return width & 0x3FFF, height & 0x3FFF
    if chunk == b"VP8L":  # lossless
        if len(body) < 5 or body[0] != 0x2F:
            return None
        bits = int.from_bytes(body[1:5], "little")
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    if chunk == b"VP8X":  # extended
        if len(body) < 10:
            return None
        return int.from_bytes(body[4:7], "little") + 1, int.from_bytes(body[7:10], "little") + 1
    return None


def _image(data: bytes) -> tuple[str, str, tuple[int, int]] | None:
    """(content type, extension, pixel size) of a JPEG, PNG or WebP, else None."""
    size: tuple[int, int] | None = None
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        size, found = _png_size(data), ("image/png", "png")
    elif data.startswith(b"\xff\xd8\xff"):
        size, found = _jpeg_size(data), ("image/jpeg", "jpg")
    elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        size, found = _webp_size(data), ("image/webp", "webp")
    else:
        return None
    if size is None or size[0] < 1 or size[1] < 1:
        return None
    return found[0], found[1], size


def _document(data: bytes) -> tuple[str, str] | None:
    """(content type, extension) of a PDF, EPUB, Word document or old Word file."""
    if data.startswith(b"%PDF-"):
        return "application/pdf", "pdf"
    if data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        return "application/msword", "doc"
    if data.startswith(b"PK\x03\x04"):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as inner:
                names = set(inner.namelist())
                if (
                    "mimetype" in names
                    and inner.read("mimetype").strip() == b"application/epub+zip"
                ):
                    return "application/epub+zip", "epub"
                if "word/document.xml" in names:
                    return (
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                        "docx",
                    )
        except Exception:  # noqa: BLE001 - a zip's own messages can quote content
            return None
    return None


def classify(data: bytes, purpose: str) -> tuple[str, str, tuple[int, int] | None] | None:
    """(content type, extension, pixel size) of an allowed file, else None.

    A cover must be a JPEG, PNG or WebP; an attachment may also be a PDF, EPUB or
    Word document (docs/spec 02). The type comes from the bytes, never the name.
    """
    image = _image(data)
    if image is not None:
        return image
    if purpose == "attachment":
        document = _document(data)
        if document is not None:
            return document[0], document[1], None
    return None


# ---- reading the zip ----------------------------------------------------------------------


def _index(archive: zipfile.ZipFile) -> dict[tuple[str, str], zipfile.ZipInfo]:
    """The zip's files under covers/ and files/, by (folder, name). The folder's
    case and a backslash from an older Windows zip are forgiven; the name is exact."""
    found: dict[tuple[str, str], zipfile.ZipInfo] = {}
    for info in archive.infolist():
        if info.is_dir():
            continue
        folder, _, name = info.filename.replace("\\", "/").partition("/")
        if folder.lower() in FOLDERS.values() and name:
            found[(folder.lower(), name)] = info
    return found


def _read_one(
    archive: zipfile.ZipFile,
    index: dict[tuple[str, str], zipfile.ZipInfo],
    purpose: str,
    name: str,
    row: Row,
    column: str,
) -> FileInfo:
    where = (row.table, row.number, column)
    if not name or "/" in name or "\\" in name or "\x00" in name or name in {".", ".."}:
        raise MoveError("files.bad_name", *where)
    entry = index.get((FOLDERS[purpose], name))
    if entry is None:
        raise MoveError("files.missing", *where)
    limit = MAX_COVER if purpose == "cover" else MAX_ATTACHMENT
    if entry.file_size > limit:
        raise MoveError("files.too_large", *where)
    if entry.file_size == 0:
        raise MoveError("files.empty", *where)
    try:
        data = archive.read(entry)
    except Exception:  # noqa: BLE001 - a zip's own messages can quote content
        raise MoveError("files.unreadable", *where) from None
    if len(data) > limit:
        raise MoveError("files.too_large", *where)
    kind = classify(data, purpose)
    if kind is None or (purpose == "cover" and kind[2] is None):
        raise MoveError("files.type_not_allowed", *where)
    content_type, extension, size = kind
    return FileInfo(
        entry=entry.filename,
        purpose=purpose,
        sha256=hashlib.sha256(data).hexdigest(),
        size=len(data),
        content_type=content_type,
        extension=extension,
        width=size[0] if size else None,
        height=size[1] if size else None,
    )


def read_files(zip_path: Path, gen1: Gen1) -> Files:
    """Opens every file the rows name and checks it; stops at the first bad one.

    Only the named entries are read, so a stray entry in the zip costs nothing
    (it is counted as unnamed). Nothing is written anywhere.
    """
    files = Files()
    try:
        archive_file = zipfile.ZipFile(zip_path)
    except Exception:  # noqa: BLE001
        raise MoveError("file.unreadable_backup") from None
    with archive_file as archive:
        index = _index(archive)
        used: set[tuple[str, str]] = set()
        for table, column, purpose in NAMED:
            for row in gen1.get(table, []):
                name = row.text(column)
                if name is None:
                    continue
                if (purpose, name) not in files.by_name:
                    files.by_name[(purpose, name)] = _read_one(
                        archive, index, purpose, name, row, column
                    )
                used.add((FOLDERS[purpose], name))
        files.unnamed = len(index) - len(used)
    return files


def read_entry(zip_path: Path, info: FileInfo) -> bytes:
    """The bytes of one checked file, for the upload. They must still hash the same."""
    try:
        with zipfile.ZipFile(zip_path) as archive:
            data = archive.read(info.entry)
    except Exception:  # noqa: BLE001
        raise MoveError("files.unreadable") from None
    if hashlib.sha256(data).hexdigest() != info.sha256:
        raise MoveError("files.changed")
    return data


def summary(files: Files) -> dict[str, int]:
    """The report's file counts: numbers only, never a name or a size per file."""
    distinct = files.distinct()
    covers = [i for i in distinct.values() if i.purpose == "cover"]
    return {
        "distinct cover files": len(covers),
        "distinct attached files": len(distinct) - len(covers),
        "bytes in all of them": sum(i.size for i in distinct.values()),
        "named again under the same bytes": len(files.by_name) - len(distinct),
        "covers under 200 px on a side": sum(
            1 for i in covers if min(i.width or 0, i.height or 0) < SMALL_COVER_SIDE
        ),
        "zip entries no row names": files.unnamed,
    }
