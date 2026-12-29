"""Vercel's entry file for the jobs service (Python): the code lives in jobs/ (phase 71)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "jobs" / "src"))

from rezero_jobs.web import app

__all__ = ["app"]
