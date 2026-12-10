# server/: Go code rules

The Go API (D5): one service with walled-off modules, the rules engine inside it. The root `CLAUDE.md` and `docs/GEN2-DECISIONS.md` still apply, above all the spoiler rules. Go's introduction for Bobi: `docs/go-intro.md`.

## Layout
- `app/`: routing and HTTP handlers. Vercel's entry file (`api/index.go`) only hands each request to `app.Handler`; nothing else goes in `api/` (D12, phase 1.1).
- `internal/rules/`: **the rules engine** (D7): two shared helpers, `rounding` (phase 2) and `calendar` (phase 3: plain dates and Sofia's date), then `scoring` (2), `journey` (3), `queue` and `chapters` (4), `reveal` (5). One package per part.
- `internal/golden/`: the golden checks, shared by the tests and the golden-check page (`/golden`). `files/` holds LF copies of `docs/spec/golden/`; a test keeps them identical. Each rules phase adds its file copies and its section there.
- `internal/buildinfo/`: version, commit, region. **The version is bumped every phase** (the last finished phase: `0.5` after phase 5).
- `internal/database/`: the connection pool (from `DATABASE_URL`), the list of areas and tables the migrations build, and the inspection the `/golden` page shows (phase 6).
- `cmd/migrate/`: runs the goose migrations in `../db/migrations/` (phase 6).
- Later phases add their own `internal/` packages (API views, auth…). `internal/` keeps them private to this module.

## The database (from phase 6)
- **Migrations** live in `db/migrations/` at the repository root, one set for the whole database (D6 DB2): `NNNNN_what_it_does.sql`, numbered without gaps, each with `-- +goose Up` and `-- +goose Down` (Down undoes Up exactly; CI runs up, down to zero, up). **Never edit a migration that is on `main`**: add a new one. A migration in the current phase may be edited (CI resets the preview's branch every push).
- **Areas** (schemas): `core`, `media`, `ops`, `sheet`, `auth`; every table is named with its area (`core.work`). goose's own table stays in `public`.
- **Every synced table** (every `core` table a device may hold) has `id uuid DEFAULT uuidv4()` (or its parent's key), `created_at`, `updated_at`, `version`, `deleted_at`, `change_seq`, and the `track_change` trigger, which owns the version and the change counter (fix 8 in `docs/phase-notes/6.md`). Never set those columns from Go except `deleted_at`; a "reveal bump" is `UPDATE … SET change_seq = 0`. Append-only records (`change_log`, `processed_ops`, `ops.job_run`) use `uuidv7()` and no bookkeeping.
- **Soft delete:** rows are marked with `deleted_at`, never deleted, until the Trash is emptied. Uniqueness is partial (`WHERE deleted_at IS NULL`), names unique ignoring case (`lower(name)`). Deleting a parent marks its children in the same transaction.
- **Gated vocabularies are data** (D8): camps and places are `core.entity` rows; a check may list kinds and statuses, never a name.
- `TestTablesMatchMigrations` keeps `database.Tables` in step with the migrations: a new table goes in both. The database tests (`TEST_DATABASE_URL`) use made-up names and roll back.
- **The connection string is a secret:** read it from the environment only; never log, print or wrap an error that may quote it.


## The rules engine (`internal/rules/`)
- **Pure functions:** no database, network, files, clock, environment or logging. "Today in Sofia" and every row come in as arguments, so a test gives the same answer on any day.
- **Dates are `calendar.Date`** (a day with no time or zone). "Today" is `calendar.InSofia(now)`, worked out by the caller (a handler), never inside the rules. Count days on dates (`DaysSince`, `AddDays`), never by dividing times. The time-zone data is built into the program (`time/tzdata`, imported by `calendar`).
- **Sessions come in log order** (by date, then the order they were logged): read-around uses that order to break ties within a day.
- **Exact decimals only** (`github.com/shopspring/decimal`). No `float32`/`float64`, no `math`, no `NewFromFloat`, no `.Float64()`: `golangci-lint`'s forbidigo rule fails CI (`.golangci.yml`). Build constants from text (`rounding.MustParse("0.275")`) or integers.
- **Divide and round only through `rounding`:** `rounding.Div` (28 digits, like gen 1's C# decimal) and `rounding.Round`/`Fixed` (half away from zero). Never `DivisionPrecision`, `RoundBank` or decimal's plain `Div`.
- **Calculate unrounded; round only to show a value or to compare a shown value** (03). Results keep the exact value; `scoring.Show` gives exact text, displayed text and band (D7, R2). The API sends decimals as strings, never JSON numbers.
- **Every rule in `docs/spec/03-rules-and-maths.md` keeps its meaning.** When the spec and gen 1's behaviour disagree, stop and ask.
- Nothing is cached or stored: everything is calculated per request (D7).

## Tests
- **Table tests** for every rule, in the package's `_test.go` files. Test names say the rule (`TestWorthIt`), cases say the situation.
- **Golden checks:** every number in `docs/spec/10-golden-checks.md` is a check in `internal/golden`, and `TestEveryGoldenCheckIsGreen` fails on any red one. A new rules phase adds its checks there and to the page, and updates the check counts in the tests.
- **Fuzz tests** (`FuzzXxx`) for rules that must always hold (D7, R3). CI runs each for 20 seconds; add new targets to the "Fuzz" step in `.github/workflows/ci.yml`. A failing input Go saves under `testdata/fuzz/` is committed as a regression case.
- **Made-up names only** in test data, except titles already in the golden files. Never a name from a later volume.
- **Canaries** (phase 5): in reveal tests, every value that must stay hidden carries the marker `CANARY#` and a number. A test searches every answer for it; no page may ever show one.
- `go test -race` runs in CI (the laptop has no C compiler for `-race`; run plain `go test` there).

## Style
- `gofmt` formatting, `go vet` and `golangci-lint` clean (CI checks all three).
- Errors: return them, wrapped with context (`fmt.Errorf("…: %w", err)`); `panic` only for programmer mistakes caught at start-up (`MustParse` on a constant, `template.Must`).
- Comments in plain English, saying *why*; doc comments on everything exported, citing the decision or spec section (`(D7)`, `(03, "Shift")`).
- **Logs record IDs, never names or titles** (D8). Answers that may carry hidden data go through `reveal` (from phase 5).
- Dependencies: only well-known, free, open-source modules. Ask before adding one. `govulncheck` and Dependabot watch them.
- Minus signs in text shown to Bobi are true minus signs ("−0.28"); code and data use "-".
