"""Pictures: that one really decodes, its pixel size, and its small WebP copy (phase 38)."""

from __future__ import annotations

import io

from PIL import Image, ImageOps

MAX_PIXELS = 50_000_000
"""A larger picture is refused before it is decoded."""
THUMB_WIDTH = 420
"""Three times the Story page's 140 px cover."""
SPINE_WIDTH = 120
"""Three times the widest spine on the shelf."""


def pixel_size(data: bytes) -> tuple[int, int] | None:
    """(width, height) of a picture that decodes whole, else None."""
    try:
        with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
            width, height = image.size
            if width < 1 or height < 1 or width * height > MAX_PIXELS:
                return None
            image.load()
            return width, height
    except Exception:  # noqa: BLE001 - a decoder's messages can quote content
        return None


def stands(data: bytes) -> bool:
    """Whether a picture is taller than wide, turned the way it is meant."""
    with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
        width, height = image.size
        sideways = image.getexif().get(0x0112, 1) in (5, 6, 7, 8)
    return width > height if sideways else height > width


def thumbnail(data: bytes, widest: int = THUMB_WIDTH) -> bytes:
    """The picture as WebP, at most ``widest`` wide, turned the way it is meant."""
    with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
        upright = ImageOps.exif_transpose(image)
        if upright.width > widest:
            height = max(1, round(upright.height * widest / upright.width))
            upright = upright.resize((widest, height), Image.Resampling.LANCZOS)
        if upright.mode not in ("RGB", "RGBA"):
            upright = upright.convert("RGBA")
        out = io.BytesIO()
        upright.save(out, "WEBP", quality=82, method=4)
        return out.getvalue()
