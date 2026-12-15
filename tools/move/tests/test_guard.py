"""The locks that keep the move off production (phase 21): the host, the flag, the typed words."""

from __future__ import annotations

import pytest

from rezero_move import guard
from rezero_move.safe import MoveError

DEV = "postgres://rezero_move:made-up@ep-dev-branch-123.eu-central-1.aws.neon.tech/neondb?sslmode=require"
DEV_POOLED = (
    "postgres://rezero_move:made-up@ep-dev-branch-123-pooler.eu-central-1.aws.neon.tech/neondb"
)
PRODUCTION = (
    "postgres://rezero_move:made-up@ep-production-456-pooler.eu-central-1.aws.neon.tech/neondb"
)
PRODUCTION_HOST = "ep-production-456.eu-central-1.aws.neon.tech"


def env(url: str, host: str | None = PRODUCTION_HOST) -> dict[str, str]:
    out = {"MOVE_DATABASE_URL": url}
    if host is not None:
        out["MOVE_PRODUCTION_HOST"] = host
    return out


def refused(code: str, **kwargs: object) -> None:
    with pytest.raises(MoveError) as caught:
        guard.choose_target(production_flag=False, discard_flag=False, **kwargs)  # type: ignore[arg-type]
    assert caught.value.code == code


def test_the_pooled_and_direct_address_are_one_endpoint() -> None:
    assert (
        guard.endpoint(DEV_POOLED)
        == guard.endpoint(DEV)
        == "ep-dev-branch-123.eu-central-1.aws.neon.tech"
    )


def test_a_branch_that_is_not_production_is_allowed() -> None:
    target = guard.choose_target(env(DEV), production_flag=False, discard_flag=False)
    assert target.production is False
    assert target.url == DEV


def test_no_url_no_run() -> None:
    refused("guard.no_database_url", environ={"MOVE_PRODUCTION_HOST": PRODUCTION_HOST})


def test_without_a_production_host_every_run_is_refused() -> None:
    refused("guard.no_production_host", environ=env(DEV, host=None))
    refused("guard.no_production_host", environ=env(DEV, host=" "))


def test_a_bad_url_is_refused_without_quoting_it() -> None:
    with pytest.raises(MoveError) as caught:
        guard.choose_target(env("not a url at all"), production_flag=False, discard_flag=False)
    assert caught.value.code == "guard.bad_url"
    assert "not a url" not in str(caught.value)


def test_production_needs_the_flag() -> None:
    refused("guard.production_needs_flag", environ=env(PRODUCTION))


@pytest.mark.parametrize("typed", ["", "yes", "Move To Production!"])
def test_production_needs_the_typed_words_too(typed: str) -> None:
    with pytest.raises(MoveError) as caught:
        guard.choose_target(
            env(PRODUCTION), production_flag=True, discard_flag=False, ask=lambda _prompt: typed
        )
    assert caught.value.code == "guard.not_confirmed"


def test_no_typing_possible_means_no_production() -> None:
    def eof(_prompt: str) -> str:
        raise EOFError

    with pytest.raises(MoveError) as caught:
        guard.choose_target(env(PRODUCTION), production_flag=True, discard_flag=False, ask=eof)
    assert caught.value.code == "guard.not_confirmed"


def test_production_with_the_flag_and_the_words_is_allowed() -> None:
    target = guard.choose_target(
        env(PRODUCTION), production_flag=True, discard_flag=False, ask=lambda _p: guard.CONFIRMATION
    )
    assert target.production is True


def test_the_production_flag_on_another_branch_is_refused() -> None:
    with pytest.raises(MoveError) as caught:
        guard.choose_target(env(DEV), production_flag=True, discard_flag=False)
    assert caught.value.code == "guard.flag_on_other_branch"


def test_discarding_gen_2_changes_is_never_allowed_on_production() -> None:
    with pytest.raises(MoveError) as caught:
        guard.choose_target(
            env(PRODUCTION),
            production_flag=True,
            discard_flag=True,
            ask=lambda _p: guard.CONFIRMATION,
        )
    assert caught.value.code == "guard.discard_on_production"


def test_the_last_moves_counter_is_read_from_its_report() -> None:
    report = "Move report\n\nPASS: every count matches backup.json\n\nchange_seq_end=4821\n"
    assert guard.end_of_last_move(report) == 4821
    assert guard.end_of_last_move("a report without one") is None
