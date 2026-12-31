"""The translation against the made-up gen-1 backup (D12 S2): every table, the seeds,
aliases, typed titles, the re-read flag and exact decimals. No database."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from rezero_move import fake, pipeline, report, seeds
from rezero_move.plan import Plan
from rezero_move.safe import MoveError

from .conftest import counter_ids, translate_folder, write


@pytest.fixture
def translated(backup: Path) -> tuple[Plan, report.Report, seeds.Seeds]:
    return translate_folder(backup)


def rows(plan: Plan, table: str) -> list[dict[str, Any]]:
    return [dict(r) for r in plan.inserts[table]]


def fills(plan: Plan, table: str) -> list[Any]:
    return [u for u in plan.updates if u.table == table]


def test_every_gen1_table_is_accounted_for(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    _, rep, _ = translated
    assert rep.passed
    assert [line.table for line in rep.lines if not line.ok] == []
    by_name = {line.table: line for line in rep.lines}
    assert by_name["SideStory"].goes_to == "core.work 12 · core.side_story 12"
    assert by_name["StoryFile"].goes_to == "core.work_attachment 1"
    assert by_name["Arc"].goes_to == "filled 10 seeded"


def test_the_seeds_are_filled_in_never_duplicated(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, _, given = translated
    # 46 volumes, 10 arcs and 15 periods are updates; none is inserted again.
    assert len(fills(plan, "core.arc")) == 10
    assert len(fills(plan, "core.story_period")) == 15
    assert len(fills(plan, "core.settings")) == 1
    volume_works = {u.key for u in fills(plan, "core.work")}
    assert volume_works == {v.work_id for v in given.volumes.values()}
    inserted_works = rows(plan, "core.work")
    assert {w["kind"] for w in inserted_works} == {"side_story", "other"}
    seeded_publications = {v.publication_id for v in given.volumes.values()}
    assert not seeded_publications & {p["id"] for p in rows(plan, "core.publication")}
    # The seeded rubric versions and components are filled in; the draft is new.
    assert len(fills(plan, "core.rubric_version")) == 2
    assert [r["code"] for r in rows(plan, "core.rubric_version")] == ["v4"]
    assert len(fills(plan, "core.rubric_component")) == 7
    assert [r["code"] for r in rows(plan, "core.rubric_component")] == ["extra"]
    # No seeded camp is made again.
    camps = [e["name"] for e in rows(plan, "core.entity") if e["kind"] == "camp"]
    assert camps == ["Made-up Camp"]


def test_rubric_texts_are_gen_1s(translated: tuple[Plan, report.Report, seeds.Seeds]) -> None:
    plan, _, given = translated
    v2 = next(u for u in fills(plan, "core.rubric_version") if u.key == given.versions["v2"].id)
    assert v2.values["definition"] == "Made-up v2 text.\n\nA second paragraph."
    assert v2.values["status"] == "archived"
    assert v2.values["introduced_on"] is None
    v3 = next(u for u in fills(plan, "core.rubric_version") if u.key == given.versions["v3"].id)
    assert v3.values["introduced_on"] == date(2026, 11, 28)
    assert v3.values["formula"] == "v3"


def test_volumes_fill_pages_notes_edition_and_keep_the_seeded_first_page(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, _, given = translated
    work = {u.key: u.values for u in fills(plan, "core.work")}
    assert work[given.volumes[2].work_id]["first_text_page"] == 13
    assert work[given.volumes[3].work_id]["first_text_page"] == 14
    assert work[given.volumes[1].work_id]["pages"] == 201
    assert work[given.volumes[1].work_id]["notes"] == "Made-up volume note"
    publication = {u.key: u.values for u in fills(plan, "core.publication")}
    assert publication[given.volumes[1].publication_id]["edition"] == "First printing"


def test_a_main_volume_book_is_merged_into_the_seeded_book(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    """T3: no second publication; its release date goes on the seeded one."""
    plan, rep, given = translated
    publication = {u.key: u.values for u in fills(plan, "core.publication")}
    assert publication[given.volumes[1].publication_id]["release_date"] == date(2026, 1, 20)
    names = [p["name"] for p in rows(plan, "core.publication")]
    assert "Made-up Main Book 1" not in names
    assert "Made-up Main Book 2" not in names
    assert rep.counters["books_merged_into_seeded"] == 2
    # A story in the merged book points at the seeded one.
    story_five = next(w for w in rows(plan, "core.work") if w["title"] == "Made-up Story 5")
    assert story_five["publication_id"] == given.volumes[1].publication_id


def test_a_books_source_type_follows_its_stories_then_its_kind(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    """T2."""
    plan, rep, given = translated
    by_name = {p["name"]: p["source_type_id"] for p in rows(plan, "core.publication")}
    tanpenshuu = given.source_types["tanpenshuu"]
    assert by_name["Made-up Short Collection 2"] == tanpenshuu  # its one story says so
    assert by_name["Made-up Short Collection 1"] == tanpenshuu  # stories disagree: by kind
    assert by_name["Made-up Extra Volume 1"] == given.source_types["ex volume"]  # no typed story
    assert by_name["Made-up Disc Bonus"] == given.source_types["blu-ray bonus"]
    assert by_name["Made-up Guide"] == given.source_types["guidebook / visual book"]
    assert rep.counters["books_source_type_disagree"] == 1
    came_with = {p["name"]: p["came_with_volume"] for p in rows(plan, "core.publication")}
    assert came_with["Made-up Short Collection 1"] == 2
    assert came_with["Made-up Disc Bonus"] is None


def test_aliases_are_split_trimmed_and_deduplicated(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, rep, _ = translated
    first = next(e for e in rows(plan, "core.entity") if e["name"] == "Made-up Person 1")
    aliases = [
        (a["alias"], a["position"])
        for a in rows(plan, "core.entity_alias")
        if a["entity_id"] == first["id"]
    ]
    assert aliases == [("Wren", 0), ("Sparrow", 1)]
    # Person 2's alias cell is blank: no rows. The report counts what was dropped.
    second = next(e for e in rows(plan, "core.entity") if e["name"] == "Made-up Person 2")
    assert not [a for a in rows(plan, "core.entity_alias") if a["entity_id"] == second["id"]]
    assert rep.counters["alias_pieces_empty"] == 2 and rep.counters["alias_pieces_repeated"] == 2


def test_people_and_places_keep_visibility_first_volume_and_master_flag(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, _, _ = translated
    by_name = {e["name"]: e for e in rows(plan, "core.entity")}
    assert by_name["Made-up Person 3"]["visibility"] == "met"
    assert by_name["Made-up Person 1"]["visibility"] == "auto"
    assert by_name["Made-up Person 4"]["from_master_list"] is True
    assert by_name["Made-up Person 1"]["first_volume"] == 1
    assert {e["kind"] for e in by_name.values()} == {"character", "location", "camp"}


def test_a_story_keeps_its_fields_and_its_camp(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, rep, given = translated
    works = {w["title"]: w for w in rows(plan, "core.work") if w["kind"] == "side_story"}
    stories = {s["work_id"]: s for s in rows(plan, "core.side_story")}
    one = stories[works["Made-up Story 1"]["id"]]
    assert one["camp_id"] == given.camps["emilia"]  # a seeded camp, found by name
    assert one["status"] == "reading"
    assert one["banner_arc"] == 2
    assert one["banner_sort_key"] == Decimal(10)
    assert one["confirmed_at"] == datetime(2026, 12, 1, 9, 30, tzinfo=UTC)
    assert works["Made-up Story 2"]["notes"] == "Made-up long note\nwith a second line"
    # "felt" in lower case finds the seeded camp; "Other" with a typed name makes a camp.
    sixth = stories[works["Made-up Story 5"]["id"]]
    assert sixth["camp_id"] == given.camps["felt"]
    typed = next(e for e in rows(plan, "core.entity") if e["kind"] == "camp")
    assert typed["visibility"] == "met" and typed["first_volume"] is None  # T4
    assert stories[works["Made-up Story 4"]["id"]]["camp_id"] == typed["id"]
    # "Other" with nothing typed is no camp, and the report says how many.
    assert stories[works["Made-up Story 3"]["id"]]["camp_id"] is None
    assert rep.counters["camp_other_without_name"] == 3
    assert works["Made-up Story 5"]["created_at"] == datetime(2026, 11, 20, 10, 5, tzinfo=UTC)
    assert one["read_after_override"] is None
    assert stories[works["Made-up Story 5"]["id"]]["read_after_override"] == 4


def test_typed_titles_become_works_of_kind_other_one_per_title(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, rep, _ = translated
    others = {w["title"]: w for w in rows(plan, "core.work") if w["kind"] == "other"}
    # Three spellings of the notebook (a session twice, a queue item) are one work;
    # a queue item typed like a side story's name is its own work (T7).
    assert sorted(others) == ["Made-up Notebook", "Made-up Story 5"]
    assert rep.counters["other_works"] == 2
    assert rep.counters["other_titles_equal_a_story"] == 1
    sessions = rows(plan, "core.reading_session")
    notebook_sessions = [s for s in sessions if s["work_id"] == others["Made-up Notebook"]["id"]]
    assert len(notebook_sessions) == 2
    queue = rows(plan, "core.queue_entry")
    assert sum(q["work_id"] == others["Made-up Notebook"]["id"] for q in queue) == 1


def test_a_reread_is_a_flag_not_a_kind(translated: tuple[Plan, report.Report, seeds.Seeds]) -> None:
    plan, _, given = translated
    sessions = rows(plan, "core.reading_session")
    assert sum(s["is_reread"] for s in sessions) == 2
    reread = [s for s in sessions if s["is_reread"]]
    works = {given.volumes[1].work_id} | {
        w["id"] for w in rows(plan, "core.work") if w["title"] == "Made-up Story 1"
    }
    assert {s["work_id"] for s in reread} == works
    assert sum(s["is_estimated"] for s in sessions) == 1


def test_sessions_keep_their_order_within_a_day(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    """T5: no created-at in gen 1 → the day at 17:00 UTC plus one second per place in the day."""
    plan, _, _ = translated
    day7 = sorted(
        (s for s in rows(plan, "core.reading_session") if s["session_date"] == date(2026, 7, 7)),
        key=lambda s: s["logged_at"],
    )
    assert [s["logged_at"] for s in day7] == [
        datetime(2026, 7, 7, 17, 0, 0, tzinfo=UTC),
        datetime(2026, 7, 7, 17, 0, 1, tzinfo=UTC),
    ]
    assert day7[0]["page_from"] == 13  # gen 1's first one of the day logs first
    assert Decimal(0) == 0


def test_rating_values_are_exact_decimals(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, rep, _ = translated
    values = rows(plan, "core.rating_value")
    assert all(isinstance(v["value"], Decimal) for v in values)
    assert not any(isinstance(v["value"], float) for v in values)
    assert {v["value"] for v in values} == {
        Decimal("2.5"), Decimal("1.1"), Decimal("2.6"), Decimal("0.3"),
        Decimal(4), Decimal("3.5"), Decimal("-1.5"),
    }  # fmt: skip
    # 2.6 came from a number cell and 3.5 from a text one: both are exact.
    assert str(next(v["value"] for v in values if v["value"] == Decimal("2.6"))) == "2.6"
    assert len(rows(plan, "core.rating")) == 17
    assert rep.counters["ratings_without_values"] == 1
    assert {r["rated_on"] for r in rows(plan, "core.rating")} == {date(2026, 11, 28), None}


def test_the_queue_has_gaps_and_keeps_headings(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    plan, _, given = translated
    queue = sorted(rows(plan, "core.queue_entry"), key=lambda q: q["sort_key"])
    assert [q["sort_key"] for q in queue] == [Decimal(n * 1000) for n in range(1, 6)]
    assert queue[0]["heading"] == "Made-up bridge"
    assert queue[0]["work_id"] == given.volumes[4].work_id
    assert queue[1]["pages_override"] == 30 and queue[1]["note"] == "Made-up queue note"


def test_chapter_maps_and_parts(translated: tuple[Plan, report.Report, seeds.Seeds]) -> None:
    plan, rep, given = translated
    maps = {m["research_key"]: m for m in rows(plan, "core.chapter_map")}
    assert maps["volume-1"]["work_id"] == given.volumes[1].work_id
    assert maps["volume-1"]["track_chapters"] is True
    assert maps["volume-50"]["work_id"] is None and maps["ex-9"]["work_id"] is None  # parked
    assert rep.counters["parked_maps"] == 2
    assert "created_at" in maps["volume-1"] and "created_at" not in maps["volume-7"]
    parts = [
        p for p in rows(plan, "core.chapter_part") if p["chapter_map_id"] == maps["volume-1"]["id"]
    ]
    assert [(p["position"], p["kind"], p["number"], p["start_page"]) for p in parts] == [
        (0, "prologue", None, 1), (1, "chapter", 1, 11), (2, "interlude", None, 21),
        (3, "chapter", 3, 31), (4, "chapter", 4, 41), (5, "epilogue", None, 51),
    ]  # fmt: skip
    other = [p for p in rows(plan, "core.chapter_part") if p["kind"] == "other"]
    assert [p["label"] for p in other] == ["Afterword"]


def test_settings_and_the_sync_history(translated: tuple[Plan, report.Report, seeds.Seeds]) -> None:
    plan, rep, given = translated
    settings = fills(plan, "core.settings")[0]
    assert settings.key == given.settings_id
    assert settings.values == {
        "journey_start": date(2026, 7, 1), "planning_pace": Decimal("12.5"), "stats_from_day": 1,
        "list_density": "compact", "date_format": "d MMM yyyy", "show_all_covers": False,
        "english_volumes_released": 30,
    }  # fmt: skip
    runs = rows(plan, "ops.job_run")
    assert sorted(r["job"] for r in runs) == [
        "gen1.sheet.cutover", "gen1.sheet.import", "gen1.sheet.pull",
        "gen1.sheet.push", "gen1.sheet.push",
    ]  # fmt: skip
    # T6: no report text moves, only the gen-1 run's number.
    assert {r["report"] for r in runs} == {f"Moved from gen 1 (sync run {n})" for n in range(1, 6)}
    running = next(r for r in runs if r["report"].endswith("run 5)"))
    assert running["status"] == "failed" and running["finished_at"] == running["started_at"]
    assert rep.counters["syncruns_still_running_closed"] == 1


def test_arc_and_period_names_are_copied_into_the_seeded_rows(
    translated: tuple[Plan, report.Report, seeds.Seeds],
) -> None:
    """T1."""
    plan, _, given = translated
    arcs = {u.key: u.values["name"] for u in fills(plan, "core.arc")}
    assert arcs[1] == "Meadow 1"
    assert str(arcs[7]).startswith("Arc CANARY#")  # moved whole; the API hides it
    periods = {u.key: u.values["name"] for u in fills(plan, "core.story_period")}
    assert periods[given.periods[Decimal("1.5")].id] == "Between Arc 1 and 2"


def test_two_translations_with_the_same_ids_are_the_same_plan(backup: Path) -> None:
    first, _, _ = translate_folder(backup, counter_ids())
    second, _, _ = translate_folder(backup, counter_ids())
    assert first.inserts == second.inserts
    assert first.updates == second.updates


def test_random_ids_differ_between_runs(backup: Path) -> None:
    inputs = pipeline.read_inputs(backup)
    one = pipeline.plan_and_report(inputs, seeds.standard(), uuid.uuid4)[0]
    two = pipeline.plan_and_report(inputs, seeds.standard(), uuid.uuid4)[0]
    assert one is not None and two is not None
    assert {w["id"] for w in one.inserts["core.work"]}.isdisjoint(
        {w["id"] for w in two.inserts["core.work"]}
    )


def test_the_excel_download_and_backup_json_agree(backup: Path) -> None:
    inputs = pipeline.read_inputs(backup)
    assert pipeline.counts_disagree(inputs) == []
    inputs.json_counts["sidestory"] = 99
    assert [line.table for line in pipeline.counts_disagree(inputs)] == ["SideStory"]


# ---- the checks that stop a run before anything is written ----------------------------------


def stops(
    tmp_path: Path, world: fake.World, code: str, table: str, column: str | None = None
) -> None:
    """The change makes the translation stop with exactly this code and place."""
    folder = write(tmp_path, world)
    try:
        inputs = pipeline.read_inputs(folder)
        _, rep = pipeline.plan_and_report(inputs, seeds.standard(), counter_ids())
        message = rep.error
    except MoveError as exc:
        message = str(exc)
    assert message.startswith(code), message
    assert f"table={table}" in message, message
    if column:
        assert f"column={column}" in message, message
    assert "CANARY" not in message


def test_a_seeded_volume_missing_from_the_seeds_stops(tmp_path: Path, world: fake.World) -> None:
    world["Volume"][0]["Number"] = 99
    stops(tmp_path, world, "seed.missing", "Volume", "Number")


def test_a_volume_in_the_wrong_arc_stops(tmp_path: Path, world: fake.World) -> None:
    world["Volume"][9]["ArcId"] = 2
    stops(tmp_path, world, "seed.mismatch", "Volume", "ArcId")


def test_an_unknown_source_type_stops(tmp_path: Path, world: fake.World) -> None:
    world["SourceType"][0]["Name"] = "Something new"
    stops(tmp_path, world, "seed.unknown", "SourceType", "Name")


def test_a_camp_nobody_knows_stops(tmp_path: Path, world: fake.World) -> None:
    world["SideStory"][0]["Camp"] = "Nobody"
    stops(tmp_path, world, "seed.unknown", "SideStory", "Camp")


def test_a_rating_value_outside_its_range_stops(tmp_path: Path, world: fake.World) -> None:
    world["RatingValue"][0]["Value"] = 9
    stops(tmp_path, world, "value.range", "RatingValue", "Value")


def test_a_rating_value_with_three_decimals_stops(tmp_path: Path, world: fake.World) -> None:
    world["RatingValue"][0]["Value"] = "2.125"
    stops(tmp_path, world, "value.too_precise", "RatingValue", "Value")


def test_a_rating_with_some_components_missing_stops(tmp_path: Path, world: fake.World) -> None:
    del world["RatingValue"][0]
    stops(tmp_path, world, "rating.incomplete", "Rating")


def test_a_rating_value_for_another_versions_component_stops(
    tmp_path: Path, world: fake.World
) -> None:
    world["RatingValue"][0]["RubricComponentId"] = 1  # a v2 component on a v3 rating
    stops(tmp_path, world, "ref.mismatch", "RatingValue", "RubricComponentId")


def test_two_ratings_of_one_story_and_version_stop(tmp_path: Path, world: fake.World) -> None:
    world["Rating"][1]["RubricVersionId"] = world["Rating"][0]["RubricVersionId"]
    stops(tmp_path, world, "dup.key", "Rating", "RubricVersionId")


def test_a_session_with_two_links_stops(tmp_path: Path, world: fake.World) -> None:
    world["ReadingSession"][0]["SideStoryId"] = 1
    stops(tmp_path, world, "link.not_exactly_one", "ReadingSession")


def test_a_session_whose_kind_disagrees_with_its_link_stops(
    tmp_path: Path, world: fake.World
) -> None:
    world["ReadingSession"][0]["Kind"] = "SideContent"
    stops(tmp_path, world, "session.kind_mismatch", "ReadingSession", "Kind")


def test_pages_that_run_backwards_stop(tmp_path: Path, world: fake.World) -> None:
    world["ReadingSession"][0]["PageTo"] = 0
    world["ReadingSession"][0]["PageFrom"] = 5
    stops(tmp_path, world, "value.range", "ReadingSession", "PageTo")


def test_a_chapter_number_on_a_prologue_stops(tmp_path: Path, world: fake.World) -> None:
    world["ChapterEntry"][0]["Number"] = 1
    stops(tmp_path, world, "chapter.number", "ChapterEntry", "Number")


def test_a_map_for_a_volume_and_a_story_stops(tmp_path: Path, world: fake.World) -> None:
    world["ChapterMap"][0]["SideStoryId"] = 1
    stops(tmp_path, world, "link.not_exactly_one", "ChapterMap")


def test_two_stories_with_one_name_stop(tmp_path: Path, world: fake.World) -> None:
    world["SideStory"][1]["Name"] = "made-up story 1"
    stops(tmp_path, world, "dup.key", "SideStory", "Name")


def test_a_reference_to_nothing_stops(tmp_path: Path, world: fake.World) -> None:
    world["SideStoryLocation"][0]["LocationId"] = 77
    stops(tmp_path, world, "ref.missing", "SideStoryLocation", "LocationId")


def test_a_repeated_id_stops(tmp_path: Path, world: fake.World) -> None:
    world["Character"][1]["Id"] = 1
    stops(tmp_path, world, "dup.id", "Character", "Id")


def test_two_current_rubric_versions_stop(tmp_path: Path, world: fake.World) -> None:
    world["RubricVersion"][0]["Status"] = "Current"
    stops(tmp_path, world, "rubric.current_count", "RubricVersion")


def test_a_missing_seeded_rubric_version_stops(tmp_path: Path, world: fake.World) -> None:
    world["RubricVersion"][0]["Code"] = "v9"
    stops(tmp_path, world, "seed.absent", "RubricVersion")


def test_two_settings_rows_stop(tmp_path: Path, world: fake.World) -> None:
    world["AppSettings"].append(dict(world["AppSettings"][0]))
    stops(tmp_path, world, "settings.rows", "AppSettings")


def test_gen_1s_first_names_for_its_columns_still_work(tmp_path: Path, world: fake.World) -> None:
    """The real file says DefinitionMarkdown and PlanningPaceOverride (31 Dec 2026)."""
    for row in world["RubricVersion"]:
        row["Definition"] = row.pop("DefinitionMarkdown")
    world["AppSettings"][0]["PlanningPace"] = world["AppSettings"][0].pop("PlanningPaceOverride")
    plan, _, given = translate_folder(write(tmp_path, world))
    v3 = next(u for u in fills(plan, "core.rubric_version") if u.key == given.versions["v3"].id)
    assert v3.values["definition"] == "Made-up v3 text."
    assert fills(plan, "core.settings")[0].values["planning_pace"] == Decimal("12.5")


def test_a_pace_with_two_decimals_stops(tmp_path: Path, world: fake.World) -> None:
    world["AppSettings"][0]["PlanningPaceOverride"] = 12.25
    stops(tmp_path, world, "value.range", "AppSettings", "PlanningPace")


def test_a_missing_required_column_stops_before_anything_is_read(
    tmp_path: Path, world: fake.World
) -> None:
    for row in world["Rating"]:
        del row["RubricVersionId"]
    stops(tmp_path, world, "shape.column_missing", "Rating", "RubricVersionId")


def test_a_missing_required_value_stops(tmp_path: Path, world: fake.World) -> None:
    world["SideStory"][3]["Name"] = None
    stops(tmp_path, world, "value.missing", "SideStory", "Name")


def test_a_missing_sheet_stops(tmp_path: Path, world: fake.World) -> None:
    del world["QueueItem"]
    stops(tmp_path, world, "shape.sheet_missing", "QueueItem")


def test_a_word_nobody_knows_stops(tmp_path: Path, world: fake.World) -> None:
    world["SideStory"][0]["Status"] = "Maybe"
    stops(tmp_path, world, "value.unknown_word", "SideStory", "Status")


def test_other_names_for_a_column_are_found(tmp_path: Path, world: fake.World) -> None:
    for row in world["SideStory"]:
        row["ArcId"] = row.pop("SectionArcId")
    for row in world["RubricComponent"]:
        row["MinValue"], row["MaxValue"] = row.pop("Min"), row.pop("Max")
    plan, rep, _ = translate_folder(write(tmp_path, world))
    assert rep.passed
    assert len(plan.inserts["core.side_story"]) == 12


def test_a_missing_optional_column_is_read_as_empty(tmp_path: Path, world: fake.World) -> None:
    for row in world["ReadingSession"]:
        row.pop("Notes", None)
    _, rep, _ = translate_folder(write(tmp_path, world))
    assert rep.passed


def test_created_at_on_a_session_is_used_when_gen_1_has_it(
    tmp_path: Path, world: fake.World
) -> None:
    for i, row in enumerate(world["ReadingSession"]):
        row["CreatedAt"] = datetime(2026, 7, 1, 8, i)
    plan, _, _ = translate_folder(write(tmp_path, world))
    assert plan.inserts["core.reading_session"][0]["logged_at"] == datetime(
        2026, 7, 1, 8, 0, tzinfo=UTC
    )


def test_a_volume_given_as_a_number_when_the_column_is_not_an_id(
    tmp_path: Path, world: fake.World
) -> None:
    for row in world["Character"]:
        row["FirstVolume"] = row.pop("FirstVolumeId")
    plan, rep, _ = translate_folder(write(tmp_path, world))
    assert rep.passed
    first = next(e for e in plan.inserts["core.entity"] if e["name"] == "Made-up Person 1")
    assert first["first_volume"] == 1
