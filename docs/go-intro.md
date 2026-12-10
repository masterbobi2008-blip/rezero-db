# Go: a short introduction

Go is the language of gen 2's back end: the API and its rules engine (D5). It joined in phase 2. This page is a quick start for someone who knows C#. It isn't a course: it covers what you'll see in this repository and the commands you'll type.

Go was made at Google in 2009 for servers and tools. It's small on purpose: few features, one formatting style, fast builds, and a single program file at the end. Docker, Kubernetes, the GitHub CLI and Vercel's own tooling are written in it.

## Go next to C#

| C# | Go |
| --- | --- |
| A solution with projects | A **workspace** (`go.work`) with **modules** (`go.mod`): `api/`, `server/`, `tools/spoiler-guard/` |
| A namespace | A **package**: one folder = one package (`server/internal/rules/scoring`) |
| `public` / `private` | **Capital letter = public.** `Calculate` is visible outside its package; `bandFloors` isn't |
| `class` with methods | `struct` with methods; no inheritance |
| An `interface` you implement by name | An `interface` met automatically by any type that has its methods |
| Exceptions, `try`/`catch` | **Errors are values**: `result, err := f()`, then `if err != nil { return err }` |
| `null` | `nil` (for pointers, slices, maps, interfaces, errors). A `decimal.NullDecimal` says "maybe a value" |
| `List<T>` / `Dictionary<K,V>` | **Slice** `[]T` / **map** `map[K]V` |
| `var x = 5;` | `x := 5` (declare and set), or `var x int = 5` |
| NuGet | Go modules, listed in `go.mod` with checksums in `go.sum` |
| xUnit / NUnit | Built in: `go test`, files ending `_test.go`, functions `TestXxx(t *testing.T)` |
| `decimal` | No exact decimal built in: we use `shopspring/decimal` (D7) |

One file from the repository, short enough to read whole: `server/internal/rules/scoring/shift.go`.

```go
// Shift = round(from − to, 2), using the clamped, unrounded scores.
func Shift(from, to decimal.Decimal) ShiftResult {
	v := rounding.Round(from.Sub(to), 2)
	d := Same
	switch v.Sign() {
	case 1:
		d = Up
	case -1:
		d = Down
	}
	return ShiftResult{Value: v, Direction: d}
}
```

What to notice: the type comes **after** the name (`from, to decimal.Decimal`), the return type after the brackets, `:=` declares a variable, `switch` cases don't fall through, and there are no semicolons. Decimals are values with methods (`from.Sub(to)`) because Go has no operator overloading: you can't write `from - to` for them.

## Why exact decimals matter here
A normal computer number (a "float") can't hold 5.075 exactly: it stores 5.07499999…, which rounds to **5.07**. The sheet and gen 1 say **5.08**. So the rules engine uses `shopspring/decimal` everywhere, and CI refuses any float in it (the "float ban", a `golangci-lint` rule). Rounding is **half away from zero** (0.125 → 0.13, −0.275 → −0.28), and division keeps 28 digits, like C#'s `decimal`.

