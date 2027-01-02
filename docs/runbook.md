# Runbook

How to do things by hand. Updated every phase (HELP-5). All commands are for PowerShell, run from `C:\dev\rezero-db`.

## The spoiler guard

### Set up on a laptop (once)
```powershell
git config core.hooksPath .githooks
```

### Rebuild the hidden-name list (when you finish a volume)
Claude Code can't read `data/sealed/`, so you run these yourself.
1. Make the names file from the database's own reveal rule (phase 23; `.env` loaded, `REF_DATABASE_URL` set, see "The reference loader" below). It needs your reading log to be up to date: its position is the one the app computes, and the build refuses a file made for another position.
   ```powershell
   go run ./server/cmd/reference guard-names
   ```
   It prints counts only ("Reading position: Volume 6 finished").
2. Build the list. Change `--position` to the same number:
   ```powershell
   go run ./tools/spoiler-guard build --position 6 --names data/sealed/reference/guard-names.json --sections characters,locations data/sealed/data/research/rezero-entries-research.json data/sealed/data/spoiler-guarded/characters.tsv data/sealed/data/spoiler-guarded/locations.tsv
   ```
   It prints only counts. On 9 Dec 2026 (position 6, without a names file): 348 rows read, 170 phrases guarded.
3. Upload it to GitHub without printing it:
   ```powershell
   Get-Content data/guard/hidden.txt -Raw | gh secret set GUARD_HASHES
   Get-Content data/guard/hidden.txt -Raw | gh secret set GUARD_HASHES --app dependabot
   ```
