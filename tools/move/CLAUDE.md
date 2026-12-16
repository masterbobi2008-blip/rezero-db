# tools/move/: Python code rules

The move tool (phase 21): reads gen 1's Excel download and its backup's `backup.json`, translates everything into gen 2's model and writes it to a Neon branch, emptying and reloading on every run. The root `CLAUDE.md` and `docs/GEN2-DECISIONS.md` still apply, above all the spoiler rules. Python's introduction for Bobi: `docs/python-intro.md`. What the tool does with every table: `docs/move-translation.md`. How Bobi runs it: `docs/runbook.md`, "The move".

## The tool sees everything: it must print nothing from it
The real files hold the whole series, later volumes included. Bobi runs the tool on them in his own window; **Claude never opens, lists, prints or searches `data/sealed/`** (not `data/sealed/gen1/` either) and builds and tests only against the made-up backup (`move fake`, `rezero_move/fake.py`).
- **Everything printed goes through `safe.say`** (or `say_error`). It refuses a line holding `CANARY#`. Never `print`, `logging`, `warnings` output, `traceback` or `repr` of a cell (ruff's `T20` bans `print`).
- **An error is a `MoveError(code, table, row, column, constraint)`**: a short code (`cell.not_a_number`, `ref.missing`, `db.23505`) and where it happened: the table, the sheet's row number, the column, the constraint's name. Never a value. **Always `raise MoveError(...) from None`** inside an `except`, because the original error's text quotes the cell (`invalid literal for int(): '…'`).
- **Never format an exception into text** (`str(exc)`, `f"{exc}"`, `exc.args`) except a `MoveError`'s own. A psycopg error is reduced to its SQLSTATE, table and constraint (`load.guarded`); never its `message` or `diag.message_detail`, which quote the row.
- **A crash prints only the stage and the exception's class name** (`safe.install_excepthook`, `main`'s last handler). No traceback, no `--verbose`, no debug flag.
- **The report, the job-run record (`ops.job_run.report`) and the saved report file hold counts and IDs only.** `ops.job_run` is not filtered by reveal, so a name there would be a leak (D8).
- **Columns the tool must not copy into an unfiltered place stay unread** (`SyncRun.Report`, `SheetPullMemory`): `docs/move-translation.md` says which, and why.
- **Test data is made up, with `CANARY#n` on every value that must stay hidden at Volume 6 and on every value the tool never reads.** `tests/test_safe_output.py` feeds a canary through every error path and searches everything printed and written. A new error path or output gets a case there. The tests never write the marker's full form in a file other than the tests themselves.
- No name, event or place from a volume Bobi hasn't read, anywhere (code, comments, tests, column names in docs). The spoiler guard checks every commit; never skip it.

