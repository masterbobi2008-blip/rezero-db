"""Vercel's entry file for the media service (Python): the code lives in media/ (phase 38)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "media" / "src"))

from rezero_media.web import app

__all__ = ["app"]
