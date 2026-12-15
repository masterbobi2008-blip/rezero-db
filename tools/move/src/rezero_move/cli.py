"""The move tool's command line (phase 21).

    move inspect [DIR]   the files' shape: sheets, columns, counts (never a value)
    move run [DIR]       empty gen 2's moved data and load gen 1's, then report
    move run --check     the same, then roll back: a rehearsal that changes nothing
    move fake OUTDIR     write a made-up gen-1 backup (for trying the tool)
    move shape           print the column list docs/move-translation.md holds

Run it from the repository's root in PowerShell (docs/runbook.md, "The move").
Everything printed goes through ``safe``: codes, table and column names,
row numbers and counts, never a cell's value (D8).
"""

from __future__ import annotations

import argparse
import dataclasses
import os
import uuid
from collections.abc import Sequence
from datetime import datetime
from pathlib import Path

from rezero_move import blob, fake, files, guard, load, pipeline, report, shape, survey
from rezero_move.plan import Plan
from rezero_move.report import Report
from rezero_move.safe import (
    MoveError,
    crash_line,
    install_excepthook,
    say,
    say_error,
    stage,
)

DEFAULT_FOLDER = "data/sealed/gen1"
DEFAULT_REPORTS = "data/move"


def _new_id() -> uuid.UUID:
    """A fresh random ID (a function of its own so a test can swap in counting ones)."""
    return uuid.uuid4()


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="move", description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)

    def folder_args(p: argparse.ArgumentParser) -> None:
        p.add_argument("folder", nargs="?", default=DEFAULT_FOLDER, help="the backup's folder")
        p.add_argument(
            "--zip", dest="zip_name", help="the backup's file name, if there are several"
        )
        p.add_argument(
            "--xlsx", dest="xlsx_name", help="the Excel file's name, if there are several"
        )

    inspect = commands.add_parser("inspect", help="the shape of the files, never a value")
    folder_args(inspect)
    run = commands.add_parser("run", help="empty and reload gen 2's moved data")
    folder_args(run)
    run.add_argument("--check", action="store_true", help="a rehearsal: roll back at the end")
    run.add_argument("--production", action="store_true", help="allow the production branch")
    run.add_argument(
        "--discard-gen2-changes",
        action="store_true",
        help="allow a non-production branch that holds rows the last move didn't write",
    )
    run.add_argument("--report-dir", default=DEFAULT_REPORTS, help="where the report is saved")
    fake_cmd = commands.add_parser("fake", help="write a made-up gen-1 backup")
    fake_cmd.add_argument("outdir")
    commands.add_parser("shape", help="print the column list")
    return parser


def _save(rep: Report, folder: str) -> str:
    """Saves the report (counts only) and returns its path."""
    path = Path(folder)
    path.mkdir(parents=True, exist_ok=True)
    target = path / f"report-{datetime.now().strftime('%Y%m%d-%H%M%S')}.txt"
    target.write_text(report.render(rep), encoding="utf-8", newline="\n")
    return target.as_posix()


def _show(rep: Report, folder: str) -> int:
    say(report.render(rep).rstrip("\n"))
    say(f"Saved: {_save(rep, folder)}")
    return 0 if rep.passed else 1


def _store_files(plan: Plan, inputs: pipeline.Inputs, *, rehearsal: bool) -> dict[str, int]:
    """Puts the files the store lacks into Blob; a rehearsal only counts them.

    Needs the token only when there is a file to place. It runs before the
    database transaction, so a Blob problem stops the run with nothing written
    (and what was uploaded is kept: the next run finds it by checksum).
    """
    if not plan.uploads:
        return {}
    store = blob.from_environment(os.environ)
    stored = blob.sync(
        store,
        plan.uploads,
        lambda info: files.read_entry(inputs.zip_path, info),
        rehearsal=rehearsal,
    )
    return {
        "already in Blob": stored.already,
        "would upload" if rehearsal else "uploaded now": stored.sent,
        "bytes " + ("it would add" if rehearsal else "added"): stored.bytes_sent,
        "bytes in the store before": stored.store_bytes,
    }


