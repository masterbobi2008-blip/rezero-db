"""``--production``: which app a command on the laptop works with (phase 78)."""

from __future__ import annotations

import io
from collections.abc import Callable
from contextlib import redirect_stdout

import pytest
from conftest import Run
from fake import KEY, SPREADSHEET

from rezero_jobs import __main__
from rezero_jobs.api import Api
from rezero_jobs.live import LiveError, where

LIVE = "https://made-up-live.example.com"
LIVE_KEY = "l" * 40
HOST = "ep-made-up-live.example.com"
ENV = {
    "JOBS_API_URL": "http://127.0.0.1:8080",
    "JOBS_API_KEY": KEY,
    "BACKUP_DATABASE_URL": "postgres://reader:x@ep-made-up-dev-pooler.example.com/db",
    "LIVE_API_URL": LIVE,
    "LIVE_JOBS_API_KEY": LIVE_KEY,
    "LIVE_BACKUP_DATABASE_URL": "postgres://reader:x@ep-made-up-live-pooler.example.com/db",
    "MOVE_PRODUCTION_HOST": HOST,
}
COMMANDS = ("push", "link", "compare")


def _nobody(_: str) -> str:
    raise AssertionError("it asked")


def _typed(words: str) -> Callable[[str], str]:
    return lambda _: words


@pytest.mark.parametrize("command", COMMANDS)
def test_without_the_flag_it_is_the_laptops_own_app(command: str) -> None:
    place = where(ENV, command, False, _nobody)
    assert (place.api, place.key, place.live) == ("http://127.0.0.1:8080", KEY, False)
    assert place.database == (ENV["BACKUP_DATABASE_URL"] if command == "compare" else "")
    assert where({"MOVE_PRODUCTION_HOST": HOST}, command, False, _nobody).api.startswith(
        "http://127"
    )


@pytest.mark.parametrize(
    ("command", "words"),
    [
        ("push", "push to production"),
        ("link", "link to production"),
        ("compare", "compare with production"),
    ],
)
def test_with_the_flag_the_words_must_be_typed(command: str, words: str) -> None:
    place = where(ENV, command, True, _typed(f" {words} "))
    assert (place.api, place.key, place.live) == (LIVE, LIVE_KEY, True)
    assert LIVE not in repr(place)
    assert LIVE_KEY not in repr(place)

    def closed(_: str) -> str:
        raise EOFError

    answers: list[Callable[[str], str]] = [_typed(""), _typed("yes"), _typed(words + "!"), closed]
    for answer in answers:
        with pytest.raises(LiveError, match=r"^live\.not_confirmed$"):
            where(ENV, command, True, answer)


@pytest.mark.parametrize(
    ("command", "production", "change", "code"),
    [
        # Never by accident: the live app's address or database without the flag.
        ("push", False, {"JOBS_API_URL": LIVE}, "production_needs_flag"),
        ("link", False, {"JOBS_API_URL": LIVE}, "production_needs_flag"),
        ("compare", False, {"JOBS_API_URL": LIVE}, "production_needs_flag"),
        (
            "compare",
            False,
            {"BACKUP_DATABASE_URL": ENV["LIVE_BACKUP_DATABASE_URL"]},
            "production_needs_flag",
        ),
        # And the flag never reaches anything else.
        ("push", True, {"LIVE_API_URL": "http://localhost:8080"}, "not_the_live_app"),
        (
            "compare",
            True,
            {"LIVE_BACKUP_DATABASE_URL": ENV["BACKUP_DATABASE_URL"]},
            "not_production",
        ),
        # A setting that is missing stops it; the laptop's own is never taken instead.
        ("push", True, {"LIVE_API_URL": ""}, "no_address"),
        ("push", True, {"LIVE_JOBS_API_KEY": ""}, "no_key"),
        ("compare", True, {"LIVE_BACKUP_DATABASE_URL": ""}, "no_database"),
        ("compare", True, {"MOVE_PRODUCTION_HOST": " "}, "no_production_host"),
        ("compare", False, {"MOVE_PRODUCTION_HOST": ""}, "no_production_host"),
        ("push", False, {"JOBS_API_URL": "nonsense"}, "bad_address"),
        ("compare", True, {"LIVE_BACKUP_DATABASE_URL": "nonsense"}, "bad_database"),
    ],
)
def test_what_does_not_fit_is_refused(
    command: str, production: bool, change: dict[str, str], code: str
) -> None:
    with pytest.raises(LiveError, match=rf"^live\.{code}$"):
        where({**ENV, **change}, command, production, _nobody)


