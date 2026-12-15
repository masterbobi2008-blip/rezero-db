"""What the translation does with covers and the attached file (phase 22).

No database and no Blob: the plan holds the ``media.file`` rows, the links and
the files to upload. The made-up backup's covers and PDF come from ``fake``.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from rezero_move import fake, pipeline, report, safe, seeds
from rezero_move.plan import FILES_TABLE, INSERT_ORDER, Plan
from rezero_move.safe import MoveError

from .conftest import counter_ids, translate_folder, write


@pytest.fixture
def translated(backup: Path) -> tuple[Plan, report.Report, seeds.Seeds]:
    return translate_folder(backup)


def rows(plan: Plan, table: str) -> list[dict[str, Any]]:
    return [dict(r) for r in plan.inserts[table]]


def error_of(folder: Path) -> str:
    """The error the translation stops with (it is a code, a table, a row, a column)."""
    inputs = pipeline.read_inputs(folder)
    plan, rep = pipeline.plan_and_report(inputs, seeds.standard(counter_ids()), counter_ids())
    assert plan is None
    assert safe.CANARY not in rep.error
    assert safe.CANARY not in report.render(rep)
    return rep.error


def fill_of(plan: Plan, table: str, key: Any) -> dict[str, Any]:
    return next(dict(u.values) for u in plan.updates if u.table == table and u.key == key)


def test_the_files_go_in_first_and_the_links_after_their_story() -> None:
    assert INSERT_ORDER[0] == FILES_TABLE
    assert INSERT_ORDER.index("core.work_attachment") > INSERT_ORDER.index("core.side_story")


def test_one_media_row_per_distinct_file(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, _, _ = translated
    media = rows(plan, FILES_TABLE)
    assert len(media) == 4  # three covers (the copy shares one) and the attached file
    assert sorted(m["purpose"] for m in media) == ["attachment", "cover", "cover", "cover"]
    assert {m["storage_key"] for m in media} == set(plan.uploads)
    assert all(m["storage_key"].startswith("gen1/") for m in media)
    assert all(len(m["sha256"]) == 64 and m["size_bytes"] > 0 for m in media)
    cover = next(m for m in media if m["storage_key"].endswith(".webp") and m["width"] == 300)
    assert (cover["width"], cover["height"], cover["content_type"]) == (300, 400, "image/webp")
    assert cover["original_name"] == "cover.webp"  # gen 1's cover names add nothing
    pdf = next(m for m in media if m["purpose"] == "attachment")
    assert (pdf["width"], pdf["height"], pdf["content_type"]) == (None, None, "application/pdf")
    # The attachment keeps gen 1's own file name (it is a name: shown only where reveal allows).
    assert pdf["original_name"].startswith("File name CANARY#")


def test_a_volumes_cover_goes_to_its_seeded_book(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, _, given = translated
    media = {m["id"]: m for m in rows(plan, FILES_TABLE)}
    one = fill_of(plan, "core.publication", given.volumes[1].publication_id)
    two = fill_of(plan, "core.publication", given.volumes[2].publication_id)
    three = fill_of(plan, "core.publication", given.volumes[3].publication_id)
    assert media[one["cover_file_id"]]["width"] == 300
    assert media[two["cover_file_id"]]["width"] == 150
    assert "cover_file_id" not in three  # no cover named: nothing is set


def test_a_merged_books_cover_is_the_same_file_as_its_volumes(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, rep, given = translated
    # Volume 1 and its main-volume book both name cover 1: one file, no conflict.
    fill = fill_of(plan, "core.publication", given.volumes[1].publication_id)
    assert fill["release_date"] is not None
    assert plan.counters["covers_on_volumes"] == 2
    assert plan.counters["covers_on_merged_books"] == 1
    assert rep.passed


def test_a_merged_book_naming_another_cover_than_its_volume_stops_the_run(
    tmp_path: Path, world: fake.World
) -> None:
    world["SourceBook"][0]["CoverFile"] = "cover-0008.webp"  # Volume 1 names cover 1
    assert (
        error_of(write(tmp_path, world))
        == "files.cover_conflict table=SourceBook row=2 column=CoverFile"
    )


def test_a_source_books_cover_and_a_side_storys_own_cover_are_set(
    tmp_path: Path, world: fake.World
) -> None:
    world["SourceBook"][2]["CoverFile"] = "cover-0008.webp"  # a short-story collection
    plan, _, _ = translate_folder(write(tmp_path, world))
    media = {m["id"]: m for m in rows(plan, FILES_TABLE)}
    book = next(
        r for r in rows(plan, "core.publication") if r["name"] == "Made-up Short Collection 1"
    )
    assert media[book["cover_file_id"]]["storage_key"] in plan.uploads
    stories = rows(plan, "core.side_story")
    owned = [s for s in stories if s["cover_file_id"] is not None]
    assert len(owned) == 2  # stories 2 and 8
    assert plan.counters["covers_on_side_stories"] == 2
    assert plan.counters["covers_on_books"] == 1
    assert all("cover_file_id" in s for s in stories)  # every row has the column (one INSERT)


def test_the_same_bytes_under_two_names_are_one_media_row(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, _, given = translated
    two = fill_of(plan, "core.publication", given.volumes[2].publication_id)["cover_file_id"]
    story_two = next(s for s in rows(plan, "core.side_story") if s["cover_file_id"] == two)
    assert story_two["cover_file_id"] == two  # "cover-0002-copy.webp" is cover 2's bytes


def test_the_attached_file_is_linked_to_its_storys_work(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, _, _ = translated
    (link,) = rows(plan, "core.work_attachment")
    work = next(w for w in rows(plan, "core.work") if w["title"] == "Made-up Story 1")
    pdf = next(m for m in rows(plan, FILES_TABLE) if m["purpose"] == "attachment")
    assert (link["work_id"], link["file_id"], link["position"]) == (work["id"], pdf["id"], 0)


def test_two_attached_files_keep_their_gen_1_order(tmp_path: Path, world: fake.World) -> None:
    world["StoryFile"].append(
        {"Id": 0, "SideStoryId": 1, "OriginalName": "second.pdf", "StoredName": "second.pdf"}
    )
    plan, _, _ = translate_folder(write(tmp_path, world))
    links = rows(plan, "core.work_attachment")
    media = {m["id"]: m for m in rows(plan, FILES_TABLE)}
    by_position = sorted(links, key=lambda link: link["position"])
    names = [media[link["file_id"]]["original_name"] for link in by_position]
    assert names[0] == "second.pdf"
    assert [link["position"] for link in by_position] == [0, 1]


def test_the_same_file_twice_on_one_story_is_a_duplicate_key(
    tmp_path: Path, world: fake.World
) -> None:
    world["StoryFile"].append(dict(world["StoryFile"][0], Id=2))
    assert error_of(write(tmp_path, world)).startswith("dup.key table=StoryFile")


def test_an_attachment_without_a_file_name_gets_a_plain_one(
    tmp_path: Path, world: fake.World
) -> None:
    world["StoryFile"][0]["OriginalName"] = None
    plan, _, _ = translate_folder(write(tmp_path, world))
    pdf = next(m for m in rows(plan, FILES_TABLE) if m["purpose"] == "attachment")
    assert pdf["original_name"] == "file.pdf"


def test_a_backup_with_no_files_makes_no_media_rows(tmp_path: Path, world: fake.World) -> None:
    for table in ("Volume", "SourceBook", "SideStory"):
        for row in world[table]:
            row["CoverFile"] = None
    world["StoryFile"] = []
    plan, rep, _ = translate_folder(write(tmp_path, world))
    assert rep.passed
    assert plan.inserts[FILES_TABLE] == []
    assert plan.uploads == {}


def test_the_plan_without_the_files_read_refuses_a_row_that_names_one(backup: Path) -> None:
    from rezero_move import translate

    inputs = pipeline.read_inputs(backup, with_files=False)
    with pytest.raises(MoveError) as caught:
        translate.translate(inputs.gen1, seeds.standard(counter_ids()), counter_ids())
    assert caught.value.code == "files.not_read"


def test_two_runs_make_the_same_media_rows(backup: Path) -> None:
    one = translate_folder(backup, counter_ids())[0]
    two = translate_folder(backup, counter_ids())[0]
    assert rows(one, FILES_TABLE) == rows(two, FILES_TABLE)
    assert list(one.uploads) == list(two.uploads)


def test_the_report_counts_the_files_and_names_none(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    _, rep, _ = translated
    text = report.render(rep)
    named = "Volume.CoverFile 2, SourceBook.CoverFile 1, SideStory.CoverFile 2"
    assert f"Cover files named in the rows: {named}" in text
    assert "  distinct attached files: 1" in text
    assert "wait for phase 22" not in text
    assert "not moved: the file" not in text
