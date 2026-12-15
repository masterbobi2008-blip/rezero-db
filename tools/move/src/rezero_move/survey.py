"""``move inspect``: the shape of the real files, never a value (phase 21).

Prints sheet names, column names, row counts and how many cells of each type
a column holds, backup.json's keys and counts, and what the move expects
against what the files have. A name or a title can't appear: only the
workbook's own sheet and column names, numbers and type words.
"""

from __future__ import annotations

from pathlib import Path

from rezero_move import files, shape, workbook
from rezero_move.safe import MoveError


def _describe(node: object, depth: int = 0) -> list[str]:
    """backup.json's structure: keys, with numbers shown and text hidden."""
    lines: list[str] = []
    pad = "  " * (depth + 1)
    if isinstance(node, dict):
        for key, value in node.items():
            if isinstance(value, dict) and depth < 1:
                lines.append(f"{pad}{key}: {{{len(value)} keys}}")
                lines.extend(_describe(value, depth + 1))
            elif isinstance(value, int | float):
                lines.append(f"{pad}{key}: {value}")
            elif isinstance(value, str):
                lines.append(f"{pad}{key}: text of {len(value)} characters")
            elif isinstance(value, list):
                lines.append(f"{pad}{key}: list of {len(value)}")
            elif isinstance(value, dict):
                lines.append(f"{pad}{key}: {{{len(value)} keys}}")
            else:
                lines.append(f"{pad}{key}: {type(value).__name__}")
    return lines


def inspect(folder: Path, zip_name: str | None = None, xlsx_name: str | None = None) -> str:
    """The inspection as text."""
    zip_path, xlsx_path = workbook.find_files(folder, zip_name, xlsx_name)
    out = [f"Backup zip:     {zip_path.name}", f"Excel download: {xlsx_path.name}", ""]
    surveyed = {s.name.lower(): s for s in workbook.survey(xlsx_path)}
    out.append(f"Sheets in the Excel download: {len(surveyed)}")
    for sheet in surveyed.values():
        out.append(f"  {sheet.name}: {sheet.rows} rows")
        for column in sheet.columns:
            kinds = ", ".join(f"{kind} {count}" for kind, count in sorted(column.types.items()))
            out.append(f"      {column.name}: {kinds}")
    out.append("")
    out.append("What the move expects against what the Excel download has:")
    problems = 0
    for table in shape.TABLES:
        found_sheet = surveyed.get(table.lower())
        if found_sheet is None:
            out.append(f"  {table}: NO SHEET")
            problems += 1
            continue
        header = {c.name.lower() for c in found_sheet.columns}
        used: set[str] = set()
        for col in shape.columns(table):
            found = next((n for n in col.names if n.lower() in header), None)
            if found is None:
                tag = "MISSING (needed)" if col.required else "missing (optional, read as empty)"
                problems += col.required
                out.append(f"  {table}.{col.name}: {tag}")
            else:
                used.add(found.lower())
                if found != col.name:
                    out.append(f"  {table}.{col.name}: found as {found}")
        extra = sorted(c.name for c in found_sheet.columns if c.name.lower() not in used)
        if extra:
            out.append(f"  {table}: columns the move doesn't read: {', '.join(extra)}")
    for name in shape.COUNT_ONLY:
        if name.lower() not in surveyed:
            out.append(f"  {name}: no sheet (only counted, so that is fine)")
    unknown = sorted(
        s.name
        for key, s in surveyed.items()
        if key not in {t.lower() for t in [*shape.TABLES, *shape.COUNT_ONLY]}
    )
    if unknown:
        out.append(f"  sheets the move doesn't know: {', '.join(unknown)}")
    out.append("")
    out.append("backup.json:")
    document = workbook.read_backup_json(zip_path)
    out.extend(_describe(document))
    try:
        counts = workbook.table_counts(document)
    except MoveError as exc:
        out.append(f"  {exc}")
        counts = {}
        problems += 1
    if counts:
        out.append(f"  row counts found for {len(counts)} tables")
        for key, sheet in surveyed.items():
            if key in counts and counts[key] != sheet.rows:
                out.append(
                    f"  COUNT DIFFERS: {sheet.name} backup.json {counts[key]}, Excel {sheet.rows}"
                )
                problems += 1
        for key, count in counts.items():
            if key not in surveyed and key not in {n.lower() for n in shape.COUNT_ONLY}:
                out.append(f"  in backup.json only: {key} ({count})")
    entries = workbook.zip_entry_counts(zip_path)
    out.append(f"  zip entries: covers {entries['covers']}, files {entries['files']}")
    if not problems:  # the files can be looked at only when the rows can be read
        try:
            gen1, _ = workbook.read_gen1(xlsx_path)
            named = files.read_files(zip_path, gen1)
            out.append(
                f"  files the rows name: {len(named.by_name)} (each found in the zip and an "
                f"allowed type); entries no row names: {named.unnamed}"
            )
        except MoveError as exc:
            out.append(f"  files the rows name: PROBLEM {exc}")
            problems += 1
    out.append("")
    out.append(
        "Shape OK: the move can read these files."
        if not problems
        else f"{problems} thing(s) to look at."
    )
    return "\n".join(out) + "\n"
