""" "Check this backup" (phase 74): a whole one passes, and every way of being broken is
found and told by its code and a count, never by what stands in it."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
import zips

from rezero_jobs.backup import BackupError
from rezero_jobs.unpack import Backup, check

NAME = "backups/dev/20261230T230512Z-daily.zip"
FERRY = "tables/core.made_up.jsonl"


class Shelf:
    """A store that holds one backup and the files it names."""

    def __init__(self, data: bytes, lasting: bool = True) -> None:
        self.data = data
        self.lasting = lasting
        self.files = dict(zips.FILES)

    def sizes(self) -> dict[str, int]:
        return self.files

    def put(self, pathname: str, data: bytes) -> None:
        raise AssertionError(pathname)

    def delete(self, pathname: str) -> None:
        raise AssertionError(pathname)

    def stream(self, pathname: str) -> tuple[int, Iterator[bytes]] | None:
        if pathname != NAME:
            return None
        half = len(self.data) // 2
        return len(self.data), iter([self.data[:half], self.data[half:]])


def _found(shelf: Shelf, name: str = NAME, sha256: str | None = None) -> tuple[str, int | None]:
    try:
        check(shelf, name, sha256 or hashlib.sha256(shelf.data).hexdigest())
    except BackupError as exc:
        return str(exc), exc.count
    return "", None


def test_a_whole_one_is_all_right(tmp_path: Path) -> None:
    data = zips.made()
    assert _found(Shelf(data)) == ("", None)
    path = tmp_path / "one.zip"
    path.write_bytes(data)
    backup = Backup(path)
    backup.verify()
    assert (backup.head.rows, backup.head.migration, backup.head.app) == (2, 23, "0.74")
    assert backup.head.counters == {"core.change_seq": (7, True)}
    assert list(backup.rows("core.made_up")) == [["1", "The Night Ferry"], ["2", None]]


Change = Callable[[dict[str, bytes], dict[str, Any]], None]


def _set(key: str, value: Any) -> Change:
    return lambda entries, head: head.update({key: value})


def _table(key: str, value: Any) -> Change:
    return lambda entries, head: head["tables"][0].update({key: value})


def _lines(data: bytes, relist: bool = False) -> Change:
    def change(entries: dict[str, bytes], head: dict[str, Any]) -> None:
        if relist:
            zips.relisted(entries, head, "core.made_up", data)
        else:
            entries[FERRY] = data

    return change


GOOD = zips.entries_of(zips.made())[FERRY]


@pytest.mark.parametrize(
    ("change", "code", "count"),
    [
        (lambda entries, head: entries.pop("backup.json"), "check.not_a_backup", None),
        (_set("format", 2), "check.format", None),
        (_set("tables", []), "check.not_a_backup", None),
        (_set("tables", "a story"), "check.not_a_backup", None),
        (lambda entries, head: head.pop("counters"), "check.not_a_backup", None),
        (
            lambda entries, head: head["tables"].append(head["tables"][0]),
            "check.not_a_backup",
            None,
        ),
        (lambda entries, head: entries.pop(FERRY), "check.table_missing", 1),
        (lambda entries, head: entries.update(more=b"x"), "check.unknown_entry", None),
        (lambda entries, head: head["tables"].pop(), "check.unknown_entry", None),
        (_table("rows", 3), "check.tables_damaged", 1),
        (_table("sha256", "0" * 64), "check.tables_damaged", 1),
        (_table("columns", ["name", "id"]), "check.tables_damaged", 1),
        (_lines(GOOD.replace(b"Night", b"Light")), "check.tables_damaged", 1),
        (_lines(GOOD + GOOD), "check.tables_damaged", 1),
        (_lines(b"no json\n", relist=True), "check.tables_damaged", 1),
        (_lines(b"[1]\n", relist=True), "check.tables_damaged", 1),
        (_lines(b'{"id":"1","name":7}\n', relist=True), "check.tables_damaged", 1),
        (_lines(b'{"id":"1","name":"\xff"}\n', relist=True), "check.tables_damaged", 1),
        (_lines(GOOD[:-1], relist=True), "check.tables_damaged", 1),
    ],
)
def test_what_is_broken_is_found(change: Change, code: str, count: int | None) -> None:
    assert _found(Shelf(zips.changed(zips.made(), change))) == (code, count)


def test_a_zip_that_was_changed_on_the_way() -> None:
    data = zips.made()
    whole = hashlib.sha256(data).hexdigest()
    assert _found(Shelf(data[:-40]), sha256=whole) == ("check.changed", None)
    assert _found(Shelf(data), name="backups/dev/20260101T000000Z-daily.zip") == (
        "check.gone",
        None,
    )
    for broken in (b"", b"no zip at all", data[:-40]):
        assert _found(Shelf(broken)) == ("check.not_a_backup", None)


def test_every_single_flipped_byte_is_found() -> None:
    """Also when nobody has the checksum of the whole: the laptop's restore."""
    data = zips.made()
    whole = zips.entries_of(data)
    for at in range(len(data)):
        broken = data[:at] + bytes([data[at] ^ 0x10]) + data[at + 1 :]
        try:
            backup = Backup(broken)
            backup.verify()
        except BackupError:
            continue
        # What passed holds the same rows: the byte was one of the zip's own notes.
        assert json.loads(whole["backup.json"])["tables"][0]["rows"] == 2
        assert list(backup.rows("core.made_up")) == [["1", "The Night Ferry"], ["2", None]]


def test_the_files_it_names_must_be_there() -> None:
    shelf = Shelf(zips.made())
    shelf.files["up/b.pdf"] = 8
    assert _found(shelf) == ("check.files_missing", 1)
    shelf.files.clear()
    assert _found(shelf) == ("check.files_missing", 2)
    shelf.lasting = False  # a preview's stand-in can't say
    assert _found(shelf) == ("", None)
