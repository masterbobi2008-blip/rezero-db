"""`library pdf`: every story's PDFs, their counted pages, notes and credits
(phase 38.3).

Two folders come out, both the tool's own:

* ``pdf/``: only PDFs, one subfolder per arc, so it can go to Google Drive as
  it is. ``arc-02/story-0147.pdf``; a story that unlocks in steps has one PDF
  per step, each in the folder of the arc that unlocks it.
* ``pdf-info/``: ``index.json`` (what phase 39.2 imports) and one file per story,
  written as soon as its PDFs are, which is how a stopped run carries on.

A PDF is made again only when something it is made from changed.
"""

from __future__ import annotations

import dataclasses
import hashlib
import html
import json
import os
from collections import Counter
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from rezero_library import layout, listing, words
from rezero_library.layout import Block, Kind
from rezero_library.listing import CHAPTERS, Listing, Story
from rezero_library.output import INDEX, MADE_BY
from rezero_library.pdfs import Engine, Made, make
from rezero_library.report import number
from rezero_library.safe import LibraryError
from rezero_library.shelf import Shelf

FORMAT = 1
LAYOUT = 1
"""Raise it when a change here or in layout.py should make every PDF again."""
PDF = "pdf"
INFO = "pdf-info"
WORKERS = 4
LETTERS_ON_A_PAGE = 1430
"""How many signs a full page of text holds, spaces aside: only for the
estimate of a story whose PDF can't be made."""


@dataclass
class Text:
    """A story, ready for the page: what comes before it and each chapter."""

    title: str
    before: list[Block]
    """Pictures that stand before the story's own heading."""
    chapters: list[tuple[str, list[Block]]]
    """(heading or "", its blocks); a short story is one without a heading."""
    headings_found: int = 0

    def blocks(self, count: int) -> list[Block]:
        """The first `count` chapters, as they are printed."""
        title = html.escape(self.title, quote=False)
        out = [*self.before, Block(Kind.TITLE, title, self.title)]
        for at, (heading, blocks) in enumerate(self.chapters[:count]):
            if heading:
                body = html.escape(heading, quote=False)
                out.append(Block(Kind.CHAPTER, body, heading, "" if at else "first"))
            out.extend(dataclasses.replace(b) for b in blocks)
        return out


class Reader:
    """Turns pieces into blocks, with each source's own stylesheet."""

    def __init__(self, shelf: Shelf, root: Path) -> None:
        self.shelf = shelf
        self._styles = {
            source: layout.Styles.read(
                "\n".join(
                    p.read_text(encoding="utf-8")
                    for p in sorted((root / source / "book").glob("*.css"))
                )
            )
            for source in {p.source for p in shelf.pieces.values()}
        }

    def text(self, story: Story) -> Text:
        out = Text(layout.without_label(story.title), [], [])
        parts = listing.chapter_parts(story, self.shelf)
        names = story.chapters if story.kind == CHAPTERS else ("",)
        for at, ((piece, owned), name) in enumerate(zip(parts, names, strict=True)):
            styles = self._styles[piece.source]
            blocks: list[Block] = []
            for document in (d for part in owned for d in part.documents):
                source = document.read_text(encoding="utf-8")
                read = layout.read_document(source, document.parent, styles)
                if not blocks:
                    lead, read, found = layout.without_heading(read, source)
                    out.headings_found += bool(found)
                    if at == 0:
                        out.before = lead
                    else:
                        read = [*lead, *read]
                blocks.extend(read)
            blocks = layout.tidy(blocks)
            if not any(b.text for b in blocks):
                raise LibraryError("pdf.no_text", story=story.number, piece=piece.number)
            out.chapters.append((layout.without_label(name), blocks))
        return out


@dataclass
class Job:
    """One story's work: what it is made from and where it goes."""

    story: Story
    files: list[str]
    """Each step's PDF, relative to ``pdf/``."""
    inputs: str = ""


def file_names(story: Story) -> list[str]:
    """Each step's PDF. The name says the story's number and nothing else."""
    steps = story.steps
    out = []
    for at, (arc, _) in enumerate(steps, 1):
        folder = "no-arc" if arc is None else f"arc-{arc:02d}"
        step = f"-{at}" if len(steps) > 1 else ""
        out.append(f"{folder}/story-{story.number:04d}{step}.pdf")
    return out


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _settings(engine: Engine) -> str:
    fonts = [_sha((engine.fonts / name).read_bytes()) for name in sorted(layout.FONT_FILES)]
    return _sha("\n".join([str(LAYOUT), _sha(engine.css.encode()), *fonts]).encode())