## Layout (`src/rezero_move/`)
- `cli.py`: the commands `inspect`, `run [--check]`, `fake`, `shape`. Exit codes: 0 fine, 1 the report failed, 2 a refusal or a bad file, 3 unexpected, 130 interrupted.
- `safe.py`: `MoveError`, the printer, the crash line. **The only module that writes to the terminal besides the report text `cli` hands it.**
- `shape.py`: gen 1's tables and columns (best-guess names until `move inspect` ran on the real file), the enum values, the count-only tables. `docs/move-translation.md` holds a copy of its column list; `tests/test_doc.py` keeps the two identical (`move shape` prints it).
- `cells.py` and `workbook.py`: reading the Excel download (openpyxl, read-only) into typed rows. Every cell is parsed by a typed function (`text`, `integer`, `decimal`, `boolean`, `day`, `moment`), and a bad one is a `MoveError` with row and column.
- `seeds.py`: the seeded rows (migrations 00009, 00010) as the move recognises them, and `standard()`, the same made up in memory for tests.
- `translate.py` + `plan.py`: **pure code**: gen-1 rows in, a `Plan` (rows to insert, seeded rows to fill in, counts) out. No database, no clock (`logged_at` comes from the data), no randomness except the `new_id` function it is given. Every decision (T1 to T7) is in `docs/move-translation.md`; a change there and in the code go together.
- `report.py` and `pipeline.py`: the report (one line per gen-1 table, then the derived counts and the verdict) and the steps from the folder to a plan.
- `guard.py`: the three locks (the login, the production host, foreign rows). **Fail closed**: a missing setting refuses the run.
- `load.py`: **the only module that talks to Postgres** (psycopg 3, plain SQL, no ORM; D6 DB2). One transaction: empty, fill the seeded rows in, insert, recount, compare, commit (`--check` rolls back).
- `files.py` (phase 22): reads only the zip entries the rows name (`covers/…`, `files/…`), hashes them and sniffs the type from the bytes (PNG, JPEG, WebP; PDF, EPUB, Word for the attachment) and the pixel size. Errors: `files.missing`, `files.bad_name`, `files.empty`, `files.too_large`, `files.unreadable`, `files.type_not_allowed`, `files.changed`, `files.cover_conflict`. A bad file stops the run before any upload or write. **Never print a file's name, stored name or size**; counts and total bytes only.
- `blob.py` (phase 22): the standard-library client for the private Blob store. **The token (`BLOB_READ_WRITE_TOKEN`) comes from the environment only and is never printed, logged or put in an error**; an error is `blob.http_<status>.<code>` with a validated short code, never Blob's message. It follows no redirects and refuses a non-https address except on loopback (tests use a local fake, `tests/fakeblob.py`). **The move never deletes or overwrites a blob**; keys are `gen1/<purpose>/<sha256>.<ext>`, so files are reused by checksum, and it refuses to pass 900 MB. The REST calls follow the SDK's, not a documented API: if one fails on the real store, this is the one file to fix.
- `survey.py`: `move inspect`'s text (names, counts and cell types; never a value). `fake.py`: the made-up gen-1 backup.

## Decisions the code keeps
- **Exact decimals.** `decimal.Decimal` only; a number cell goes through `Decimal(repr(x))` and must survive the column's scale unchanged. No `float` arithmetic anywhere.
- **IDs are made in Python** (`uuid.uuid4()`, passed in as `new_id` so tests can count up). Gen 2's `version`, `change_seq` and (when not given) `created_at`/`updated_at` belong to the database's `track_change` trigger; never write them.
- **Seeded rows are filled in, never duplicated**, and found the way the golden page counts them.
- **Text is copied byte for byte**: never trimmed inside, never "fixed". Empty cells become NULL.
- **A bad value stops the run** before anything is written; the only things written to the database are inside the one transaction.
- **No `core.change_log` rows** for the move (thousands per run, and hidden values in an unfiltered table).

## Tooling
- **Python 3.15** and **uv** (`tools/move/` is its own uv project; there is no `pyproject.toml` at the repository's root, so Vercel never tries to build Python). Run everything from `tools/move/`, or from the root with `uv run --project tools/move move …`.
- **Exact versions only** (`==` in `pyproject.toml`) plus the committed `uv.lock`; install with `uv sync --locked`. **A release is used only once it is 7 days old** (`[tool.uv] exclude-newer = "7 days"`, like `web/.npmrc`'s `min-release-age`). Dependabot's `uv` entry waits 7 days too. **A new module needs Bobi's OK first**, with its licence and why.
- **ruff** lints and formats (`uv run ruff check .`, `uv run ruff format --check .`; settings in `pyproject.toml`). **mypy** in strict mode checks `src` and `tests` (`uv run mypy`). Annotate every function; no `Any` unless a library forces it, and no `# type: ignore` without its code.
- **pytest** (`uv run pytest -q`). Tests that need Postgres are marked `db` (`tests/test_db.py`): they run when `TEST_DATABASE_URL` is set (a throwaway database, migrated, reached as its owner) and are skipped otherwise, except with `REQUIRE_DATABASE=1`, which makes a missing URL a failure (CI sets it). **This laptop has no Postgres**: those tests run in CI only.
- **pip-audit** runs in CI through `uvx` on the exported lock (not a project module).
- **The connection string is a secret**: `MOVE_DATABASE_URL` and `MOVE_PRODUCTION_HOST` come from the environment only, never an argument, a file or a message, and never printed (`guard` never echoes a host).
