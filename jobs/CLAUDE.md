# jobs/: the jobs service (Python)

The Google Sheet (phase 69 on; D9 W1 and W2): what goes into which cell, and the push that writes it. The root `CLAUDE.md` and `docs/GEN2-DECISIONS.md` still apply, above all the spoiler rules.

## Never break these
- **The app writes only what the write rule allows** (`docs/spec/06-sheet-link.md`, cells in `06b-sheet-layout.md`). Every change goes through `writes.checked`; nothing else reaches the sheet. A cell that isn't named there is never written, also not with the same value.
- **Only the test copy, until phase 78:** the push stops with `sheet.not_the_test_copy` unless the spreadsheet's title ends with `(gen 2 test)` (`push.TEST_COPY`, F11). Gen 1's service account can write to the real sheet too.
- **Python works nothing out and hides nothing.** Every number, name and status comes ready from Go (`GET /sheet/data`), through the reveal rules. If a value is missing here, add it there, with its test.
- **In Bobi's own tabs a row is found by what stands in it,** never by its place, and a row that is missing or stands twice is told, never made or guessed (phase 70). A moved heading stops the push (`sheet.header_…`). Gen 1's numbers in Sidecontent's column X are no IDs of the app.
- **An App Id is written only while linking** (`checked(…, linking=True)`), never by a push.
- **Never move, rename, add between or drop a column or a key.** Bobi's formulas read the app's tabs by letter and by key.
- **Numbers stay exact** (`Decimal`) until the JSON; an empty value is an empty cell, never 0 or a dash; a text is sent as a text, so it can never be a formula.
- **Nothing is told but tab names, volume numbers, counts, codes and IDs.** Never a story's or a person's name, the spreadsheet's ID, a key or Google's own words: not in the output, a log, a report or an error.
- **No test talks to Google.** `tests/fake.py` is a made-up Google at the level of HTTP; it keeps its own copy of the write rule on purpose. Never make it import the code's.

## Layout (`src/rezero_jobs/`)
`cells.py` (what a cell can hold, a block of them), `tabs.py` (the app's tabs, column by column: a pure builder), `anchors.py` (finds the rows of Bobi's tabs, checks their headings), `own.py` (his tabs' cells, and linking by name), `writes.py` (the write rule, and changes as Google's requests), `google.py` (the only file that talks to Google: the layout, values, one write; four tries, inside its time), `api.py` (the questions to Go), `push.py` (claim, read, build, check, write, give back; the linking; and the dry runs), `__main__.py` (the laptop's commands).

`tests/made_up/journey.json` is Go's answer for the made-up journey: made by `go test ./internal/views -run TestTheJobsTestsUseThisData -update` in `server/`, and a Go test keeps it the same. `tests/expected/` holds one file per tab: after a change that is meant, run the tests once with `UPDATE_EXPECTED=1` and read the difference.

Settings (environment only): `JOBS_API_KEY` (its hash goes into the database with `account jobs-key`), `GOOGLE_KEY_FILE` (the laptop: the path of the key file, outside the repository) or `GOOGLE_SERVICE_ACCOUNT` (Vercel: the key itself), `JOBS_API_URL` on the laptop only. How Bobi runs it: `docs/runbook.md`, "The Google Sheet".

## Tooling
The same as `tools/move/CLAUDE.md`'s "Tooling": Python 3.15 with uv (`jobs/` is its own project), exact versions, ruff, mypy strict, pytest, and **a new module needs Bobi's OK first** (`google-auth`, Apache-2.0, and `requests`, Apache-2.0, approved for phases 69 to 72; what they bring: cryptography, cffi, pycparser, pyasn1, pyasn1-modules, urllib3, certifi, idna, charset-normalizer, all free licences).