def _inputs(story: Story, shelf: Shelf, settings: str, thanks: list[dict[str, Any]]) -> str:
    """A fingerprint of everything a story's PDFs and texts are made from."""
    digest = hashlib.sha256(settings.encode())
    told = [story.title, story.arc, story.kind, story.chapters, story.unlock_arcs, thanks]
    digest.update(json.dumps(told, ensure_ascii=False).encode())
    for piece in (shelf.pieces[n] for n in story.pieces):
        digest.update(f"{piece.number} {piece.source} {piece.translation}\n".encode())
        for part in piece.parts:
            digest.update(f"part {len(part.documents)}\n".encode())
        if piece.folder is not None:
            for path in sorted(p for p in piece.folder.rglob("*") if p.is_file()):
                digest.update(_sha(path.read_bytes()).encode())
    return digest.hexdigest()


def write_whole(path: Path, data: bytes) -> None:
    """Whole or not at all, so a stopped run leaves no half file."""
    fresh = path.with_name(path.name + ".new")
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        fresh.write_bytes(data)
        os.replace(fresh, path)
    except OSError:
        raise LibraryError("out.write_failed") from None


def _dump(value: object) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def _load(path: Path) -> dict[str, Any] | None:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except OSError, ValueError:
        return None
    return value if isinstance(value, dict) else None


@dataclass
class Totals:
    """What the command prints."""

    stories: list[dict[str, Any]] = field(default_factory=list)
    made: int = 0
    kept: int = 0
    failed: list[tuple[str, int]] = field(default_factory=list)


class Converter:
    def __init__(self, wanted: Listing, shelf: Shelf, root: Path, engine: Engine) -> None:
        self.wanted, self.shelf, self.root, self.engine = wanted, shelf, root, engine
        self.reader = Reader(shelf, root)
        self.words = words.Words(shelf, root)
        self.pdf, self.info = root / PDF, root / INFO

    def run(self, told: Callable[[int, int], None], again: bool = False) -> Totals:
        """Makes what is missing. `told` hears how many stories are done."""
        self._own_the_folders()
        settings = _settings(self.engine)
        jobs = []
        for story in self.wanted.stories:
            thanks = self.words.credits(story)
            job = Job(story, file_names(story), _inputs(story, self.shelf, settings, thanks))
            jobs.append(job)
        out = Totals()
        done: dict[int, dict[str, Any]] = {}
        waiting = []
        for job in jobs:
            kept = None if again else self._kept(job)
            if kept is None:
                waiting.append(job)
            else:
                done[job.story.number] = kept
                out.kept += len(job.files)
        with ThreadPoolExecutor(WORKERS) as pool:
            running = [pool.submit(self._story, job) for job in waiting]
            try:
                for count, future in enumerate(as_completed(running), 1):
                    record = future.result()
                    done[record["story"]] = record
                    told(count, len(waiting))
            except BaseException:
                pool.shutdown(cancel_futures=True)
                raise
        for job in jobs:
            record = done[job.story.number]
            out.stories.append(record)
            if record["failed"]:
                out.failed.append((record["failed"], record["story"]))
        out.made = sum(len(j.files) for j in waiting) - sum(
            s["file"] is None for j in waiting for s in done[j.story.number]["steps"]
        )
        index = {"made_by": MADE_BY, "format": FORMAT, "list_sha256": self.wanted.sha256}
        write_whole(self.info / INDEX, _dump(index | {"stories": out.stories}))
        return out

    def _own_the_folders(self) -> None:
        """Never writes into a folder something else made."""
        index = _load(self.info / INDEX)
        ours = index is not None and index.get("made_by") == MADE_BY
        for folder in (self.pdf, self.info):
            if not ours and folder.exists() and any(folder.iterdir()):
                raise LibraryError("out.not_made_by_this_tool")
        if not ours:
            write_whole(
                self.info / INDEX, _dump({"made_by": MADE_BY, "format": FORMAT, "stories": []})
            )

    def _record(self, number: int) -> Path:
        return self.info / "stories" / f"{number:04d}.json"

    def _kept(self, job: Job) -> dict[str, Any] | None:
        """What an earlier run made, if it still holds."""
        record = _load(self._record(job.story.number))
        if record is None or record.get("inputs") != job.inputs or record.get("failed"):
            return None
        steps = record["steps"]
        if [s["file"] for s in steps] != job.files:
            return None
        for step in steps:
            try:
                if _sha((self.pdf / step["file"]).read_bytes()) != step["sha256"]:
                    return None
            except OSError:
                return None
        return record

    def _story(self, job: Job) -> dict[str, Any]:
        """Makes one story's PDFs and its record. A failed check is recorded."""
        story = job.story
        old = _load(self._record(story.number)) or {"steps": []}
        record: dict[str, Any] = {
            "story": story.number,
            "inputs": job.inputs,
            "translation": listing.translation(story, self.shelf).label,
            "pages": 0,
            "estimate": False,
            "chapter_starts": [],
            "steps": [],
            "pictures": 0,
            "turned": 0,
            "whole": 0,
            "other_font": False,
            "headings": [0, len(listing.chapter_parts(story, self.shelf))],
            "notes": self.words.notes(story),
            "credits": self.words.credits(story),
            "failed": None,
        }
        made: list[Made] = []
        text: Text | None = None
        try:
            text = self.reader.text(story)
            record["headings"][0] = text.headings_found
            for at, (_, count) in enumerate(story.steps, 1):
                made.append(make(self.engine, text.blocks(count), f"story-{story.number:04d}-{at}"))
        except LibraryError as exc:
            record["failed"] = exc.code
            made = []
        for at, ((arc, count), name) in enumerate(zip(story.steps, job.files, strict=True)):
            step: dict[str, Any] = {"arc": arc, "chapters": count, "file": None}
            if made:
                write_whole(self.pdf / name, made[at].data)
                step |= {"file": name, "sha256": _sha(made[at].data), "pages": made[at].pages}
            else:
                step["pages"] = _estimate(text, count)
            record["steps"].append(step)
        record["pages"] = record["steps"][-1]["pages"]
        if made:
            last = made[-1]
            record["chapter_starts"] = last.chapter_starts
            for key in ("pictures", "turned", "whole", "other_font"):
                record[key] = getattr(last, key)
        else:
            record["estimate"] = True
        self._remove_old(old, {s["file"] for s in record["steps"]})
        write_whole(self._record(story.number), _dump(record))
        return record

    def _remove_old(self, old: dict[str, Any], keep: set[str | None]) -> None:
        """A story's PDF that moved elsewhere (another arc or step) goes, but only
        if it is still the very file this tool wrote."""
        for step in old["steps"]:
            name = step.get("file")
            if not name or name in keep:
                continue
            path = self.pdf / name
            try:
                if _sha(path.read_bytes()) == step.get("sha256"):
                    path.unlink()
            except OSError:
                continue


