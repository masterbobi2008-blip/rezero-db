# Re:Zero DB gen 2: instructions for Claude Code

Bobi's personal app for his Re:Zero light-novel reading journey and his side-story ratings, rebuilt from scratch as generation 2: a learning project (TypeScript with React, Go, Python) that stays his everyday reading app. Gen 1 (Blazor Server, .NET 10, MySQL) is finished and lives in its own repository; gen 2 doesn't copy its code.

Each language's code rules live in its folder's own `CLAUDE.md`, added when the language joins: `server/` (Go, phase 2), `web/` (TypeScript and React, phase 11), `tools/move/` (Python, phase 21), `media/` (Python, phase 38), `tools/library/` (Python, phase 38.1), `jobs/` (Python, phase 69).

## Where things are
- `docs/GEN2-DECISIONS.md`: every decision. **It wins over every other file.**
- `ROADMAP.md`: the phase list, approved 9 Dec 2026.
- `docs/spec/`: what gen 1 does, stack-neutral (start with `00-START-HERE.md`); the rules and maths (`03`); the golden checks (`10`) and golden files (`golden/`); the feature catalogue (`FEATURES.md`, `CATALOGUE.md`).
- `docs/gen1-screens/`: screenshots of every gen-1 page (7 Dec 2026; covers blank on purpose).
- `docs/research/`: the research reports and their prompts.
- `docs/phase-notes/`: one file per finished phase (what it built, what changed during it, what to check); they feed the app's "What's new" page (phase 13: run `go run ./server/cmd/whatsnew` after writing a phase's notes and commit its result; details in `server/CLAUDE.md`).
- `docs/switch.md`: the evening of the switch from gen 1 (phase 78), step by step, **done on 1 and 2 Jan 2027** with what went differently; **Bobi ran it**, and `jobs/tests/test_switch.py` rehearses it in CI on made-up data.
- `docs/runbook.md`: how to do things by hand (rebuild the spoiler list, later restore, replace keys, a new laptop).
- `contract/openapi.yaml`: the API's contract, written first (D8 A1, phase 8); Go's API types are generated from it.
- `server/cmd/account`: the admin account's command (phase 12, run by Bobi in his own window; the passphrase is never typed to Claude). `server/`: the Go API, with its code rules in `server/CLAUDE.md` (the rules engine in `server/internal/rules/`, the golden checks and their `/golden` page in `server/internal/golden/`, the views and saves in `server/internal/views/` and `server/internal/saves/` with their dev page `/dev/views` on previews). `api/`: only Vercel's thin entry files (Vercel turns every file there into a function); the code lives elsewhere. `vercel.json`: region (fra1), the web app's build, routing (Go's routes first, then the web app), the static files' security headers, no automatic deploys (CI publishes previews and production). `.golangci.yml`: Go's lint settings and the float ban.
- `docs/go-intro.md`: Go's introduction (phase 2).
- `web/`: the web app (TypeScript, React, Vite), with its code rules in `web/CLAUDE.md` (phase 11; since phase 26 it also holds the offline outbox in `web/src/outbox/` and `web/src/sw/`, and the last copies of a few views in IndexedDB): the client generated from the contract, the one formatting module, the crash panel. Vercel builds it into `web/dist/` and serves it next to the Go API (`vercel.json`). `web/src/design/`: the design tokens (`tokens.ts`, the one source for colours, type and motion in four themes), the CSS and contrast report made from them (`npm run gen:tokens`), the app's fonts, and the token page at `/dev/tokens` (phase 17). `docs/typescript-react-intro.md`: its introduction.
- `db/migrations/`: the database's tables, its logins and its seeds, as numbered goose migrations (phases 6 and 7); `server/cmd/migrate` runs them. `server/internal/store/`: the queries (sqlc, `server/sqlc.yaml`). `server/cmd/fakedata`: the made-up data generator. `.github/scripts/neon.sh`: CI's Neon branches (previews, restore points, clean-up); `.github/scripts/health.sh`: CI's health check after each deploy (phase 8).
- `tools/move/`: the move tool (Python, phase 21): reads gen 1's Excel download and `backup.json` from `data/sealed/gen1/` and loads gen 2's database, with its code rules in `tools/move/CLAUDE.md` (it prints no value, ever; **never open `data/sealed/`**). `docs/move-translation.md`: what happens to each gen-1 table. `docs/python-intro.md`: its introduction. Bobi runs it in his own window (`docs/runbook.md`, "The move"); the login is `rezero_move` (migration 00013; `area_media` added by 00014, phase 22). Phase 22 added the files: covers and the attached file go from the backup zip to a **private Vercel Blob store** (`BLOB_READ_WRITE_TOKEN` in `.env`, never printed; keys `gen1/<purpose>/<sha256>.<ext>`; the move never deletes a blob). The golden app-data checks are a signed-in-only "App data" section on `/golden` (`server/internal/golden/appdata.go`), outside the 487.
- `tools/library/`: the library tool (Python, phase 38.1): cuts the omnibus in `data/sealed/library/` into side-story pieces and checks the full list of side stories against them (`match`, phase 38.2) and makes every story's PDFs in `pdf/`, with their counted pages, notes and credits in `pdf-info/` (`pdf`, phase 38.3), with its code rules in `tools/library/CLAUDE.md`. Bobi runs it in his own window (`docs/runbook.md`, "The library tool"), **and in the run of phases 38.2 to 39.2 Claude may run it too** (see "The run of 27 Dec 2026" below); it prints counts, piece numbers and codes, never a title or a file name from inside a book.
- `media/`: the media service (Python, phase 38): covers and attached files (upload passes, byte checks, thumbnails, delivery after Go says so), with its code rules in `media/CLAUDE.md`; `api/media.py` is its Vercel entry and `api/requirements.txt` is made from its lock. Go keeps the cover rule and links files to stories and volumes. `python -m rezero_media.spines` (phase 39.1) imports real spines from `data/assets/spines/` and `data/assets/spines-ex/` into `dev`, or with `--production` into the live app as `rezero_spines` (migration 00024; `docs/runbook.md`, "Real spines"); **Bobi runs it** (it needs keys).
- `jobs/`: the jobs service (Python, phases 69 to 74.1): the Google Sheet's push and what Pull reads, with its code rules in `jobs/CLAUDE.md`; `api/jobs.py` is its Vercel entry. Go works every value out (`GET /sheet/data`, `server/internal/views/sheet.go`), Python only puts it into its cell; it writes only what the write rule allows, and only the live app writes into a spreadsheet whose title doesn't end with `(gen 2 test)` (phase 78). The tests use a made-up Google (`jobs/tests/fake.py`). The link and the claim are in `sheet.link` (migration 00021), what Pull remembers in the tables of 00022; Pull's rules are Go's (`server/internal/views/pull.go`). How Bobi runs it: `docs/runbook.md`, "The Google Sheet". Since phase 73 it also makes the backups (`rezero_backup` only reads; the private Blob store under `backups/`), the laptop's copies (`backup fetch`) and `Download everything`: `docs/runbook.md`, "Backups"; since phase 74 `backup restore` puts one into an empty database ("Put a backup back"; **Bobi runs it**). Since phase 74.1 `compare` holds gen 1 and gen 2 to each other after a move ("The comparison"; **Bobi runs it**, Claude only on made-up data). **The folder of backups and `data/compare/` are treated like `data/sealed/`.**
- `tools/spoiler-guard/`: the spoiler guard (Go; `scan --dir` also checks the web app's build in CI; `build --names` takes the names the app's reveal rules hide and show, phase 23). `.githooks/`: the hooks that run it.
- `server/cmd/reference` and `server/internal/reference/`: the reference loader (Go, phase 23): `load` adds only the master lists' and research files' missing names and chapter maps, `guard-names` writes the spoiler guard's names file, `leakcheck` searches every view built from the real data for hidden phrases. It signs in as the insert-only login `rezero_ref` (migration 00015, `REF_DATABASE_URL`), **Bobi runs it in his own window** (`docs/runbook.md`, "The reference loader"); it prints counts, codes and row numbers only, never a value. Its files stay in `data/sealed/`: **never open them**.
- `server/cmd/library` and `server/internal/library/`: the story library's importer (Go, phase 39.2): reads the library tool's `list.json`, `pdf-info/` and `drive-links.csv` from `data/sealed/library/` and adds what is new to the four library tables. It signs in as the insert-only login `rezero_library` (migration 00018, `LIBRARY_DATABASE_URL`), **Bobi runs it in his own window** (`docs/runbook.md`, "The story library"); it prints counts, story numbers and codes only.
- `data/` (never committed): `sealed/` (later-volume names, see below), `assets/` (photos, fonts), `guard/` (the guard's salted hash list).

## Spoilers: the most important rule
- Bobi has finished **Volume 6** and not started Volume 7 (as of 9 Dec 2026). If unsure where he is now, ask.
- You know the whole series; he doesn't. **Never write names, events, places, abilities, relationships or summaries from later volumes**: not in chat, code, comments, tests, sample data, file names, branch names or commit messages. Test and sample data use made-up names.
- **Never open, print, search or summarise anything in `data/sealed/`** (gen 1's master lists, research files, data snapshot and backups). Scripts that read them print only counts and IDs, never names or titles, and Bobi runs them himself: your file tools and shell are blocked there. Searches over the whole repository must leave `data/` out.
- **Never open the story library either** (D18): the omnibus, Bobi's side story folder, the pieces cut from the omnibus, the full list of side stories, the matches and the PDFs, wherever they are. File names and tables of contents hold later stories' titles, so don't list them. The scripts for them (phases 38.1 to 38.3) print counts only, and Bobi runs them (one exception: "The run of 27 Dec 2026" below).
- **The spoiler guard** checks every commit (files, file names, the message) on the laptop and in CI. Never skip it (`--no-verify` is forbidden), never weaken it, never dodge a match by misspelling or splitting a name. If it blocks, rewrite the line; an allowlist entry is only for an ordinary English word used in its ordinary sense (see `tools/spoiler-guard/README.md`). Don't try to work out which name a match ID is.
- Designs can spoil (a colour or symbol tied to something not met yet). No official artwork is ever copied.
- If you're unsure whether something is a spoiler, leave it out and ask.

## How a phase works
- **One phase = one Claude Code session = one branch = one squashed commit**, built exactly as its `ROADMAP.md` entry says (design phases from 35 on ship no code, see below). Phase numbers never shift; a split or insert gets a decimal (1.1, 12.1…), and the app's version follows the last finished phase that shipped code (0.1.1 after phase 1.1; the switch from gen 1 makes it 1.0).
- Branch names: `phase-N` (for example `phase-2`, `phase-1-1`). CI must be green; Vercel builds a preview of every branch; Bobi checks it on the laptop and the phone; then it is squash-merged into `main`, and CI publishes `main` to production.
- **Design phases (from 35 on, D18) end at the picks and the prototype in `docs/design/`:** no app code, branch, preview or version. The build phase commits those files, builds the page once on real data, and stops for Bobi's look on localhost before the server part.
- **Two lanes:** a design chat may run while you build. It only writes in `docs/design/`; leave its unfinished files alone. Never start a second build.
- Mid-phase choices are recorded under "Changed during phase N" in that phase's notes. Bugs found while building go to their own chat.
- A phase ends with a short plain-words report: what was built, what to check (exact steps or commands), and anything left over.
- Commit messages: `Phase N: <what it built>`, plus the phase's notes in short. Ask before any push, merge, or change to GitHub, Vercel or Neon settings.
- Each language gets a short introduction in `docs/` when it joins (D2: Bobi learns as it goes).

## The run of 27 Dec 2026 (phases 38.2 to 39.2)
Bobi approved this for that run only, on the branch `phase-38-2-to-39-2`; afterwards the ordinary rules hold again. Its log is `docs/phase-notes/run-38-2-to-39-2.md`.
- **One branch and one pull request for all five phases,** one main commit per phase plus small fix commits. Claude commits and pushes to that branch without asking. **Never merge, never push to `main`, never force-push, never touch production, Vercel or Neon settings.**
- **Claude may run the library tool on the real files,** only as `uv run --locked --project tools/library library <command>`. It prints counts, numbers and codes. `data/sealed/` is still never opened, listed, printed or searched in any other way; a failure on real data is debugged with made-up data and the error code only.
- **That tool may also read story names and page counts, and nothing else, from gen 1's backup** in `data/sealed/gen1/`.
- **New modules:** pypdf (and Pillow if needed) for the library tool only; the font Liberation Serif (SIL OFL) in `data/assets/fonts/`. The 7-day wait holds.
- **The web** is for technical questions and for the spines (39.1). Never search it for stories, titles or characters, never open a translation site, never get past a login, paywall, CAPTCHA or block.
- **Small choices** take the safest option and are written down in the log. Stop only for a spoiler risk, possible data loss, a password or money.
- The spoiler guard, the leak check and the tests are never skipped or weakened.

## The run of 28 Dec 2026 (phases 41, 45 and 43)
Bobi approved this for that run only, on the branch `phase-41-45-43`; afterwards the ordinary rules hold again. Its log is `docs/phase-notes/run-41-45-43.md`.
- **Three phases in one run, in this order:** 41 (Rankings), 45 (Volumes), 43 (Reading Queue). One branch and one pull request, one main commit per phase plus small fix commits. It is an exception to "one phase per session" and to "Bobi checks the look on localhost before the server part".
- **One phase at a time,** finished completely, pushed, and green in CI before the next one starts. One finished phase is better than three half ones; the branch is never left red.
- Claude commits and pushes to that branch without asking. **Never merge, never push to `main`, never force-push, never publish to production.**
- **The picks files win over the prototypes,** and `docs/spec/03-rules-and-maths.md` wins on every number.
- **Small choices** take the safest option that is easy to change and are written down in the log. After three real tries a stuck part stays an honest "Comes later" or its error state. A refused permission is not tried again or worked around.
- `data/sealed/` stays closed, the library tool's exception of 27 Dec 2026 included. Gen 1, the Google Sheet and Google Drive are not touched; real data on `dev` is not deleted or reloaded; new migrations only add.
- No test, golden check, leak check or spoiler guard is weakened, skipped or deleted. A new package only if the phase can't be done without it, free, and written down.
- "Fill in pages" stays a stand-in until phase 47; ranges and the pace slider stay for phase 83.

## The run of 28 Dec 2026, evening (phases 47, 49, 50 and 52)
Bobi approved this for that run only, on the branch `phase-47-49-50-52`; afterwards the ordinary rules hold again. Its log is `docs/phase-notes/run-47-49-50-52.md`: **after a break or a compacted context, read it first and carry on from there** (also when he only writes "continue").
- **Four phases in one run, in this order:** 47 (Chapter map editor), 49 and 50 (Journey), 52 (Stats). One branch and one pull request, one main commit per phase plus small fix commits. An exception to "one phase per session" and to "Bobi checks the look on localhost before the server part".
- **One phase at a time,** finished completely, pushed, and green in CI before the next one starts. No question to Bobi and no stop between phases.
- Claude commits and pushes to that branch and opens its pull request without asking. **Never merge, never push to `main`, never force-push, never delete a branch, never touch production or the repository's, Vercel's or Neon's settings.**
- **What wins:** Bobi's answers in the log, `docs/spec/` for every number and rule, the picks files for look and words, then the prototypes (their code is never copied).
- **No migration and nothing written on `dev`;** only the test and preview branches with made-up data. No new package, no new account, nothing that costs money.
- `data/sealed/` stays closed, the library tool included.
- **Small choices** take the safest option that is easy to change and are written down in the log. After three different real tries a stuck part becomes a plain "Comes later". A refused permission is not worked around.
- No test, golden check, leak check, accessibility check or spoiler guard is weakened, skipped or deleted. A browser check that fails at random may run once more, and that is written down.
- Pages Bobi already approved change only where the picks or his prompt say so.

## The run of 28 Dec 2026, night (phases 52.1, 54, 56 and 58)
Bobi approved this for that run only, on the branch `phase-52-1-54-56-58`; afterwards the ordinary rules hold again. Its log is `docs/phase-notes/run-52-1-54-56-58.md`: **after a break or a compacted context, read it first and carry on from there** (also when he only writes "continue").
- **Four phases in one run, in this order:** 52.1 (menus and tabs for Reading and Explore), 54 (Characters), 56 (Locations), 58 (Camps). One branch and one pull request, one main commit per phase plus small fix commits. An exception to "one phase per session" and to "Bobi checks the look on localhost before the server part".
- **One phase at a time,** finished completely, pushed, and green in CI before the next one starts. The branch is never left red. No question to Bobi and no stop between phases.
- Claude commits and pushes to that branch and opens its pull request without asking. **Never merge, never push to `main`, never force-push, never delete a branch, never publish to production, never change settings on GitHub, Vercel or Neon.**
- **What wins:** the spoiler rules, then `docs/spec/` for every number and rule, then "Settled before the run" in the log, then the picks files, then the prototypes (their code is never copied).
- **Nothing is written to Bobi's real data on `dev`:** adding, renaming, other names, hiding and merging are tried only on the test and preview databases with made-up data, because a merge can't be undone.
- **No migration, no new package, no new account, nothing that costs money.** A part that can't be done without one is written down and stays a plain "Comes later".
- `data/sealed/` stays closed, the library tool included.
- **Small choices** take the safest option that is easy to change and are written down in the log. After three different real tries a stuck part becomes a plain "Comes later". A refused permission is not worked around. Stop only for a spoiler risk, possible data loss, a password or money.
- No test, golden check, leak check, accessibility check or spoiler guard is weakened, skipped or deleted.
- Pages Bobi already approved change only by the tabs above their title and the room they need.

## The run of 29 Dec 2026 (phases 60, 61, 63, 65, 66 and 68)
Bobi approved this for that run only, on the branch `phase-60-61-63-65-66-68`; afterwards the ordinary rules hold again. Its log is `docs/phase-notes/run-60-61-63-65-66-68.md`: **after a break or a compacted context, read it first and carry on from there** (also when he only writes "continue").
- **Six phases in one run, in this order:** 60 and 61 (Rubric), 63 (the page of a single version), 65 and 66 (How it's calculated and the info icons), 68 (Settings). One branch and one pull request, one main commit per phase plus small fix commits. An exception to "one phase per session" and to "Bobi checks the look on localhost before the server part".
- **One phase at a time,** finished completely, pushed, and green in CI before the next one starts. The branch is never left red. No question to Bobi and no stop between phases.
- Claude commits and pushes to that branch and opens its pull request without asking. **Never merge, never push to `main`, never force-push, never delete a branch, never publish to production, never change settings on GitHub, Vercel or Neon.**
- **What wins:** the spoiler rules, then `docs/spec/` for every number and rule, then "Settled before the run" in the log, then the picks files, then the prototypes (their code is never copied).
- **One migration, and it only adds** (the rubric parts' items and notes). CI runs it on the test and preview branches; **Claude never runs it on `dev`**, the closing message gives Bobi the command.
- **Nothing is written to Bobi's real data on `dev`:** Drafts, editing parts, Make Current, deleting and rating with a Draft are tried only on the test and preview databases with made-up data.
- **No new package, no new account, nothing that costs money.** A part that can't be done without one is written down and stays a plain "Comes later".
- `data/sealed/` stays closed, the library tool included.
- **Small choices** take the safest option that is easy to change and are written down in the log. After three different real tries a stuck part becomes a plain "Comes later". A refused permission is not worked around. Stop only for a spoiler risk, possible data loss, a password or money.
- No test, golden check, leak check, accessibility check or spoiler guard is weakened, skipped or deleted.
- Pages Bobi already approved change only where the log says so: the info icons, the text size, and the fix for the dark box on Stats.

## The run of 29 Dec 2026, night (phases 69, 70, 71 and 72)
Bobi approved this for that run only, on the branch `phase-69-70-71-72`; afterwards the ordinary rules hold again. Its log is `docs/phase-notes/run-69-70-71-72.md`: **after a break or a compacted context, read it first and carry on from there** (also when he only writes "continue").
- **Four phases in one run, in this order:** 69, 70, 71, 72. One branch and one pull request, one main commit per phase plus small fix commits.
- **One phase at a time,** finished completely, pushed, and green in CI before the next one starts. The branch is never left red. No question to Bobi and no stop between phases.
- Claude commits and pushes to that branch and opens its pull request without asking. **Never merge, never push to `main`, never force-push, never delete a branch, never publish to production, never change settings on GitHub, Vercel, Neon or Google.**
- **Nothing talks to Google, and no key is asked for, looked for or made.** Everything runs against the fake sheet.
- **What wins** is listed in the log.
- **Migrations only add,** and Claude never runs one on `dev`. Nothing is written to Bobi's real data on `dev`.
- **New modules:** only `google-auth` with what it needs, and `requests`. No new account, nothing that costs money.
- `data/sealed/` stays closed. The spreadsheet's ID and any key never go into a file, a commit, a log or the chat.
- **Small choices** take the safest option that is easy to change and are written down in the log. After three different real tries a stuck part becomes a plain `Later`. A refused permission is not worked around. Stop only for a spoiler risk, possible data loss, a password or money.
- No test, golden check, leak check, accessibility check or spoiler guard is weakened, skipped or deleted.

## The run of 30 Dec 2026, night (phases 72.1, 73, 74 and 74.1)
Bobi approved this for that run only, on the branch `phase-72-1-73-74-74-1`; afterwards the ordinary rules hold again. Its log is `docs/phase-notes/run-72-1-73-74-74-1.md`: **after a break or a compacted context, read it first and carry on from there** (also when he only writes "continue").
- **In this order:** 72.1, 73, 74, 74.1, then the list for phase 75. One branch and one pull request, one main commit per phase plus small fix commits.
- **One phase at a time,** finished completely, pushed, and green in CI before the next one starts. The branch is never left red. No question to Bobi and no stop between phases.
- Claude commits and pushes to that branch and opens its pull request without asking. **Never merge, never push to `main`, never force-push, never delete a branch, never publish to production, never change settings on GitHub, Vercel, Neon, Google or Windows.**
- **Nothing talks to Google.** No Drive code at all.
- **What wins** is listed in the log.
- **Migrations only add,** and Claude never runs one on `dev`. Backups, restores, moves and comparisons are tried only on made-up data in the test and preview databases. Nothing is read from or written to Bobi's real data.
- **New in `jobs/`:** only `openpyxl` and `psycopg`. No new account, nothing that costs money.
- `data/sealed/`, `data/compare/` and the folder of backups stay closed. No key, address or ID goes into a file, a commit, a log or the chat.
- **Small choices** take the safest option that is easy to change and are written down in the log. After three different real tries a stuck part becomes a plain `Later`. A refused permission is not worked around. Stop only for a spoiler risk, possible data loss, a password or money.
- No test, golden check, leak check, accessibility check or spoiler guard is weakened, skipped or deleted.

## Other rules
- **No secrets in any file.** Keys, passwords and connection strings go in `.env` (never committed), Vercel's settings or GitHub secrets. Never print a secret's value.
- **Free only.** Flag anything that could cost money before using it.
- **Public repository.** Nothing in `data/` or `.env` is ever committed.
- **Discussion first.** For anything not settled in `GEN2-DECISIONS.md`, give 2 or 3 options with a recommendation and wait for Bobi's choice.
- Bobi often dictates by voice: work out garbled words from context, or ask. He prefers short discussions once a plan is decided.
- He checks by using the app, not by reading code: explain in plain words and give exact commands to copy (PowerShell).
- The laptop: Windows 11, PowerShell, 16 GB RAM. No Docker Desktop, no WSL2, no local Postgres. Start Claude Code from the repository's root folder. LF line endings everywhere (`.gitattributes`).
- English UI, a decimal point (5.08), dates as "28 Nov 2026".