class Laptop:
    """The commands as they are typed, against a made-up app and a made-up Google."""

    def __init__(self, run: Run, monkeypatch: pytest.MonkeyPatch) -> None:
        self.run, self.typed, self.asked = run, "", 0
        self.urls: list[str] = []
        for name, value in ENV.items():
            monkeypatch.setenv(name, value)
        monkeypatch.setenv("LIVE_JOBS_API_KEY", KEY)
        monkeypatch.setattr(__main__, "signed_in", lambda _: run.google.session)
        monkeypatch.setattr(__main__, "Api", self._api)
        monkeypatch.setattr("builtins.input", self._ask)

    def _api(self, url: str, key: str) -> Api:
        self.urls.append(url)
        return Api(url, key, session=self.run.go.session)

    def _ask(self, _: str) -> str:
        self.asked += 1
        return self.typed

    def __call__(self, *arguments: str) -> tuple[int, str]:
        said = io.StringIO()
        with redirect_stdout(said):
            code = __main__.main(list(arguments))
        return code, said.getvalue()


def test_the_evenings_commands_on_a_made_up_live_app(
    run: Run, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The switch's order (docs/switch.md): the real sheet, linked by name, then pushed."""
    laptop = Laptop(run, monkeypatch)
    run.google.title = "Side stories"
    run.go.data["live"] = True
    for command, words in (("link", "link to production"), ("push", "push to production")):
        laptop.typed = words
        code, said = laptop(command, "--check", "--production")
        assert code == 0, said
        assert "Nothing was written." in said
        assert "write" not in run.google.calls
        run.google.linking = command == "link"
        code, said = laptop(command, "--production")
        assert code == 0, said
        assert "The sheet is written." in said
        run.google.linking = False
        run.google.calls.clear()
        code, said = laptop(command, "--check", "--production")
        assert code == 0, said
        assert not [
            line for line in said.splitlines() if " would change" in line and " 0 " not in line
        ]
        run.google.calls.clear()
    assert set(laptop.urls) == {LIVE}
    assert laptop.asked == 6
    assert SPREADSHEET not in said


@pytest.mark.parametrize("command", ["push", "link"])
def test_a_wrong_app_is_left_alone(run: Run, monkeypatch: pytest.MonkeyPatch, command: str) -> None:
    laptop = Laptop(run, monkeypatch)
    laptop.typed = f"{command} to production"
    code, said = laptop(command, "--production")  # it isn't the live app that answers
    assert (code, said) == (1, "Stopped: live.not_the_live_app\n")
    run.go.data["live"] = True
    code, said = laptop(command)  # and here it is, but nobody said so
    assert (code, said) == (1, "Stopped: live.production_needs_flag\n")
    laptop.typed = "yes"
    assert laptop(command, "--production") == (1, "Stopped: live.not_confirmed\n")
    assert run.go.ended == []
    assert run.google.calls == []
    assert "claim" not in run.go.calls


def test_the_comparison_asks_the_same(run: Run, monkeypatch: pytest.MonkeyPatch) -> None:
    laptop = Laptop(run, monkeypatch)
    assert laptop("compare", "--production") == (1, "Stopped: live.not_confirmed\n")
    monkeypatch.setenv("BACKUP_DATABASE_URL", ENV["LIVE_BACKUP_DATABASE_URL"])
    assert laptop("compare") == (1, "Stopped: live.production_needs_flag\n")
    assert run.go.calls == []
