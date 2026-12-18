# Re:Zero DB gen 2: decisions

Everything decided for gen 2 so far. **This file wins over every other project file.** Nothing in `00`–`12` is a decision unless it is repeated here.

Last updated: 12 Dec 2026 (phase 12: one admin account made by a laptop command, argon2id, revocable sessions behind a `__Host-` cookie, a slow-down counted in Postgres, one plain 401 from every locked route, the sign-in and account pages, D8, D11, D13). Earlier: 12 Dec 2026 (phase 11: the web app's skeleton with TypeScript 6.0.3, npm with a 7-day wait for new releases, crash reports under an ID the browser makes, closed on production until sign-in, Home's locked message on production, Vercel building the app next to the Go API, and React Aria Components as the headless library, D11; the built web app in the leak scan, D8). Earlier: 11 Dec 2026 (phase 10: the leak and contract tests, with Schemathesis in CI's runner, oasdiff's breaking-change check with an allow list emptied every phase, the differential test inside a rolled-back transaction, planted leaks in test files only, and `private, no-store` on every answer, D8). Earlier: 11 Dec 2026 (phase 9: the first views through `reveal`, a dev page on previews filled with made-up data, two saves with versions and the change log, the new routes closed on production until sign-in, previews answer half-typed input with 200, D8). Earlier: 11 Dec 2026 (phase 8: the contract in OpenAPI 3.1 with oapi-codegen v2.9.0, no error ID on not-found answers, the log's clean-up on write, D8; check before promoting and roll back, migrations only add, finding an error ID, D13). Earlier: 10 Dec 2026 (phase 7: seeds as migrations, one login per part over a rights group per area, sqlc v1.31.1, D6). Earlier: 10 Dec 2026 (phase 6: the schema's nine fits, D6; previews published by CI with their own Neon branch, D6 DB2, D12 S3). Earlier: 10 Dec 2026 (phase 5: the reveal rules' gaps settled, D6, and no counts of unmet names, D8). Earlier: 9 Dec 2026 (phase 4: the queue's running total of days is one division, D7 R1). Earlier: 9 Dec 2026 (phase 3: the shared `calendar` helper, D7). Earlier: 9 Dec 2026 (phase 2: the golden-check page also on production, D12 S3). Earlier: 9 Dec 2026 (pillar 13 settled: the phase list approved as `ROADMAP.md`, D17). Earlier on 9 Dec 2026: phase 0 finished (see "Phase 0 record" below). Before that, 8 Dec 2026 (planning chat 1: pillars 1–12 settled; pillar 13's draft phase list written, awaiting Bobi's approval).

## Checklist

| # | Pillar | Status |
| --- | --- | --- |
| 1 | **Structure:** the parts, their jobs, how they connect, where they run; which apps, where the maths runs, the spoiler boundary | **Settled** (D5) |
| 2 | **Database layer:** data model, file storage, master lists and research files, moving gen-1 data, the point where gen 2 replaces gen 1 | **Settled** (D6) |
| 3 | **Rules engine:** Go package, exact decimals, golden tests | **Settled** (D7) |
| 4 | **API layer:** style, contract, generated types, spoiler filtering, sign-in (admin, services), error IDs, live updates | **Settled** (D8) |
| 5 | **Workers:** scheduled jobs, backups (frequency and destination), covers, the Google Sheet (keep, change or drop) and how its push is triggered | **Settled** (D9) |
| 6 | **Sync layer** (only for later offline apps): conflicts, pairing devices, what each device holds | **Settled** (D15) |
| 7 | **Design direction** | **Settled** (D10 general, D16 character and location pages) |
| 8 | **Web front end** | **Settled** (D11) |
| 9 | **Native apps** (later, optional) | **Settled** (D15) |
| 10 | **Safety net and workflow:** tests per service, contract tests, CI, repo layout, how Claude Code works across languages, how each phase is checked | **Settled** (D12) |
| 11 | **Operations:** dev setup, logs, crashes, hosting details, regions, phone access | **Settled** (D13) |
| 12 | **Product and features:** what carries over, Bobi's new ideas, the catalogue walk (in / later / out, with phase) | **Settled** (D14) |
| 13 | **Phase list** | **Settled** 9 Dec 2026 (D17, `ROADMAP.md`) |

### Research runs
Bobi runs them with Claude's Research feature, in separate chats. Claude writes each prompt when it is due; every prompt carries the free, no-spoiler and no-official-art rules. Prompts are kept in the repo under `docs/research/`.

| Run | Topics in `12-research-ideas.md` | Needed before | Status |
| --- | --- | --- | --- |
| R1 | 1 + 2: language combinations, career value, running for free | — | Not needed: languages chosen (D5) |
| R2 | 3 + 4: native apps, sync | Pillars 6 and 9 | **Done** 8 Dec 2026: "Native Apps and Offline Sync for a Single-User Reading Journal" (used in D15) |
| R3 | 9: one-of-a-kind character and location pages | Pillar 7 (that part) | **Done** 8 Dec 2026: "One-of-a-Kind Character and Location Pages" |
| R4 | 5 + 6: habits and forecasts, recaps | Pillar 12 | **Done** 8 Dec 2026: "Reading Journal Improvements: Guilt-Free Streaks, Range Forecasts and Wrapped Recaps" |
| R5 | 7 + 8: spoiler-gated info, publication tracker | Pillar 12 | **Done** 8 Dec 2026: "Spoiler-Gated Companion Data and a Light-Novel Release Tracker" (used in the 8 Dec revisions) |

The four reports are spoiler-free and go in the repo's `docs/research/` with their prompts. Order note (8 Dec 2026): pillar 7's second part (character and location pages) comes next, then pillar 12 (batch 5 with the research, and batches 2–4), then pillar 13.