def _inspect(args: argparse.Namespace) -> int:
    stage("inspect")
    say(survey.inspect(Path(args.folder), args.zip_name, args.xlsx_name).rstrip("\n"))
    return 0


def _run(args: argparse.Namespace) -> int:
    mode = "check" if args.check else "run"
    stage("read")
    inputs = pipeline.read_inputs(
        Path(args.folder), args.zip_name, args.xlsx_name, with_files=False
    )
    if pipeline.counts_disagree(inputs):
        rep = Report(
            lines=report.table_lines(inputs.json_counts, inputs.excel_counts, None),
            counters={},
            zip_counts=inputs.zip_counts,
            mode=mode,
            error="the Excel download and backup.json disagree: take both again",
        )
        return _show(rep, args.report_dir)
    stage("files")
    inputs = pipeline.add_files(inputs)
    stage("connect")
    target = guard.choose_target(
        os.environ, production_flag=args.production, discard_flag=args.discard_gen2_changes
    )
    conn = load.connect(target.url)
    try:
        stage("guard")
        if not args.discard_gen2_changes:
            foreign = load.foreign_rows(conn)
            if foreign:
                for table, count in sorted(foreign.items()):
                    say_error(f"  {table}: {count} rows the last move didn't write")
                raise MoveError("guard.foreign_rows")
        stage("seeds")
        seeds = load.read_seeds(conn)
        stage("translate")
        plan, rep = pipeline.plan_and_report(inputs, seeds, new_id=lambda: _new_id(), mode=mode)
        if plan is None or not all(line.ok for line in rep.lines):
            return _show(rep, args.report_dir)
        stage("blob")
        stored = _store_files(plan, inputs, rehearsal=args.check)
        rep = dataclasses.replace(rep, files={**rep.files, **stored})
        stage("load")
        job = None if args.check else load.start_job(conn)
        rows_read = sum(o.read for o in plan.outcomes.values())

        def finish(checks: list[report.Check], end: int) -> str:
            return report.render(dataclasses.replace(rep, checks=checks, change_seq_end=end))

        try:
            checks, end = load.reload(
                conn, plan, seeds, check=args.check, job=job, rows_read=rows_read, finish=finish
            )
        except MoveError as exc:
            if job is not None:
                load.fail_job(conn, job, f"FAIL: {exc}")
            raise
        rep = dataclasses.replace(rep, checks=checks, change_seq_end=None if args.check else end)
        if job is not None and not rep.passed:
            load.fail_job(conn, job, report.render(rep))
        return _show(rep, args.report_dir)
    finally:
        conn.close()


def _fake(args: argparse.Namespace) -> int:
    stage("fake")
    archive, xlsx = fake.write_backup(Path(args.outdir))
    say(f"Made-up backup written: {archive.name} and {xlsx.name} in {args.outdir}")
    return 0


def _shape(_args: argparse.Namespace) -> int:
    say(shape.render().rstrip("\n"))
    return 0


_COMMANDS = {"inspect": _inspect, "run": _run, "fake": _fake, "shape": _shape}


def main(argv: Sequence[str] | None = None) -> int:
    """Runs one command and returns the exit code (0 fine, 1 the report failed,
    2 a refusal or a bad file, 3 something unexpected)."""
    install_excepthook()
    args = _parser().parse_args(argv)
    try:
        return _COMMANDS[args.command](args)
    except MoveError as exc:
        say_error(f"move: {exc}")
        return 2
    except KeyboardInterrupt:
        say_error("move: interrupted")
        return 130
    except Exception as exc:  # noqa: BLE001 - the one place that says "unexpected", and only a class name
        say_error(crash_line(type(exc)))
        return 3
