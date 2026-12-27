"""What a file is, by its bytes, and what each purpose allows (phase 38; 03, "Covers").

The name only says what the upload token may carry. What is kept, and served, is
what the bytes say.
"""

from __future__ import annotations

import io
import zipfile

from rezero_media import images

MB = 1024 * 1024
LIMITS = {"cover": 10 * MB, "attachment": 50 * MB, "spine": 10 * MB}
"""The largest file of each purpose (covers as gen 1; attachments: Bobi's pick 1B)."""

_PICTURES = {
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "jfif": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
}
_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
_DOCUMENTS = {
    "pdf": "application/pdf",
    "epub": "application/epub+zip",
    "doc": "application/msword",
    "docx": _DOCX,
}
NAMED = {"cover": _PICTURES, "attachment": {**_PICTURES, **_DOCUMENTS}, "spine": _PICTURES}
EXTENSIONS = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/pdf": "pdf",
    "application/epub+zip": "epub",
    "application/msword": "doc",
    _DOCX: "docx",
}

WRONG_TYPE = {
    "cover": "That file isn't a JPEG, PNG or WebP picture.",
    "attachment": "That file isn't a PDF, EPUB, Word document or picture.",
    "spine": "That file isn't a JPEG, PNG or WebP picture.",
}
WRONG_LINK = "That link doesn't open a JPEG, PNG or WebP picture."
NOT_TALL = "A spine has to be taller than it is wide."
TOO_BIG = {
    "cover": "That picture is over 10 MB.",
    "attachment": "That file is over 50 MB.",
    "spine": "That picture is over 10 MB.",
}


class FileRefusedError(Exception):
    """A file its purpose doesn't allow. ``words`` are for the person."""

    def __init__(self, words: str) -> None:
        super().__init__("refused")
        self.words = words


def claimed_type(purpose: str, name: str) -> str | None:
    """The type the name claims, when the purpose allows it."""
    _, dot, extension = name.rpartition(".")
    return NAMED[purpose].get(extension.lower()) if dot else None


def clean_name(name: str) -> str:
    """A file's own name without any folder or control character."""
    last = name.replace("\\", "/").rsplit("/", 1)[-1]
    return "".join(c for c in last if c.isprintable()).strip()[:200]


def sniff(data: bytes, purpose: str) -> str | None:
    """The content type by the file's first bytes, when the purpose allows it."""
    found: str | None = None
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        found = "image/png"
    elif data.startswith(b"\xff\xd8\xff"):
        found = "image/jpeg"
    elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        found = "image/webp"
    elif data.startswith(b"%PDF-"):
        found = "application/pdf"
    elif data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        found = "application/msword"
    elif data.startswith(b"PK\x03\x04"):
        found = _zipped(data)
    return found if found in NAMED[purpose].values() else None


def _zipped(data: bytes) -> str | None:
    """An EPUB or a Word document; any other zip is nothing."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as inner:
            names = set(inner.namelist())
            small = "mimetype" in names and inner.getinfo("mimetype").file_size < 100
            if small and inner.read("mimetype").strip() == b"application/epub+zip":
                return "application/epub+zip"
            if "word/document.xml" in names:
                return _DOCX
    except Exception:  # noqa: BLE001 - a zip's own messages can quote content
        return None
    return None


def check(purpose: str, data: bytes) -> tuple[str, int | None, int | None]:
    """(content type, width, height) of a file by its bytes; FileRefusedError when it won't do."""
    content_type = sniff(data, purpose)
    if content_type is None:
        raise FileRefusedError(WRONG_TYPE[purpose])
    if not content_type.startswith("image/"):
        return content_type, None, None
    pixels = images.pixel_size(data)
    if pixels is None:
        raise FileRefusedError(WRONG_TYPE[purpose])
    if purpose == "spine" and not images.stands(data):
        raise FileRefusedError(NOT_TALL)
    return content_type, *pixels