### Phase 0 record (done 9 Dec 2026)
| Step | Result |
| --- | --- |
| 0.1 Accounts | GitHub repository `masterbobi2008-blip/rezero-db` (public, personal account, empty); Vercel Hobby signed in with GitHub; Neon Free, project `rezero-db`, **AWS Europe Central 1 (Frankfurt), PostgreSQL 18.7**; Drive API enabled in gen 1's Google Cloud project. No card asked anywhere. Android "limited distribution" account **deferred** (see Deadlines). |
| 0.2 Tools | Git 2.56.1, Go 1.27.4, Node.js 26.14.0 LTS, pnpm 12.26.0, Python 3.15.2, uv 0.13.13, GitHub CLI 2.106.1 (signed in), Vercel CLI 68.9.0 (signed in), VS Code 1.149.0 with the Go, Python, ESLint, Prettier and Tailwind CSS IntelliSense extensions, Claude Code (VS Code extension). PowerShell execution policy set to RemoteSigned for the current user (npm's script was blocked). |
| 0.3 Folder | `C:\dev\rezero-db`: `git init` on `main`, remote `origin` added, **0 commits**; the repository's own git email is GitHub's private noreply address. `docs/spec` 15 files, `docs/spec/golden` 4, `docs/gen1-screens` 39, `data/assets` 37, `data/sealed/reference` 15, `data/sealed/data` 9. `git status` lists neither `data/` nor `.env`; Claude Code's Read tool and shell are both blocked from `data/sealed`. |
| 0.4 Sheet and backups | Test copy "Re:Zero master database (gen 2 test)" shared with gen 1's service account as Editor; Drive folder "Re:Zero DB gen 2 backups" created, not shared (backups sign in as Bobi, W3). |

## Decided

### D1. How the planning goes (7 Dec 2026)
- Structure first (the parts and how they connect), then each layer's purpose and contents, in the checklist's order. Product and the feature walk come near the end; the goals in D2 are the inputs to pillar 1.
- Each decision: 2 or 3 real options with trade-offs (cost, what Bobi learns, how hard, fit with the rules in `03`) and a recommendation; Bobi chooses.
- After each pillar, or when several decisions pile up, Claude gives the full updated `GEN2-DECISIONS.md`; Bobi uploads it in place of the old copy. A new planning chat starts from this file.

### D2. Goals (7 Dec 2026)
- Gen 2 is a learning project on purpose: a project big enough to experience modern full-stack development and modern infrastructure, well beyond what Bobi has built before. Not only for fun: also for career and uni.
- It stays Bobi's everyday reading app: gen 1's domain, rules and data carry over.
- Bobi expects to be out of his depth at times and keeps going. Claude does much of the heavy lifting and explains each new language and tool briefly when it joins.

### D3. Languages (7 Dec 2026, made concrete in D5)
- Bobi's stack so far: C#, HTML, CSS. Gen 2 moves away from C#.
- Gen 2 uses **TypeScript with React, Go and Python** (D5). Java was on the first list and was dropped in pillar 1: it doesn't fit free hosting without a card, and Go takes its role as the typed, compiled back-end language.

### D4. Devices (7 Dec 2026)
- Bobi uses the app on two devices: his **laptop** and his **phone** (Samsung Galaxy S26, Android).
- There is no desktop PC and no always-on computer. Where the gen-1 files say "the PC", they mean the laptop.
- The laptop is **not** a server: Bobi rejected it (it gets slow as more is added). Gen 1's hosting plan (phases 40–41) doesn't carry over.

### D5. Structure (pillar 1, settled 7 Dec 2026)

#### Where it runs (S1)
- **Vercel, Hobby plan** (free, no card, never converts to paid; non-commercial personal use) runs the web app and all back-end code as serverless functions, deployed from GitHub.
- **Neon, Free plan** (free, no card, permanent) runs **PostgreSQL**. Going over a free limit blocks writes instead of billing.
- **Files** (covers, attached PDFs): **Vercel Blob** is the working choice, to confirm in pillar 2. Hobby includes 1 GB of storage, 10 GB of data transfer, 10,000 simple and 2,000 advanced operations a month; over a limit, Blob is locked for 30 days instead of billing. Dashboard browsing counts as operations.
- Nothing in this setup can charge money. Functions and the database go in the same European region (pillar 11).
- The app is on the public internet. One admin account (Bobi), no sign-up page; how sign-in works is pillar 4.
- Rejected: the laptop as server; InfinityFree (PHP only, and its browser check blocks API calls); Oracle Always Free (needs a card check; it stays the **fallback** if the free plans change); Northflank, Koyeb, Fly.io (card required); Render (sleeps when idle, free database expires after 30 days); Google's free VM (US only, too small).

#### Apps (S2)
- **One React web app**, installable on the laptop and the phone (a PWA).
- The API is the only way in, so **Android and desktop apps can be added later** through the same API (pillar 9, after R2).

#### Parts and languages (S3): the middle shape
| Part | Language | Job |
| --- | --- | --- |
| Web app | TypeScript + React | Everything Bobi sees. Talks only to the API |
| API | **Go** | The core back end. Owns the database, applies the spoiler rules, contains the rules engine. One service with walled-off modules (journey, ratings, catalogue, and so on) |
| Rules engine | Go (a package inside the API) | Pure functions, no I/O, proven against the golden files. Exact decimals with `shopspring/decimal`; `float64` banned in it by a linter rule |
| Media service | **Python** | Covers and attached files: issues upload tokens, checks files (type, size, pixel size), makes thumbnails, delivers files. Files go from the browser straight to storage (functions refuse bodies over 4.5 MB) |
| Scheduled jobs | **Python** | Backups, the sheet push (if kept), cover import; later stats, recaps, a publication tracker |
| Database | PostgreSQL on Neon | Every row, hidden ones included |
| File store | Vercel Blob (to confirm, pillar 2) | Covers and attachments |

- Not microservices: the core data stays in one API. The media service is the one part split off, at a natural seam.
- **Languages join one at a time:** Go first (the rules engine against the golden files), then React, then Python.

#### Where the maths runs (S4)
- **Only on the server**, in the Go rules engine. The web app shows what the API sends. Live previews (the "Yield + Craft = Score" line while typing, "24 / 197 after this") come from a small preview request.
- The golden files are plain TSV, so a second implementation stays possible later if an offline app needs one.

#### The spoiler boundary (S5): strict (revised 8 Dec 2026)
- Hidden data (unmet names, hidden chapter titles, covers not reached) lives only in the database and inside the API, the media service and the jobs.
- **Everything the API sends is filtered**, to the web app and to any later app. The Python parts get their data from the API's filtered views, so the met rule exists once, in Go. Backups are full copies that are never opened (as in gen 1).
- **No device ever holds hidden data.** Later offline apps get a filtered copy through our own sync; newly revealed rows arrive on the next sync after the page that unlocks them is logged (D15). *Changed 8 Dec 2026 (V2): the "later exception" for offline apps is dropped, because R2 and R5 showed filtered sync is simple with our own sync.*

#### Downsides accepted with this structure (7 Dec 2026)
1. **Three languages at once** (plus SQL, CI and cloud setup). Answer: one language at a time; tests as the safety net.
2. **Nothing is always on.** Hobby scheduled jobs run at most once a day (timing within the hour). The sheet push after each save needs another trigger (pillar 5). Live page reloads when something is logged elsewhere become a refresh when Bobi returns to a page. Backups go to outside storage. Bobi: backups as rare as every two weeks would be acceptable (daily costs nothing; decided in pillar 5).
3. **Big files can't pass through functions** (4.5 MB request and response limit). Uploads go from the browser straight to storage with a token the media service issues. Bobi's files: most side-story PDFs are a few KB to 1 MB; the largest seen is about 16 MB (text and a few images). Gen 1's limit was 100 MB per file.
4. **The API is public:** the admin sign-in is the lock (no sign-up, passkey or two-step code, slowed-down repeated logins, security headers, sign-in tests in CI).
5. **Wake-up delays** after idle time (cold functions; Neon sleeps after 5 quiet minutes).
6. **More moving parts:** three deployable pieces plus the web app; the jobs and the media service need their own credentials for the API; a contract change can touch three languages. Answer: contract-first API, generated types, contract tests.
7. **Free plans can change.** Answer: standard tools, backups kept outside Neon, Vercel-only features behind small interfaces, Oracle as the fallback.
8. **Smaller:** Go's `float64` trap; more code per endpoint in Go; fewer Go-on-Vercel examples; the repo stays under Bobi's personal GitHub account (Hobby can't link repos owned by an organization).
9. **The laptop is slow:** develop against a Neon branch (a free copy of the database) instead of a local Postgres; Docker runs in CI, not on the laptop.

### D6. Database layer (pillar 2, settled 7 Dec 2026)

#### DB1. The data model is rebuilt from the ground up (a redesigned relational model)
- Bobi: gen 2 starts from zero here too, so it feels like its own app. What stays: **every fact gen 1 stores** (`02`), **every rule in `03`** (the golden files check rules, not tables), and the principle **"store decisions and observations, calculate everything else"**.
- **IDs: UUIDv4** (fully random) for every stored row; a device can still create rows offline without clashes. UUIDv7 only for things that are never hidden: outbox operation IDs, log entries, job runs. *Changed 8 Dec 2026 (V1): was UUIDv7 everywhere. R5 lists time-ordered IDs as a leak: a v7 ID carries its creation time, and the master lists are loaded in volume order.*
- **Every editable row** has created at, updated at (UTC) and a version number (edit-conflict protection, change history, later sync).
- **Postgres types:** exact `numeric` for every decimal (`numeric(5,2)` for rating values); `date` for day-only dates; `timestamptz` (UTC) for times; statuses as readable text with a check on the allowed values; `snake_case` names.
- **Areas (schemas):** `core` (the Go API), `media` (the media service), `ops` (job log); later `sheet` (pillar 5, if the sheet stays) and `auth` (pillar 4). Each part's database login can touch only its own area. The Python jobs have none: they go through the API.
- **Each entry is its own work** (Bobi: an absolute must; the library will grow to about 363 entries). Short-story collections, compendiums and other books are **publications** only: they hold the cover, edition and release date for the works inside them, and are never logged, rated or queued. An entry with no book (web novel, shop special) simply has no publication.

Tables:

| Group | Table | Holds |
| --- | --- | --- |
| Story world (seeded) | `arc` | Number 1–10, name |
| | `story_period` | Name, sort key, kind (prequel, arc, interlude, IF route) |
| | `source_type` | The 13 source kinds, one list for works and publications (replaces gen 1's "source type" and "source book kind") |
| What you read | `work` | Anything read: kind (main volume, side story, other), title, pages, first text page, publication, notes. Gen 1's typed titles ("Something else" sessions, custom queue items) become works of kind *other* |
| | `main_volume` | Volume-only facts: number 1–46, arc. Its state (finished or not) comes from the log, as in gen 1 |
| | `side_story` | Entry-only facts: status, banner arc and sort key, story period, placement ("after Volume N"), safe-after, manual read-after override, camp, focus note, rating note, confirmed at, own cover (used only when its book has none) |
| | `publication` | A book or product: name (spoiler-free), source type, number, "came with Volume N", release date, edition, cover. Each main volume has one for its cover and edition |
| People, places, camps | `entity` | Kind (character, location, camp), name (unique ignoring case), first volume, visibility (auto, met, hidden), from master list. The five camps are seeded; gen 1's typed "Other" camps become camp entities |
| | `entity_alias` | One row per alias (gen 1: comma-separated text) |
| | `work_entity` | Who and what appears in a work: role (main or supporting), order |
| Ratings | `rubric_version` | Code, name, status (exactly one Current, enforced by the database), decimals, formula, definition text, introduced on |
| | `rubric_component` | Version, code, name, min, max, role, definition, order |
| | `rating` | One per work and version: rated on, note |
| | `rating_value` | One per rating and component: exact value |
| Reading | `reading_session` | Date, work, page from and to, re-read yes/no, estimated, note. Mainline vs side content comes from the work (gen 1 stored a "kind") |
| | `queue_entry` | Work, sort key with gaps (moving an item changes one row; gen 1's two-pass renumbering goes away), heading (gen 1's "bridge label"), pages override, note |
| Chapters | `chapter_map` | One per work: "track chapters", research key; "parked" maps have no work yet |
| | `chapter_part` | Position, kind, number, label, title, start page (ends are calculated) |
| Files | `media.file` | Owned by the media service: storage key, purpose (cover or attachment), original name, type, size, checksum, pixel size |
| | `work_attachment` | Which files belong to which work (any work, not only side stories) |
| Bookkeeping | `settings` | One row: journey start date, planning pace, stats from day, list density, date format, show all covers, English volumes released. Dropped: the duplicate "current rubric version" and the Windows folders |
| | `change_log` | Every change: table, row, field, old and new value, when, which device, who (Bobi, a job, the move tool), an ID grouping one save |
| | `ops.job_run` | Every job run (backup, import, sheet push…). Replaces gen 1's sync history, which moves over |

- **The reveal mechanism:** the reveal rules live in **one Go package**. It reads entities' first volumes and visibility, side stories' statuses and placements, the queue and the "show all covers" setting, and decides every name, cover and chapter title the API may send. A publication's cover follows its works; a chapter title follows its work; anything gated added later (a character page's design) gets its own "reveals at volume" field. The rules in `03` are expressed through it, unchanged.
  - *Phase 5 (10 Dec 2026, Bobi's picks where `03` left a gap):* **2a** a story that borrows the cover of the volume its book came with also needs that volume reached; **3a** a book with no stories shows no cover, and a main volume's book follows the volume; **4a** "the next item to read in the queue" (which unlocks a story's chapter titles) is the queue's current item, the first item still counted; **5a** an arc's name shows once its first volume is reached ("Arc 4" before that), a story period's with the arc its number falls in ("Arc 4.5" before that), Prequel and IF route always. Smaller: "started" is Reading, Completed or Dropped everywhere; a name hidden by Bobi is never listed and its aliases never match; a parked chapter map shows no titles until it is attached.
- **Enforced by the database:** pages to ≥ pages from; exactly one Current rubric version; names unique ignoring case; exact decimals; statuses limited to their allowed values. **Enforced by the Go API:** rules that need other rows (a rating value inside its component's range, no session after today in Sofia).
- *Phase 6 (10 Dec 2026, Bobi's picks where D6 and `02` didn't fit):*
  1. All five areas exist from phase 6; D6's tables are built now, the `sheet` and `auth` tables in their own phases (69, 12) and the log table in phase 8.
  2. A side story's **source type** lives on `side_story` (a story with no book still has one).
  3. **Story period names are optional** (unique when present), like arc names: seeds past Bobi's position are structure only.
  4. A **work's title is optional only for main volumes** (shown as "Volume N").
  5. **Exactly one Current rubric version:** a unique index (never two) plus a check when a save finishes (never none, once any version exists).
  6. **Names are unique ignoring case, per kind, among rows not deleted** (a character and a place may share a name; a deleted name can be used again).
  7. Sessions carry **`logged_at`** (when logged, on the device for the outbox): the rules' "order they were logged" within a day; ties by ID.
  8. **The database keeps version numbers and change counters** (a trigger on every synced table): a real change raises the version; every write takes a new counter; a reveal bump moves only the counter, so it never causes a false "changed elsewhere".
  9. **Soft delete first:** deleting a story marks its links deleted in the same save; real deletion (the cascades) only when the Trash is emptied.
  - Also: volumes and arcs are referred to by number; a story's camp must be a camp entity; only characters have a role; only chapters have a number; settings is one row; IDs come from PostgreSQL 18's `uuidv4()` and `uuidv7()`.
- *Phase 7 (10 Dec 2026, Bobi's picks):*
  - **Seeds are migrations (option A)** (`00009`, `00010`), run once per database; afterwards they are Bobi's data, and a fix is a new migration. They hold no name past his position: arcs have no names, story periods past Arc 3 have none (reveal shows "Arc 4", "Arc 4.5"), volumes have no pages yet.
  - **A volume's book** is "Re:Zero Volume N" with source type **"Included with LN volume"** (gen 1 paired that type with a main volume's book; the 13 types stay 13).
  - **Rubric texts:** v3's are seeded from gen 1's Rubric page; v2's own text and its components' definitions start empty, and **the move (phase 21) copies gen 1's exact texts for both**.
  - **For the move (phase 21):** it fills in the seeded rows (volumes by number, rubric versions by code, camps by name, the settings row) instead of making them again; its "empty and reload" keeps the seeds.
  - **Logins (option A):** a no-login rights group per area (`area_core`, `area_media`, `area_ops`, `area_sheet`, `area_auth`: read and write rows, never change a table) and **one login per part**: `rezero_api` (core, ops, sheet, auth) and `rezero_media` (media; its password comes with the media service). The owner only runs migrations. The API may read a file's details (name, type, size, pixel size), never its storage key; a foreign key into `media.file` needs no rights (Postgres checks it as the table owner). Logins are made in a migration with a random password nobody knows (Neon's own role creation would make them admins); Neon then sets each branch's password: CI resets it on every preview branch, so a preview's connection string never opens production.
  - **Production's connection string (P1):** Vercel's `DATABASE_URL` (Production only, a Secret) stays where it is and is switched to `rezero_api` once, after the merge.

#### DB2. How code talks to Postgres, and schema changes
- Go: **sqlc + pgx** (plain SQL, generated typed Go functions). Python media service: **psycopg** with plain SQL. *Phase 7: sqlc v1.31.1 (MIT), run pinned with `go run` (it builds on Windows with no C compiler), generated code committed and checked by `sqlc diff` in CI; no sqlc Cloud. No extra Go module for decimals: a numeric converts exactly to shopspring's decimal.*
- Schema changes: **goose**, numbered plain-SQL files with up and down, **one set for the whole database** (`db/migrations`), run by CI before each deploy.
- **A Neon branch before every schema change** as a restore point (this is the catalogue's DATA-6). Separate Neon branches for laptop development and for tests.
  - *Phase 6 (10 Dec 2026, Bobi chose option A):* **CI manages the branches.** Each push of a `phase-…` branch resets `preview/<branch>` to a copy of production, migrates it and publishes the preview with that branch's address; on `main`, a `restore/…` branch is made only when a migration is pending, then production is migrated and published, merged previews' branches are deleted and the newest 3 restore points kept. Branches: `production`, `dev`, `test`, previews, restore points (Neon Free: 10, the main one included). Every compute is fixed at 0.25 CU. goose's own table stays in `public` (an area's Down would otherwise drop it). Neon's own Vercel integration was turned down (migrations would run inside Vercel's build, its clean-up waits for the next preview, and it writes Vercel's production settings).

#### DB3. Files
- **One private Vercel Blob store** for covers and attachments. Private because the PDFs are copies of the books and the covers are official art: neither may sit at a public address.
- Uploads go from the browser straight to Blob with a token the media service issues (functions refuse bodies over 4.5 MB). Downloads are streamed by the media service, only after the API says the item may be shown (the cover rule).
- Free Hobby allowance: 1 GB storage, 10 GB transfer, 10,000 simple and 2,000 advanced operations a month; over a limit Blob is locked for 30 days, never billed.

#### DB4. Master lists and research files (later-volume names)
- Kept **out of git**, as in gen 1: on the laptop and inside backups.
- A **loader command** reads them and adds only missing names to the database (like gen 1's startup loader). Run on purpose, never at deploy. Tests use made-up names.
- New lists (Volume 10 onward, needed before Bobi reaches them) come from future research runs whose output goes straight into such files, never into a chat.
- *Phase 23 (17 Dec 2026, Bobi's picks 1A 2B 3A 4B 5A 6 7A): the reference loader.* Version 0.23. One migration (`00015`, the login).
  - **1A** Go: `server/cmd/reference` and `server/internal/reference/`, reusing the store, the views' World and the reveal gate, so the met rule exists once. Three commands: `load [--check] [--production]`, `guard-names`, `leakcheck`. Bobi runs them in his own window; Claude never opens `data/sealed/`.
  - **2B** A login of its own, `rezero_ref` (migration 00015, a password nobody knows until Bobi sets one on a branch): it reads `core` and a file's details and **inserts only** `core.entity`, `core.entity_alias`, `core.chapter_map`, `core.chapter_part` and its one `ops.job_run` record. No UPDATE or DELETE anywhere, so "only adds, never overwrites or deletes" is the database's wall. The connection string is `REF_DATABASE_URL`.
  - **3A** A name is missing when no row of its kind, deleted ones included, has it as a name or an alias (case and runs of spaces ignored). A missing name gets visibility `auto`, its first volume, `from_master_list` and its aliases (an empty, repeated or already-used alias is dropped and counted). A row that is there is never touched: differences (an empty or different first volume, a missing alias) are only counted. Only gen 1's two master lists add rows; the research file's character and location sections are compared and counted, not loaded. A first volume must be a number or "Volume N"; anything else stops the run with its row.
  - **4B** Missing chapter maps are added by research key, with their parts. A `volume-N` key attaches to that volume's work if it has no map (track chapters on); every other missing map is parked. Afterwords are left out and a number or label on a part that can't hold one is dropped, as gen 1's import did (phase 29); the report counts both.
  - **5A** `guard-names` writes `data/sealed/reference/guard-names.json` from the database's own reveal rule (names, aliases, chapter titles, map names, arc and period names: hidden and shown), plus the chapter-map research file's texts as hidden. The guard's `build --names` merges it: hidden joins the guarded list, anything also shown is left out (so names met through side stories stop being false alarms). The file must be made for the same position as `--position`. Bobi uploads the new list with the same two `gh secret set` lines.
  - **6** The report (counts only, saved under `data/reference/`) shows per kind the totals before and after, what was added and the differences left alone, how many master-list rows reveal lists though they are later or have no volume, and the listed counts before and after (the App data section's 82 and 19). The loader proves a second plan adds nothing and that reveal lists only the new names whose volume is finished, or it rolls everything back. `leakcheck` builds every data view from the real data and searches each for every hidden phrase, printing only counts, routes and kinds.
  - **7A** Built for production too (`--production` and the typed words `load to production`; no `MOVE_PRODUCTION_HOST` set refuses every load), but run on `dev` only in this phase.
  - **Not in this phase:** first-chapter data (reveal has no first-chapter column or rule), the next lists (phase 92), and any page that shows the names.

#### DB5. Moving gen-1 data
- A **Python move tool**: reads gen 1's Excel download plus the covers and files from a gen-1 backup zip, **translates** everything into the new model, uploads files to Blob, writes to Neon directly. It's an admin tool like a restore, so S5's "Python goes through the API" doesn't apply to it.
- **Re-runnable:** empties gen 2's data and reloads from a fresh backup.
- **Check report:** fact counts against that backup's own `backup.json` (this settles the 22-vs-23 tables question), file counts, then the golden checks through the API.
- If the sheet stays: gen 2's new IDs are written into Sidecontent column X once, at the switch, matched by name (as gen 1's cutover did).
- The full gen-1 → gen-2 translation list is written when the move phase is planned. Its outline: Volume → work + main volume + publication; SideStory → work + side story; SourceBook → publication; Character, Location, camps → entities (aliases split into rows); story links → work entities; ratings as they are; sessions (typed titles → works of kind *other*, ReRead → the re-read flag); queue items (custom titles → *other* works); chapter maps and parts; StoryFile and cover files → media files + attachments; AppSettings → settings; SyncRun → job runs.
- *Phase 21 (15 Dec 2026, Bobi's picks 1A 2A 3A 5a 6a, T1 to T7 all (a)): the move tool, first part.* Python joins; version 0.21. One migration (`00013`, the login).
  - **The translation list** is `docs/move-translation.md` (the rules, the seeds, one row per gen-1 table, T1 to T7, the D8 check). Its column list is the tool's own (`shape.py`); a test keeps the two identical.
  - **T1** arc and story-period names are copied into the seeded rows (reveal's 5a already hides them). **T2** a book takes the source type its stories share, else a fixed table by kind. **T3** a MainVolume book is merged into the seeded "Re:Zero Volume N" book. **T4** a typed "Other" camp becomes a camp entity with visibility `met`. **T5** `logged_at` is gen 1's creation time if its sheet has one, else the session's date at 17:00 UTC plus one second per rank in the day. **T6** SyncRun report texts are never read or moved (`ops.job_run.report` is unfiltered): the report becomes "Moved from gen 1 (sync run N)". **T7** a typed title equal to a story's name stays an *other* work, and is counted.
  - **Layout:** `tools/move/` is its own uv project (Python 3.15, exact `==` pins and `uv.lock`, `exclude-newer = "7 days"`); no `pyproject.toml` at the root, so Vercel never builds Python. Modules: openpyxl, psycopg (binary), pytest, ruff, mypy with types-openpyxl; pip-audit runs only in CI through `uvx`. A new module needs Bobi's OK.
  - **Login and locks:** `rezero_move` (`area_core`, `area_ops`; `area_media` joins in phase 22) with a password nobody knows until Bobi resets it on a branch, so each branch is a wall. Plus the host check (`MOVE_PRODUCTION_HOST`; production needs `--production` and the typed words `move to production`; no setting refuses every run) and the foreign-rows check (anything past the last move's recorded `change_seq_end`, or any non-seed row before a first move). The first real run goes to `dev`; production only deliberately, from phase 22.
  - **Empty and reload** is one transaction: empty the moved data (seeds stay), fill the seeded rows in, insert, recount, compare, and commit only if every count matches. `--check` rolls back. The move writes an `ops.job_run` row (job `move`) and no `core.change_log` rows.
  - **Nothing it prints holds a value:** errors are codes with table, row and column (`MoveError`), database errors are reduced to SQLSTATE and constraint, a crash prints a stage and a class name, the report holds counts only. Tests plant `CANARY#` in every hidden value and in every column the tool never reads, and search everything it prints and writes.
  - **A mismatch (5a)** stops the run before writing, or rolls it back after; the Excel file and `backup.json` disagreeing means the two were taken at different moments.
  - **Files (6a):** `StoryFile` and the three cover columns are counted as "phase 22"; no bytes move in this phase (they move in phase 22, below).
  - **Gen 1's column names** are best guesses until Bobi runs `move inspect` on the real file and shares its output (sheet and column names, counts and cell types only).
- *Phase 22 (15 Dec 2026, Bobi's picks 1A 2A 3A 4A 6A; pick 5 below): the move tool, second part: files and the app-data checks.* Version 0.22. One migration (`00014`, `area_media` for `rezero_move`).
  - **1A** The tool uploads straight to a **private** Vercel Blob store with the standard library only (no new module). The token is `BLOB_READ_WRITE_TOKEN` in `.env`; it is never printed, logged or put in an error (`blob.py`). Blob's REST calls are not an official, documented API (they follow the SDK's), so the first real `run --check` and `run` verify them; `blob.py` is the one file to fix.
  - **2A** Files are reused by checksum. A blob's key is `gen1/<purpose>/<sha256>.<ext>`, so a second run uploads nothing and dev and production share blobs. **The move never deletes or overwrites a blob**; an unused blob is only left behind. It refuses to pass 900 MB of the free 1 GB.
  - **3A** All gen-1 files move, later volumes' covers included, and stay private. What a cover shows is still reveal's job (`VolumeCover`, `StoryCover`); the tool copies the link as it is.
  - **4A** The golden app-data checks are an "App data" section on `/golden`, **shown only to a signed-in visitor** and outside the 487 count (`server/internal/golden/appdata.go`, built from the views' answers only). Doc 10's numbers are the expected values; values that depend on the day (dates, Home's chapter line) are "look" rows to hold against gen 1 on the same day. Doc 10's whole-database chapter-map counts stay out of the page because they count hidden things.
  - **5** Bobi has read nothing since 5–7 Dec 2026, so doc 10's numbers still apply; he will add his progress by hand afterwards.
  - **6A** A missing, unreadable, oversize or wrong-type file stops the run **before any upload or write**. Covers must be PNG, JPEG or WebP (10 MB); the attachment may also be a PDF, EPUB or Word file (100 MB); the type comes from the bytes, never the name.
  - **Rows:** `media.file` (checksum, type, size, pixel size; a cover's `original_name` is `cover.<ext>`), `core.publication.cover_file_id`, `core.side_story.cover_file_id` and `core.work_attachment`. Two names for the same bytes share one row; a merged main-volume book naming two different covers stops the run (`files.cover_conflict`).
  - **Order of a run:** read and check the files, connect and take the three locks, plan, then Blob (list, upload what is missing; `--check` only lists), then the one database transaction. A Blob failure writes nothing; a database failure after an upload keeps the blobs, to be reused.

#### DB6. When gen 2 replaces gen 1: full parity
- **Every gen-1 page is rebuilt** in gen 2 before it takes over. Until then gen 1 stays Bobi's daily app (and keeps pushing to the sheet).
- At the switch: a fresh gen-1 backup → the move → the checks → gen 1 frozen (kept only to look things up) → gen 2 takes over the sheet push (if the sheet stays).

### D7. Rules engine (pillar 3, settled 7 Dec 2026)
- **A pure Go package inside the API:** no database, network or clock. "Today in Sofia" is passed in, so every test gives the same result on any day.
- **Parts:** `scoring`, `journey`, `queue`, `chapters`, `reveal`, and one shared rounding helper. *Phase 3 (9 Dec 2026): a second shared helper, `calendar` (plain dates and Sofia's date, with the built-in time-zone data), because the journey, the queue and the chapters all count days.*
- **Time-zone data is built into the program** (a serverless machine may not have it; a wrong zone gives the wrong journey day around midnight).
- **`float64` is banned in the package** by a linter rule.
- **Everything is calculated on each request** from the rows loaded. No derived number is stored; nothing is rounded in SQL.
- **R1. Decimals: `shopspring/decimal`** (immutable values; `Round` rounds half away from zero, as `03` requires). **Division precision set to 28 digits** to match gen 1's C# `decimal`, because the queue rounds the running total of days up to a whole day; a golden test pins it. *Phase 4 (9 Dec 2026, Bobi chose option 1): the running total is **one division** (pages so far ÷ pace, and a measured pace is kept as pages over days), never a sum of each item's 28-digit days, so a total that is exactly whole stays whole. Example: three 10-page items at 15 a day are 2 days; adding 0.666…7 three times gives 2.000…1 and a third day, as gen 1 most likely did. Each item's own days are still its own division.*
- **R2. Go does all the maths, including the rounding for display.** For a score the API sends the exact value as a string ("5.075"), the displayed value ("5.08") and the score band. React's single formatting module only turns values into text ("28 Nov 2026", "2,032", "1 page"); it never rounds.
- **R3. Tests:** the golden files (copied into the package's test data) and table tests for every named check in `10`, **plus Go's built-in fuzzing** for rules that must always hold: rounding is symmetric (−0.275 → −0.28, 0.275 → 0.28); a score always lands between 0 and 10; a streak is never negative; reordering the queue never changes its overall finish date.

### D8. API layer (pillar 4, settled 7 Dec 2026)
- **A1. REST with an OpenAPI contract, written first.** One contract file in the repo is the source of truth: Go's server interfaces and types are generated from it with `oapi-codegen`; the TypeScript client (tool chosen in pillar 8) and the Python client are generated from the same file.
- **A2. Views for reading, resources for writing.** Each page gets one ready-made view (`/views/home`, `/views/journey`, `/views/side-content`…) with every number already worked out and filtered. Saves go to resources (`POST /sessions`, `PATCH /works/{id}`…). One request per page also means fewer wake-ups on serverless.
- **A3. Sign-in: a password** (Bobi: a simple personal app, no need for more). No two-step code for now; it can be added later in one phase. With it: the password stored only as a slow, salted hash (argon2id); a long passphrase; repeated failed tries slowed down (counted in Postgres); sessions kept in the database (`auth` area) so they can be revoked; a locked-down cookie (HttpOnly, Secure, SameSite=Strict); no sign-up page; the one admin account created by a command, not a web form.
- **A4. One secret key per Python part,** stored in Vercel's settings and hashed in the database, each with a narrow scope: the jobs may read the filtered views and record job runs; the media service may only ask "may this file be shown?".
- **A5. Pages refresh when Bobi returns to a page or tab, and after his own saves.** No polling, no live push.
- **Fixed rules:**
  - The web app and the API share the free `*.vercel.app` address; the API lives under `/api/v1/...` (the version lets a later Android app keep working while the API changes). A custom domain would cost money, so none for now.
  - Decimals travel as strings ("5.075"), never as JSON numbers.
  - One error format: the standard "problem details" shape with gen 1's error ID (`E-` + 6 characters), the same ID in the log, plus a list of field errors for forms.
  - Edit conflicts (FRM-5): every save sends the version it started from; if the row changed elsewhere, the API answers "changed elsewhere" and the page offers reload or overwrite.
  - Every response is built through the `reveal` package. A **leak test** plants made-up hidden names in test data and fails if any response contains one.
  - Saves never drop what the page couldn't see: updates send only changed fields, and hidden links (unmet names on a story) stay untouched on the server.
  - **Stronger leak testing (added 8 Dec 2026, V3, from R5):**
    - **Canaries:** test data in which every hidden value carries a unique marker; every API route, header, error, captured log and the built web app are searched for those markers in CI.
    - **A differential test:** responses at a reading position must be byte-identical whether or not rows past that position exist in the database (catches counts, ordering, timestamps, ETags).
    - Hidden and nonexistent items return **identical "not found" answers**.
    - Hidden-sensitive routes are sent with `Cache-Control: private, no-store`; the web app's data cache is keyed by reading position; ETags are computed from the visible answer only.
    - **No content in the web app's bundle** (no built-in lists of names, colours or enums of names); gated vocabularies (camps, places) are data, never contract enums.
    - **Logs record IDs, never names or titles.**
    - **No count of unmet names, anywhere** (added 10 Dec 2026, phase 5, Bobi's pick 1a): gen 1's "+ 3 names not met yet" on a story and "12 locations are not seen yet" under Locations are dropped, because a count changes when rows past the reading position exist (the differential test) and D16 renders nothing locked. A story's editor still keeps its hidden links when saving; "Hidden by you" stays, since Bobi chose those names.
- *Phase 8 (11 Dec 2026, Bobi's picks):*
  - **The contract is OpenAPI 3.1** (pick 1a), in `contract/openapi.yaml`. **oapi-codegen v2.9.0** (Apache-2.0; 3.1 support called "initial" since v2.8.0, tried on our contract first) generates Go's types and a typed ("strict") server for Go's own `net/http` router, run pinned with `go run` like sqlc; its runtime module `oapi-codegen/runtime` v1.10.0 is the one new dependency. CI fails on stale generated code; a test fails on `type: number` anywhere in the contract.
  - **Decimals** travel as text through our own `wire.Decimal`, which also refuses a JSON number on the way in (shopspring's decimal alone accepts one).
  - **Problem answers:** `application/problem+json` with `type` (a URN), `title`, `status`, `errorId`, and `errors` (field, code, message) for forms, every bad field named at once. **Not-found and wrong-method answers carry no error ID and write no log line** (pick 3a): anyone can probe addresses, and a hidden item's "not found" must be byte-identical to a missing one's.
  - **The log keeps codes, never text:** the route's pattern (never the address as typed), status, field names, and a cause made of our own codes and Postgres's error code and constraint name. Never an error's own text, which can quote a value.
  - **A throwaway route, `POST /api/v1/dev/form-check`,** demonstrates field errors and decimals; it reads and writes no data, and phase 12 put it behind sign-in with the rest.
- *Phase 9 (11 Dec 2026, Bobi's picks):*
  - **The first views** (`/views/home`, `/views/side-content`, `/views/stories/{id}`) are built from one read of the journey, through the rules engine and the `reveal` gate. Numbers travel as `{exact, shown}`, scores with their band (D7 R2). Nothing past the position is sent or counted; a missing, hidden or malformed story ID gets the same plain 404.
  - **A dev page, `/dev/views`, rendered by Go** (pick 1a): every view as tables plus its raw JSON, a canary banner, and forms for the previews and saves. Previews' databases get the made-up data from CI (`fakedata fill-if-safe`) only while production holds nothing real.
  - **Two saves** (pick 2a): `PATCH /settings` (planning pace, list density) and `PATCH /side-stories/{id}` (focus and rating notes). Status changes wait for their phases (25, 36). Each save sends `baseVersion`; a newer version answers **409 "This was changed elsewhere."** with the current version and an error ID, and writes nothing. Each changed field is a `core.change_log` row (one `save_id` per save, actor `bobi`, device empty until phase 12).
  - **Every route phase 9 adds answers production with the plain 404** until sign-in (pick 3a): a list of routes open for good (health, the demonstration form), everything else closed there. Previews and the laptop have them all; CI's production health check confirms it.
  - **Previews (score line, pages after this) answer half-typed input with 200,** `complete: false` and a list of problems (pick 4a), no 422 and no log line.
- *Phase 10 (11 Dec 2026, Bobi's picks):*
  - **The canary scan covers every route,** header, error and log line (printed and `ops.log`), on the made-up journey in a test transaction; a contract route without a leak-test call fails CI. The built web app joins in phase 11, covers in phase 38.
  - **The differential test** (pick 3a) records every answer, removes every hidden row in the same rolled-back transaction (triggers off, so versions don't move), and records again; then rewrites every hidden value. All three rounds must be byte-identical. It also runs on the made-up journey in memory.
  - **Schemathesis 4.35.3** (MIT, pick 1a) runs in CI's runner via `uvx`, against `server/cmd/serve` on a throwaway Postgres with the made-up data; its recorded answers and the server's log are scanned for canaries. Settings and their reasons: `contract/schemathesis.toml`. **The contract states every limit the API enforces.**
  - **Breaking changes** (pick 2a): oasdiff v1.43.0 (Apache-2.0, run pinned with `go run`) compares the contract with `main`'s and fails CI; an intended break is listed with its reason in `contract/breaking-allowed.txt`, emptied every phase. Otherwise a break is split across two phases.
  - **Planted leaks live only in test files** (pick 4a): every CI run proves the checks catch them; the workflow's `plant_leak` input turns CI red on demand.
  - **Every answer is `Cache-Control: private, no-store`,** with no `ETag` or `Last-Modified`; CI's health check confirms it after each deploy.
  - **`/golden`'s seed counts count only seeded rows** (pick 5a): the 15 story periods and 5 camps by their seeded keys.
- *Phase 11 (12 Dec 2026):* **the built web app joins the leak scan**: CI's Web job searches every file of the build for canary markers and runs the spoiler guard over it (`scan --dir web/dist`, third-party code included). The crash-report route is in the leak tests and Schemathesis like every route; its log line keeps codes only (D11, phase 11).
- *Phase 12 (12 Dec 2026, Bobi's picks, all the recommended ones):*
  - **argon2id, 64 MiB, 3 passes, 1 lane** (RFC 9106's second setting with the lanes cut to Vercel's one CPU), stored as the standard text `$argon2id$v=19$m=65536,t=3,p=1$…`; a hash under other settings is made again at the next sign-in. A passphrase is at least 20 characters (the command checks), at most 1,024 (the route). Modules: `golang.org/x/crypto` (argon2) and `golang.org/x/term` (hidden typing), both the Go team's.
  - **One admin account**, made by `server/cmd/account` on the laptop only (`create`, `password`, `sign-out-everywhere`, `clear-tries`, `status`); the passphrase is typed hidden and never touches a file, the chat, a log or the clipboard. The database allows exactly one account. Previews use production's account (their branch is a copy); CI deletes the copied sessions and tries before each preview deploys.
  - **Sessions** (`auth.session`): a random 32-byte token in the cookie; the database keeps only its SHA-256. Cookie `__Host-rezero_session` (`HttpOnly; Secure; SameSite=Strict; Path=/`). A session ends 90 days unused or 1 year after sign-in; "last used" moves at most once an hour. The device is fixed words from the browser's description ("Windows · Chrome") and also fills `core.change_log.device`. Signing in again ends the old session of the cookie sent with it.
  - **Cross-site requests:** SameSite=Strict, Go's `http.CrossOriginProtection` on every write (403, no error ID), and the JSON-object body rule.
  - **Slow-down, never a lockout** (`auth.sign_in_try`, kept 24 hours): per address (`x-real-ip`, IPv6 per /64) a wait after 3 failures in a row, 10 s doubling to 15 min; overall, 10 failures in an hour anywhere allow one passphrase check per 5 minutes (this protects Hobby's 4 CPU-hours). A blocked try answers 429 with `Retry-After` and the wait in words, is not checked, counted or logged. At most 2 argon2 checks run at once. A wrong name costs the same time as a wrong passphrase.
  - **Signed out = one plain 401, "Sign in first."** from every locked route, byte for byte, before anything is looked up (no error ID, no log line). Open: `GET /health`, `POST /session` (sign-in) and `/golden`. The form demo stays, behind sign-in; `/dev/views` stays previews-only and needs a session; crash reports need a session.
  - **Tests:** the leak tests run signed in, and a new pass sends every call signed out (a planted unlocked route proves it catches one). Schemathesis runs with a session cookie, so its `ignored_auth` check also proves each route refuses a request without it. The health check no longer sends a test crash report or times speed (CI has no passphrase for a deployed site); PERF-5 brings a real speed check back.

### D9. Workers (pillar 5, settled 7 Dec 2026)
- **Fixed rules:** every job is a Python function on Vercel; each run is recorded in `ops.job_run` with its report; a failed job shows in the app (like gen 1's sheet dot and error banner), and "last backup N days ago" counts as a warning (DATA-5). Cover import from a link (gen 1's 29a) lives in the media service, runs when asked, and keeps gen 1's byte checks (JPEG, PNG or WebP; at least 200 × 200 px; at most 10 MB). Night jobs run in a quiet hour by Sofia time.
- **W1. The Google Sheet stays, with the mirror and Pull** (full parity with gen 1, `06`). Bobi will keep using the sheet for years and **rates side stories in the sheet**; Pull brings the ratings (and new rows) into the app after a reviewed preview with tick boxes, as in gen 1.
  - Gen 2 writes the same `app_` tabs and columns, so the sheet's formulas keep working. The write rule in `06` is unchanged: every other cell is Bobi's.
  - The push builds its tabs from the API's filtered views (S5): unmet names and hidden chapter titles are left out, as in gen 1. Pull applies its changes through the API.
  - Google's Python libraries; the service account of a free Google Cloud project; its key stored as a Vercel secret, never in a file. The spreadsheet ID stays in the database (set in Settings).
  - Database: a `sheet` area with the sheet link (spreadsheet ID, mode, auto push, last push and pull) and Pull's memory of what it last saw. Sync history is part of `ops.job_run`.
  - At the switch, gen 2's IDs are written into Sidecontent column X, matched by name (DB5).
- **W2. When the sheet updates: within about a minute of each save.** A save marks the sheet "behind" and asks the push job to run; the job waits a few seconds and quits if a newer request has arrived, so a burst of saves causes one push (Google limits write speed). Plus a daily push for the new journey day and a "Push now" button. Proven in its own phase; **fallback: once a day plus "Push now"**.
- **W3. Backups: daily, to Bobi's Google Drive** (signed in as him; his Google plan has 400 GB now, maybe 100 GB later; gen 1's database dump was 27 KB).
  - Contents: every table exported as plain files, readable from any language, plus the Blob files added since the last backup.
  - Gen 1's keep rule: the 14 most recent daily backups and 6 monthly ones.
  - A restore tool loads a backup into a Neon branch. A real restore drill comes before the switch (as gen 1's DATA-1).

### D10. Design direction, general part (pillar 7, 7 Dec 2026; character and location pages follow after R3)
- **G1. A new visual direction from scratch.** The concept, palette, fonts, components and page photos are all open again (gen 1's Literata, IBM Plex Sans and 16 nature photos stay available if the new concept wants them). Fixed:
  - the seven score bands and their thresholds (`03`); their colours are re-chosen per theme, with contrast and colour-blindness checks;
  - no official art;
  - a design must not spoil (no colour, symbol or motif tied to something not met yet);
  - WCAG 2.2 AA contrast and 44 px touch targets, as in gen 1.
- **G2. Four themes, chosen in Settings:** Dark, Light, High contrast, and Black and white (monochrome); plus **Automatic** (follows the device between Dark and Light). Bobi: the idea is to have options in the app. In Black and white, score chips mark bands with shade steps or patterns instead of colour; the number always shows and the band name stays in the tooltip and screen-reader label; photos turn greyscale.
- **G3. Much livelier motion than gen 1** as the general direction, with page-to-page transitions (the browser's View Transitions). **A motion switch in Settings: Full, Reduced, Off** (catalogue LOOK-4). The device's own "reduce motion" setting always wins.
- **G4. Phone navigation:** a **bottom tab bar** (Home, Reading, Side content, Explore, with Log in the middle) when installed as an app; the menu in a browser tab.
- **G5. Design first for every page:** three versions, Bobi picks one, then the build (D17).
- **G6. The direction is found by exploration:** three concepts built as **clickable Home pages**, tried on the laptop and the phone; Bobi picks the best. Then the design system, then every page's mockup. Seeds to start from (not decided): the atlas (the journey as a map), the observatory (volumes as stars, arcs as constellations), the codex (bold, kinetic, game-menu energy).
- *Phase 14 (12 Dec 2026, Bobi's picks):* **the three directions for phases 14 to 16 are the three seeds, in this order: the atlas (phase 14), the observatory (15), the codex (16).** Concept 1, the atlas, is a clickable Home at `/concept/1` (linked from Home's last line, in no menu, behind sign-in), with made-up data in `HomeView`'s shape, three samples (Mid-journey, Fresh start, Quiet spell), Dark only, system fonts, and motion from CSS and View Transitions only (no Motion module; only `transform` and `opacity`; the device's reduce-motion turns every animation and page transition off in CSS). Its styles are one file (`web/src/pages/concept1/atlas.css`) with the colours as variables. The pick after phase 16 is recorded in `docs/design/`. The concepts are throwaway: after the pick they are deleted, and phase 17 takes tokens from the chosen one.
- *Phase 15 (12–13 Dec 2026, Bobi's picks):* Bobi's verdict on the atlas: "looks alright, nothing spectacular". He liked the big day number. The cards felt generic, the map idea too faint and the page too quiet. So **concept 2, the observatory, is bolder: a big sky hero.** It is a clickable Home at `/concept/2` (linked from Home's last line next to concept 1; each concept's header links to the other), built like concept 1:
  - **The look (1a):** a deep night sky of three twinkling star layers takes the first screen, with a huge glowing day number. Your journey is a constellation: a four-pointed star for each finished volume, a ringed light for you, a dashed ring for the volume ahead. There is no grouping by arc, because grouping volumes would hint at the story's structure. Below the sky, the deck has no cards: Now reading as an orbit lit as far as you've read, with a moon at your progress, and the week as seven stars arching over a horizon. The palette is navy-black, starlight gold and ice blue, generic and from no part of the story.
  - **Type (2b):** one font file, Space Grotesk (SIL Open Font License, from its official release), for the big numbers and headings only. It sits next to the concept, so it is deleted with it unless picked. This comes ahead of phase 17's self-hosted fonts.
  - **Samples (3a):** the samples are shared by every concept (`web/src/pages/concepts/`), and there is a fourth, "Well along" (five volumes finished, Volume 6 next). The atlas shows it too.
  - **Motion (4b):** **the Motion module is used for the first time (F5)**, for the springy parts only: the stars spring under the pointer and the finger, and the orbit's moon springs into place. Everything else is CSS: the twinkle, a shooting star, the lines growing in, scroll parallax (CSS scroll-driven animations) and the pointer's depth effect. The View Transitions zoom the whole sky toward the star you tap, while it flies into the volume page. Only `transform` and `opacity` move. With the device's reduce-motion on, Motion moves nothing and the CSS turns every animation and page transition off.
  - **Themes:** Dark only, with the colours as variables in `observatory.css`. If concept 2 isn't picked, Motion leaves with it.
- *Phase 16 (13 Dec 2026, Bobi's picks):* **the codex is dropped.** After phase 15, Bobi worked out a new third direction in a planning chat (12–13 Dec 2026), and phase 16 builds it instead: **concept 3, "spirit lights through the year".** It blends two sketched directions, the year landscape and spirit lights: spirit lights' look and colours, under a painted scene that changes with the season and the time of day.
  - **The scene:** the top of Home is one of **twelve** nature scenes drawn by hand in SVG: four seasons, each with its own place, and within a season three times of day (morning, day, evening and night). Each scene has one slow ambient motion. In the end the scene is meant to follow the date and Sofia's time. The scenes are pure nature: nothing from the story's world, no official art, no photos.
  - **The deck:** below the scene, the calm, dark spirit-lights deck (deep pine, spirit pale, ember). It holds the greeting, Now reading with progress as a thread of warm light, the shelf as spines (volumes not reached show nothing), this week as seven small lights, Up next and Queue finishes. The fonts are Spectral and Atkinson Hyperlegible (both OFL). It is a clickable Home at `/concept/3`, built like concepts 1 and 2.
  - **No clock in phase 16 (Bobi, 13 Dec 2026):** the concept page has a **scene picker** (for example a drop-down, kept in the address) to look at each of the twelve scenes, on the preview and on production. The scene is not tied to the date or the time yet. The brief's "Now" option and its open questions on season dates and time-of-day hours move to that later work; this decision wins over the brief's "Choosing the scene" section.
  - **Where it is:** the brief, with the twelve scenes, the deck, the motion, the rules and four open questions (season dates, time-of-day hours, the spines' look, Motion or CSS only), is `docs/design/concept-3-brief.md`. The sketches, rough shapes for mood, colour and composition, are in `docs/design/sketches/` (12 HTML files). The questions on the spines and on motion are settled with Bobi at the start of phase 16 and recorded here; the two on dates and hours wait for the clock.
  - **Later:** if concept 3 is picked, drawing the twelve scenes properly will likely need more phases (Bobi's idea: one per season, as decimal phases after the design-system phases). They aren't added until after the pick (ROADMAP, phase 16). Tying the scene to the date and Sofia's time comes with that later work too.
  - **Bobi's picks at the start of phase 16 (13 Dec 2026):**
    - **Spines:** the shelf uses volume spines. Each made-up volume gets its own invented spine (colour, height, ornament tied to nothing in the story) while the data is made up. **Bobi's intent: when the real data moves in, the shelf shows the official spines, and the covers too, as gen 1 did.** That needs its own decision then (where the images live, their size and rights; covers already follow the cover rule and the private Blob). Not in phase 16.
    - **Motion:** the Motion module is used here too (spine springs, the thread's dot), shared with concept 2; scene loops, entrances, the cross-fade and the page transition stay CSS and View Transitions. Motion leaves only if neither concept 2 nor concept 3 is picked.
    - **Scene picker:** a native drop-down in the header, the seasons as groups, kept in the address as `?scene=` (next to `?sample=`); no `?scene=` means summer evening. The greeting follows the scene's time of day. The scene fills the first screen. "Day N" is big, in Spectral. A fifth shared sample, "In a volume" (`?sample=volume`).
    - **Fonts:** Google's own latin woff2 files of Spectral (300, 400) and Atkinson Hyperlegible (400, 700), bundled in `concept3/fonts/` with the OFL (about 79 KB).
    - **All twelve scenes in phase 16**, richer than the sketches; each its own lazy file (2.8 to 5.0 KB raw, 1.2 to 1.9 KB compressed), 7.2 KB shared drawing tools. No SVG filters (gradients only); shapes from a fixed-seed integer generator.
    - **The clock** (tying the scene to the date and Sofia's time, and the brief's open questions on season dates and hours) has no phase number: it comes after the pick, with any per-season drawing phases, as decimal phases after phases 17 to 19.
    - **Contrast, measured:** deck text 14.1:1, muted 7.0:1, ember 10.1:1, edges 4.6:1; header chips 8.5:1 worst case; the greeting, day number and date over all twelve scenes, laptop and phone: typical (median) 7.0:1, 8.2:1 and 6.3:1 or better; the weakest 2% of pixels (a star, lamp or drop crossing the text) 3.4:1 or better for large text, 3.8:1 for the date.
- *Phase 16.1 (13 Dec 2026, Bobi's picks, in two rounds):* **concept 3's Home is redesigned** after Bobi tried phase 16 (merged as v0.16). His picks, settled in the Claude desktop app, and his second round of changes the same day ("round 2") are in `docs/design/concept-3-picks.md`; phase 16.1 builds them. Round 2 replaces what it contradicts below.
  - **Fonts:** Alegreya (400, 500) and Alegreya Sans (400, 500), plus **Bodoni Moda (500) for the day number only** (round 2), Google's latin files bundled in `concept3/fonts/` with the OFL (about 106 KB); Spectral and Atkinson Hyperlegible leave.
  - **Now reading** is framed like Up next, with the cover of what you're reading on the left and the details beside it (Bobi's follow-up, 13 Dec 2026); the bar is 16 px (560 px at most) and filled with the seven spirit colours (sapphire to electric cyan), scaled by CSS from the two API numbers, with a faint outline in the scene's border colour; Log reading is an electric cyan pill; the week is seven electric cyan spirits in a raised panel (round 2; round 1 had one colour per weekday); the shelf is a brown wooden plank (brown in every scene) with the last five finished volumes plus the current one standing on it and a wooden bookend, with Up next (a 1 px frame, no fill) beside it; Queue finishes leaves Home (it stays in the shared samples for concepts 1 and 2).
  - **Hero:** greeting, the day number in Bodoni Moda with "days into / your journey" beside it, linking to a Journey page (a stand-in page at `/concept/3/journey` until the real one exists), and a bigger date; the scene-caption chip and (round 2) the scene line are gone.
  - **The deck's colours belong to the scene** (round 2): twelve sets of ground, raised and border colours, set by `data-scene` as CSS variables; the writing's three colours and the spirit palette are the same in all twelve. The border colours are only about 2:1 on their grounds, so they are decoration only; text and the numbers carry every meaning.
  - **Motion (option C, scene-led):** the Motion module stays in concept 3, and every page gets more motion: the scene's own particles drift inside the scene (round 2: they no longer reach the deck), sections come in as they scroll into view, the hero lifts away as the page scrolls. Only `transform` and `opacity` animate; reduce-motion turns everything off.
  - **Spirit colours** are used exactly as picked; where something is under 3:1 against the ground (the bar's muted start), an outline is added instead of changing a colour (round 1 a pale one; round 2 the scene's border colour at 60%, much fainter, with the numbers written under the bar). Whether the colours need editing, and what the cover system does for colours, is for later.
  - **Side stories have no spine on the shelf yet:** their covers aren't decided, so neither is their spine (Bobi, 13 Dec 2026). That is for a later phase, together with the real spines and covers (see the phase 16 item).
- *Phase 17 (13 Dec 2026, Bobi's picks): the design system's foundations.* Concept 3 is the pick; its decisions (not its scenes or CSS) become tokens in `web/src/design/tokens.ts`, shown at `/dev/tokens`.
  - **Scenes and themes:** the whole app follows the scene. In Dark and in Light every page takes the scene's ground, raised and line colours (12 dark palettes exactly as picked, plus 12 light partners in the same hue, made in phase 17); text, the spirit colours, cyan and ember never change with the scene. Until the clock exists the scene is summer evening. **High contrast and Black and white ignore the scene** (fixed surfaces) and are drafts: complete and checked, viewable on the token page only until Settings (a later phase) lets Bobi choose them.
  - **Themes in the app now:** Dark and Light, with **Automatic** (no `data-theme`: Dark, Light on a device that prefers light). The switch is `data-theme` (`dark`, `light`, `contrast`, `mono`) and the scene is `data-scene`, both on the page's root.
  - **Tokens:** one TypeScript file; `npm run gen:tokens` writes `tokens.gen.css` (variables, themes, scenes, Tailwind's names; Tailwind's default colours are switched off) and `report.gen.json` (every check); a test and CI fail when either is stale or a gated check is under its limit. No new npm module. The token page only shows the report.
  - **Contrast rules (gated):** WCAG 2.2 AA text 4.5:1 (High contrast 7:1), 3:1 for outlines, focus ring and the action colour's outline, for every scene in Dark and Light. The border colour (`line`, about 2:1) is decoration only; a control's outline is `edge` (3:1). In Light, cyan is too pale for text or an outline, so links use a deep teal (`action ink`, `#00606b`), the action fill gets a teal outline, ember gets a dark amber outline and the focus ring is the text colour: pairings next to Bobi's hex values, which are unchanged.
  - **Fonts:** Alegreya 400 to 500, Alegreya Sans 400 and 500, Bodoni Moda 500 (big numbers only), Google's own files in `web/src/design/fonts/` as latin (106 KB, every page) and latin-ext (89 KB, fetched only when a page has such a letter, such as a macron ō or ū); no preload; at most 50 KB per file. Weights 400 and 500 only: the app has no bold.
  - **Score bands:** new colours in the scale red, orange, yellow, green, teal, ocean, sapphire (gen 1's colours are retired). One fill and one text colour per band per theme. Dark and Light share the same seven fills with dark text; in Light each chip also has a neutral dark outline (`band-outline`), because the fills alone are under 3:1 on pale surfaces. Neighbouring bands must look at least 10 apart (CIEDE2000) to normal vision and to protanopia, deuteranopia and tritanopia (Machado 2009 simulation); the weakest pair today is 10.5. **Black and white** shows the bands as seven grey steps (the weakest pair is 7.3: seven greys between black and white allow no more, so its limit is 7). **Names are the range only** ("Score band 5–5.99"), in the tooltip and the screen-reader label, so no theme changes the words.
  - **Scale:** Tailwind's default spacing and corners (concept 3's 4, 6, 12, 16 px and pill are `rounded-sm`, `md`, `xl`, `2xl`, `full`); motion tokens from concept 3: press 160, hover 200, leave 420, enter 650, reveal 1500 and stagger 80 ms, and the curves glide, spring and loop; reduce-motion sets every duration to 0.
  - **Concepts 1 and 2 are deleted** (routes, pages, tests, Space Grotesk). Concept 3 stays as the reference until the real Home, and so does the Motion module (the spines' and spirits' springs).
- *Phase 18 (14 Dec 2026, Bobi's picks): the components.*
  - **Buttons (Bobi's design):** buttons and fields have 12 px corners and are at least 44 px tall; **pills are only for chips and the round floating Log button** (phase 19). **Rule: filled shapes are scores; actions are never filled with a bright colour,** so a button can't be mistaken for a score chip, and a chosen filter chip is an outline with a tick. Primary: a deep teal fill (`action-deep` #0F3440), text #C8F7FF (`on-action-deep`), the cyan outline (`action-edge`, 1.5 px; 2 px in High contrast) and a soft cyan glow (`action-glow`) whose opacity grows on hover, none in High contrast and Black and white. Secondary: an outline in `edge`. Quiet: text in `action-ink`. Destructive: a coral outline and text, `danger` and `danger-ink` (#F27D86 in Dark and High contrast's paler coral, #A3202C in Light, greys in Black and white, where the alert icon and the words carry the meaning). In Light the primary is a deep cyan fill (`action-deep` #00606B) with light text. All four tokens have gated checks for every scene (the report is now 1,070 checks); the fill itself is decoration against the surfaces, its outline carries the 3:1. Spec 05's paper-fill primary is dropped. Hover lifts 2 px and press shrinks to 97%, only where the device allows motion.
  - **Band names: done in phase 18.1** (version 0.18.1, built in the same chat right after phase 18 was merged) (Go, the contract and the golden checks' two expected texts: "Score band 5–5.99", names red to sapphire). The score chip uses the API's band number for its colour and the API's own label for its words, and never builds either; React never works out a band.
  - **Icons: Lucide** (`lucide-react`, ISC) for the general ones and **our own drawings for the app's symbols** (the five statuses, "to confirm", the spinner and later the ribbon, spine and crest parts): one thin style on a 24 grid (stroke 1.5, round caps), 20 to 22 px, `currentColor`. Pages never import Lucide; they use one `Icon` component (`components/icons.tsx`). Icons that carry meaning get a label; the rest are hidden from screen readers.
  - **React Aria Components 1.23.0 is installed** (with Lucide 1.88.0, and `@testing-library/user-event` 14.6.14 for tests), imported component by component. Tick box and switch use `CheckboxField` + `CheckboxButton` and `SwitchField` + `SwitchButton` (the single `Checkbox` and `Switch` are deprecated). **No React Aria number field** (its stepper does arithmetic on JavaScript numbers): a number is a text field with the number keypad, checked by Go.
  - **The snackbar is React Aria's toast** (still `UNSTABLE_` in 1.23.0; every such name stays in `components/Snackbar.tsx`). One at a time, the newest shows; a success is replaced by a newer message and goes away after 5 seconds; an error stays until closed (an older error waits behind a newer message). Placed higher on a phone, to leave room for the Log button. An action slot is ready for FBK-1's Undo.
  - **The ribbon's "number counts up" (spec 06) is dropped**: it would skip `format.ts` and make a screen reader read every step. The ribbon is scaled in CSS from `--done` and `--total`, fills from empty, and its words fade in. **Chips and status icons are not Tab stops** (a screen-reader name plus a CSS hover label); only icon-only buttons get a tooltip that opens on focus.
  - **`/dev/components`** (behind sign-in, linked from Home) shows every component and state in any theme and scene, sharing the token page's pickers (`design/preview.tsx`). The five older pages' buttons and fields now use the components.
- *Phase 19 (14 Dec 2026, Bobi's picks): the app shell and motion.* Built in `web/src/shell/`; version 0.19.
  - **Menu and bar (G4):** the top bar has the name, the four sections (Home, Reading, Side content, Explore; the current one is underlined and `aria-current`) and the Settings gear, on a laptop or any window wider than 700 px, installed or not. On a phone in a browser tab it holds a **Menu button** (React Aria's menu, loaded only on a phone) instead of the row. In the installed app on a phone (the `display-mode: standalone` query, or the preview switch below) the sections move to a **bottom bar**: Home, Reading, **Log** (round and raised, in the middle), Side content, Explore, clear of the gesture bar (`env(safe-area-inset-bottom)`). Signed out, only the name shows.
  - **The round Log button:** the one pill besides chips, 56 px, in the primary button's own look (deep fill, cyan edge, soft glow, tokens only); it floats at the bottom right of every signed-in page, or sits in the bottom bar. The snackbar already leaves room for it on a phone. It opens `/log`.
  - **Stand-ins (pick 2a):** `/reading`, `/side-content`, `/explore` and `/log` are real addresses showing an empty state ("arrives in a later phase", one Home button), so the menu, the bar and the transitions can be tried now; later phases replace them.
  - **Settings stand-in (pick 1a, 3a):** the gear opens `/settings`: the **motion switch** (Full, Reduced, Off; LOOK-4) as a radio group, "Preview the installed app's bottom bar" (moved to `/dev/components` in phase 20), and a link to Account (the header's Account link is gone). Both are kept **on this device** (localStorage; nothing in the account, contract or database), so each device keeps its own. The full Settings page (themes, density, start page, status) stays phase 68 and will take these over; the account-wide choice (an account field) is decided then.
  - **Motion switch (G3, LOOK-4):** the level that applies is written on the page's root as `data-motion`; the device's reduce-motion setting always wins and counts as Off. Off: every duration 0 and no page transition at all. Reduced: fades only (nothing slides, lifts, scales or loops; the long reveal and stagger durations are 0). Full: everything. Tailwind's `motion-safe:` now means "the device allows motion **and** the level is Full", so every lift, press, spinner and pulse already built follows the switch. Motion (the module) follows it where it is used: concept 3's `MotionConfig` takes "user" at Full and "always" otherwise, and Off sets `MotionGlobalConfig.skipAnimations`. The shared helper for any later user of Motion is `motionConfigValue` (`shell/prefs.ts`).
  - **Page transitions (pick 4c, bolder Full):** every page change is a view transition, named by a type that the router asks for when the page changes (`shell/transitions.ts`, `defaultViewTransition.types`): Full slides the new page in from the side the section lies on in the bottom bar's order (Home, Reading, Log, Side content, Explore, then everything else) while the old page fades and settles back to 98%, and the new page's top-level sections come in one after another (80 ms apart, `.page > * > *`); a move inside one section fades; Reduced fades; Off and a change of the address's search part alone start none. The top bar, bottom bar and Log button have their own view-transition names, so they stay still. Concept 3 keeps its own spine-and-sky types (Reduced turns them into fades, Off into nothing). Only `transform` and `opacity` animate (a test reads the keyframes). Shared elements (a cover flying into its story) wait for the real pages.
  - **Skip link, landmarks, focus (NAV-10, A11Y-2):** "Skip to main content" is the first Tab stop; landmarks are the banner, `nav` "Main" (or "Sections" for the bottom bar) and `main`. After a page change the focus goes to `main`, so a keyboard or screen reader starts on the new page. `html` has `scroll-padding` top and bottom (`--shell-top`, `--shell-bottom`), so a focused element is never left under the sticky bar, the bottom bar or the Log button.
  - **Page titles (NAV-8):** each route names itself with `staticData.title` and the shell writes "Reading · Re:Zero DB" into the tab; a test lists every route's title (so a new one is looked at) and none is a name from the story. The 404 title is "Page not found · Re:Zero DB".
  - **The real 404 (NAV-9):** "Page not found", one line, a Home button and, signed in, the sections, inside the shell; a search box joins it when the app has search.
  - **Voice and tone (LOOK-8):** `docs/voice-and-tone.md`, one page; no developer page for it. `web/CLAUDE.md` points to it.
  - **The shell and the other pages:** the developer pages (`/dev/tokens`, `/dev/components`, `/dev/crash`) sit inside the shell (the first two keep their wider layout); concept 3 keeps its own floating header (it is the reference until the real Home) but follows the motion switch.
  - **Components:** a `RadioGroup` (React Aria's `RadioField` and `RadioButton`; 44 px rows, the chosen one has the deep fill, the cyan edge and a dot) is added and shown at `/dev/components`. The menu items are actions that go through the router (not links), because React Aria's link support needs a provider that its per-component imports can't reach without a much bigger bundle.
- *Phase 20 (14 Dec 2026, Bobi's picks 1a 3a 4a 5a 6a, the icon by eye): the installable app.* The app installs on the laptop and the phone as a PWA (D11); version 0.20. No migration, no contract change.
  - **Manifest (PHONE-1):** `web/public/manifest.webmanifest`: name and short name "Re:Zero DB", `id`, `start_url` and `scope` "/", `display: standalone`, theme and background colour both the Dark ground of the default scene (the manifest can hold only one, so it can't follow the theme), four icons (192 and 512 px, each for any use and as a maskable one). Generic words only. The link carries `crossorigin="use-credentials"` (pick 6a), so a protected preview can be installed after Vercel's sign-in; on production, which is public, it changes nothing.
  - **Icons (LOOK-5, Bobi picked mark 1 of three):** "spirit lights": seven small lights in the seven spirit colours, in a ring round a soft cyan glow, on the Dark ground. Plain shapes, nothing from the story, nothing copied. `web/scripts/gen-icons.ts` (`npm run gen:icons`, run by hand, the result committed) draws it from `tokens.ts` and makes the PNGs with headless Edge over the DevTools protocol, so no module is added: `public/icons/` holds `favicon.svg`, `favicon-32.png`, `apple-touch-icon-180.png` (the whole square; iOS rounds it), `icon-192.png` and `icon-512.png` (rounded), `maskable-192.png` and `maskable-512.png` (the whole square; the mark stays inside the central circle of 80% of the side, the safe zone) and a 96 px icon for each shortcut. The tab icons (SVG and 32 px) use a bolder version (bigger lights, no fine lines) so they still read at 16 px. The page's `theme-color` follows the device (Dark ground on a dark device, Light ground on a light one; pick 3a).
  - **Shortcuts (PHONE-2, pick 4a):** long-pressing the icon on Android offers "Log reading" (`/log`) and "Daily Log" (`/daily-log`, a stand-in page like the others until phase 28). Android refreshes an installed app's shortcuts slowly, so both are there from the first release.
  - **The service worker (pick 1a):** `web/src/sw/`: `rules.ts` (what may be touched, plain functions), `worker.ts` (the behaviour, written against small interfaces so a test drives it with a fake scope and an in-memory cache), `sw.ts` (the entry), `register.ts` (built app only). Vite builds `sw.ts` as a second entry to `/sw.js` (no hash; one plain script, no imports; CI checks the built file). It keeps **only the app's own static files**: `/assets/*` cache-first (the names carry a hash), the page shell, `/icons/*` and the manifest network-first with the kept copy as the fallback, so a new version always wins when online. It **never touches** `/api/`, `/golden`, `/dev/views`, another origin or a request that isn't a GET (it doesn't even call `respondWith`), and keeps no answer that isn't a plain 200 from our own origin, or that says `no-store` or `private` (every API answer does, D8). One cache per build (`rezero-app-<commit>`); a new worker takes over at once (`skipWaiting`, `claim`) and deletes the old caches, so there is no "update ready" step. No device holds hidden data and signing out leaves nothing of the reader's: the cache holds files the public site serves to anyone. **Offline is not this phase:** the saves outbox, the "as of…" data and the offline banner are phase 26 (D15 N1 to N5); with no connection the cached shell opens and the existing crash panel says the server couldn't be reached. No push notifications, no background sync.
  - **Headers (`vercel.json`):** `/sw.js` and `/manifest.webmanifest` are `no-cache` (the manifest is `application/manifest+json`); `/icons/*` is kept a day. The security headers and the policy (`default-src 'self'`: the worker, the manifest and the icons are all same-origin files) are unchanged.
  - **Safe areas (PHONE-3):** the installed app runs edge to edge (`viewport-fit=cover`), so every fixed or sticky piece names its inset: the top bar pads by the top, left and right insets; the bottom bar by the bottom, left and right; the floating Log button sits at `1.5rem + inset-bottom` and `max(1rem, inset-right)`; the snackbar at `1rem + inset-bottom` (`6rem + inset-bottom` on a phone, above the Log button and the bar); the page's text keeps `max(1rem, inset)` at the sides and room under it for the bar and the gesture bar; the skip link sits below the cut-out. `--shell-top` and `--shell-bottom` include the insets, so the scroll padding keeps focus clear (A11Y-2). Each is 0 in a browser tab. A test reads the source for each.
  - **The preview switch (pick 5a):** "Preview the installed app's bottom bar" moved from Settings to a developer-aid section on `/dev/components`; the shell still switches to the bottom bar on `display-mode: standalone` (phone width only; a wide installed window, the laptop's, keeps the top bar, as G4 says).
- *Phase 24 (18 Dec 2026, Bobi's picks, made in the Claude desktop app): Log reading.* Version 0.24. No migration, no contract change, no new module. The full list is `docs/design/log-reading-picks.md` with the prototype beside it.
  - **One direction, refined in rounds**, not three versions (as phases 16 and 16.1). **Phase 24 builds it** in the app with made-up samples and every state, web only; **phase 25 adds the server side** and real data and the words on `/log/{id}/edit`.
  - **Laptop first, two columns:** the form straight on the deck, a raised "This session" panel with the result in words and Save; a short scene band that fades into the deck; the item at the top with **Change** (a popover on the laptop, a sheet on the phone); **drag along the thread** for Pages to (the item's progress bar is the control; snaps to a chapter end within 2 pages; arrows ±1, Shift ±10); Today / Yesterday / Other date chips; **Set Completed?** as a dialog with a small burst of lights; after Save, back at once with a snackbar.
  - **Phone:** "This session" at the end of the form; the Save bar takes the bottom bar's place in the installed app and rides above the number keyboard; a bubble above the thumb while dragging, with −1 and +1.
  - **It lives at `/log`** (not a dev page) with a "Sample data: nothing is saved" strip and State and Scene switches in the address, so Home's pill, the Log button and the shortcut already lead to it. Gen 1 stays the real logging app until the switch.
  - **Exception to "no maths in React" (recorded here, ended in phase 25):** `web/src/pages/log/stand-in.ts` works out the preview from the samples in the shapes the API will send. The ESLint ban on rounding stays. Phase 25 deletes the file.
  - **Snackbar:** one global region in the shell, bottom-left on the laptop, centred above the Save bar on the phone; success lasts 6 s.
- *Phase 25 (18 Dec 2026, Bobi's picks, all the recommended ones): Log reading, server side.* Version 0.25. No migration, no new module; the contract grew by six routes, all additive.
  - **One opening view and one preview route.** `GET /views/log` (item list, the item to open on, its answer) and `POST /previews/log` (every change; 200 with `complete: false` for half-typed input, pick 4a). `POST /previews/pages` stays until a later phase retires it.
  - **Repeat-safe saves (D15 N1).** `POST /reading-sessions` carries an `opId` (UUIDv7 made on the device), stored with the answer and a fingerprint of the request in `core.processed_ops`, in the same transaction; a repeat returns the stored answer and writes nothing; the same ID with another body is a 409. The outbox (phase 26) reuses it.
  - **The sums are Go's.** The thread's percentages (three decimals, as text), the snap table, the quick-button and −1/+1 targets, the live line, the field messages and the snackbar words are made in `server/internal/views/log.go`; the web app only shows them. The exception recorded in phase 24 ended: `stand-in.ts` is deleted.
  - **Status automation (03).** A non-re-read session moves an Upcoming, Bypassed or Dropped story to Reading in the same save; the last page makes the answer ask Set Completed?, answered by `PATCH /side-stories/{id}/status` (the same status again is a no-op). The app never sets Completed itself.
  - **Overlap and duplicate:** the same item, the same date, any earlier session; identical pages = duplicate, otherwise any shared page = overlap; advice only ("Save anyway"). "Something else" never warns; the typed title is one `other` work, found ignoring case and outer spaces.
  - **What the list holds:** volumes up to the reading position + 1 (Home's shelf rule) or already started, every story, and "Something else". The opening item is Home's `latestLogged`.
  - **Edit built, delete worded.** `GET` and `PATCH /reading-sessions/{id}` (version check, change-log rows, an item can't change, never moves a status); "Delete session" waits for the Daily Log's undo and Trash (phase 28).
  - **The sample strip, `?state=` and `sample.ts` left the real page**; `?scene=` stays until the clock phase.

### D11. Web front end (pillar 8, settled 7 Dec 2026)
- **F1. Vite + React, a single-page app**, built to static files on Vercel. The Go API does all the server work (no Next.js: it would add a second back end needing the rules and the spoiler filter).
- **F2. TanStack Router:** type-checked routes and address parameters, so filters in the address (gen 1's `?status=…&arc=…`, catalogue NAV-4) fail the build when mistyped.
- **F3. TanStack Query** with a thin client generated from the contract (`openapi-typescript` + `openapi-fetch`). Its refetch-on-focus is A5.
- **F4. Tailwind CSS**, with the design tokens as CSS variables: themes (D10) and, later, a character page's theme kit switch by swapping variables. Menus, dialogs, tabs and pickers come from a **headless accessible component library** (keyboard and screen-reader behaviour, no styling); which one is checked against its 2026 status in the first front-end phase.
- **F5. Motion:** the **Motion** library (formerly Framer Motion; its core is free) for component animation, plus the browser's **View Transitions** between pages. **Charts:** our own SVG components with small D3 helpers (scales, shapes), so they fit the new look and animate.
  - *Guidance from R3 (8 Dec 2026):* CSS and React's own view-transition support first; Motion only for gesture-driven or layout-measuring effects, with reduced motion switched on for it at the root (it doesn't follow the device setting by itself); under reduced motion, view transitions are turned off in CSS; animate only `transform` and `opacity`. Check versions at install time: React, Motion and TanStack Router moved fast in late 2026.
- **Fixed rules:** no maths in React (it shows what the API sends); one formatting module that only turns values into text (D7); TypeScript in strict mode; installable as a PWA (manifest, icons, a service worker caching the app's own files; the offline outbox may join later, R2); fonts served with the app, no third-party requests (SEC-8); a crash panel with the error ID (as gen 1).
- *Phase 11 (12 Dec 2026, Bobi's picks):*
  - **TypeScript 6.0.3** (pick 1a), the last JavaScript-based TypeScript: typescript-eslint 8.x supports only TypeScript below 6.1, so Dependabot holds it there until that changes (7.0, the rewrite in Go, waits). openapi-typescript 7.13.0 asks for TypeScript 5 and runs on 6.0.3 through an npm `overrides` line; CI's stale-code check would catch a difference.
  - **npm** (pick 2a), not pnpm: it comes with Node on Vercel and in CI, and D12 names `npm audit`. **Modules wait 7 days** (pick 3a): `web/.npmrc` sets `min-release-age=7`, `ignore-scripts`, `allow-git=none` and exact versions; Dependabot's npm updates have a 7-day cooldown. Modules added: react and react-dom 19.3.1, @tanstack/react-router 1.170.46, @tanstack/react-query 5.108.4, openapi-fetch 0.17.0; for development typescript 6.0.3, vite 8.4.1, @vitejs/plugin-react 6.3.1, @tanstack/router-plugin 1.170.0 (file-based routes, each page loaded on its own), tailwindcss and @tailwindcss/vite 4.3.5, @types/react 19.3.3, @types/react-dom 19.3.0, @types/node 26.6.11, openapi-typescript 7.13.0, vitest 5.1.2, jsdom 31.0.1, @testing-library/react 16.3.3, @testing-library/dom 10.4.2, eslint 10.16.0, @eslint/js 10.0.1, typescript-eslint 8.74.0, eslint-plugin-react-hooks 7.1.1, globals 17.15.0, prettier 3.10.2. GitHub action: `actions/setup-node@v7`. No Temporal polyfill yet: "today" comes from the API until the outbox needs Sofia's date on the device (D15).
  - **Crash reports** (pick 4a): **the browser makes the error ID** (gen 1's alphabet, the same rule as Go's), so the panel shows it at once, even offline, then sends it to `POST /api/v1/crash-reports`. If the ID is already in the log, the API gives a new one and the panel shows that. A report holds codes only: the ID, the kind (render, script, promise, chunk, test), the built-in error type, the page's route pattern (never the address) and the build's commit; never the error's message or stack, the address or anything on the page. The log line is event `web.crash`, its cause `web.<kind> <ErrorType> page=<pattern>` (plus `stale` for a tab on an older build). At most one report per crash and five per page load. An API problem that already has an ID is shown with that ID and not reported again. **The route is closed on production until sign-in** (pick 4c), like every route since phase 9: an open route that writes would let anyone fill the log. Phase 12 decides whether the sign-in page may report.
  - **Production before sign-in** (pick 5a): Home asks for its view, and on the 404 says "The pages open once sign-in arrives (phase 12)", with the version from `/api/v1/health` and a link to the golden checks. Previews show "Day N".
  - **Vercel builds the web app remotely** (pick 6a): `vercel.json` runs `cd web && npm ci` and `npm run build`, serves `web/dist`, sends Go's routes to the Go function first and every other address but `/assets/` to the app's page. The static security headers stay, `/assets/` files are cached for a year, and the placeholder `public/` is gone. CI builds and checks the same code first (the Web job), and the health check after each deploy confirms the page, a deep link, a 404 for a missing file and the crash route (closed on production, a test report on previews). The other choice, deploying CI's own build (`--prebuilt`), was turned down: a bigger change to the deploys, and it would pull Vercel's settings into the runner.
  - **The headless component library: React Aria Components** (pick 7a; 1.23.0 on 2 Dec 2026): the widest set (date pickers, comboboxes, keyboard reordering for A11Y-1, toasts), tested with screen readers on phones, styled with Tailwind. Chosen now, installed with the first component in phase 18. Considered: Base UI 1.9.0 (fewer components, no date picker), Radix 1.8.4 (direction less clear), Headless UI (last release April 2026), Ark UI.
  - Smaller: the data cache lives in memory only, refetches on returning to the tab (A5) and drops every view when Home reports a new reading position (D8); file sizes wait for the media phase (rounding is Go's, D7 R2); `/dev/crash` is in every build; ESLint refuses rounding in React (`Math.round`, `toFixed`…), as Go's linter refuses floats; system fonts and placeholder colours until the design system (phase 17).
- *Phase 12 (12 Dec 2026):* **the sign-in page** (`/sign-in`) is a real form with a visible name field (`autocomplete="username"`) and a passphrase field (`current-password`), a Show/Hide toggle, no blocked paste, and errors in an alert region; it returns to the page asked for, only inside the app. **`/account`** lists the signed-in devices, Sign out, and Sign out everywhere (asks first). Locked pages check the session before loading; any 401 mid-page empties the in-memory cache and leads to sign-in with "You were signed out. Sign in to carry on." A crash while signed out is held (codes only, this tab's sessionStorage, at most 5) and sent right after sign-in. When the first real form arrives (phase 24), a sign-in dialog over the page that keeps what was typed is the better choice. No new npm module.

### D12. Safety net and workflow (pillar 10, settled 7 Dec 2026)
- **One repository** with a folder per part: `web/` (React), `server/` (Go; *changed 9 Dec 2026 in phase 1.1, option A: Vercel turns every file in `api/` into its own function, so `api/` holds only Vercel's thin entry files, one for the Go API and later one per Python function, and the code lives in its part's folder*), `media/` and `jobs/` (Python), `contract/openapi.yaml`, `db/migrations/`, `tools/move/` (the move tool), `docs/` (research, design, language intros), `data/` (never committed).
- **S1. Public on GitHub** (standard CI runners are free and unlimited on public repositories; it doubles as a portfolio piece). Owned by a personal account: Bobi's main one or a second personal one, not an organization (Vercel Hobby can't link organization-owned repos). Secrets live in Vercel; the reference files and the gen-1 snapshot are never committed. Bobi's reading log in the golden test files becomes public (accepted).
- **Lint and format per language:** `gofmt` and `golangci-lint` (with the `float64` ban), `ruff`, ESLint and Prettier, TypeScript strict (TEST-6).
- **Dependency and secret checks in CI:** `govulncheck`, `pip-audit`, `npm audit`, Dependabot alerts, a secret scan (SEC-6).
- **Spoiler guard:** a pre-commit hook on the laptop compares staged files against the local master lists, and the same check runs in CI against a salted, hashed copy of the still-hidden names stored as a GitHub secret (this also covers cloud sessions, where Claude itself could write a later-volume name it knows). It blocks the change and reports only the file and line, never the name. The hashed list is regenerated when the reading position moves.
- **Instructions for Claude Code:** a root `CLAUDE.md` (project, spoiler and phase rules) plus one per folder with that language's code rules; each language gets a short intro in `docs/` when it joins.
- **S2. Tests: B now, C later.**
  - Go: the rules (D7), the API handlers, tests against a real Postgres running inside CI, the spoiler leak test.
  - Python: media checks, jobs, the sheet-push builder against a fake sheet, the move tool against a made-up gen-1 backup.
  - Contract: Schemathesis (generated requests checked against the contract), a breaking-change check on the contract file, generated TypeScript types that fail the web build when the contract changes underneath.
  - Web: Vitest for the formatting module and components.
  - End to end: Playwright through the main flows (sign in, log pages, rate a story, reorder the queue) at laptop and phone sizes, accessibility scans (TEST-2, TEST-3), and an on-screen spoiler check.
  - **Later phase (C):** screenshot comparison of every page in all four themes (TEST-4), once the design has settled.
- **S3. A preview of every phase:** each phase's branch gets its own preview address with its own Neon branch (*from phase 6 CI publishes it, after the spoiler guard and the database checks; Vercel's own automatic builds are off*); CI must be green; the phase report lists what to try; Bobi checks on the laptop and the phone; then it merges. Phases with nothing to click have a **golden-check page** in the preview (each golden number, expected vs actual, green or red). *Phase 2 (9 Dec 2026, option A): the page lives at `/golden` and shows on production too; it holds only the golden files' numbers and titles, already public in the repository.*
- **S4. Phase numbering and versions:**
  - **Phase 0** is Bobi's own preparation (folders, installing the languages, accounts), split into 0.1, 0.2… as needed.
  - Then **phases 1, 2, 3…**; a phase split or inserted later gets a decimal: **1.1, 1.2…** This replaces gen 1's letter rule (12a). Once approved, numbers never shift.
  - **App version = the last finished phase** (after phase 14.2 the app is 0.14.2); the switch from gen 1 makes it 1.0. A **"What's new"** page lists each phase's notes (REL-2, HELP-2).
  - *Phase 13 (12 Dec 2026, Bobi's picks 1a 2a 3a 4a 5a):* **"What's new" is a locked API route** (`GET /api/v1/whats-new`), not part of the web bundle, so it needs a session like every page. It is made from `docs/phase-notes/` by `go run ./server/cmd/whatsnew` and built into the program; it shows each phase's "What it built" and "Changed during phase N" (not "Left over" or "What to check"), newest first, the newest open. The notes' Markdown is read into plain structure by Go (no Markdown module). **One version, checked:** `buildinfo.go` stays the source; the contract, `web/package.json` and its lockfile must match it (a test), and the newest notes must say it. The "New" dot on the gear menu and the Settings link (HELP-2, HELP-3) wait for the app shell and Settings.
- **One phase = one branch = one squashed commit**, with gen 1's "Changed during phase N" notes. Bugs found while building go to their own chat.

### D13. Operations (pillar 11, settled 7 Dec 2026)
- **Bobi's laptop:** AMD Ryzen 5 5625U (6 cores, 12 threads, 2.3 GHz), 16 GB RAM (13.8 GB usable, shared with the graphics), Windows 11 64-bit, 474 GB SSD (285 GB free), integrated AMD Radeon graphics. Enough for this stack; memory is the limit. Gen 1's slowness came from the laptop also being the always-on server; in gen 2 it runs no server and no database.
- **O1. Building happens mostly on the laptop:** Claude Code in the terminal, the toolchains installed natively on Windows, the app run locally against a Neon development branch. **Sometimes a cloud session** (Claude Code cloud sessions, included in Pro, same usage limits): to start or steer a phase from the phone, or let it run while the laptop is closed. Phases that need Bobi's private local files (the master lists, the real gen-1 move, the restore drill) always run on the laptop.
- **Laptop rules:** no Docker Desktop and no local Postgres (Docker runs only in CI); no WSL2 needed; the heavy browser test suites run in CI (locally only to debug); LF line endings enforced by `.gitattributes` (gen 1's CRLF lesson).
- **O2. Logs: our own log table in Postgres** (`ops` area): warnings, errors with their IDs, key events (sign-ins, job runs, pushes); kept 30 days; a log page in Settings (LOG-2). A crash in the browser is reported to the API under the same ID its crash panel shows. Vercel's own logs (kept one hour on Hobby) only for the moment.
  - *Phase 8 (11 Dec 2026, Bobi's picks):* the table is `ops.log` (migration `00011`). **The 30-day clean-up happens on write** (pick 4a): each new line deletes the lines older than 30 days in the same statement, so no job is needed; a daily job may take it over later. **Until the log page, an error ID is looked up in Neon's SQL Editor** (pick 5a; the runbook has the query). No public route reads the log. Each line is also printed for Vercel's own log, which catches it when the database can't.
  - *Phase 11 (12 Dec 2026):* the browser's crash reports arrive as `web.crash` lines under the ID their panel shows (D11, phase 11, pick 4a).
  - *Phase 12 (12 Dec 2026):* sign-in's key events are `auth.signed_in`, `auth.sign_in_failed`, `auth.slowed` (only when a slow-down starts, cause `address` or `flood`), `auth.signed_out` and `auth.signed_out_everywhere`, each with the session's row ID (never the token) and never the address. A try blocked by the slow-down, and a signed-out 401, write no line.
- **Fixed rules:**
  - Region: Vercel functions and Neon in Frankfurt (or the nearest European region), confirmed in phase 0. *Neon confirmed 9 Dec 2026: AWS Europe Central 1 (Frankfurt). Vercel's function region set to fra1 (Frankfurt) in `vercel.json`, confirmed by the health check in phase 1.1 (9 Dec 2026).*
  - The phone uses the installed app at the `vercel.app` address, signed in once per device. No Tailscale.
  - Deploys: production only from `main` after CI; a schema change first gets its Neon restore-point branch (DB2); after each deploy CI calls `/api/v1/health` (database reachable, version); if it fails, Vercel switches back to the previous deployment (REL-3).
    - *Phase 8 (11 Dec 2026, Bobi's pick 2a): check before switching.* CI deploys to production without moving the public address (`--skip-domain`), checks the new deployment's health (version, commit, database at this code's migration or later, security headers), promotes it, checks the public address, and rolls back if that fails. Hobby rolls back only one step and charges nothing for rollback or promote. Previews get the same check. **Migrations only add**, so the previous version still runs on a migrated database after a rollback; a breaking change is split across two phases. Security headers (SEC-3) come from Go for its answers and from `vercel.json` for static files; Vercel adds HSTS itself, and its `Server: Vercel` header can't be removed (accepted).
  - A status section in Settings: version, last backup, last sheet push and pull, recent job runs, a "What's new" link (LOG-4, HELP-3).
  - Secrets: Vercel's settings (production and previews kept separate) plus a local `.env` that is never committed. *Phase 6: production's `DATABASE_URL` is a Vercel Secret (Production only); each preview's is given to its deployment by CI; CI's Neon API key is the GitHub secret `NEON_API_KEY`. Phase 7: both sign in as `rezero_api`; the laptop's `.env` adds `MIGRATE_DATABASE_URL` (the owner, for migrations).*
- Gen 1's hosting phases 40–42 (Windows service, Tailscale, deploy script, reconnect screen) are replaced by this.

### D14. Product and features (pillar 12, settled 8 Dec 2026)
- **Full parity (DB6):** every page and feature gen 1 has is rebuilt; this walk decides what comes on top.
- **Verdicts:** *with its page* (built as part of the page it belongs to); *own phase* (its own phase; before or after the switch is decided in pillar 13); *out* (not doing; can be reopened); *settled* (decided in an earlier pillar).
- **Already decided by earlier pillars (32):** in: LOOK-1, LOOK-4, PHONE-1, PHONE-5 (D10, D11); FRM-5, SEC-2, SEC-5, SEC-9, A11Y-6 (D8); NAV-4, SEC-8 (D11); REL-1, REL-2, TEST-1 to TEST-6 with TEST-4 later, SEC-6, HELP-2 (D12); REL-3, LOG-1 to LOG-4, HELP-3 (D13); DATA-1, DATA-5 (D9); DATA-6 (D6). Obsolete in gen 2: SEC-1 (.NET upgrade), SEC-4 (localhost only).
- **Batches:** 1 navigation, search, lists (done); 2 forms, feedback, look, accessibility, phone; 3 data safety, performance, the rest of security, import/export, help, notifications; 4 reading, notes and stats that need no research; 5 after R3, R4, R5: goals and streaks, forecasts and recaps, the release tracker, spoiler-gated info, character and location pages, gen 1's "later" list, and Bobi's own new ideas.

#### Batch 1: navigation, search and lists (7 Dec 2026)
| ID | Feature | Verdict |
| --- | --- | --- |
| NAV-1 | Command palette (Ctrl+K) | Own phase |
| SRC-1 | Global search results page | Own phase, with NAV-1 |
| SRC-2 | Typo-tolerant, alias-aware search (aliases of met names only) | With SRC-1 |
| SRC-3 | Match highlighting | With SRC-1 |
| NAV-2 | Recent items | With NAV-1 |
| NAV-5 | Return to where you were (scroll and filters) | With its page |
| NAV-8 | Descriptive page titles (never an unmet name in a tab title) | With its page |
| NAV-9 | Real 404 and error pages | With its page |
| NAV-10 | Skip link and landmarks | With its page |
| SRC-5 | Filter chips, result count, "Clear all" | With its page |
| NAV-7 | Previous / next on detail pages | Own phase |
| SRC-7 | Group by (camp, status, source…) | Own phase |
| SRC-8 | Bulk select and bulk edit | Own phase, after Undo (FBK-1) |
| SRC-11 | Export this view | With the exports (batch 3) |
| NAV-3, NAV-6, SRC-4, SRC-6, SRC-9, SRC-10, SRC-12 | Pins, breadcrumbs, saved views, multi-level sort, column chooser, inline edit, virtualised lists | Out |

#### Batch 5a: streaks, forecasts and recaps (8 Dec 2026, from R4)
- **Rule: gen 1's numbers stay exactly as they are** (the strict streak, the single-pace queue dates): the golden checks prove them and the sheet's Dashboard reads them. The new numbers are added beside them, never instead.
- **H1. A forgiving layer beside gen 1's streak:**
  - **Day types:** reading day; **planned rest** (at most 2 per Monday–Sunday week, declared no later than 48 hours after the day); **paused** (illness or travel; unlimited; left out of all statistics and forecasts); unplanned gap. Today without pages is "pending", never a gap. New table `day_mark` (date, kind, note, declared at).
  - **Forgiving streak:** walking back from yesterday (today too if read), one unplanned gap in a row is allowed (grace 1); paused days are skipped; the streak never starts with a gap; its length = reading + rest + grace days, always shown with that breakdown.
  - **Habit strength** (Loop's method, exact decimals): S = 0 on 1 Jul 2026; reading day: S = S × 0.948078 + 0.051922; planned rest or paused: unchanged; unplanned gap: S = S × 0.948078; today pending: unchanged. Shown as S × 100, rounded half away from zero.
  - **"Reading days" is the headline number** (it only grows).
  - **Optional weekly goal** (default 4 reading days a week; a week with x paused days needs ⌈4 × (7 − x) ÷ 7⌉); the current week never breaks it ("2 more reading days this week").
  - **28-day consistency rate** = reading days ÷ (28 − rest − paused).
  - **Neutral wording**, no red zero states, no guilt notifications; the heatmap shows rest and paused days in their own calm style.
  - Settles GOAL-2 (as planned rest days), GOAL-5 (a gentle line on Home, no notifications) and STAT-6 (the habit score).
- **H2. Finish dates as a range** (in the Go rules engine, whole numbers only, golden-tested with fixed seeds):
  - Daily pages over the **last 56 calendar days** (paused days removed; rest days and gaps count as zero), cut into **7-day blocks**; **10,000 trials** replaying random blocks until the remaining pages are reached (capped at 3,650 days); a 32-bit seeded generator (seed from today's Sofia date and the remaining pages, so it doesn't change on refresh) with unbiased index draws.
  - **10th, 50th and 90th percentile** by nearest rank (sorted days at positions 999, 4,999 and 8,999). Finish date = start + days − 1, where start is today if nothing is logged today yet, otherwise tomorrow. Queue items use their cumulative remaining pages, so ranges widen down the queue.
  - **Minimum history:** 28 days with at least 8 reading days; otherwise an "early estimate" label on the single pace.
  - **Fallback:** the simpler method (percentiles of rolling 7-day totals).
  - **Showing it:** a range bar with "Likely 17 Dec – 6 Jan · 50-50 by 22 Dec" ("could be as late as" for the 90th; "9 in 10 chance by"); never the middle date alone; a 20-dot chart behind a tap (dot i at sorted position 250 × (2i − 1) − 1); a fan chart on the queue (stacked range bars on the phone).
  - **Calibration log** (new table `forecast_calibration`): the range when a book starts vs its actual finish; about 8 in 10 should land inside.
  - From gen 1's planned phase 34: an "if I read X pages a day" slider and "current chapter done by…".
  - **Gen 1's single projected dates stay** in the queue and the sheet.
- **H3. Recaps, in this order:**
  1. **A recap for every finished book** (4–5 cards): dates and day numbers, pages, reading days, best day, rating, forecast vs actual.
  2. **A stats engine with personal records:** best day, best week (rolling 7 days), busiest month, typical reading day (the median), longest forgiving streak, rest taken, comebacks, first and last session. Includes STAT-7 and a year / all-time switch (STAT-2).
  3. **The day-365 recap** (10 cards; unlocks Wednesday 30 Jun 2027). **Hard deadline: it must ship before that date.**
  4. **Share images** drawn in the browser (Canvas, 1080 × 1920) with a "hide titles and covers" option; shared through the phone's share sheet, with a download fallback (LOOK-7).
  5. **An accessible card viewer:** never auto-advancing; tap zones, Previous/Next buttons and arrow keys; focus moves to each card's heading ("Card 3 of 10"); reduced motion honoured; every card has a text equivalent.
  6. **Later:** milestone recaps (days 100, 200, 300; page milestones), which covers GOAL-3.
  - No recap, queue card or share image ever shows a chapter title or the title of an unread book.
- **Small ones:** GOAL-1 (multiple goals): the weekly goal is enough, the rest out. GOAL-4 (weekly review): out. STAT-8 (on this day): own phase, useful only from Jul 2027.

#### Batch 5b: the spoiler system, releases, gen 1's "later" list (8 Dec 2026, from R5)
- **P1. Upgrade the name system only.** No AI-written descriptions; Bobi's own notes stay the only text. On top of gen 1's met rule:
  - **Names unlock at the chapter where they first appear**, using the chapter maps, instead of when the whole volume is finished; volume level stays the fallback. The master lists need first-appearance chapters, from a future research run through DB4's file pipeline.
  - **Identity links:** two names that turn out to be one person stay two entries until the reveal, then merge (fixes gen 1's "aliases can reveal identities" trap).
  - **Placeholders** ("the stranger in Volume 2") for someone met but not yet named.
  - A **"report spoiler" button** on any item, which pushes that item's reveal later.
  - The full companion system (facts, versioned descriptions, an AI-prepared encrypted store, a review queue) stays an option for after the character pages exist.
- **P2. A release tracker, as its own phase:** a weekly Python job. Sources: RanobeDB (its dumps, or its API behind a wrapper), LNRelease (official English dates; its licence checked first), Japan's National Diet Library (Japanese forthcoming books; credit required). **Titles, subtitles, blurbs and covers are dropped before anything is stored or logged:** only series, volume number, language, format, ISBN and date are kept. Observations are kept append-only with a date history (delays shown as "was …"); matching by ISBN; the queue and the publication records get the dates, and the "volumes out in English" setting can update itself. An "About / data sources" page carries the credits. Development uses recorded test data with fake titles, so a Claude Code session never prints a real one. Free; about a hundred requests a week; no scraping of stores.
- **P3. Gen 1's "later" list:**

| Idea | Verdict |
| --- | --- |
| Spoiler guard | Covered by P1 |
| Rubric what-if lab (try other values or formulas on a story without saving) | Own phase |
| Side-by-side comparison of two stories | Own phase |
| Re-read tracking (re-reads as their own journeys with progress and stats) | Own phase |
| Library and wishlist (editions owned: physical, digital, PDF; what to buy next) | Own phase, next to the release tracker |
| Anime and manga mapping | Out for now (outside data, extra spoiler surface); can be reopened |
| Extra photos per page, "change photo" | Decided by the design exploration |
| Covers grid on Side content | With its page, as a view option (covers follow the cover rule) |
| World timeline (gen 1's phase 39) | Own phase, late (placements need fixing by hand) |

- **P4. Bobi's own ideas:** none yet; the list stays open.

#### Batches 2–4: the rest of the catalogue (8 Dec 2026)
Gen 1's rejections stay: READ-1 (reading timer), NOTE-5 (backlinks), NOTIF-1 (ntfy push), NOTIF-3 (browser push). Items gen 1 had already approved (✓) stay approved.

| ID | Feature | Verdict |
| --- | --- | --- |
| FRM-1 ✓ | Warn before leaving unsaved changes | With its page |
| FRM-3 | Error summary plus messages by each field | With its page |
| FRM-4 | Smart defaults (today, current book, next page) | With its page |
| FRM-7 | Phone-friendly page entry (+5, +10, +20, "To the end") | With its page |
| FRM-6 | Duplicate warning (similar title, overlapping session) | With its page |
| FRM-2 | Draft autosave ("Restore draft?"); also covers FBK-4 | Own phase |
| FBK-1 ✓ + DATA-2 ✓ | Undo instead of "Are you sure?", plus a 30-day Trash | Own phase, together |
| FBK-2 | One snackbar style and its rules | With the design system |
| FBK-3 ✓ | Reconnect screen | Becomes the offline banner of N1 |
| FBK-4 | Keep work across disconnects | Covered by FRM-2 and N1 |
| FBK-5 | Skeleton loaders | With its page |
| FBK-6 | Progress for long jobs (backup, Pull, the move) | With its page |
| FBK-7 | Sheet status panel (last push, pending, last error, Retry) | With its page (Settings' status section) |
| LOOK-2 | Text size (90–130%) | With its page (Settings) |
| LOOK-3 | Choose the start page | With its page (Settings) |
| LOOK-5 ✓ | Complete icon set | With the PWA (phase 20) |
| LOOK-8 | Voice and tone sheet | With the design system |
| LOOK-6 | Print stylesheet | Out |
| A11Y-1 ✓ | Reorder without dragging | With its page |
| A11Y-2 | Focus never hidden under the sticky top or bottom bar | With its page |
| A11Y-4 | Screen-reader announcements ("Saved", live score) | With its page |
| A11Y-5 | Checks at 320 px width and 200% zoom | With its page (part of the browser tests) |
| PHONE-2 ✓ | Long-press shortcuts on the app icon (Log reading, Daily Log) | With the PWA (phase 20) |
| PHONE-3 ✓ | Safe areas (notch, gesture bar) | With the PWA (phase 20) |
| PHONE-4 | Offline page | Covered by N1 (the app opens offline on its last data) |
| SEC-3 ✓ | Security headers | With the first deploy |
| SEC-7 | Upload hardening (byte checks, private storage) | With the media service |
| DATA-3 ✓ + READ-4 | Change history (History tab, revert a field) and a per-story activity journal | Own phase, together (`change_log` records from day one) |
| DATA-4 | Integrity check page (orphans, missing files, overlapping sessions, sheet vs app) | Own phase |
| DATA-7 | Resilient sheet sync | Settled (W2) |
| PERF-1 | Thumbnails and WebP | With the media service |
| PERF-2, PERF-3 | Compression and caching; index review | With its page |
| PERF-5 | Speed budget (Home usable within 2 s on mobile data) | With its page (a check in CI) |
| PERF-4 | Cache computed stats | Out (everything is calculated per request, D7) |
| REL-4 | Feature flags | Out (the preview of every phase covers it) |
| HELP-1 | Keyboard shortcuts and cheat sheet | With NAV-1 |
| HELP-4 | Info icons linking to "How it's calculated" | With its page |
| HELP-5 | Runbook and developer docs (restore, replace keys, new laptop) | With its page, updated every phase |
| HELP-6 | First-run setup | Out (the restore tool covers it) |
| NOTIF-2, NOTIF-4 | Email summary; notification centre | Out |
| IO-1 | Download everything (JSON, plus gen 1's Excel download) | With the backups |
| IO-2 + SRC-11 | CSV and Markdown exports, "Export this view" | Own phase, together |
| IO-5 | Calendar feed of projected finish dates (a secret link) | Own phase |
| IO-3, IO-4 | Import with preview; read-only key for scripts | Out |
| READ-2 | A "Paused" status (left out of projections) | Own phase, after checking how the sheet's formulas treat a new status |
| READ-3 | Stop-point note | Out (the chapter maps cover it) |
| READ-5 | "What should I read next?" picker | Out |
| READ-6 | Format and edition | Covered by library and wishlist |
| NOTE-1 + NOTE-4 | Quotes and highlights, plus a quote card on Home | Own phase, together |
| NOTE-2 | Session note | With its page (gen 1's note) |
| NOTE-3 | Written review per side story (Markdown) | Own phase |
| NOTE-6 | Personal glossary | Out for now |
| STAT-1 | Every chart viewable as a table | With its page |
| STAT-3 | Pages-per-session distribution | With the stats engine (H3) |
| STAT-9 | Chart markers (volume finishes, milestones) | With its page |
| STAT-5 | Score analytics (band spread, averages by arc and tag, which component pulls scores down) | Own phase |
| STAT-4 | When I read (time of day) | Out (needs the rejected timer) |
| — | Tags and themes (gen 1's planned phase 36) | Own phase |

**The catalogue walk is complete:** all 132 features now have a verdict.

### D15. Sync and native apps (pillars 6 and 9, settled 8 Dec 2026, from R2)
- **N1. An offline outbox in the web app, as its own phase right after Log reading works.** Saves made without signal (logging pages first; then edits, ratings, queue moves) wait on the device and send themselves when back online: on app open, when the connection returns, and through Chrome's background sync where available. Each save carries its own operation ID so a retry never counts twice (a `processed_ops` table in the API), shows as "pending" until confirmed, and **fixes its Sofia date on the device at the moment it is logged** (a session logged at 23:50 and sent at 00:10 keeps the earlier date). The phone asks the browser for persistent storage, and the app opens offline on the last data it had, labelled "as of…".
- **From the start, the schema carries what sync needs:** a version number (already in D6), a `deleted_at` marker (soft delete) and a change counter from one global sequence on every synced table, plus `processed_ops`. When a logged page reveals something, the API bumps the change counter of the newly visible rows in the same transaction, so the next sync picks them up.
- **Conflicts (policies):** two sessions for the same day from two devices are both kept (flagged if their pages overlap: keep both, merge, or delete one); the same entry edited on two devices returns "changed elsewhere" with field-by-field choices (never silent last-write-wins); an edit to something deleted elsewhere offers "restore with my changes" or "discard"; a queue reorder from another device shows the server's order with a short notice. Deleted rows are kept as markers long enough for slow devices (at this size, indefinitely).
- **N2. Later apps sync through our own Go API:** one "what changed since" request, filtered by the same reveal rules as every other answer, plus a full resync as a safety valve. **No sync engine** (PowerSync, Electric, Zero): they keep Neon awake permanently and would use up the free compute in about 16 days.
- **N3. The Android app (later, optional): Capacitor**, the same React app wrapped as an Android app. Sideloaded, signed with Bobi's own key (backed up in at least two places; a lost key means reinstalling and losing local data). Before Google's developer verification reaches Bulgaria (planned for 2027), register the **free "limited distribution" account** (email only, up to 20 devices). No Play Store ($25 and a government ID, not needed). In the wrapper there's no background sync: the outbox sends on resume and when the connection returns.
- **N4. The desktop app: the installed web app** on Windows (free, no signing, updates itself). A native shell (Tauri 2) only if ever needed; Windows code signing costs money and Microsoft's service isn't offered to individuals in Bulgaria.
- **N5. Numbers while offline:** show the last numbers the server sent, labelled "as of…", and mark anything touched by pending saves as provisional. Only if a native app ever needs live offline numbers: a TypeScript copy of the rules, checked against the same golden files as Go (S4 allows this).
- **Dates in TypeScript:** "today" is always computed explicitly for Europe/Sofia (the Temporal API, with a polyfill where missing), never from the device's own time zone; day counts on plain dates, never by dividing milliseconds (summer-time changes).

### D16. Character and location pages (pillar 7 part 2, settled 8 Dec 2026, from R3)
- **Fixed grammar, variable vocabulary.** The grid, body font, navigation and data sections (appearances, side stories, ratings, notes) never change. A **theme kit** changes only the frame: one hue (main cast at least about 25–30° apart); one display font from 3–5 free OFL fonts (names and headings only); a crest or monogram; a texture from about 8 families; a motion personality from 4–6 (still, drift, snap, bloom…); a hero layout from 4–6; an optional signature line and epithet.
- A kit is **fetched with its page**, never built into the app; its font loads only when the page uses it; its colours are CSS variables on the page.
- Every kit is **contrast-checked in all four themes** (WCAG 2.2 AA), and a failing kit is refused. Text never sits directly on a texture. In Black and white a kit keeps crest, texture and font but loses its hue; in High contrast its colours give way to the theme's own.
- **Locked things are not rendered at all:** no silhouettes, "?" slots or counts.
- **Seeds never come from hidden facts** (never an ID, ability, allegiance or lineage).
- A **kit lab** page previews a kit in all four themes, at phone width, under reduced motion and in greyscale, with its contrast report.
- **K1. Tiers:** A (main cast and major places, hand-tuned), B (recurring: generated plus a few choices), C (minor: generated from the name only). Entities can be promoted as they grow in the story. **Sorting characters (side-story ones included) and places into tiers is its own phase, further back:** character and location pages are core to the app but not top priority (Bobi); the same for location pages. Until then, the Characters and Locations lists keep monograms, which are also the C tier's default.
- **K2. Claude proposes kits** (Bobi: 30–60 minutes per character is too much, with well over 30 unique characters). **Risk accepted:** Claude knows the whole series. Safeguards:
  1. Proposals only for names Bobi has met, from the API's filtered view of each (name as known, first seen, stories read, Bobi's notes) and the curated vocabularies; in batches, for example after finishing a volume.
  2. Hue, crest, texture, motion and layout come only from what is visible at first appearance (looks, role so far, kind of place). Each choice carries a one-line reason citing only visible facts; a proposal without one is rejected.
  3. **No signature lines from Claude** (a remembered line could come from a later volume or be misquoted); Bobi types them if he wants.
  4. Bobi approves each batch in the kit lab (about 1–2 minutes per entity). A kit changes only when he approves a new proposal after reading further: **no hidden stages are stored.**
  5. Kit text fields pass the spoiler guard (D12).
- **K3. Kits are generated in the kit lab when saved:** TypeScript with Adobe's Leonardo (colours generated from target contrast ratios, per theme). The finished tokens for every theme and the crest drawing are stored; the API serves them, filtered like everything else. This is design, not the scoring maths, so S4 doesn't apply.
- **K4. Our own crest generator:** a monogram letterform in a frame (ring, shield, lozenge…) with one to three ornaments from a set drawn for this app.

### D17. The phase list (pillar 13, drafted 8 Dec 2026, settled 9 Dec 2026)
- **Catalogue items approved in gen 1 (✓) are approved for gen 2** (Bobi, 8 Dec 2026).
- **Three versions of every page.** Each page gets a design phase that builds three versions as clickable mockups (sample data, on the preview); Bobi tries them on the laptop and the phone and picks one, or asks for changes. The pick is recorded in `docs/design/`, and the next phase builds it. The same goes for new pieces that aren't whole pages (streak and forecast pieces, recaps).
- **As many phases as needed.** Each says what it builds and what Bobi checks. Gen 1 planned 43 and built 29; gen 2's draft has 136 plus phase 0.
- **Six importance tiers**, so the most important phases stand out:

| Tier | Name | Score | Meaning |
| --- | --- | --- | --- |
| 6 | **Foundational** | 10/10 | Everything after stands on it, or it changes the whole app at once |
| 5 | **Critical** | 9/10 | Core daily use, the safety of your data, or the parts every page relies on |
| 4 | **Major** | 7–8/10 | A full page or feature used often |
| 3 | **Notable** | 5–6/10 | A clear improvement or a secondary page |
| 2 | **Modest** | 3–4/10 | A small feature or a convenience |
| 1 | **Minor** | 1–2/10 | A small touch with little impact |

- **Numbering** as in D12 (S4): phase 0 is Bobi's preparation (0.1–0.4 in the draft); then 1, 2, 3…; a split or a later insert gets a decimal (12.1, 12.2…).
- **Order in the draft:** the Go rules engine and its golden checks first, then the database, the API and its leak tests, then the web app; languages join one at a time (Go in phase 2, React and TypeScript in 11, Python in 21); three design concepts, then the design system, then each page's design and build; gen 1's data moves in early so pages are checked against real numbers; full parity and the switch (phase 78, version 1.0) before new features; the streak, forecast and recap block straight after the switch for the 30 Jun 2027 deadline.
- **Phases marked (laptop)** need Bobi's private local files and always run on the laptop (O1).
- **Approved 9 Dec 2026 as `ROADMAP.md`:** 137 phases in blocks A–T (Foundational 7, Critical 21, Major 39, Notable 48, Modest 21, Minor 1); its numbers are frozen. The draft (`ROADMAP-draft.md`) was not kept.
  - Blocks 0, A and B were walked through and changed: block 0 became a done record; **phase 1.1 (the first deploy: Vercel project, Frankfurt function region, previews) split off phase 2**; the spoiler guard scans the whole first commit and handles hidden names that are ordinary words; each language's folder and `CLAUDE.md` arrive when it joins; seeds hold no name past Bobi's position (arc and period names go through `reveal` and the reference loader); phase 6 cleans up old Neon branches (Neon Free's branch limit); phase 12 locks every API route and adds sign-in tests to CI.
  - Blocks C–T were approved as drafted, without a walkthrough (Bobi's choice).
  - **Numbering (option B):** inserts and splits get decimals even before approval, as small patch releases (phase 1.1 → version 0.1.1). Chosen over renumbering cleanly.
  - **Deadlines checked:** Bobi's pace (30 gen-1 phases in 2–3 days, up to 10 a day) leaves room for both. Likelier limits: Claude Code's usage limits (a bigger plan would cost money; not needed) and the time design picks take.

## Carried over from gen 1 (until a pillar says otherwise)
- The rules in the project instructions: discussion first; free (flag anything that could cost money); no secrets in files; no spoilers (reading position Volume 6 on 7 Dec 2026); exact decimal maths with half-away-from-zero rounding; English UI, decimal point, "28 Nov 2026" dates; real numbers only; the sheet write rule if the sheet stays.
- Every rule and calculation in `03-rules-and-maths.md`, checked by the golden files in `10-golden-checks.md`.
- Phases: one Claude Code session each; once approved, numbers never shift. Each phase ends with something Bobi can run and check, and one commit. Numbering: see D12 (phase 0 for Bobi's preparation, decimals such as 12.1 for splits and later inserts).

## Deadlines for the phase list
- **The day-365 recap must ship before Wednesday 30 Jun 2027** (D14, batch 5a).
- Register the free Android "limited distribution" account before Google's developer verification reaches Bulgaria (planned for 2027), if the Android app is going ahead (D15). (Phase 0.1, optional.) *9 Dec 2026: Bobi deferred it; he isn't sure a native Android app is needed. Revisit in early 2027, checking Google's current sign-up steps then.*
- In `ROADMAP.md` (D17): the day-365 recap is phase 89; the next master lists (phase 92) must be loaded before Bobi finishes Volume 9. *9 Dec 2026: Bobi has finished Volume 6 and not started Volume 7.*

## Open questions (settle in the pillar named)
- **Per-file upload limit** (gen 1: 100 MB; Bobi's largest file so far about 16 MB). (the media phase, 38 in the draft)