## How the Go code is organised
- `api/index.go`: the one file Vercel runs. It hands every request to `server/app`.
- `server/app/`: the routes: `/api/v1/health` and the golden-check page `/golden`.
- `server/internal/rules/`: the **rules engine**: pure maths, no database. the shared helpers `rounding` and `calendar` (dates and Sofia's date), `scoring` (phase 2), `journey` (phase 3), `queue` and `chapters` (phase 4) so far; the reveal rules follow in phase 5.
- `server/internal/golden/`: the golden checks. The tests and the `/golden` page run the same code.
- `server/internal/database/`: the connection to Postgres and the list of tables the migrations build (phase 6).
- `server/cmd/migrate/`: a small command that applies the migrations in `db/migrations/` (phase 6). A folder under `cmd/` is a program you run, not a package other code uses.
- `internal` is a Go rule: packages inside it can be used only by this module.

## Tests
- A test is a function in a `_test.go` file next to the code: `func TestWorthIt(t *testing.T)`. `t.Errorf` marks it failed and carries on; `t.Fatalf` stops it.
- Most tests here are **table tests**: a list of cases (input, expected) and one loop that checks them all. See `TestShift`.
- **Fuzz tests** (`FuzzV3`) give a rule thousands of random inputs and check something that must always hold, for example "a score is always between 0 and 10". CI fuzzes each target for 20 seconds.
- The **golden checks** compare every number from the frozen sheet files with what the code says.

## Go and the database (phase 6)
- **The tables are plain SQL files** in `db/migrations/`, numbered `00001_…`, `00002_…`. Each has an **Up** part (build) and a **Down** part (undo). The tool that runs them is **goose**; it records which ones a database already has in a table of its own (`goose_db_version`).
- **Go talks to Postgres with pgx.** A *pool* keeps a few connections open and lends them out; `pool.Query(ctx, sql, args…)` runs a query, `rows.Scan(&a, &b)` copies a row's columns into Go variables. `$1`, `$2` in the SQL are filled from the arguments, so a value can never be mistaken for SQL.
- **`ctx` (a context)** carries a deadline: a query gives up when it runs out ("Neon is asleep and didn't wake in 15 seconds").
- **The database checks itself too:** pages to ≥ pages from, names unique ignoring case, one Current rubric version… The tests in `server/internal/database` insert made-up bad rows and expect Postgres to refuse them. They need a test database (CI starts one; on the laptop, the Neon `test` branch).
- **sqlc writes the Go functions for each query** (phase 7). A query is plain SQL in `server/internal/store/queries/`, with a name line above it (`-- name: ListArcs :many`). sqlc reads the tables straight from the migrations and writes a typed Go function for it (`q.ListArcs(ctx)` returns a list of rows with the right Go types). The generated files sit in `server/internal/store/`; never edit them by hand: change the SQL and regenerate. CI fails when they're out of date.
- **Numbers from the database stay exact:** a Postgres `numeric` arrives as pgx's own type and `store.Decimal` turns it into a shopspring decimal digit for digit, never through a float.
- **Each part signs in as its own login** (phase 7): the API as `rezero_api`, which may read and write its areas' rows but can't change the tables themselves. Only the migrations run as the owner.

## Commands (PowerShell, from `C:\dev\rezero-db`)

| What | Command |
| --- | --- |
| Run every test | `go test ./api/... ./server/... ./tools/spoiler-guard/...` |
| Run one package's tests, with names | `go test -v ./server/internal/rules/scoring` |
| Run one test | `go test ./server/internal/rules/scoring -run TestWorthIt` |
| Fuzz a rule for 30 seconds | `go test ./server/internal/rules/scoring -run '^$' -fuzz '^FuzzV3$' -fuzztime 30s` |
| Format every file | `gofmt -w api server tools` |
| Find likely mistakes | `go vet ./api/... ./server/... ./tools/spoiler-guard/...` |
| Lint, with the float ban (slow the first time) | `cd server; go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0 run ./...; cd ..` |
| Read a package's documentation | `go doc ./server/internal/rules/scoring` |
| See which migrations a database has (load `.env` first, see the runbook) | `go run ./server/cmd/migrate status` |
| Apply new migrations (as the owner) | `go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up` |
| Regenerate the query code after changing a query or a migration | `cd server; go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.31.1 generate; cd ..` |
| Put the made-up data into the dev database, or take it out | `go run ./server/cmd/fakedata fill` / `reset` / `check` |

`./server/...` means "this folder and everything under it". CI runs all of these on every push.

## Learn more (free)
- **A Tour of Go**: https://go.dev/tour: interactive, about two hours; the best first step.
- **Go by Example**: https://gobyexample.com: short examples by topic.
- **Effective Go**: https://go.dev/doc/effective_go: how Go code is usually written.
