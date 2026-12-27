"""Printing a page to PDF with a headless browser (phase 38.3).

Bobi's laptop has Edge; CI has Chrome, which prints the same way. The browser
gets a throwaway profile, opens only files this tool wrote, and its own output
is never shown (it could quote a path or a title).
"""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

from rezero_library.safe import LibraryError

SECONDS = 180
_EDGE = (
    Path("Microsoft/Edge/Application/msedge.exe"),
    Path("Google/Chrome/Application/chrome.exe"),
)
_NAMES = ("microsoft-edge", "google-chrome", "chromium", "chromium-browser")


def find(chosen: str | None = None) -> Path:
    """The browser to print with: the one asked for, or the first one found."""
    if chosen:
        path = Path(chosen)
        if not path.is_file():
            raise LibraryError("browser.missing")
        return path
    for variable in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"):
        root = os.environ.get(variable)
        for place in _EDGE:
            if root and (Path(root) / place).is_file():
                return Path(root) / place
    for name in _NAMES:
        if found := shutil.which(name):
            return Path(found)
    raise LibraryError("browser.missing")


def print_pdf(browser: Path, page: Path, out: Path, profile: Path) -> None:
    """Prints one HTML file. The page's own CSS sets the paper and margins."""
    command = [
        str(browser),
        "--headless",
        "--disable-gpu",
        "--disable-extensions",
        "--no-first-run",
        "--no-pdf-header-footer",
        f"--user-data-dir={profile}",
        f"--print-to-pdf={out}",
        page.as_uri(),
    ]
    if os.name != "nt":
        command.insert(1, "--no-sandbox")  # CI's machines have no sandbox for it
    try:
        subprocess.run(  # noqa: S603 - our own arguments, no shell
            command, capture_output=True, timeout=SECONDS, check=True
        )
    except OSError, subprocess.SubprocessError:
        raise LibraryError("browser.failed") from None
    if not out.is_file() or out.stat().st_size == 0:
        raise LibraryError("browser.failed")
