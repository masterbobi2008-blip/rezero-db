# jobs/: the jobs service (Python)

The Google Sheet (phases 69 to 72; D9 W1 and W2): what goes into which cell, the push that writes it, and the rows Pull reads. And the backups with the laptop's copies, and the files of `Download everything` (phase 73; D9 W3). The root `CLAUDE.md` and `docs/GEN2-DECISIONS.md` still apply, above all the spoiler rules.

## Never break these
- **The app writes only what the write rule allows** (`docs/spec/06-sheet-link.md`, cells in `06b-sheet-layout.md`). Every change goes through `writes.checked`; nothing else reaches the sheet. A cell that isn't named there is never written, also not with the same value.
- **Only the test copy, until phase 78:** the push stops with `sheet.not_the_test_copy` unless the spreadsheet's title ends with `(gen 2 test)` (`push.TEST_COPY`, F11). Gen 1's service account can write to the real sheet too.
- **Python works nothing out and hides nothing.** Every number, name and status comes ready from Go (`GET /sheet/data`), through the reveal rules. If a value is missing here, add it there, with its test.
- **In Bobi's own tabs a row is found by what stands in it,** never by its place, and a row that is missing or stands twice is told, never made or guessed (phase 70). A moved heading stops the push (`sheet.header_…`). Gen 1's numbers in Sidecontent's column X are no IDs of the app.
- **An App Id is written only while linking** (`checked(…, linking=True)`), or by a push beside a row that Pull took (phase 72): Go names those stories in `toLink`, the cell must be free and the name must stand once (`checked(…, taken=…)`).
- **Pull is decided in Go.** `POST /read` hands the Sidecontent tab's cells over as they are; nothing here compares, cleans or keeps them, and reading writes nothing.
- **Never move, rename, add between or drop a column or a key.** Bobi's formulas read the app's tabs by letter and by key.
- **Numbers stay exact** (`Decimal`) until the JSON; an empty value is an empty cell, never 0 or a dash; a text is sent as a text, so it can never be a formula.
- **Nothing is told but tab names, volume numbers, counts, codes and IDs.** Never a story's or a person's name, the spreadsheet's ID, a key or Google's own words: not in the output, a log, a report or an error.
- **A backup holds everything, names not met included** (phase 73). Nothing out of one is ever printed, logged or answered: counts, its own name, a checksum, codes. No route shows a list of what is in it. Never open a real one or the folder on the laptop.
- **A backup leaves nothing out in silence:** a table that isn't in `backup.TABLES` stops it. A new table goes there too (`test_the_tables_are_the_databases_own`), and a column that must not travel into `BLANK`.
- **Only `backup.py` signs in to the database,** as `rezero_backup`, which can only read; everything else here still asks Go.
- **The keep rule is Go's** (`views.BackupsToRemove`), and `_let_go` deletes only a `daily` one of its own environment that the store just listed, whatever it is told. `fetch.py` never deletes or overwrites anything on the laptop.
- **`export.py` only lays out** what `GET /export` sends through the reveal rules, asked with the visitor's own session.
- **No test talks to Google.** `tests/fake.py` is a made-up Google at the level of HTTP; it keeps its own copy of the write rule on purpose. Never make it import the code's.

## Layout (`src/rezero_jobs/`)
`cells.py` (what a cell can hold, a block of them), `tabs.py` (the app's tabs, column by column: a pure builder), `anchors.py` (finds the rows of Bobi's tabs, checks their headings), `own.py` (his tabs' cells, and linking by name), `writes.py` (the write rule, and changes as Google's requests), `google.py` (the only file that talks to Google: the layout, values, one write; four tries, inside its time), `api.py` (the questions to Go), `push.py` (claim, read, build, check, write, give back; the linking; and the dry runs), `web.py` (phase 71: the WSGI app behind `api/jobs.py` on Vercel and `serve` on the laptop: the push after a save, a look at a spreadsheet's name, the daily clock; phase 72: `read`, the rows for Pull), `stand_in.py` (the sheet and the store that aren't there, for previews only: `JOBS_SHEET=stand-in`, `BACKUP_STORE=stand-in`, never on production), `backup.py` (phase 73: one snapshot into one zip, the store's limit, what is let go), `blob.py` (the few calls of the private store; its own small copy, because `media/` is another project), `fetch.py` (`backup fetch`, the laptop's copies; `fetch-backups.ps1` is what Windows runs), `export.py` (Excel and JSON), `__main__.py` (the laptop's commands).

**When it pushes (phase 71):** Go asks after a save with the change's number; `push_after_saves` waits until 5 quiet seconds have passed (at most 60), claims, writes once and follows up if more was saved meanwhile. An answer goes out before the work ("started"), so a save never waits for Google; how it ended goes to Go only. The two Python functions on Vercel share `api/requirements.txt`: after changing a module run `bash .github/scripts/api-requirements.sh` (a test in `media/` checks it).

`tests/made_up/journey.json` is Go's answer for the made-up journey: made by `go test ./internal/views -run TestTheJobsTestsUseThisData -update` in `server/`, and a Go test keeps it the same. `tests/expected/` holds one file per tab: after a change that is meant, run the tests once with `UPDATE_EXPECTED=1` and read the difference.

Settings (environment only): `JOBS_API_KEY` (its hash goes into the database with `account jobs-key`), `GOOGLE_KEY_FILE` (the laptop: the path of the key file, outside the repository) or `GOOGLE_SERVICE_ACCOUNT` (Vercel: the key itself), `JOBS_API_URL` on the laptop only, `CRON_SECRET` on Vercel only; for backups `BACKUP_DATABASE_URL` and `BLOB_READ_WRITE_TOKEN`, and on the laptop `BACKUP_FETCH_KEY`, `BACKUP_FOLDER` and `BACKUP_API_URL`. How Bobi runs it: `docs/runbook.md`, "The Google Sheet" and "Backups".

The tests marked `db` need a database with the made-up data (`TEST_BACKUP_OWNER_URL`, `TEST_BACKUP_READER_URL`): CI has one, the laptop skips them.

## Tooling
The same as `tools/move/CLAUDE.md`'s "Tooling": Python 3.15 with uv (`jobs/` is its own project), exact versions, ruff, mypy strict, pytest, and **a new module needs Bobi's OK first** (`google-auth`, Apache-2.0, and `requests`, Apache-2.0, approved for phases 69 to 72; what they bring: cryptography, cffi, pycparser, pyasn1, pyasn1-modules, urllib3, certifi, idna, charset-normalizer, all free licences; `openpyxl`, MIT, and `psycopg` with its binary, LGPL-3.0, for phases 73 to 74.1, with `types-openpyxl` for mypy only).