4. Check it: `go run ./tools/spoiler-guard selftest`, then `go run ./tools/spoiler-guard scan --all --messages` (a title that is an ordinary word can be a new false alarm: see the guard's README), then update the reading position in `CLAUDE.md`.

The salt (`data/guard/salt`) is made once. It's uploaded once too, as `GUARD_SALT` (for Actions and for Dependabot):
```powershell
Get-Content data/guard/salt -Raw | gh secret set GUARD_SALT
Get-Content data/guard/salt -Raw | gh secret set GUARD_SALT --app dependabot
```
It, and it's inside every backup of `data/`. If it's lost: see `tools/spoiler-guard/README.md`.

## Vercel

### How deploys work
- **Every pushed `phase-…` branch** gets a preview, published by CI (from phase 6) once the spoiler guard and the database job are green, with its own Neon branch. Find its address with `vercel ls` (or Vercel → project `rezero-db` → Deployments). Other branches (Dependabot's) get no preview.
- **`main` goes to production only through CI**: the "Publish to production" job runs after the spoiler guard, the Go checks and the database job are green. `vercel.json` turns off all of Vercel's own automatic deploys.
- **The health check (from phase 8, REL-3):** CI builds the new version as a production deployment *without* moving `rezero-db.vercel.app` to it, checks its `/api/v1/health` (version, commit, database, security headers), and only then promotes it. Then it checks the public address again; if that fails, it switches back to the deployment that was live before (`vercel rollback`) and the run goes red. Every preview gets the same check (no rollback: the run just goes red). The script: `.github/scripts/health.sh`.
- **Region:** functions run in `fra1` (Frankfurt), set in `vercel.json`. `/api/v1/health` reports the region it answered from.
- **The web app (from phase 11)** is built by Vercel on each deploy: `cd web && npm ci`, then `npm run build`, into `web/dist/` (`vercel.json`). CI builds and checks the same code first (the **Web** job). Go's routes (`/api/v1/…`, `/golden`, `/dev/views`) go to the Go function; every other address gets the web app's page, except `/assets/…` (the app's own files, cached for a year: their names change with their content).

### Preview sign-in wall
This is Vercel's wall in front of previews. The app's own sign-in (phase 12, see "Sign-in" below) comes after it: on a preview you pass Vercel's wall, then sign in to the app.

Vercel protects preview addresses with a Vercel sign-in by default; the production address is not protected. To open previews on the phone, either sign in to Vercel once in the phone's browser, or switch the wall off: Vercel → project `rezero-db` → Settings → Deployment Protection → Vercel Authentication → off. That's safe only while the app holds no real data (until phase 21); from phase 12 the app has its own sign-in.

### Renew the production token (once a year; next due December 2027)
Order matters: **paste the command first, copy the token last.** Copying a command replaces the token in the clipboard (that's what went wrong on 9 Dec 2026).
1. Vercel → Account Settings → Tokens (https://vercel.com/account/settings/tokens) → Create: name `rezero-db GitHub Actions`, scope your own Hobby account, expiration 1 year. Keep the dialog open.
2. Paste this into PowerShell and press Enter. It waits:
   ```powershell
   Read-Host "Now copy the token with Vercel's copy icon, then press Enter here"; $t = (Get-Clipboard -Raw).Trim(); $t.Length; $t -match '^\w+$'
   ```
3. Click the token's copy icon in Vercel, come back, press Enter. You should see a length (about 60 in Dec 2026) and `True`. `False` means the clipboard holds something else: copy again and repeat step 2.
4. Then:
   ```powershell
   gh secret set VERCEL_TOKEN --body $t; Remove-Variable t; Set-Clipboard -Value ' '
   ```
5. Delete the old token in Vercel (leave the Vercel CLI's own sign-in token alone).
6. Check: Actions → the latest run on `main` → "Re-run failed jobs" if "Publish to production" had failed.

### Roll back by hand
Hobby can roll back **one step**: to the production deployment just before the live one.
```powershell
vercel rollback
```
After a rollback Vercel stops moving production to new deploys by itself. CI always promotes explicitly, so the next merge to `main` goes live as usual; by hand, `vercel promote <deployment address>` does the same. A rollback doesn't touch the database: the previous version still runs on it because migrations only add (`server/CLAUDE.md`). To undo a migration too, see "Roll production back to a restore point" below.

### Publish by hand (if CI can't)
```powershell
vercel deploy --prod
```

## Go and the golden checks (from phase 2)
Go's introduction, with every command: `docs/go-intro.md`.

### The golden-check page
- Production: https://rezero-db.vercel.app/golden. A preview: its address + `/golden`.
- The top line says "N of N green". Any red row shows expected and actual side by side.
- Above it, "Today in Sofia: 9 Dec 2026 · journey day 162" is live: worked out on each visit from the server's clock and the time-zone data built into the program (phase 3). If it ever shows the wrong day around midnight, the time zone is wrong.

### Run the checks on the laptop
```powershell
go test ./server/...
```
`ok` on every line means every golden check is green. `go test -v ./server/internal/golden` also prints "446 of 446 golden checks green" (phase 4's count: 222 for scoring, 174 for the journey, 29 for the queue, 21 for the chapters). The queue and chapter checks have no golden file: they are the spec's rules worked out by hand on made-up books, plus the real log's pace (phase 4).

### If a golden file in `docs/spec/golden/` ever changes
The server holds its own copies in `server/internal/golden/files/` (built into the program). Ask Claude Code to copy the file again: the copy needs LF line endings and no byte-order mark, which Windows PowerShell's own copy commands don't guarantee. Then check:
```powershell
go test ./server/internal/golden
```
`TestCopiesMatchTheSpec` fails until the copies match.

## The web app (from phase 11)
TypeScript and React in `web/`. Its introduction: `docs/typescript-react-intro.md`; its code rules: `web/CLAUDE.md`.

### What it shows now
- **Home (phase 29):** signed in, `/` is the real Home, on your data: the greeting and Day N over the scene, Now reading with its bar, This week, Your shelf and Up next. Signed out, every page leads to Sign in. `?scene=winter-night` (and the other eleven names) changes the scene; no `?scene=` means summer evening, until the clock phase. `/dev/crash` breaks on purpose.
- **Signed out (production, previews, the laptop alike):** every page leads to **Sign in** (phase 12; see "Sign-in" below). `/dev/crash` shows the panel with its ID and "This ID will be reported once you sign in."; after you sign in, the report goes out.
- **Signed in:** Home as above, plus an **Account** link at the top.
- **The design concepts are gone** (phase 29): `/concept/3` (and anything under it) now opens Home, keeping `?scene=`.

### Run it on the laptop
Two PowerShell windows, both from `C:\dev\rezero-db`:
1. The API (load `.env` first, see "Load `.env` into PowerShell" below): `go run ./server/cmd/serve`
2. The web app:
   ```powershell
   cd web; npm ci; npm run dev
   ```
   Open http://127.0.0.1:5173. Saving a file redraws the page at once. Without the API running, Home says "Couldn't reach the server."

### Its checks
```powershell
cd web; npm ci; npm run check; npm run lint; npm run format:check; npm test; npm run build; npm run budget; cd ..
```
`npm run budget` (after the build) checks that Home is usable within 2 seconds on mobile data (PERF-5): it prints each size against its limit and the time. CI's **Web** job runs these plus `npm audit`, the "generated code is up to date" check, a search of the build for canaries, and the spoiler guard over the build:
```powershell
go run ./tools/spoiler-guard scan --dir web/dist
```

### A crash and its ID
1. Open `<address>/dev/crash` (a preview, or http://127.0.0.1:5173/dev/crash on the laptop). The panel shows "Something went wrong on this page. Your data is safe.", an ID such as `E-7K2QXM` and "Reported: this ID is in the log."
2. Find it as any error ID (below, "Find an error ID in the log"): one line with event `web.crash` and a cause such as `web.test Error page=/dev/crash`. A cause ending in `stale` came from a tab still running an older build (Reload fixes that).
3. A report holds only codes: the ID, the kind (`render`, `script`, `promise`, `chunk`, `test`), the built-in error type, the page's route pattern and the build's commit. Never the error's message, the address or anything on the page; the full error is in that device's browser console (F12 on the laptop).
4. Since phase 12 the health check no longer sends a test report: a report needs a session, and CI has no passphrase for a deployed site. The report route's own tests cover it, and the health check confirms a signed-out report gets the plain 401.

### After a contract change
```powershell
cd web; npm run gen:api; npm run check; cd ..
```
`gen:api` rewrites `web/src/api/schema.gen.ts` from `contract/openapi.yaml`; the type check then names every place the web app no longer fits. CI fails if the generated file is stale.

### Modules
Exact versions, installed only once a release is 7 days old, no install scripts (`web/.npmrc`). Dependabot proposes updates weekly, also 7 days late, and holds TypeScript below 6.1 until typescript-eslint supports more. To add a module, ask Claude Code: it asks you first.

## The API (from phase 8)

### The contract
`contract/openapi.yaml` describes every route under `/api/v1`. Go's types are generated from it (`docs/go-intro.md`, "The API's contract"). CI fails if the generated code is out of date.

### The health check
```powershell
curl.exe -s https://rezero-db.vercel.app/api/v1/health
```
`{"status":"ok", "version":"0.11", "commit":…, "region":"fra1", "database":{"status":"ok","migration":11}}`. It answers **503** with `"status":"unhealthy"` when the database is unreachable (`unreachable`), has no connection string (`not_configured`) or is behind this code's migrations (`behind`). A preview: `vercel curl <preview address>/api/v1/health --yes`. Every answer carries `Cache-Control: private, no-store` and no `ETag` (phase 10): add `-- --include` to the `vercel curl` line (or `-i` to `curl.exe`) to see the headers.

### Error answers and their IDs
Every error the API answers is a "problem": a JSON object with a title, the status and, except for "not found" and "wrong method", an **error ID** such as `E-7K2QXM` (gen 1's format). The same ID is in the log table, `ops.log`, kept for 30 days. A form's problem also lists each field to fix.

### Find an error ID in the log (until the log page exists)
1. Neon console → project `rezero-db` → **SQL Editor**.
2. Pick the branch at the top: `production`, or `preview/phase-N` for a preview.
3. Run (with the ID you got):
   ```sql
   SELECT logged_at, level, event, error_id, route, status, fields, cause, version, git_commit
     FROM ops.log WHERE error_id = 'E-7K2QXM';
   ```
   The latest lines: `SELECT * FROM ops.log ORDER BY logged_at DESC LIMIT 20;`

A line holds only codes and IDs: the route's pattern, the status, which fields failed, and a cause such as `db 23505 some_constraint`. Never a name, a title or a value that was typed. If the database couldn't take the line, it went to Vercel's own log instead (kept one hour): Vercel → project → **Logs**, search for the ID.

### Try the demonstration form (phase 8; behind sign-in since phase 12)
`POST /api/v1/dev/form-check` checks a made-up form and stores nothing. A bad request, from PowerShell (a file avoids PowerShell garbling the quotes):
```powershell
'{"date":"2099-01-01","pages":0,"score":"11.5"}' | Set-Content -Encoding ascii "$env:TEMP\bad-form.json"
vercel curl <address>/api/v1/dev/form-check --yes -- --request POST --header "Content-Type: application/json" --data "@$env:TEMP\bad-form.json"
```
It needs a session now: signed out it answers 401. For a check by hand, use the dev page (signed in) instead. It answers 422 with three field errors and an `errorId`. A good one, `{"date":"2026-11-28","pages":24,"score":"5.075"}`, comes back with `"score":"5.075","scoreShown":"5.08"`: decimals travel as text.

### The views, previews and saves (phase 9)
- **Views** (one ready-made answer per page): `GET /api/v1/views/home`, `/views/side-content`, `/views/stories/{id}`. **Previews** (while a form is typed): `POST /api/v1/previews/score`, `/previews/pages`. **Saves:** `GET` and `PATCH /api/v1/settings`, `PATCH /api/v1/side-stories/{id}` (the notes).
- **Signed out they all answer 401 "Sign in first."** (phase 12), the same bytes from every locked route. CI's health check confirms `/api/v1/settings` gives exactly that after each deploy. Signed in, the 404 rules are unchanged.
- **The dev page:** `<preview address>/dev/views` in the browser (Vercel's sign-in first, then your own: sign in on the app first). It shows every view from the preview's made-up data, the banner "0 canaries in N answers", and forms for the two previews and the two saves. Not on production.
- **Try "changed elsewhere":** open the dev page in two tabs, save the settings in one, then in the other. The second gets 409 "This was changed elsewhere." with an error ID (in `ops.log` as `save.changed_elsewhere`) and an Overwrite button that sends it again on the newer version.
- **The change log:** each save writes a row per changed field. Neon's SQL Editor, on the branch you want:
  ```sql
  SELECT changed_at, table_name, row_id, field, old_value, new_value, actor, save_id
    FROM core.change_log ORDER BY changed_at DESC LIMIT 20;
  ```

### The leak and contract tests (phase 10)
- **Where they run:** CI, on every push. The **Go** job runs the leak tests without a database and the in-memory differential test; the **Database** job runs them on the made-up journey; the **Contract** job runs the breaking-change check and Schemathesis. On the laptop, `go test ./server/...` runs the ones that need no database.
- **Make CI go red on purpose** (the planted leaks, which live only in test files):
  ```powershell
  gh workflow run CI --ref phase-N -f plant_leak=true
  gh run watch
  ```
  The next push, or the same command without `-f plant_leak=true`, is green again.
- **A new route needs a call in the leak tests** (`everyCall` in `server/app/leak_test.go`); a test fails until it has one.
- **The built web app is searched too** (phase 11, the **Web** job): no file of `web/dist` may hold a canary marker, and the spoiler guard checks every file of it, third-party code included.
- **The breaking-change check fails:** the run names the change. Either split it across two phases, or, if no client can be hurt (it only states a limit the API already enforced), add the line the run printed to `contract/breaking-allowed.txt` with the reason above it. Empty that file at the start of every phase, keeping its header.
- **Schemathesis finds something:** the run prints the failing request as a `curl` line and the seed. Repeat it on the laptop against the local server (below) with `--seed <seed>`.
- **The local server** (the dev database's made-up data; load `.env` first):
  ```powershell
  go run ./server/cmd/serve
  ```
  It serves the whole app on `http://127.0.0.1:8080` (`/golden`, `/dev/views`, `/api/v1/...`) until Ctrl+C. Schemathesis against it, from a second window (needs `uv`: `winget install astral-sh.uv`):
  ```powershell
  uvx schemathesis@4.35.3 --config-file contract/schemathesis.toml run contract/openapi.yaml --url http://127.0.0.1:8080/api/v1
  ```

## Sign-in (from phase 12)
One admin account (yours). The passphrase is argon2id-hashed; sessions are random tokens in a `__Host-rezero_session` cookie, and the database keeps only each token's hash. **You type the passphrase yourself, in your own PowerShell window**: Claude Code never sees it, and it never goes in a file, a chat, a log or the clipboard history.

### Make the account (once per database)
Load `.env` first (see "Load `.env` into PowerShell"), then for the laptop's dev database:
```powershell
go run ./server/cmd/account create
```
It asks for a name and the passphrase twice; typing shows nothing. The passphrase must be at least 20 characters (four or five words). Only ASCII characters are accepted, because the Windows console can change others without telling you.

For a preview or production, put that branch's connection string in a variable for this window only, run the command, then remove it. The string is never printed:
```powershell
$env:PREVIEW_DB = npx --yes neonctl@9.15.3 connection-string preview/phase-12 --role-name rezero_api --pooled --project-id cold-truth-38825327
go run ./server/cmd/account -env PREVIEW_DB create
Remove-Item env:PREVIEW_DB
```
- **A preview** uses production's account once production has one (its branch is a copy, and CI deletes the copied sessions first). **Phase 12's own preview** has none, because production gets the tables at the merge: make one on the preview's branch, **after the last push** (CI resets that branch on every push).
- **Production**, after the merge: the same three lines with `production` as the branch name, then sign in at https://rezero-db.vercel.app.

### Other commands
```powershell
go run ./server/cmd/account status                 # the name, how many devices, the last sign-in; never a secret
go run ./server/cmd/account password               # a new passphrase; signs out every device
go run ./server/cmd/account sign-out-everywhere    # a lost phone: ends every session
go run ./server/cmd/account clear-tries            # ends a slow-down
```
Add `-env NAME` (before the command) to aim any of them at a branch, as above.

### Too many wrong tries
After 3 wrong tries in a row from one address, each next try must wait: 10 seconds, then 20, 40… up to 15 minutes. A right passphrase clears it. Ten wrong tries in an hour from anywhere also allow only one passphrase check per 5 minutes, which protects Vercel's free CPU allowance. It is never a lockout: devices already signed in keep working. From the laptop, `clear-tries` ends a slow-down at once. In the log (`ops.log`): `auth.slowed`.

### See and end sessions
The web app's **Account** page lists the devices (label, signed in, last used) with **Sign out** and **Sign out everywhere**. In Neon's SQL Editor, hashes only, never a usable token:
```sql
SELECT device, signed_in_at, last_used_at FROM auth.session ORDER BY last_used_at DESC;
SELECT logged_at, event, route FROM ops.log WHERE event LIKE 'auth.%' ORDER BY logged_at DESC LIMIT 20;
```
A session ends after 90 days unused, or 1 year after sign-in.

## Versions and "What's new" (from phase 13)
- **The page:** signed in, Home's last line links to **What's new** (`/whats-new`): every finished phase, newest first, with its date and version; the newest is open, the others fold. It shows each phase's "What it built" and "Changed during phase N"; "Left over" and "What to check" stay in the notes.
- **When a phase is finished** (before its merge): write `docs/phase-notes/N.md` in the usual shape, then, from the repository's root folder:
  ```powershell
  go run ./server/cmd/whatsnew
  ```
  It reads every note and rewrites `server/internal/whatsnew/notes.gen.json` (commit it). It refuses a line it can't show (a paragraph, a code block, a table) and says which file and line. A Go test fails in CI if the file is older than the notes, or if the newest note's version isn't the app's.
- **Bump the version in four places** (a test names any you forget): `server/internal/buildinfo/buildinfo.go`, `info.version` in `contract/openapi.yaml`, `web/package.json` and both lines in `web/package-lock.json` (`0.13` is `0.13.0` there; `0.14.2` stays `0.14.2`).
- **Notes can't hold the canary marker** written out in full (the leak tests search every answer for it): write "the `CANARY` marker" instead.

## The database (from phase 6)

### What exists
- **Neon project `rezero-db`** (ID `cold-truth-38825327`, Frankfurt, PostgreSQL 18), in your organisation `org-twilight-frog-18392227`. The other project, `my-first-project`, isn't used.
- **Tables:** 25 in five areas after phase 8 (`ops.log` is the newest).
- **Branches** (Neon Free allows **10**, the main one included):
  | Branch | What it's for | Made by |
  | --- | --- | --- |
  | `production` | the live app | Neon (the default branch) |
  | `dev` | the app run on the laptop | phase 6 |
  | `test` | the database tests on the laptop | phase 6 |
  | `preview/phase-N` | that phase's preview: a fresh copy of production on every push, then the phase's migrations | CI, deleted once the phase is merged |
  | `restore/<date>-<commit>` | production just before a deploy that migrated it (no compute) | CI; the newest 3 are kept |
- **Every compute is 0.25 CU fixed**, so the 100 free CU-hours a month last 400 awake hours. A branch sleeps after 5 quiet minutes.
- **Logins** (phase 7, migration `00008_logins.sql`): each part signs in as its own login, which may touch only its own areas:
  | Login | Who | May |
  | --- | --- | --- |
  | `neondb_owner` | the migrations only (CI, or you on the laptop) | everything: owns every table |
  | `rezero_api` | the Go API | read and write `core`, `ops`, `sheet`, `auth`; read a file's details (not its storage key); never change a table's shape |
  | `rezero_media` | the media service (from its phase) | read and write `media` only |
  | `rezero_backup` | the backup (phase 73) | read `core`, `media`, `ops` and `sheet`, and change nothing |
  | `rezero_spines` | the import of real spines into the live app (version 1.0) | add files, and say which one is whose spine; delete nothing |
  The logins start with a random password nobody knows. Neon gives each branch's `rezero_api` its own password: CI does it for every preview, so a preview's connection string never opens production.
- **Secrets and settings:** GitHub secret `NEON_API_KEY` and variable `NEON_PROJECT_ID` (CI); Vercel `DATABASE_URL`, Production only, stored as a Secret (`rezero_api` on production, from phase 7); the laptop's `.env` holds `DATABASE_URL` (`rezero_api` on dev), `MIGRATE_DATABASE_URL` (the owner on dev) and `TEST_DATABASE_URL` (the owner on test: the tests sign in as each login inside their own transactions). Previews get their `DATABASE_URL` (`rezero_api`) from CI, per deployment.

### Neon's command-line tool on the laptop
- Sign in once: `npx --yes neonctl@9.15.3 auth` (opens the browser).
- Every command needs the project: add `--project-id cold-truth-38825327`. For example, the branches: `npx neonctl@9.15.3 branches list --project-id cold-truth-38825327`.
- It never needs to print a connection string for you: the commands below pipe them where they go.

### Load `.env` into PowerShell (once per window)
```powershell
Get-Content .env | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } | ForEach-Object { Set-Item "env:$($Matches[1])" $Matches[2] }
```

### Migrations
- Migrations run as the owner. Status of the dev database: `go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL status` (after loading `.env`).
- Apply new ones: `go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up`. The test database: `-env TEST_DATABASE_URL` instead.
- The database tests on the laptop: `go test ./server/internal/database` (needs `TEST_DATABASE_URL`; without it they're skipped).
- **CI does production itself:** on `main`, if a migration is new, it makes a `restore/…` branch, migrates production, publishes, then deletes merged previews' branches and older restore points.
- A new migration: the next number (`00011_what_it_does.sql`), an Up and a Down part, and a new table added to `server/internal/database/database.go`. Never edit one that's on `main`. A new table in an area gets that area's rights by itself (default privileges, migration 00008). Then regenerate the query code (sqlc, `docs/go-intro.md`).

### The seeds (phase 7)
- Migrations `00009` and `00010` add the rows every database starts with: 10 arcs, 15 story periods, 13 source types, Volumes 1–46 each with its own book ("Re:Zero Volume N"), rubric v2 and v3 with their 7 components, the 5 camps and the settings row. The golden page's Database section counts them.
- They hold no name past your position: arcs have no names, story periods past Arc 3 have none (shown as "Arc 4", "Arc 4.5"…), volumes have no pages yet. v2's texts are empty until the move (phase 21) copies gen 1's.
- Once seeded they're your data: a fix to one is a new migration, never an edit.

### Restore a deleted story by hand (until phase 96)
"Undo" shows for ten seconds after "Story deleted". After that the story is in the Trash (kept: nothing empties it yet) and only this brings it back. In Neon's website, open the branch the story was on, then "SQL Editor". First find its ID:

```sql
SELECT w.id, w.title, w.deleted_at
  FROM core.work w JOIN core.side_story s ON s.work_id = w.id
 WHERE w.deleted_at IS NOT NULL
 ORDER BY w.deleted_at DESC;
```

Then run this as one block, with that ID in place of `THE-ID` (every place it appears). The order matters: the story itself comes last.

```sql
BEGIN;
UPDATE core.work_entity SET deleted_at = NULL WHERE work_id = 'THE-ID'
   AND deleted_at = (SELECT deleted_at FROM core.work WHERE id = 'THE-ID');
UPDATE core.rating_value SET deleted_at = NULL
 WHERE rating_id IN (SELECT id FROM core.rating WHERE work_id = 'THE-ID')
   AND deleted_at = (SELECT deleted_at FROM core.work WHERE id = 'THE-ID');
UPDATE core.rating SET deleted_at = NULL WHERE work_id = 'THE-ID'
   AND deleted_at = (SELECT deleted_at FROM core.work WHERE id = 'THE-ID');
UPDATE core.chapter_part SET deleted_at = NULL
 WHERE chapter_map_id IN (SELECT id FROM core.chapter_map WHERE work_id = 'THE-ID')
   AND deleted_at = (SELECT deleted_at FROM core.work WHERE id = 'THE-ID');
UPDATE core.chapter_map SET deleted_at = NULL WHERE work_id = 'THE-ID'
   AND deleted_at = (SELECT deleted_at FROM core.work WHERE id = 'THE-ID');
UPDATE core.side_story SET deleted_at = NULL WHERE work_id = 'THE-ID';
UPDATE core.work SET deleted_at = NULL WHERE id = 'THE-ID';
COMMIT;
```

If the last line fails because another story now has the same name, rename that one first.

### The made-up data (phase 7)
For trying things on the dev database (never production: the command refuses any database with a row it didn't make). Load `.env` first.
```powershell
go run ./server/cmd/fakedata check
go run ./server/cmd/fakedata fill
go run ./server/cmd/fakedata reset
```
`fill` adds 16 made-up stories, 28 people and places, 106 sessions and so on; every value that must stay hidden carries a `CANARY#` marker. `reset` takes it all out again, leaving the seeds.

**Previews get it by themselves** (phase 9): after migrating a preview's branch, CI runs `go run ./server/cmd/fakedata fill-if-safe`, which fills only a database holding nothing but the seeds and otherwise prints "Left as it is" and succeeds. Once your real data is on production (phase 21), previews copy it and the made-up data stops by itself.

### Give a branch's API login a new password
Needed once for a new laptop branch, after a password leak, or when production is set up. Nothing is printed: the new password goes straight into the connection string.
- The reset (Git Bash, or PowerShell): `npx neonctl@9.15.3 roles reset-password rezero_api --branch <branch> --project-id cold-truth-38825327 -o json > $null`
- Its connection string goes where it's needed: for dev, into `.env` (see "Set up `.env` for the logins" below); for production, into Vercel's `DATABASE_URL` (Claude Code does this with your OK, then a new deploy).

### Set up `.env` for the logins (once, phase 7)
Renames the owner's `DATABASE_URL` to `MIGRATE_DATABASE_URL` and adds `rezero_api`'s dev connection string as the new `DATABASE_URL`. Nothing is printed. Run it from `C:\dev\rezero-db`:
```powershell
$lines = @(Get-Content .env | ForEach-Object { $_ -replace '^DATABASE_URL=', 'MIGRATE_DATABASE_URL=' })
$api = npx --yes neonctl@9.15.3 connection-string dev --role-name rezero_api --pooled --project-id cold-truth-38825327
[IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "DATABASE_URL=$api"), (New-Object Text.UTF8Encoding $false)); Remove-Variable api, lines
```
Then load `.env` again (above) and check: `go run ./server/cmd/fakedata check` prints counts, and `go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL status` lists 10 migrations.

### Roll production back to a restore point
1. Neon console → project `rezero-db` → **Branches** → `production` → **Restore** → choose the `restore/…` branch (or a moment in the last **6 hours**: Free keeps 6 hours of history).
2. Neon keeps production's old state as a backup branch: delete it afterwards, because it counts towards the 10.
3. If the restore went to before a migration, publish the matching older commit, or add a new migration that fits.

### Replace the Neon API key (if it leaks, or once a year)
Neon console → **Settings → API keys** → create the new key (keep the dialog open), then:
```powershell
Read-Host "Now copy the Neon API key, then press Enter here"; $t = (Get-Clipboard -Raw).Trim(); $t.Length; $t -match '^[\w-]+$'
```
Click the key's copy icon, press Enter (a length and `True`), then:
```powershell
gh secret set NEON_API_KEY --body $t; Remove-Variable t; Set-Clipboard -Value ' '
```
Revoke the old key in Neon.

### If the branch limit is reached
CI's preview job fails with a branch-limit error. List the branches (above), then delete old `preview/…` or `restore/…` ones: `npx neonctl@9.15.3 branches delete <name> --project-id cold-truth-38825327`. Never delete `production`, `dev` or `test`.

## The move (phase 21)

The move tool copies gen 1's data into gen 2. It reads gen 1's Excel download and the backup's `backup.json` (`tools/move/`, Python: `docs/python-intro.md`), and **empties and reloads** gen 2's moved data on every run. The list of what happens to each table is `docs/move-translation.md`. **You run it in your own window; Claude never opens `data/sealed/`.** The tool prints only counts, table and column names, row numbers and short codes, never a value.

### What it does to a database, and what keeps it off production
- It empties everything it moved (stories, people and places, sessions, ratings, the queue, chapter maps, gen 1's sync runs) and loads it again. **The seeded rows stay**: it fills them in (volumes' pages, arc and period names, rubric texts, settings) and never makes them twice.
- **It signs in as `rezero_move`** (migration `00013`), which may change only the `core`, `ops` and (from migration `00014`, phase 22) `media` areas: never sign-in or sessions. Every branch starts with a password nobody knows, so a branch you didn't prepare refuses it.
- **Three locks:** (1) the password above; (2) `MOVE_PRODUCTION_HOST` in `.env` is production's address: a run aimed at it is refused unless you add `--production` **and** type `move to production` when asked; with the setting missing, every run is refused; (3) **foreign rows:** a database holding anything the last move didn't write (made-up data, or your own gen-2 edits after a move) is refused, so a re-run can't wipe your work. `--discard-gen2-changes` overrides this lock on a branch that isn't production, when you really want those rows gone.
- **A move is one transaction:** it counts again inside it and commits only if every count matches. Any error undoes all of it. `ops.job_run` gets a `move` row ("succeeded" or "failed", with the counts) and nothing else is logged.
- **Nothing is written to `core.change_log`** by the move.

### Set up (once)
1. Put a **fresh backup zip and a fresh Excel download** from gen 1 in `data\sealed\gen1\`, taken at the same time (one from each, as the report compares them). Older files can stay; give a name with `--zip` / `--xlsx` if there are several.
2. Install the Python modules: `cd tools\move; uv sync --locked; cd ..\..` (the first time it also downloads Python 3.15 if uv doesn't have it).
3. Bring `dev` up to the newest migration (the move's login is migration 13; its right to write files is migration 14), with `.env` loaded (above):
   ```powershell
   go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up
   ```
4. Give `dev`'s `rezero_move` a password, and write both settings into `.env` (nothing is printed). `MOVE_PRODUCTION_HOST` is only production's address, so the tool can recognise it:
   ```powershell
   npx --yes neonctl@9.15.3 roles reset-password rezero_move --branch dev --project-id cold-truth-38825327 -o json > $null
   $move = npx --yes neonctl@9.15.3 connection-string dev --role-name rezero_move --project-id cold-truth-38825327
   $prod = npx --yes neonctl@9.15.3 connection-string production --project-id cold-truth-38825327
   $prodHost = $prod -replace '^.*@([^/:?]+).*$', '$1'
   $lines = @(Get-Content .env | Where-Object { $_ -notmatch '^MOVE_' })
   [IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "MOVE_DATABASE_URL=$move" + "MOVE_PRODUCTION_HOST=$prodHost"), (New-Object Text.UTF8Encoding $false)); Remove-Variable move, prod, prodHost, lines
   ```
5. If `dev` still holds the made-up data (`fakedata fill`), take it out: `go run ./server/cmd/fakedata reset` (with `.env` loaded).
6. Load `.env` into the window (above), so the tool sees `MOVE_DATABASE_URL` and `MOVE_PRODUCTION_HOST`.

### The files: a private Blob store (phase 22, once)
Covers and the attached file go to a private Vercel Blob store. Free on Hobby (1 GB; the whole move is about 6 MB and roughly 50 operations of the 2,000 a month). You do this in the dashboard; Claude changes no Vercel setting.
1. In Vercel: **Storage → Create → Blob**, access **Private**, any name. Don't connect it to a project yet (the media service does that later).
2. Open the store, copy its **read-write token**, and put it in `.env` without showing it. In PowerShell from `C:\dev\rezero-db`:
   ```powershell
   $t = Read-Host "Blob token" -AsSecureString
   $p = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($t))
   $lines = @(Get-Content .env | Where-Object { $_ -notmatch '^BLOB_READ_WRITE_TOKEN=' })
   [IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "BLOB_READ_WRITE_TOKEN=$p"), (New-Object Text.UTF8Encoding $false)); Remove-Variable t, p, lines
   ```
   Then load `.env` in the window ("Load `.env` into PowerShell", above). Never paste the token anywhere.
3. A run reads the files from the zip first (a missing or wrong file stops everything before any upload), then uploads what the store doesn't hold by checksum. **A second run uploads 0.** The move never deletes a blob; one left behind is harmless.

### Every time
1. **Look at the files' shape.** It prints sheet and column names, row counts and what kind of value each column holds (numbers, text, dates, empty), never a value:
   ```powershell
   uv run --project tools/move move inspect
   ```
   The first time, **paste its output to Claude**: gen 1's exact column names are guessed until then, and the list says "missing column" or "unexpected column" wherever the guess is off (a fix is one line in `tools/move/src/rezero_move/shape.py` and `docs/move-translation.md`). Nothing in it is a spoiler: sheet names, column names and numbers.
2. **Rehearse.** Does everything and then rolls back, so nothing changes:
   ```powershell
   uv run --project tools/move move run --check
   ```
3. **Move** (on `dev`):
   ```powershell
   uv run --project tools/move move run
   ```
4. **Read the report.** It prints, and saves to `data\move\report-<date>-<time>.txt` (gitignored; counts only, so Claude may read it if you ask).
   - **One line per gen-1 table:** the count in `backup.json`, in the Excel file, how many rows were read, and where they went (`core.work 106 · core.side_story 106`, `filled 46 seeded`, or `not moved` with the reason). A row is only `ok` when the three counts agree.
   - **"Made from the rows":** counts worked out from the rows a second way (aliases, typed titles, typed camps, dropped alias pieces). They are facts, not errors.
   - **"Files" block** (phase 22, counts and bytes only): covers named per table, distinct files, duplicates, attachments, already in Blob, uploaded now (or "would upload" with `--check`), bytes added.
   - **The last line** is `PASS: every count matches backup.json`, or `FAIL:` with the tables that don't. After a successful run, a section lists gen 2's counts per table.
   - **Your numbers to look for** (from the roadmap): 106 side stories, 128 sessions, 204 ratings, 714 values.
5. **What the exit code says** (`$LASTEXITCODE`): 0 fine; 1 the report failed (counts differ; nothing was written); 2 a refusal or a bad file (the message is a short code like `guard.foreign_rows` or `cell.not_a_number table=Rating row=17 column=Value`: row numbers are the spreadsheet's own); 3 something unexpected (it prints the step and the kind of error only).

### If it refuses or fails
- `guard.no_database_url` or `guard.no_production_host`: `.env` isn't loaded in this window, or step 4 wasn't done.
- `db.connect_failed…`: the login has no password on this branch (step 4), or the branch is asleep (run it again).
- `guard.foreign_rows` (with the tables and counts above it): the branch holds rows the last move didn't write. Made-up data: `fakedata reset`. Your own gen-2 edits: they are about to be replaced, so only add `--discard-gen2-changes` if you mean it.
- `guard.production_needs_flag`: the address in `MOVE_DATABASE_URL` is production's. Don't, until you decide to (below).
- The report says the Excel file and `backup.json` **disagree**: the two files were taken at different moments. Take both again, together.
- Anything with a row and a column: look at that cell in gen 1's Excel file yourself, or tell Claude the code, table, row and column (no value).

### The app-data checks (phase 22)
After `move run` on `dev`, open the preview or local app on that branch, **sign in**, then open `/golden`. The "App data" section (only for a signed-in visitor; signed out it says "Sign in to see the app-data checks.") has green rows with doc 10's numbers (106 entries, 9/60/37, 102 rated, six at 10.00, 46 queue items, covers for Volumes 1–7, 19 stories showing a book's cover, 82 characters, 19 places) and "look" rows (today's position, queue dates, chapter rows) to compare with gen 1's pages **on the same day**. If you've read since 5–7 Dec, add your progress by hand first; the green rows assume none.

### Production
`docs/switch.md` has the whole evening, step by step; this is only what the move needs. The Blob store is shared (keys start `gen1/`), so a production run uploads nothing new. Then: set `MOVE_DATABASE_URL` to production's `rezero_move` (reset its password on the `production` branch, the same command), run `move run --production`, type the words, and set it back (reset the password again, so the wall closes). Previews then copy real data and the made-up data stops by itself.

## Covers and files (phase 38)
Stories' covers and attached files live in the private Blob store (phase 22). The media service (`media/`) checks and sends them; it needs its own database login and a key it shares with the API.

### Set up (once)
1. **Vercel, the store:** **Storage** → your Blob store → **Projects** tab → **Connect to Project** → `rezero-db`, for **Production** and **Preview**, with **"Add a read-write token env var to this connection" ticked**. Already connected without it? On the same tab, open the connection's menu → **Update Project Connection** and tick it. Then **rezero-db → Settings → Environment Variables** must list `BLOB_READ_WRITE_TOKEN` (`BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY` also appear; the app doesn't use them). The service needs this token to make the one-file upload passes.
2. **The laptop's `.env`** gets two lines: `rezero_media`'s connection string on `dev`, and a new random key. This resets that login's password and writes both without showing them:
   ```powershell
   cd C:\dev\rezero-db
   npx --yes neonctl@9.15.3 roles reset-password rezero_media --branch dev --project-id cold-truth-38825327 -o json > $null
   $url = npx --yes neonctl@9.15.3 connection-string dev --role-name rezero_media --pooled --project-id cold-truth-38825327
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $key = -join ($b | ForEach-Object { $_.ToString('x2') })
   $lines = @(Get-Content .env | Where-Object { $_ -notmatch '^(MEDIA_DATABASE_URL|MEDIA_API_KEY)=' })
   [IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "MEDIA_DATABASE_URL=$url" + "MEDIA_API_KEY=$key"), (New-Object Text.UTF8Encoding $false)); Remove-Variable url, b, key, lines
   ```
3. **`dev`: the migration and the key's hash** (load `.env` again first, "Load `.env` into PowerShell"):
   ```powershell
   go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up
   go run ./server/cmd/account -env MIGRATE_DATABASE_URL service-key
   ```
4. **Production, before the merge.** This makes a new password and key, copies each to the clipboard for Vercel, and shows neither:
   ```powershell
   npx --yes neonctl@9.15.3 roles reset-password rezero_media --branch production --project-id cold-truth-38825327 -o json > $null
   npx --yes neonctl@9.15.3 connection-string production --role-name rezero_media --pooled --project-id cold-truth-38825327 | Set-Clipboard
   ```
   In Vercel (**rezero-db → Settings → Environment Variables**) add `MEDIA_DATABASE_URL`, paste, **Production** only, **Sensitive**. Then:
   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $env:MEDIA_API_KEY = -join ($b | ForEach-Object { $_.ToString('x2') }); $env:MEDIA_API_KEY | Set-Clipboard
   ```
   Add `MEDIA_API_KEY` the same way. **Keep that window open.**
5. **After the merge has published** (the migration is then on production), in that same window store the key's hash, then close the window:
   ```powershell
   cd C:\dev\rezero-db
   $env:DATABASE_URL = npx --yes neonctl@9.15.3 connection-string production --role-name neondb_owner --project-id cold-truth-38825327
   go run ./server/cmd/account service-key
   Remove-Item env:DATABASE_URL, env:MEDIA_API_KEY; Set-Clipboard ' '
   ```

Previews need nothing from you: CI makes their login and key each time.

### Run it on the laptop
Three windows, each started in `C:\dev\rezero-db` with `.env` loaded: `go run ./server/cmd/serve`; `uv run --project media python -m rezero_media`; and `cd web; npm run dev`. The dev copy and production share the Blob store.

### If it refuses or fails
- **"Something went wrong" on every upload:** the service isn't set up (a setting or the stored key is missing). Its log line says `media.not_set_up` or `api.http_…` with an error ID.
- **A cover or file never shows:** the key in the database doesn't match `MEDIA_API_KEY`; run `account service-key` again with the right one.
- **"The file store is full":** 900 MB of 1 GB is used. Nothing is ever deleted by itself.

## Real spines (phase 39.1)
A spine is a picture of a volume's back, for the shelf on Home and on Volumes. This puts them into `dev`, the app on the laptop; the live app is below ("The live app"). One at a time: **Settings → Spines**, choose the volume, **Upload spine**. A whole folder at once:

1. **The table** (once per database; production gets it with the merge). Load `.env` first ("Load `.env` into PowerShell"):
   ```powershell
   cd C:\dev\rezero-db
   go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up
   ```
2. **The pictures:** make the folder and put them in, named by volume: `01.jpg`, `02.png`, `03.webp`. JPEG, PNG or WebP, taller than wide, up to 10 MB, one per volume. A photo of a shelf is fine once it is cropped to one spine and straight.
   ```powershell
   New-Item -ItemType Directory -Force data\assets\spines
   ```
   **The EX volumes** have a folder of their own, `data\assets\spines-ex`, and are named `ex1.jpg`, `ex2.png` (also `EX Volume 1.jpg`). An EX volume's spine stands on Home's shelf while you read it. They come only from this folder, not from Settings.
3. **Check them** (reads the files only, needs no key), then **import them** (both folders at once):
   ```powershell
   uv run --locked --project media python -m rezero_media.spines --check
   uv run --locked --project media python -m rezero_media.spines
   ```

It prints a line per volume (`added`, `replaced`, `same`, or why a picture was refused) and changes nothing in the folder. Run it again whenever there are new pictures. It uses `MEDIA_DATABASE_URL`, `MEDIA_API_KEY`, `BLOB_READ_WRITE_TOKEN`, `DATABASE_URL` and `MOVE_PRODUCTION_HOST` from `.env`.

- **`the file store couldn't be reached`:** the connection to the file store hung. The script goes on with the others and tries again at the end; if some are still left, run it again and it carries on with those.
- **`spines.two_databases`:** `DATABASE_URL` and `MEDIA_DATABASE_URL` open different databases. Both must be `dev`'s.
- **`spines.UndefinedTable`:** step 1 hasn't been done on this database.
- **`spines.number_twice_or_zero`:** two pictures have the same number (`1.jpg` and `01.png`, or `ex1.jpg` and `ex01.png`).

A volume you haven't reached never shows its spine: Settings says only that one is stored. An EX volume's spine shows exactly when its cover may.

### The live app
The same pictures, into the live app. It signs in as `rezero_spines` (migration `00024`), a login that only this command uses: it can add a picture and say whose spine it is, and can't delete anything or read a story. **The logins of the live app itself (`rezero_api`, `rezero_media`, `rezero_backup`) are never touched: a new password there would stop the app.** Run it once the version with migration 24 is live (1.0 or later), from `C:\dev\rezero-db` with `.env` loaded.

1. **Open the door,** for this window only. It shows nothing:
   ```powershell
   npx --yes neonctl@9.15.3 roles reset-password rezero_spines --branch production --project-id cold-truth-38825327 -o json > $null
   $env:SPINES_DATABASE_URL = npx --yes neonctl@9.15.3 connection-string production --role-name rezero_spines --project-id cold-truth-38825327
   ```
2. **Look first.** It asks for the words `spines to production`, reads the live database and writes nothing:
   ```powershell
   uv run --locked --project media python -m rezero_media.spines --check --production
   ```
   Good: a line per picture, and at the end `Only looked: … would be added. Nothing was written.`
3. **Bring them in,** with the same words:
   ```powershell
   uv run --locked --project media python -m rezero_media.spines --production
   ```
   Good: `Done: … added.` If it says `Not in yet`, run it again. A second run says `same` for all of them.
4. **Close the door,** whatever it said:
   ```powershell
   npx --yes neonctl@9.15.3 roles reset-password rezero_spines --branch production --project-id cold-truth-38825327 -o json > $null
   Remove-Item env:SPINES_DATABASE_URL
   ```

If it stops, nothing more is written after that line, and running it again carries on:
- **`spines.not_confirmed`:** the words weren't typed exactly.
- **`spines.no_database`:** step 1 hasn't been done in this window.
- **`spines.no_production_host`:** `.env` isn't loaded in this window.
- **`spines.not_production`:** `SPINES_DATABASE_URL` isn't the live database's. Do step 1 again.
- **`spines.production_needs_flag`:** without `--production`, and `DATABASE_URL` is the live database's. Load `.env` again.
- **`spines.UndefinedTable`, `spines.InsufficientPrivilege`:** the live app doesn't have migration 24 yet.
- **`spines.OperationalError`:** no connection, or the password of step 1 was replaced since. Do step 1 again.

## The reference loader (phase 23)

The loader adds the master lists' and research files' missing names and chapter maps to the database, builds the spoiler guard's names file from the app's own reveal rule, and searches every view built from your real data for hidden names (`server/cmd/reference/`, Go; code rules in `server/CLAUDE.md`). **You run it in your own window; Claude never opens `data/sealed/`.** It prints only counts, codes and row numbers, never a name.

### What it does to a database, and what keeps it off production
- **It only adds.** A name is "there" if any row of its kind, deleted ones too, has it as a name or an alias (case ignored). A missing name is added with its first volume and aliases; a row that is there is never changed, and where the list differs (a first volume, an alias) the report only counts it. Missing chapter maps are added by research key (afterwords are left out, as gen 1's import did); a `volume-N` map is attached to that volume if it has no map, every other is parked.
- **It signs in as `rezero_ref`** (migration `00015`): read `core`, insert names, aliases, maps, parts and one `ops.job_run` record, nothing else. It can't update or delete a row. Every branch starts with a password nobody knows.
- **A load is one transaction** that proves its own work before it commits: a second plan must add nothing, the row counts must be the old plus the planned, and reveal must list exactly the new names whose first volume is finished. Any miss undoes everything. `--check` does all of it and rolls back.
- **Production is guarded.** A load whose `REF_DATABASE_URL` points at production's address is refused unless you add `--production` and type `load to production`; `--production` on any other branch is refused too; with `MOVE_PRODUCTION_HOST` missing from `.env` every load is refused.

### Set up (once, on `dev`)
1. Load `.env` into the window ("Load `.env` into PowerShell"). Bring `dev` to migration 15 and give `rezero_ref` a password; both lines write into `.env` and print nothing:
   ```powershell
   go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up
   npx --yes neonctl@9.15.3 roles reset-password rezero_ref --branch dev --project-id cold-truth-38825327 -o json > $null
   $ref = npx --yes neonctl@9.15.3 connection-string dev --role-name rezero_ref --project-id cold-truth-38825327
   $lines = @(Get-Content .env | Where-Object { $_ -notmatch '^REF_DATABASE_URL=' })
   [IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "REF_DATABASE_URL=$ref"), (New-Object Text.UTF8Encoding $false)); Remove-Variable ref, lines
   ```
2. `MOVE_PRODUCTION_HOST` is already in `.env` from the move's set-up. Load `.env` again in the window.
3. The files: the loader reads `data/sealed/data/spoiler-guarded/characters.tsv` and `locations.tsv`, `data/sealed/data/research/rezero-entries-research.json` and `rezero-chapter-maps.json` (the defaults; `--characters`, `--locations`, `--research` and `--maps` name others).

### Every time
1. **Rehearse.** Does everything and rolls back:
   ```powershell
   go run ./server/cmd/reference load --check
   ```
2. **Load:**
   ```powershell
   go run ./server/cmd/reference load
   ```
3. **Read the report** (printed, and saved to `data\reference\report-<date>-<time>.txt`, counts only):
   - **Characters and Locations:** the rows in the database before, the list's rows, how many were already there, repeats, added; aliases added and dropped; the differences left alone; "listed now" before and after (your 82 characters and 19 places must not move unless you add a name whose volume you have finished); "rows the list puts later that reveal lists anyway" (names met through side stories); and the research file's names that are in neither the database nor the list.
   - **Chapter maps:** the rows before, research maps already there (and how many have a different number of parts), added (attached, parked), parts added. "Chapter research" says how many parts the file holds and how many were left out. "Parts by kind" sets the file's counts beside the database's (kinds are structural words, never names). The file writes an afterword as an Other part labelled with the word; the loader leaves those out, as gen 1's import did (on your data of 17 Dec 2026: 38 left out, and no map with a different number of parts).
   - **The last line** is `PASS` (committed) or `CHECK DONE`. Run the load a second time: 0 added.
4. **What the exit code says** (`$LASTEXITCODE`): 0 fine; 1 a check failed (a leak, or the result didn't hold: nothing was written); 2 a refusal or a bad file (a short code such as `master.bad_volume file=characters row=12 column=first_volume`: the row is the file's own line); 3 something unexpected.
5. **Search the real views for hidden names:**
   ```powershell
   go run ./server/cmd/reference leakcheck
   ```
   `PASS: 0 hidden phrases found on their own`. A hit says the route, the field it sat in, the kind of name and the phrase's size in words and letters (never the name). A phrase that appears only inside a longer name you are shown, or in a note you typed yourself, is listed as "excused" and doesn't fail. So is a prepared book in the chapter editor that is called only "Re:Zero EX Volume" and a number: one word more and it is a hit. The titles and books of your stories, and the words Chapter, Prologue, Interlude and Epilogue, count as shown. A hit can be an ordinary word that is also a name: tell Claude the route, field, kind and size.
6. **The guard's list:** "Rebuild the hidden-name list" above (`guard-names`, then the build with `--names`).

### If it refuses or fails
- `lock.no_database_url` / `lock.no_production_host`: `.env` isn't loaded in this window, or set-up step 1 or 2 wasn't done.
- `db.28P01` (or `db.28000`): the login has no password on this branch (step 1). A branch that was asleep: run it again.
- `lock.production_needs_flag`: `REF_DATABASE_URL` is production's address. Don't, until you decide to (below).
- `master.bad_volume`, `master.no_name_column`, `research.bad_part_kind`…: the code names the file's role, the row and the column. Look at that row in your own file, or tell Claude the code, row and column (no value).
- `research.bad_part_kind file=research.maps row=N column=items.J.kind`: a part's kind isn't one the loader knows (prologue, chapter, interlude, epilogue, other; afterwords, whether their kind or an Other labelled with the word, are left out). Kinds are structural words, never names, so you may list the kinds the file uses and tell Claude:
  ```powershell
  (Get-Content data/sealed/data/research/rezero-chapter-maps.json -Raw | ConvertFrom-Json).books.items.kind | Group-Object | Select-Object Name, Count
  ```
- `verify.not_stable` or `verify.listed_changed`: nothing was written; tell Claude the code.
- After a new move on `dev`, the move refuses because of "foreign rows" (the loader's rows): run it with `--discard-gen2-changes`, then the loader again.

### Production
`docs/switch.md`, step 6. In short: after the real data is on production (the move's "Production"), set `REF_DATABASE_URL` to production's `rezero_ref` (reset its password on the `production` branch, the same command with `--branch production` and `connection-string production`), run `load --check --production`, then `load --production`, type the words, and reset the password again so the wall closes.

## The library tool (phase 38.1)

It cuts the omnibus into pieces for the story library (`tools/library/`, Python; code rules in `tools/library/CLAUDE.md`). **You run it in your own window; Claude never opens `data/sealed/`.** It prints counts, piece numbers and short codes, never a title. **Don't open the folders it writes, or `index.json`: they are full of later stories' titles.**

### Set up (once)
Put the omnibus at `data\sealed\library\omnibus.epub`. Nothing else: `uv` fetches what the tool needs on its first run.

### Every time
From the repository's root folder:
```powershell
cd C:\dev\rezero-db
uv run --locked --project tools/library library inspect
```
It reads the book and prints the counts, and writes nothing. Each count has the expected one beside it: **DIFFERENT is not an error**, it says the file or a rule isn't as expected. Then:
```powershell
uv run --locked --project tools/library library split
```
It prints the same counts and writes `data\sealed\library\omnibus\`: `pieces\0001\` and so on, `book\` (credits, notes, stylesheet) and `index.json`. Running it again replaces that folder with the same bytes. Delete it and nothing is lost but the time to run it again.

Then the list of side stories (phase 38.2). It checks `data\sealed\library\list.json` against the pieces and writes nothing:
```powershell
uv run --locked --project tools/library library match
```
A list that fits prints its counts. One that doesn't prints a code and the story and piece numbers it is about; paste that to the planning chat. **When you get a newer list or a new book for `extra\`**, put the files in place and run `match` again: `List: ANOTHER ONE` is normal then, and so are DIFFERENT lines.

### Make the PDFs (phase 38.3)
Needs Edge, the font Liberation Serif in `data\assets\fonts\liberation-serif\` and your sample PDF in `data\assets\library-pdf-sample\`; all three are on this laptop.
```powershell
uv run --locked --project tools/library library pdf
```
It makes your sample again first and stops if a line of it moved. Then it makes one PDF per story, about eight minutes for all of them, and prints counts. **You can stop it at any time and run it again:** it carries on where it was, and a run with nothing new takes seconds. Every line should say OK.
- `data\sealed\library\pdf\` holds only the PDFs, in one folder per arc. **Don't look at the later arcs' folders in large-icon view: a small picture shows a PDF's first page.**
- `data\sealed\library\pdf-info\` holds the page counts, notes and credits the app imports in phase 39.2. Don't open it.

After a newer `list.json` or a new book in `extra\`: `library match`, then `library pdf` again. Only new and changed stories are made. Then upload the new PDFs, make `drive-links.csv` again, and import again.

If a story fails a check, `library why 94` (its number) says what kind of sign differs. Paste that to Claude.

### Compare the page counts (for phase 78.1)
```powershell
uv run --locked --project tools/library library pages
```
It reads the names and page counts of your side stories from the newest backup zip in `data\sealed\gen1\`, and writes `data\sealed\library\page-counts.csv`: the old count, the new one and the difference for each story already in the app. It changes nothing. Those stories are ones you know, so you may open this file.

### Put the PDFs in Google Drive
You do this in your browser; nothing here signs in to Google. **Keep the folder private: don't share it, and don't make a link "anyone with the link".**
1. Open Drive and make a folder, for example `Library`. Open it and choose **list view** (the button at the top right), because the grid shows each PDF's first page, title included.
2. Drag in the arc folders **you have finished**: `arc-01`, `arc-02` and `arc-03` now, and each later one when you finish that arc. In PowerShell this opens the folder that holds them:
   ```powershell
   explorer data\sealed\library\pdf
   ```
3. If Drive says a file is already there, choose **Replace existing file**. Its link stays the same.

### Save the links (once after each upload)
A tiny script of your own lists the files. It can only see your Drive, and it sends nothing anywhere.
1. Open the Drive folder. Its address ends in `/folders/` and a long code. Copy that code.
2. Go to <https://script.google.com>, press **New project**, delete what is there and paste this. Put your code between the quotes in the first line:
   ```js
   const FOLDER = "PASTE THE CODE HERE";

   function saveLinks() {
     const rows = ["file,id"];
     const look = (folder) => {
       const files = folder.getFilesByType(MimeType.PDF);
       while (files.hasNext()) {
         const file = files.next();
         rows.push(file.getName() + "," + file.getId());
       }
       const folders = folder.getFolders();
       while (folders.hasNext()) look(folders.next());
     };
     look(DriveApp.getFolderById(FOLDER));
     DriveApp.createFile("drive-links.csv", rows.join("\n") + "\n", MimeType.CSV);
     console.log(rows.length - 1 + " files");
   }
   ```
3. Press **Save**, then **Run**. The first time Google asks for permission: choose your account, then **Advanced**, then **Go to … (unsafe)**. It says "unsafe" because the script is yours and Google hasn't checked it.
4. The log at the bottom says how many files it found. In Drive, download the new `drive-links.csv` and put it here:
   ```powershell
   Move-Item -Force $env:USERPROFILE\Downloads\drive-links.csv data\sealed\library\drive-links.csv
   ```
   Then delete `drive-links.csv` from Drive, so the next one isn't called "(1)".

### Try it on a made-up book
```powershell
uv run --locked --project tools/library library fake $env:TEMP\library-try
uv run --locked --project tools/library library split --input $env:TEMP\library-try\made-up.epub --out $env:TEMP\library-try
```

### If it refuses or fails
It prints a code and, where it can, a number (`entry` is the line's place in the contents list, `document` the file's place in reading order).
- **`input.missing`:** the omnibus isn't at that path, or you aren't in `C:\dev\rezero-db`.
- **`out.folder_busy`:** something holds the output folder open (an Explorer window, an antivirus scan). Close it and run again.
- **`out.not_made_by_this_tool`:** there is an `omnibus\` folder the tool didn't write. Move it away yourself.
- **`contents.…` or `epub.…`:** the book isn't built as expected. Nothing was written; paste the line to Claude.
- **`index.…`:** the index of `omnibus\` or `extra\` isn't as expected. For `omnibus\`, run `split` again.
- **`list.…`:** `list.json` is missing, or it isn't in the format the tool knows.
- **`pdf.…`:** a PDF failed that check. It isn't kept, the others go on, and the story gets an estimate. Paste the line to Claude.
- **`sample.…`:** the sample is missing, or came out differently (a new Edge can do that). Nothing was converted. Paste the lines to Claude.
- **`browser.…`, `font.missing`:** Edge or the font isn't where it was.
- **`backup.…`:** no backup zip in `data\sealed\gen1\`, or it isn't built as expected.
- **`error.unexpected`:** a fault in the tool. Paste the line to Claude.

## The story library (phase 39.2)
The importer brings the library tool's results into the app: titles, chapters, page counts, translator's notes and credits, and the Drive links (`server/cmd/library/`, Go). **You run it in your own window.** It prints counts, story numbers and codes, never a title.

### What it does to a database, and what keeps it off production
- **It only adds,** to four tables of its own. Your stories, lists, stats and golden checks stay as they are, and it proves that before it commits. `--check` does everything and rolls back.
- **It signs in as `rezero_library`** (migration `00018`): read `core`, insert library rows and one `ops.job_run` record, nothing else.
- **Production is guarded** like the reference loader: refused unless you add `--production` and type the words. That is for phase 78.1.

### Set up (once, on `dev`)
Load `.env` into the window ("Load `.env` into PowerShell"). This brings `dev` to migration 18 and gives `rezero_library` a password. It writes into `.env` and prints nothing secret:
```powershell
cd C:\dev\rezero-db
go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up
npx --yes neonctl@9.15.3 roles reset-password rezero_library --branch dev --project-id cold-truth-38825327 -o json > $null
$lib = npx --yes neonctl@9.15.3 connection-string dev --role-name rezero_library --project-id cold-truth-38825327
$lines = @(Get-Content .env | Where-Object { $_ -notmatch '^LIBRARY_DATABASE_URL=' })
[IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "LIBRARY_DATABASE_URL=$lib"), (New-Object Text.UTF8Encoding $false)); Remove-Variable lib, lines
```
Then load `.env` again in the same window.

### Every time (a first import, a newer list, new PDFs, or a new `drive-links.csv`)
1. After a newer list: `library match`, then `library pdf` ("The library tool" above). After a new upload: a new `drive-links.csv`. Without that file the import works too; there is just no Open.
2. **Rehearse, then import:**
   ```powershell
   go run ./server/cmd/library import --check
   go run ./server/cmd/library import
   ```
   With the list of 27 Dec 2026 the second line should say `271 stories, 150 chapters, 276 PDFs (0 estimates), 76 notes, 29 credits`, and the last `PASS`. The report is also saved in `data\library\`.
3. **Search every page for hidden names,** titles and notes included:
   ```powershell
   go run ./server/cmd/reference leakcheck
   ```
4. **Rebuild the spoiler guard's list,** because the hidden titles belong in it: "Rebuild the hidden-name list" at the top of this file, steps 1 to 4.

### What a newer list changes
- **Added by itself:** new stories, new chapters at the end of a story, new page counts, new Drive links, and notes for new places.
- **Only counted, never changed:** another title, translation kind or note of something that is there. The login can't change a row. To change one, ask Claude for a migration.
- **Left alone as a whole:** a story whose arc or old chapters are different in the newer list. The report counts it under "arc or old chapters changed".
- **Never removed:** a story or chapter that is gone from the list.

### If it refuses or fails
- **`list.…`, `index.…`:** `list.json` or the PDFs' index isn't as expected. **`index.another_list`** and **`index.story_missing`:** the list is newer than the PDFs; run `library pdf` again.
- **`links.bad_id`, `links.not_as_expected`:** `drive-links.csv` isn't the file the script saved. Save it again; don't open and save it in Excel.
- **`lock.…`:** the connection points at production, or `MOVE_PRODUCTION_HOST` is missing from `.env`.
- **`verify.…`:** something didn't add up. Nothing was written; paste the line to Claude.
- **`db.42P01`:** migration 18 isn't on this database: `go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up`.
- **`db.28P01`:** the password is wrong; do the set-up again.

## The Google Sheet (phases 69 to 72)
**Only the live app writes into your real sheet** (phase 78). The laptop, `dev` and every preview refuse any spreadsheet whose title doesn't end with `(gen 2 test)`, so what you try there goes into the test copy. The jobs service (`jobs/`) does it, with gen 1's service account.

### Once on the laptop
Load `.env` first ("Load `.env` into PowerShell").

1. **The tables on `dev`:**
   ```powershell
   cd C:\dev\rezero-db
   go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up
   ```
2. **The jobs' own key and Google's key file, in `.env`.** Put the path of gen 1's key file between the quotes of the first line; the file stays where it is, outside the repository. The second part makes the jobs' key and shows nothing:
   ```powershell
   $file = 'PUT THE PATH HERE'
   if (-not (Test-Path $file)) { throw 'There is no file at that path.' }
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $key = -join ($b | ForEach-Object { $_.ToString('x2') })
   $lines = @(Get-Content .env | Where-Object { $_ -notmatch '^(GOOGLE_KEY_FILE|JOBS_API_KEY|JOBS_API_URL)=' })
   [IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "GOOGLE_KEY_FILE=$file" + "JOBS_API_KEY=$key" + "JOBS_API_URL=http://127.0.0.1:8080"), (New-Object Text.UTF8Encoding $false)); Remove-Variable file, b, key, lines
   ```
3. **The key's hash in the database** (load `.env` again first):
   ```powershell
   go run ./server/cmd/account -env MIGRATE_DATABASE_URL jobs-key
   ```

### Run it on the laptop
Three windows, each with `.env` loaded, in this order:
```powershell
go run ./server/cmd/serve
```
```powershell
uv run --locked --project jobs python -m rezero_jobs serve
```
```powershell
cd web; npm run dev
```
The second is the jobs service. The app asks it after every save and when you link a sheet; without it the room says that the app's own service didn't answer.

**Link the sheet** in the app: share the test copy with the service account's address as an editor, then Settings → Google Sheet → `Link your sheet`, and paste the address. Linking writes nothing.

### A push by hand
The API must run in another window (`go run ./server/cmd/serve`, with `.env` loaded).
```powershell
uv run --locked --project jobs python -m rezero_jobs push --check
```
reads the sheet, writes nothing, and says per tab how many cells would change. Without `--check` it writes them.

It writes the eight `app_` tabs in full, and in your own tabs only these cells: Daily Log A, C to F and H (rows 5 to 604); Mainline Volumes B and G; Journey Timeline B, and L beside its settings; Sidecontent L, O, P and Q beside an App Id. Rows are found by what stands in them, so you can sort and move them. A row that isn't there is named at the end (`No row in …`): add it to the sheet yourself, the app never does.

### Link the stories by name
Once, and again after you add a story's row by hand:
```powershell
uv run --locked --project jobs python -m rezero_jobs link --check
```
says how many rows of Sidecontent fit a story and which rows don't, by their number. Without `--check` it writes each story's App Id into column X, over gen 1's number. Only the same name counts (big or small letters and double spaces don't matter), and only if it stands once. Every other row is left alone: correct its name in the sheet and run it again. Then push.

### The same for the live app, from the laptop
`push`, `link` and `compare` take `--production`. Then they work with the live app and nothing else: with settings of their own in `.env` (`LIVE_API_URL`, `LIVE_JOBS_API_KEY`, `LIVE_BACKUP_DATABASE_URL`; `docs/switch.md`, step 1, makes them), after you type `push to production`, `link to production` or `compare with production`, also with `--check`. The app that answers must say itself that it is the live one. Without the flag they refuse every address but the laptop's own.
```powershell
uv run --locked --project jobs python -m rezero_jobs push --check --production
```
The live app pushes by itself after every save and once a night; you need this only to look first, or to link rows you added.

### Pull from the sheet
Settings → Google Sheet → `Pull from the sheet`. The app reads your Sidecontent tab and shows what differs, the app beside the sheet. Looking changes nothing; only what you tick and accept is taken.

- **Your ratings** in the columns of your Current version. A rating you clear in the sheet never removes the app's.
- **New rows** become stories to confirm. What the app can't use (a status it doesn't know, for example) goes into the story's notes.
- **Rows without an App Id** whose name is a story's are linked first; their rating comes with the next Pull.
- **The first Pull shows every difference** between the test copy and the app, because the app has seen nothing there yet. Untick what you don't want: it stays away until you change it in the sheet.
- **`Not pulled`** lists the rows that can't be taken, with the reason.
- The App Id of a taken row is written by the push that follows. With `Push after each save` off that is your next `Push now`.

### On the live app
It starts once these three are in Vercel (Settings → Environment Variables, only `Production`, all as Sensitive); until then the live app says it has no Google key:
- **`GOOGLE_SERVICE_ACCOUNT`:** the whole text of the key file.
- **`JOBS_API_KEY`:** a key of its own, not the laptop's. `docs/switch.md`, step 1, makes it, with its hash in the live database and a copy in `.env` for the commands above.
- **`CRON_SECRET`:** any long random text. With it Vercel's clock may start the night's push (between 1 and 2 in the night in winter, an hour later in summer).

After adding them, publish again (they count only for a new deployment), then link the sheet in the live app. A preview never has them: its sheet is a made-up one that takes everything and keeps nothing.

### If it stops
It prints `Stopped:` and a code; a push that failed also has an error ID, which the log in Settings knows.
- **`sheet.not_the_test_copy`:** the linked spreadsheet's title doesn't end with `(gen 2 test)`, and this isn't the live app. That is the lock doing its work.
- **`live.…`:** a command with `--production`, or one that needs it: `docs/switch.md`, "If a command stops".
- **`sheet.not_linked`:** no sheet is linked yet.
- **`sheet.busy`:** another push is running. After 4 minutes at most the sheet is free again.
- **`sheet.tab_missing`, `sheet.tab_too_small`:** one of the eight `app_` tabs or of your four isn't there, or is smaller than what goes in.
- **`sheet.header_daily_log`, `sheet.header_mainline_volumes`, `sheet.header_sidecontent`:** a column of that tab was moved or its heading renamed. The app stops before it writes into a wrong column: put the heading back where it was.
- **`google.no_key`, `google.bad_key`:** `GOOGLE_KEY_FILE` isn't set, or isn't a service account's key file.
- **`google.key_refused`, `google.refused`:** Google doesn't take the key, or the service account may not edit this sheet: share the sheet with its address as an editor.
- **`google.not_found`:** there is no such spreadsheet, or it isn't shared.
- **`google.too_many`, `google.server`, `google.no_answer`, `google.out_of_time`:** Google was busy or out of reach. Try again in a minute.
- **`api.key_refused`:** the key in `.env` isn't the one whose hash is stored: do step 3 again. **`api.unreachable`:** the API isn't running.

## Backups (from phase 73)
Every night the server makes a full copy of the app's data and keeps it in the private Blob store, apart from the database. The laptop fetches copies into a folder of yours. Google Drive isn't used by the app.

**A backup holds names from volumes you haven't read.** Never open one, and never open the folder's files: the zip's first file says the same. Claude never opens the folder either.

- **What is in it:** every table but the account, its sessions and the keys, and the list of covers and files with their checksums. The linked spreadsheet's ID and name are left out: after a restore you link the sheet again.
- **What is kept:** the newest of each of the 14 most recent days and of each of the 6 most recent months. Those made with `Back up now` stay until you delete them by hand. Nothing else in the store is touched.
- **The store is free up to 1 GB.** A backup that would take it past 900 MB isn't made, and the room says so.

### Set up on the laptop (once, on `dev`)
The jobs service must be set up already ("The Google Sheet", "Once on the laptop"; without a sheet leave the Google line out), and `BLOB_READ_WRITE_TOKEN` must be in `.env` (phase 22). Load `.env` first ("Load `.env` into PowerShell").

1. **The new table and the login that only reads:**
   ```powershell
   cd C:\dev\rezero-db
   go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL up
   ```
2. **The login's password, the laptop's key and the folder, in `.env`.** Choose the folder in the first line: any folder outside the repository. If Google's own Drive program keeps that folder in sync, a second copy lies in your Drive without the app knowing. The rest shows nothing:
   ```powershell
   $folder = 'C:\Rezero backups'
   npx --yes neonctl@9.15.3 roles reset-password rezero_backup --branch dev --project-id cold-truth-38825327 -o json > $null
   $db = npx --yes neonctl@9.15.3 connection-string dev --role-name rezero_backup --pooled --project-id cold-truth-38825327
   if (-not $db) { throw 'Neon gave no connection string: sign in to neonctl first.' }
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $key = -join ($b | ForEach-Object { $_.ToString('x2') })
   $lines = @(Get-Content .env | Where-Object { $_ -notmatch '^(BACKUP_DATABASE_URL|BACKUP_FETCH_KEY|BACKUP_FOLDER|BACKUP_API_URL)=' })
   [IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "BACKUP_DATABASE_URL=$db" + "BACKUP_FETCH_KEY=$key" + "BACKUP_FOLDER=$folder" + "BACKUP_API_URL=http://127.0.0.1:8080"), (New-Object Text.UTF8Encoding $false)); Remove-Variable folder, db, b, key, lines
   ```
3. **The key's hash in the database** (load `.env` again first):
   ```powershell
   go run ./server/cmd/account -env MIGRATE_DATABASE_URL backup-key
   ```

### Make one
Start the app on the laptop with its three windows ("Run it on the laptop" under "The Google Sheet"; each window loads `.env` first). Then Settings → Backups → `Back up now`. On the laptop nothing runs by itself in the night: that is the live app's.

`Download everything` is something else: a file to read, as Excel or JSON, with only what the app shows you. Nothing can be restored from it.

### Check one
Settings → Backups, the three dots beside a backup → `Check this backup`. The server reads the whole zip again: every row, every count and checksum, and whether each cover and file it names is still in the store. After a few seconds `All right, checked today` stands beside it, or what is wrong with a count and a code (below).

### Fetch them to the laptop
With the app running as above, or against the live app:
```powershell
uv run --locked --project jobs python -m rezero_jobs backup fetch
```
It takes only what the folder doesn't have, checks every file's checksum, and never deletes or overwrites anything. Run it as often as you like. It prints counts and one time. Under the folder the backups lie in `dev\` or `production\`, the covers and files once each in `files\`.

### Let Windows fetch them by itself
This helps once the **live app** makes backups ("On the live app" below): before that, the app on the laptop must be running or the task finds nothing. It runs every day at 13:00 and when you sign in; a day the laptop was off is made up for.
```powershell
$do = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\dev\rezero-db\jobs\fetch-backups.ps1'
$when = @((New-ScheduledTaskTrigger -Daily -At '13:00'), (New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"))
$how = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName 'Rezero DB backups' -Action $do -Trigger $when -Settings $how
```
If Windows says `Access is denied`, open PowerShell as administrator and run the four lines there.

- **Try it at once:** `Start-ScheduledTask 'Rezero DB backups'`, wait a minute, then `(Get-ScheduledTaskInfo 'Rezero DB backups').LastTaskResult`: `0` is good, `1` means something didn't arrive. Settings → Backups says it too: `On your laptop since …`.
- **Take it away again:** `Unregister-ScheduledTask 'Rezero DB backups' -Confirm:$false`. The copies stay.

### On the live app
It starts once these are in Vercel (Settings → Environment Variables, only `Production`, all as Sensitive). Until then the room says `Backups aren't set up yet` and nothing else is touched:
- **`BACKUP_DATABASE_URL`:** `rezero_backup`'s pooled connection string on `production`, after giving the login a password there: the two `neonctl` lines of step 2 with `production` instead of `dev`.
- **`JOBS_API_KEY`** and **`CRON_SECRET`:** as under "The Google Sheet", "On the live app". If the sheet has them already, they are the same ones.
- **`BLOB_READ_WRITE_TOKEN`** is there already (phase 38).

Then the laptop's key's hash into the production database (`account … backup-key`, as in step 3 but with production's address), `BACKUP_API_URL=https://rezero-db.vercel.app` in `.env`, and publish again: settings count only for a new deployment.

The night's backup is made before the night's push, between 1 and 2 in winter and an hour later in summer. If one of the two fails, the other still runs.

### If it stops
The room shows an error ID, which the log in Settings knows; the laptop's command prints `Stopped:` or a backup's time and a code.
- **`backup.unknown_table`, `backup.table_missing`:** the database has a table the backup doesn't know, or the other way round. It stops on purpose, so that nothing is left out in silence: tell Claude.
- **`backup.database`:** the login may not read, or the database didn't answer. Do step 2 again if it stays.
- **`backup.store_full`:** the store is near its free limit. Delete old `manual` ones in Vercel → Storage, under `backups/`.
- **`backup.died`:** the server was stopped on the way. After 10 minutes the next one may begin.
- **`blob.…`:** the store didn't take it or didn't answer. Try again later.
- **`fetch.no_key`, `fetch.no_folder`:** the line in `.env` is missing. **`fetch.folder_in_repository`:** choose a folder outside the repository.
- **`api.key_refused`:** the laptop's key isn't the one whose hash is stored: do step 3 again. **`api.unreachable`, `fetch.unreachable`:** the app isn't running, or there is no internet.
- **`fetch.bad_checksum`:** a file arrived damaged and wasn't kept. Run it again.
- **After `Check this backup`:** `check.gone` (the store doesn't have it any more), `check.changed`, `check.not_a_backup`, `check.format`, `check.unknown_entry`, `check.table_missing` and `check.tables_damaged` (it isn't whole any more: don't rely on it, press `Back up now`), `check.files_missing` (the data are whole, but a cover or file it names is gone from the store; your folder's `files\` has a copy). Any other code means that the check couldn't be done: press it again later.
- **`fetch.changed_on_the_laptop`:** a backup in the folder isn't what it was. Move that file away and run it again.

## Put a backup back (from phase 74)
A command on the laptop reads a zip from your folder and fills **an empty database** with it. All or nothing: it reads everything back, compares every table with the zip's own counts and checksums, and keeps it only when all are the same. It prints counts and codes, never a name.

**It can't write over data.** It refuses:
- a database that holds anything but what the migrations put there,
- a backup of another last migration than the database has,
- the live app's address, unless you add `--production` **and** type `restore to production` when asked. With `MOVE_PRODUCTION_HOST` missing from `.env` it refuses everything (it is there since the move's set-up).

**What isn't in a backup** and is made anew afterwards: your account and its passphrase, the keys, and the link to your sheet. The covers and files stay in the store; a backup only names them, and your folder's `files\` holds a copy of each.

### Try it on a branch (the drill)
Nothing here touches the live app or `dev`. The branch is a copy of the live database; the backup goes into a second, empty database beside it. Run it from `C:\dev\rezero-db`, with `.env` loaded ("Load `.env` into PowerShell").

1. **The branch and its empty database.** Neon Free allows 10 branches; if it says the limit is reached, see "If the branch limit is reached".
   ```powershell
   $project = 'cold-truth-38825327'
   npx --yes neonctl@9.15.3 branches create --name drill --parent production --cu 0.25 --no-secrets --project-id $project > $null
   npx --yes neonctl@9.15.3 databases create --name restored --owner-name neondb_owner --branch drill --project-id $project > $null
   $env:RESTORE_DATABASE_URL = npx --yes neonctl@9.15.3 connection-string drill --database-name restored --role-name neondb_owner --project-id $project
   if (-not $env:RESTORE_DATABASE_URL) { throw 'Neon gave no connection string: sign in to neonctl first.' }
   go run ./server/cmd/migrate -env RESTORE_DATABASE_URL up
   ```
2. **Which backup.** This takes the newest of the live app's; for one of the laptop's put `dev` in place of `production`:
   ```powershell
   $zip = Get-ChildItem "$env:BACKUP_FOLDER\production\*.zip" | Sort-Object Name | Select-Object -Last 1 -ExpandProperty FullName; $zip
   ```
3. **Rehearse.** It does everything and takes it back:
   ```powershell
   uv run --locked --project jobs python -m rezero_jobs backup restore $zip --check
   ```
4. **Restore:**
   ```powershell
   uv run --locked --project jobs python -m rezero_jobs backup restore $zip
   ```
   Good is `… every count and every checksum is the zip's.` and `The database is restored.`
5. **Open the app on it.** Make an account there (the passphrase can be any for a drill), then start the app in this window:
   ```powershell
   go run ./server/cmd/account -env RESTORE_DATABASE_URL create
   $env:DATABASE_URL = npx --yes neonctl@9.15.3 connection-string drill --database-name restored --role-name rezero_api --pooled --project-id $project
   go run ./server/cmd/serve
   ```
   In a second window `cd C:\dev\rezero-db\web; npm run dev`, then http://127.0.0.1:5173. Compare Home, Side content and Rankings with the live app. Covers show only when the media service runs too, with its own connection string to this database; they aren't part of the drill.
6. **Clean up.** `Ctrl+C` in both windows, close the first one (its `DATABASE_URL` points at the drill), and in a new window:
   ```powershell
   cd C:\dev\rezero-db
   npx --yes neonctl@9.15.3 branches delete drill --project-id cold-truth-38825327
   ```

### If the backup is from an older version
`restore.other_migration`: the first line it prints says which migration the backup has. The database must be brought to exactly that one, with the program of that time. The commits on `main` begin with `Phase N:`; the line also says the app's version (0.75 is phase 75).
```powershell
git switch --detach <the commit of that phase>
go run ./server/cmd/migrate -env RESTORE_DATABASE_URL up
uv run --locked --project jobs python -m rezero_jobs backup restore $zip
git switch main
go run ./server/cmd/migrate -env RESTORE_DATABASE_URL up
```
Begin with a new empty database: one that is migrated further can't go back.

### Put it into the live app
Only when the live data are lost or broken. **First look at "Roll production back to a restore point":** if it broke in the last 6 hours, that is quicker and loses less. Otherwise:
1. **Do the drill above first.** It shows that this backup is good, and the live app isn't touched by it.
2. **Keep the broken state:** `npx --yes neonctl@9.15.3 branches create --name before-restore --parent production --no-compute --no-secrets --project-id cold-truth-38825327 > $null`
3. **An empty database in the old one's place.** In Neon's console: **Branches → production → Roles & Databases**, delete `neondb`, then **Add database** with the same name `neondb` and the owner `neondb_owner`. The live app now shows errors until step 6.
4. **Migrate and restore:**
   ```powershell
   $env:RESTORE_DATABASE_URL = npx --yes neonctl@9.15.3 connection-string production --role-name neondb_owner --project-id cold-truth-38825327
   go run ./server/cmd/migrate -env RESTORE_DATABASE_URL up
   uv run --locked --project jobs python -m rezero_jobs backup restore $zip --production
   ```
5. **Your account and the keys.** The logins kept their passwords, so Vercel's connection strings still fit. The keys' hashes are gone with the old database: make new ones, "Replace the app's own keys" below.
   ```powershell
   go run ./server/cmd/account -env RESTORE_DATABASE_URL create
   ```
6. **Publish again** (the new keys count only for a new deployment), sign in, link your sheet again in Settings, and make a new backup at once. Delete `before-restore` when all is well.
7. Close the window: its address is the live app's.

### If it refuses or fails
Nothing was written, whatever it says.
- **`check.…`:** the zip itself isn't whole (the list is under "Backups", "If it stops"). Take another one.
- **`restore.no_address`:** `RESTORE_DATABASE_URL` isn't set in this window. **`restore.no_production_host`:** load `.env`.
- **`restore.production_needs_flag`:** the address is the live app's. **`restore.not_production`:** `--production` was added, but it isn't. **`restore.not_confirmed`:** the words weren't typed.
- **`restore.not_migrated`:** run `migrate … up` first. **`restore.other_migration`:** see above.
- **`restore.not_empty`** (with the number of tables): the database holds something. Use a new empty one; there is no way around it.
- **`restore.other_shape`, `restore.not_the_same`, `restore.counters`, `restore.rules_changed`:** the database and the backup don't fit although the migration is the same. Tell Claude the code and the number.
- **`restore.database_…`:** the database said no; the end is Postgres's own number. Without a number it didn't answer: try again.

## The comparison (from phase 74.1)
One command says whether gen 2 holds, and works out, the same as gen 1. It compares every record of gen 1's Excel download with gen 2's database, and every cell of gen 1's sheet with the cell gen 2 would write there. **It changes nothing and doesn't talk to Google.** Run it after every fresh move, and once more at the switch.

**For the live app** it is `compare --production`, after the move to production: `docs/switch.md`, steps 3 to 7. What follows here is for `dev`.

**First, know this: step 4 empties and reloads `dev`.** Everything you tried out in gen 2 on `dev` is gone afterwards: sessions, ratings, Drafts, stories, covers you linked. Gen 1, its sheet and the live app aren't touched.

Do steps 1 to 7 **on one day** and log nothing in gen 1 in between, or the files don't belong together.

### Before the first time
The move ("The move", "Set up"), the jobs service ("The Google Sheet", "Once on the laptop") and the login that only reads ("Backups", "Set up on the laptop") must be set up. Then make the folder for the sheet:
```powershell
cd C:\dev\rezero-db
New-Item -ItemType Directory -Force data\sealed\compare
```

### Every time
1. **Gen 1:** open it, let it push to the sheet now, then make a backup and the Excel download right after each other. Put both files into `data\sealed\gen1\`. If older ones are there, move them out, or name the new ones with `--zip` and `--xlsx` in every command below.
2. **The sheet:** in the browser, open **gen 1's real sheet** (not the test copy), **File → Download → Microsoft Excel (.xlsx)**, and put the file into `data\sealed\compare\`. Only one file may be there.
3. **Rehearse the move.** Load `.env` first ("Load `.env` into PowerShell"). It must say `PASS`:
   ```powershell
   uv run --project tools/move move run --check
   ```
   `guard.foreign_rows` means that `dev` holds things from gen 2: your own tries, or the reference loader's names. If they may go, add `--discard-gen2-changes`, here and in step 4.
4. **Move. It empties and reloads `dev`:**
   ```powershell
   uv run --project tools/move move run --discard-gen2-changes
   ```
5. **The names of the master lists,** which the move took out with the rest ("The reference loader"):
   ```powershell
   go run ./server/cmd/reference load
   ```
6. **The app, in a second window** with `.env` loaded. Leave it running:
   ```powershell
   go run ./server/cmd/serve
   ```
7. **Compare,** in the first window:
   ```powershell
   uv run --locked --project jobs python -m rezero_jobs compare
   ```

### What it says
- **A line per tab and per table:** rows, cells compared, how many are the same, different on purpose, and wrong.
- **"Different on purpose":** each reason with its places. They stand in `jobs/src/rezero_jobs/compare/on-purpose.md`, one line each, and nothing else is ever excused.
- **"To look at":** each kind of difference as tab, column, how many, and row numbers. The rows are those of gen 1's file; for a row only gen 2 has, gen 2's.
- **The last line:** `Everything matches`, or `3 kinds of differences to look at`.

It names no story and no person, so **paste all of it to Claude**. The values themselves are in `data\compare\differences-….xlsx`, both side by side, **for you alone: don't paste that file.** What may be hidden from you isn't in it; the output only counts it.

### If the files don't belong together
It still compares, and says `The files don't belong together:` with the two counts or days. That counts as a difference, because the rest can't be trusted. Take all three files again, on one day.

### If it stops
`Stopped:` with a code means that it compared nothing.
- **`compare.not_one_file`** (with the folder and how many): there must be exactly one `.xlsx` in `compare\`, and one `.zip` and one `.xlsx` in `gen1\`. Close the file in Excel too.
- **`compare.unreadable_file`, `compare.unreadable_backup`:** download it or make it again.
- **`compare.tab_missing`, `sheet.header_…`:** that isn't gen 1's sheet, or a heading was changed. **`compare.table_missing`, `compare.column_missing`:** that isn't gen 1's Excel download.
- **`compare.nothing_read`** (with its name): a tab or table that can't be empty is empty.
- **`compare.bad_cell`, `compare.points_nowhere`, `compare.file_missing`** (with table, row, column): gen 1's file has something there that can't be right. Look at that cell yourself, or tell Claude the place.
- **`compare.no_database`:** `BACKUP_DATABASE_URL` isn't in this window; load `.env`. **`compare.database`** with a number: `28P01` is a wrong password (do the login's set-up again), no number means that it didn't answer: try again.
- **`api.…`:** the app isn't running (step 6), or the jobs' key doesn't fit. **`live.…`:** `docs/switch.md`, "If a command stops".
- **`compare.unexpected`:** tell Claude the line.

## Replace a key (all of them in one place)
A connection string or a key is replaced when it leaked, or when it is lost. Nothing here prints one. After a change in Vercel publish again: settings count only for a new deployment.

| What | Where it stands | How |
| --- | --- | --- |
| The database's logins `rezero_api`, `rezero_media`, `rezero_backup`, `rezero_move`, `rezero_ref`, `rezero_library`, `rezero_spines` | `.env` (for `dev`; not the last), Vercel (for `production`; only the first three) | "Replace a login's password" below |
| The app's own keys `MEDIA_API_KEY`, `JOBS_API_KEY`, `BACKUP_FETCH_KEY` | `.env`; Vercel has the first two; the database has only their hashes | "Replace the app's own keys" below |
| `CRON_SECRET` | Vercel | put another long random text there |
| `BLOB_READ_WRITE_TOKEN` | Vercel and `.env` | Vercel → Storage → the store: make a new read-write token there and remove the old one, then `.env` as in "The files: a private Blob store" |
| Google's key (`GOOGLE_SERVICE_ACCOUNT`, `GOOGLE_KEY_FILE`) | Vercel; a file on the laptop | Google Cloud → IAM → Service accounts → the account → Keys: add a new one, put it in both places, then delete the old one. Gen 1 uses the same account: give it the new file too |
| Neon's own key (`NEON_API_KEY`) | GitHub | "Replace the Neon API key" |
| Vercel's token (`VERCEL_TOKEN`) | GitHub | "Renew the production token" |
| The spoiler guard's list and salt | GitHub and `data/guard/` | "Rebuild the hidden-name list" |
| Your passphrase | only in your head | `go run ./server/cmd/account password` |

### Replace a login's password
For `dev`: do the set-up step again that made it, it writes the new one into `.env` itself (`rezero_api`: "Give a branch's API login a new password", then the line below; `rezero_media`: "Covers and files"; `rezero_backup`: "Backups"; `rezero_move`: "The move"; `rezero_ref`: "The reference loader"; `rezero_library`: "The story library").
```powershell
npx --yes neonctl@9.15.3 roles reset-password rezero_api --branch dev --project-id cold-truth-38825327 -o json > $null
$api = npx --yes neonctl@9.15.3 connection-string dev --role-name rezero_api --pooled --project-id cold-truth-38825327
$lines = @(Get-Content .env | Where-Object { $_ -notmatch '^DATABASE_URL=' })
[IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "DATABASE_URL=$api"), (New-Object Text.UTF8Encoding $false)); Remove-Variable api, lines
```
For the live app: the new string goes into the clipboard, and from there into Vercel (Settings → Environment Variables → the setting → Edit). The live app is down from the first line until it is published again, so do it in one go. The settings are `DATABASE_URL` (`rezero_api`), `MEDIA_DATABASE_URL` (`rezero_media`) and `BACKUP_DATABASE_URL` (`rezero_backup`):
```powershell
$login = 'rezero_api'
npx --yes neonctl@9.15.3 roles reset-password $login --branch production --project-id cold-truth-38825327 -o json > $null
npx --yes neonctl@9.15.3 connection-string production --role-name $login --pooled --project-id cold-truth-38825327 | Set-Clipboard
```
Paste it, then `Set-Clipboard ' '`.

### Replace the app's own keys
For `dev`: "Covers and files" step 2 and 3, "The Google Sheet" step 2 and 3, "Backups" step 2 and 3; each makes a new key, writes it into `.env` and its hash into the database.

For the live app, one after the other: `MEDIA_API_KEY` with `service-key`, `JOBS_API_KEY` with `jobs-key`. This makes the key, puts it into the clipboard for Vercel and its hash into the production database:
```powershell
$name = 'MEDIA_API_KEY'; $part = 'service-key'
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $key = -join ($b | ForEach-Object { $_.ToString('x2') })
Set-Item "env:$name" $key; $key | Set-Clipboard
$env:LIVE_DB = npx --yes neonctl@9.15.3 connection-string production --role-name neondb_owner --project-id cold-truth-38825327
go run ./server/cmd/account -env LIVE_DB $part
Remove-Item env:LIVE_DB, "env:$name"; Remove-Variable key, b
```
Paste it into Vercel's setting of that name, then `Set-Clipboard ' '`. The laptop's key for the live app is `BACKUP_FETCH_KEY` with `backup-key`: that one stays in `.env`, so leave the second and third line out and load `.env` first.

## A new laptop, from nothing
What you need: your GitHub, Vercel and Neon accounts, and the folder of backups (from the old laptop or from your Drive). The live app runs on without a laptop, so nothing here is urgent.

1. **The programs:** Git, GitHub's `gh`, Go, Node.js 26, uv (it brings Python itself), and VS Code with Claude Code.
   ```powershell
   winget install Git.Git GitHub.cli GoLang.Go OpenJS.NodeJS.LTS astral-sh.uv Microsoft.VisualStudioCode
   ```
   Close the window and open a new one. Newer versions are fine: Go fetches the version the repository names by itself.
2. **The code:**
   ```powershell
   gh auth login
   mkdir C:\dev -Force; cd C:\dev; gh repo clone masterbobi2008-blip/rezero-db; cd rezero-db
   git config core.hooksPath .githooks
   git config user.name 'bobi'
   cd web; npm ci; cd ..
   ```
   Set `git config user.email` to the address you use on GitHub.
3. **`data\`:** never in Git, so copy the whole folder from the old laptop or your own copy of it (`sealed\`, `assets\`, `guard\`). Without `guard\` no commit is possible: rebuild it with "Rebuild the hidden-name list".
4. **The tools' sign-ins:** `npx --yes neonctl@9.15.3 auth`, and `npx vercel login` if you use Vercel's commands.
5. **`.env`, from nothing.** The first lines make the file with the owner's and the API's addresses of `dev` and the owner's of `test`, and show nothing:
   ```powershell
   $p = 'cold-truth-38825327'
   $owner = npx --yes neonctl@9.15.3 connection-string dev --role-name neondb_owner --project-id $p
   $api = npx --yes neonctl@9.15.3 connection-string dev --role-name rezero_api --pooled --project-id $p
   $test = npx --yes neonctl@9.15.3 connection-string test --role-name neondb_owner --project-id $p
   if (-not ($owner -and $api -and $test)) { throw 'Neon gave no connection string: sign in to neonctl first.' }
   if (Test-Path .env) { throw 'There is a .env already: nothing was written.' }
   [IO.File]::WriteAllLines("$PWD\.env", [string[]]("MIGRATE_DATABASE_URL=$owner", "DATABASE_URL=$api", "TEST_DATABASE_URL=$test"), (New-Object Text.UTF8Encoding $false)); Remove-Variable p, owner, api, test
   ```
   Then the set-up steps that write their own lines, in this order, only for what you use: "The move" step 4 (it also writes `MOVE_PRODUCTION_HOST`), "The files: a private Blob store" step 2, "Covers and files" steps 2 and 3, "The Google Sheet" steps 2 and 3, "Backups" steps 2 and 3, "The reference loader" and "The story library".
6. **Check it:** with `.env` loaded, `go run ./server/cmd/migrate -env MIGRATE_DATABASE_URL status` lists every migration, `go test ./server/...` is green, and the app opens ("Run it on the laptop").
7. **The backups again:** `backup fetch` once by hand, then Windows' task ("Let Windows fetch them by itself").

If the old laptop was lost or stolen: end its sessions first (`account sign-out-everywhere`, or Account in the live app), then replace every key in the table above, the live app's first.

## The browser tests (phase 30)

### What runs, and where
A real Chromium (Playwright) opens the **built** web app, which talks to the Go API on made-up data, at laptop size (1280 × 800), phone size (360 × 780, touch), 320 px wide and 640 × 400 (a laptop at 200 % zoom). It runs only in CI, in the three **Browser** jobs, each with a third of the tests (each has its own throwaway Postgres, `.github/scripts/browser.sh start`). **Never against the dev or production database**: the tests write sessions. The laptop has no database, so `npm run e2e` stops with a plain message instead of running.

### Read a run
1. Open the run on GitHub (Actions → CI → the push). Each **Browser** job's summary lists the tests that passed only on a retry ("flaky"), what axe could not decide, the known findings, and Home's timing in a throttled browser.
2. Download the failed job's report (`browser-report-1`, `-2` or `-3`, the job's own number) and open it in your normal browser (the report holds the log-pages **video** and **trace**, and a failed test's screenshot, video and trace):
   ```powershell
   gh run list --workflow CI --branch phase-30 --limit 3
   gh run download <run id> --name browser-report-1 --dir $env:TEMP\browser-report
   cd web; npx playwright show-report $env:TEMP\browser-report\playwright-report
   ```
   The report is kept 14 days. Click a test, then its trace: every step, the page at that moment, the network and the console.
3. A failure's message says what broke in plain words: an accessibility rule with the element, "a hidden value's marker in …" (a place, never the value), "text clipped in …", "a Tab stop is covered by …", a console error, a failed request.

### Replay a flaky test
Run the workflow by hand on the branch with a test repeated (Actions → CI → Run workflow), or ask Claude to; `--repeat-each 10 -g "<test name>"` is the command it uses (in CI only). A test that passes only on a retry is a bug to fix before the merge.

### Add a page's flow (every page phase, from phase 30)
1. Add the page's states to `web/e2e/support/pages.ts` (its address, a name, how to open each popover or sheet). The accessibility, spoiler, 320 px and 200 % zoom sweeps then cover it at once.
2. Add a flow file in `web/e2e/flows/` for what the page does. Made-up names only; check numbers relative to before ("went up by 3"); never finish Volume 7 (that moves the reading position); no fixed sleeps, wait for something on screen.
3. An accessibility finding is fixed in the app. Only if it can't be, add an entry to `web/e2e/support/a11y-exceptions.ts` with the reason and the decision, and say so in the phase's notes.
