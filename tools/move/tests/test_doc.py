"""docs/move-translation.md and the tool say the same thing about gen 1's columns."""

from __future__ import annotations

import re
from pathlib import Path

from rezero_move import shape

DOC = Path(__file__).resolve().parents[3] / "docs" / "move-translation.md"


def test_the_documents_column_list_is_the_tools() -> None:
    text = DOC.read_text(encoding="utf-8")
    block = re.search(r"```columns\n(.*?)```", text, re.DOTALL)
    assert block is not None, "docs/move-translation.md has no ```columns block"
    assert block.group(1) == shape.render()


def test_the_document_is_all_lf() -> None:
    assert b"\r" not in DOC.read_bytes()


def test_every_gen_1_table_the_tool_knows_is_in_the_documents_tables() -> None:
    text = DOC.read_text(encoding="utf-8")
    for table in [*shape.TABLES, *shape.COUNT_ONLY]:
        assert table in text, table
