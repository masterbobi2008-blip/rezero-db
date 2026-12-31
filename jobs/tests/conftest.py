"""What the tests share."""

from __future__ import annotations

import os

import pytest
from fake import KEY, FakeGo, FakeGoogle

from rezero_jobs.api import Api
from rezero_jobs.google import Sheets
from rezero_jobs.push import Outcome, check, check_link, link, push


class Run:
    """One made-up Go API and one made-up Google, and the push between them."""

    def __init__(self) -> None:
        self.go = FakeGo()
        self.google = FakeGoogle()
        self.waited: list[float] = []
        self.now = 0.0

    def _sleep(self, seconds: float) -> None:
        self.waited.append(seconds)
        self.now += seconds

    def _open(self, spreadsheet: str) -> Sheets:
        return Sheets(self.google.session, spreadsheet, clock=lambda: self.now, sleep=self._sleep)

    def _api(self) -> Api:
        return Api("https://made-up.vercel.app", KEY, session=self.go.session)

    def push(self, live: bool = False) -> Outcome:
        return push(self._api(), self._open, live=live)

    def check(self, live: bool = False) -> Outcome:
        return check(self._api(), self._open, live=live)

    def link(self) -> Outcome:
        """Only while this runs may an App Id be written."""
        self.google.linking = True
        try:
            return link(self._api(), self._open)
        finally:
            self.google.linking = False

    def check_link(self) -> Outcome:
        return check_link(self._api(), self._open)


@pytest.fixture
def run() -> Run:
    return Run()


@pytest.fixture(scope="session")
def urls() -> tuple[str, str]:
    """The owner's address and that of rezero_backup."""
    owner, reader = (os.environ.get(f"TEST_BACKUP_{one}_URL", "") for one in ("OWNER", "READER"))
    if not owner or not reader:
        if os.environ.get("REQUIRE_DATABASE") == "1":
            pytest.fail("TEST_BACKUP_OWNER_URL and TEST_BACKUP_READER_URL are not set")
        pytest.skip("no test database")
    return owner, reader