def _estimate(text: Text | None, count: int) -> int:
    """About how many pages, for a story whose PDF couldn't be made."""
    if text is None:
        return 1
    blocks = text.blocks(count)
    letters = sum(len(layout.squeeze(b.text)) for b in blocks)
    pictures = sum(b.kind is Kind.PICTURE for b in blocks)
    return max(1, -(-letters // LETTERS_ON_A_PAGE)) + pictures


def records(root: Path, wanted: Listing) -> dict[int, dict[str, Any]]:
    """What the last whole run counted, by story number."""
    index = _load(root / INFO / INDEX)
    if index is None or index.get("made_by") != MADE_BY:
        raise LibraryError("pages.no_index")
    if index.get("list_sha256") != wanted.sha256:
        raise LibraryError("pages.another_list")
    return {r["story"]: r for r in index["stories"]}


def render(totals: Totals, wanted: Listing) -> str:
    """The counts, beside the expected ones where there are any."""
    stories = totals.stories
    steps = [s for r in stories for s in r["steps"]]
    good = [s for s in steps if s["file"]]
    whole = [r for r in stories if not r["estimate"]]
    out = ["PDFs"]
    out.append(number("stories", len(stories), len(wanted.stories)))
    out.append(number("PDFs there now", len(good), sum(len(s.steps) for s in wanted.stories)))
    out.append(f"  made in this run {totals.made:,}, kept from an earlier one {totals.kept:,}")
    out.append(number("estimates (no PDF)", len(stories) - len(whole), 0))
    out.append(number("failed checks", len(totals.failed), 0))
    codes = Counter(code for code, _ in totals.failed)
    for code, count in sorted(codes.items()):
        where = ", ".join(f"story={n}" for c, n in totals.failed if c == code)
        out.append(f"    {code}: {count:,}   {where}")

    out.extend(("", "Pages, each story whole"))
    out.append(f"  pages in total               {sum(r['pages'] for r in stories):>10,}")
    if whole:
        out.append(f"  the longest story            {max(r['pages'] for r in whole):>10,}")
        out.append(f"  stories of one page          {sum(r['pages'] == 1 for r in whole):>10,}")
    for label, key in (
        ("pictures", "pictures"),
        ("  turned sideways", "turned"),
        ("  shown whole, with white", "whole"),
        ("stories with another font's sign", "other_font"),
    ):
        out.append(f"  {label:<33}{sum(int(r[key]) for r in stories):>6,}")

    out.extend(("", "Words cut out"))
    found, parts = (sum(r["headings"][i] for r in stories) for i in (0, 1))
    out.append(number("chapters whose own heading went", found, parts))
    out.append(f"  stories with notes           {sum(bool(r['notes']) for r in stories):>10,}")
    out.append(f"  notes                        {sum(len(r['notes']) for r in stories):>10,}")
    out.append(f"  stories with a credit        {sum(bool(r['credits']) for r in stories):>10,}")
    return "\n".join(out) + "\n"
