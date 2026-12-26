# Python: a short introduction

Python is the language of gen 2's tools: the move tool (phase 21), the media service (phase 38, `media/`, which runs on Vercel as a small web app) and the scheduled jobs later (D5, D12). It joined in phase 21. This page is a quick start for someone who knows C# (and has met a little Go here). It isn't a course: it covers what you'll see in `tools/move/` and the commands you'll type.

Python was made in 1991 and is meant to be easy to read: blocks are marked by **indentation**, not braces. It runs a program by reading it line by line (no build step). It is the usual choice for scripts that read files, reshape data and write it somewhere, which is exactly what the move does.

## Python next to C#

| C# | Python |
| --- | --- |
| A solution with projects | A **project** (`pyproject.toml`): `tools/move/`, with its own locked set of modules |
| A namespace, a `.cs` file | A **module** is a `.py` file; a folder of them with `__init__.py` is a **package** (`rezero_move`) |
| `public` / `private` | No keywords: a leading underscore (`_empty`) means "internal, please don't use" |
| `class`, `record` | `class`, and `@dataclass(frozen=True)` for a plain record (see `plan.py`, `seeds.py`) |
| Static types, checked when you build | **Type hints** (`def decimal(value: object) -> Decimal`) are only notes, until a checker reads them. We run **mypy --strict**, so a missing or wrong hint fails CI |
| `null`, `string?` | `None`, and `str | None` |
| `List<T>`, `Dictionary<K,V>`, `HashSet<T>` | `list[T]`, `dict[K, V]`, `set[T]` |
| `foreach`, LINQ | `for x in items:`, **comprehensions** (`[r for r in rows if r.ok]`) |
| `try`/`catch`, `throw` | `try`/`except`, `raise`. `raise X from None` hides the original error |
| `decimal` | `decimal.Decimal`: exact, built in. **Never a float** for a score (see below) |
| `using` | `with`: closes the file or connection and ends a transaction (`with conn.transaction():`) |
| NuGet and `.csproj` | **uv** (installs and runs everything), `pyproject.toml` (what we use), `uv.lock` (the exact versions) |
| xUnit | **pytest**: files named `test_*.py`, functions named `test_…`, plain `assert` |
| StyleCop, the compiler's warnings | **ruff** (lint and format) and **mypy** (types) |

One piece of the repository, short enough to read whole (`tools/move/src/rezero_move/guard.py`):

```python
def endpoint(url: str) -> str:
    """A connection string's host, lower-case, without Neon's ``-pooler`` suffix."""
    try:
        host = urlsplit(url).hostname
    except ValueError:
        host = None
    if not host:
        raise MoveError("guard.bad_url")
    return host.lower().replace("-pooler", "")
```

What to notice: no braces or semicolons, the **indentation is the structure**; `url: str` and `-> str` are the type hints; the text between triple quotes is a **docstring** (documentation the editor can show); `raise MoveError("guard.bad_url")` carries only a code, never the bad text.

## Why exact decimals matter here
The same reason as in Go: a float can't hold 5.075 exactly. Python's `Decimal` can, **if you build it from text**. `Decimal("5.075")` is exact; `Decimal(5.075)` is not (it copies the float's error). A number cell in the Excel download arrives as a float, so the tool turns it into text first (`Decimal(repr(x))`, in `cells.py`) and refuses it if rounding it to the column's two decimals would change it. No `float` arithmetic anywhere.

## What the move tool is for, and why it is careful
It reads gen 1's Excel download and the backup's `backup.json`, and writes gen 1's data into gen 2's database. **Those files hold the whole series, later volumes included.** So the tool is built never to print a value: only counts, row numbers, column names and short error codes. A failing cell says `cell.not_a_number table=Rating row=17 column=Value`, never what the cell held. The rules are in `tools/move/CLAUDE.md`; the reasons are in D8. Claude builds and tests it on a made-up backup (`move fake`) and never opens your real files; you run it on them in your own window.

## How `tools/move/` is organised
- `src/rezero_move/cli.py`: the commands (`inspect`, `run`, `fake`, `shape`).
- `safe.py`: the one place that prints, and the error type that carries only a code and a place.
- `shape.py`, `cells.py`, `workbook.py`: what gen 1's Excel file should look like, and reading it into typed rows.
- `translate.py` and `plan.py`: **pure code** that turns gen-1 rows into gen-2 rows. No database in it, so it can be tested on the laptop.
- `guard.py`: the three locks that keep the move off production.
- `load.py`: the only part that talks to Postgres (psycopg, plain SQL, one transaction).
- `report.py`, `pipeline.py`, `survey.py`, `fake.py`: the report, the steps, `inspect`'s text, and the made-up backup.
- `tests/`: pytest. The ones that need Postgres are marked `db` and run in CI.

## Python and the database
- **psycopg** is Python's Postgres driver (D6). You write SQL as text with `%s` for values; the values travel separately, so a value can never be mistaken for SQL. `conn.execute(...)`, `cur.fetchall()`.
- **One transaction for the whole move:** empty gen 2's moved data, fill in, insert, count again, compare, and only then commit. If anything is wrong, Postgres undoes all of it. `--check` does everything and then rolls back on purpose.
- **A login of its own:** the move signs in as `rezero_move` (migration `00013`), which may touch only the `core` and `ops` areas.

## Commands (PowerShell, from `C:\dev\rezero-db`)

| What | Command |
| --- | --- |
| Install exactly the locked modules (first time, or after a pull) | `cd tools\move; uv sync --locked; cd ..\..` |
| Run every test (those needing Postgres are skipped) | `cd tools\move; uv run pytest -q; cd ..\..` |
| Lint, format check, types | `cd tools\move; uv run ruff check .; uv run ruff format --check .; uv run mypy; cd ..\..` |
| Format every file | `cd tools\move; uv run ruff format .; cd ..\..` |
| Make a made-up backup to try the tool | `uv run --project tools/move move fake data\move-demo` |
| Look at the real files' shape (never a value) | `uv run --project tools/move move inspect` |
| Rehearse a move (changes nothing) | `uv run --project tools/move move run --check` |
| Move | `uv run --project tools/move move run` |

`uv run --project tools/move move …` works from the repository's root, so the tool finds `data\sealed\gen1` and writes reports to `data\move`. The move needs `.env` loaded first and some set-up: **docs/runbook.md, "The move (phase 21)"**.

## Learn more (free)
- **The Python Tutorial**: https://docs.python.org/3/tutorial/: the official one; chapters 3 to 9 cover what you'll meet here.
- **Real Python**: https://realpython.com: articles by topic (type hints, dataclasses, pytest).
- **uv's documentation**: https://docs.astral.sh/uv/: projects, the lock file, running commands.
