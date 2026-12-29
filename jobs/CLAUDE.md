# jobs/: the jobs service (Python)

The Google Sheet (phases 69 to 72; D9 W1 and W2): what goes into which cell, the push that writes it, and the rows Pull reads. The root `CLAUDE.md` and `docs/GEN2-DECISIONS.md` still apply, above all the spoiler rules.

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
- **No test talks to Google.** `tests/fake.py` is a made-up Google at the level of HTTP; it keeps its own copy of the write rule on purpose. Never make it import the code's.

## Layout (`src/rezero_jobs/`)
`cells.py` (what a cell can hold, a block of them), `tabs.py` (the app's tabs, column by column: a pure builder), `anchors.py` (finds the rows of Bobi's tabs, checks their headings), `own.py` (his tabs' cells, and linking by name), `writes.py` (the write rule, and changes as Google's requests), `google.py` (the only file that talks to Google: the layout, values, one write; four tries, inside its time), `api.py` (the questions to Go), `push.py` (claim, read, build, check, write, give back; the linking; and the dry runs), `web.py` (phase 71: the WSGI app behind `api/jobs.py` on Vercel and `serve` on the laptop: the push after a save, a look at a spreadsheet's name, the daily clock; phase 72: `read`, the rows for Pull), `stand_in.py` (the sheet that isn't there, for previews only: `JOBS_SHEET=stand-in`, never on production), `__main__.py` (the laptop's commands).

**When it pushes (phase 71):** Go asks after a save with the change's number; `push_after_saves` waits until 5 quiet seconds have passed (at most 60), claims, writes once and follows up if more was saved meanwhile. An answer goes out before the work ("started"), so a save never waits for Google; how it ended goes to Go only. The two Python functions on Vercel share `api/requirements.txt`: after changing a module run `bash .github/scripts/api-requirements.sh` (a test in `media/` checks it).

`tests/made_up/journey.json` is Go's answer for the made-up journey: made by `go test ./internal/views -run TestTheJobsTestsUseThisData -update` in `server/`, and a Go test keeps it the same. `tests/expected/` holds one file per tab: after a change that is meant, run the tests once with `UPDATE_EXPECTED=1` and read the difference.

Settings (environment only): `JOBS_API_KEY` (its hash goes into the database with `account jobs-key`), `GOOGLE_KEY_FILE` (the laptop: the path of the key file, outside the repository) or `GOOGLE_SERVICE_ACCOUNT` (Vercel: the key itself), `JOBS_API_URL` on the laptop only, `CRON_SECRET` on Vercel only. How Bobi runs it: `docs/runbook.md`, "The Google Sheet".

## Tooling
The same as `tools/move/CLAUDE.md`'s "Tooling": Python 3.15 with uv (`jobs/` is its own project), exact versions, ruff, mypy strict, pytest, and **a new module needs Bobi's OK first** (`google-auth`, Apache-2.0, and `requests`, Apache-2.0, approved for phases 69 to 72; what they bring: cryptography, cffi, pycparser, pyasn1, pyasn1-modules, urllib3, certifi, idna, charset-normalizer, all free licences).
