"""A sheet that isn't there (phase 71): for a preview, which has no Google key.

It opens for any address, says yes to every write and keeps nothing, so a preview can
show linking and pushing, and CI can count the pushes. Never on production.
"""

from __future__ import annotations

import time
from collections.abc import Callable, Mapping
from typing import Any

from rezero_jobs.anchors import HEADERS, OWN_TABS
from rezero_jobs.google import Layout, TabInfo
from rezero_jobs.tabs import APP_TABS

TITLE = "Made-up sheet (gen 2 test)"


def wanted(env: Mapping[str, str]) -> bool:
    return env.get("JOBS_SHEET") == "stand-in" and env.get("VERCEL_ENV") != "production"


class StandIn:
    def __init__(self, sleep: Callable[[float], None] = time.sleep) -> None:
        self._sleep = sleep

    def layout(self) -> Layout:
        tabs = (*APP_TABS, *OWN_TABS)
        return Layout(TITLE, {name: TabInfo(i + 1, 5000, 60) for i, name in enumerate(tabs)})

    def read(self, ranges: list[str]) -> list[list[list[Any]]]:
        """The headings of his tabs, and nothing under them."""
        out = []
        for one in ranges:
            row, words = HEADERS.get(one.split("'")[1], (0, {}))
            heading: list[Any] = [words.get(i, "") for i in range(max(words, default=-1) + 1)]
            out.append([*([[]] * row), heading])
        return out

    def write(self, changes: list[dict[str, Any]]) -> None:
        self._sleep(1.0 if changes else 0.0)  # about what Google takes
