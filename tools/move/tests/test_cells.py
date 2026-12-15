"""Cell parsers: exact decimals, whole numbers, dates, and errors that carry no value."""

from __future__ import annotations

from datetime import UTC, date, datetime
from decimal import Decimal

import pytest

from rezero_move import cells
from rezero_move.safe import MoveError

AT = cells.Where("Rating", 7, "Value")


@pytest.mark.parametrize(
    ("raw", "want"),
    [
        (2.6, Decimal("2.6")),
        (0.3, Decimal("0.3")),
        (5.075, Decimal("5.075")),
        (-1.5, Decimal("-1.5")),
        (4, Decimal(4)),
        ("3.50", Decimal("3.50")),
        ("2,6", Decimal("2.6")),
        (None, None),
        ("  ", None),
    ],
)
def test_decimals_are_exact(raw: object, want: Decimal | None) -> None:
    got = cells.decimal(raw, AT)
    assert got == want
    assert got is None or isinstance(got, Decimal)


def test_a_float_never_leaks_its_binary_tail() -> None:
    assert (
        str(cells.decimal(2.6, AT)) == "2.6"
    )  # not 2.600000000000000088817841970012523233890533447265625


@pytest.mark.parametrize("raw", ["CANARY#1 two", True, float("nan"), "1e999999999999"])
def test_a_bad_decimal_is_a_code(raw: object) -> None:
    with pytest.raises(MoveError) as caught:
        cells.decimal(raw, AT)
    assert str(caught.value) == "value.not_decimal table=Rating row=7 column=Value"


@pytest.mark.parametrize(
    ("raw", "want"), [(5, 5), (5.0, 5), ("12", 12), (" 7 ", 7), (None, None), ("", None)]
)
def test_integers(raw: object, want: int | None) -> None:
    assert cells.integer(raw, AT) == want


@pytest.mark.parametrize("raw", [5.5, "CANARY#2", True, "1.5"])
def test_a_bad_integer_is_a_code(raw: object) -> None:
    with pytest.raises(MoveError) as caught:
        cells.integer(raw, AT)
    assert caught.value.code == "value.not_int"
    assert "CANARY" not in str(caught.value)


def test_text_is_copied_as_it_is() -> None:
    assert cells.text("  kept  inside ", AT) == "  kept  inside "
    assert cells.text("   ", AT) is None
    with pytest.raises(MoveError):
        cells.text(12, AT)


def test_booleans() -> None:
    assert cells.boolean(True, AT) is True
    assert cells.boolean(0, AT) is False
    assert cells.boolean("Yes", AT) is True
    with pytest.raises(MoveError):
        cells.boolean("CANARY#3", AT)


def test_dates_have_no_time_and_timestamps_are_utc() -> None:
    assert cells.day(datetime(2026, 11, 28), AT) == date(2026, 11, 28)
    assert cells.day("2026-11-28", AT) == date(2026, 11, 28)
    with pytest.raises(MoveError):
        cells.day(datetime(2026, 11, 28, 14, 30), AT)
    with pytest.raises(MoveError):
        cells.day("CANARY#4 on", AT)
    stamp = cells.moment(datetime(2026, 12, 1, 9, 30), AT)
    assert stamp == datetime(2026, 12, 1, 9, 30, tzinfo=UTC)


def test_ids_are_one_thing_however_excel_wrote_them() -> None:
    assert (
        cells.identifier(12, AT) == cells.identifier(12.0, AT) == cells.identifier("12", AT) == "12"
    )


def test_enum_words_ignore_case_spaces_and_underscores() -> None:
    assert cells.normal("IF route") == cells.normal("IfRoute") == cells.normal("if_route")
