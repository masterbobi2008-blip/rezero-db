# Re:Zero DB gen 2: roadmap

**Approved by Bobi on 9 Dec 2026** (pillar 13, D17 in `GEN2-DECISIONS.md`). Built from the draft of 8 Dec 2026. 137 phases plus phase 0. **Phase numbers never shift:** a phase split or inserted, before or after approval, gets a decimal (1.1, 12.1, 12.2…), and the app's version follows it (0.1.1 after phase 1.1).

### Changed during approval (9 Dec 2026)
- Block 0 became a done record.
- Block A: new **phase 1.1** (the first deploy) split off phase 2; phase 1 scans the whole first commit and handles hidden names that are ordinary words; folders and per-folder `CLAUDE.md` files arrive with their language; seeds hold no name past Bobi's position (phases 5 and 7); phase 6 only adds branches to the existing Neon project and cleans old ones up (Neon Free's branch limit).
- Block B: phase 12 locks every API route and adds sign-in tests to CI; phase 13's check counts phase 1.1.
- Blocks C–T: approved as drafted, without a walkthrough (Bobi's choice).
- Deadlines checked: at Bobi's pace (often 10 or more phases a day in gen 1) both deadlines have room; the limits more likely to slow things are Claude Code's usage limits and the time design picks need.

### Changed after approval (13 Dec 2026)
- Block C: **concept 3 replaces the codex.** After phase 15, Bobi worked out a new third direction in a planning chat: "spirit lights through the year", a painted nature scene for each season and time of day over a dark spirit-lights deck. Phase 16 builds it instead of the codex; no phase number moves. The brief and the twelve scene sketches are in `docs/design/` (`GEN2-DECISIONS.md`, D10 G6, "Phase 16").

### Changed after approval (20 Dec 2026)
- Every design phase from phase 31 on: the design choices are made in the Claude desktop app, question by question in the chat, and only then built as one artifact; Claude Code writes the hand-off (a prompt and its files) and builds the picks (see "How a phase works"; D17 in `GEN2-DECISIONS.md`). The "Builds: three versions. You pick one." lines now say so. Phases 24 and 27 already worked this way.

### Changed after approval (25 Dec 2026)
- **Building goes faster** (`GEN2-DECISIONS.md`, D18): from phase 35 on, a design phase ends at the picks and the prototype, and the build phase builds the page once, straight on real data. One build and one design can run at the same time.
- **Five phases added, no number moves:** 34.1 (faster checks), 35.1 (story library index; moved the same day, see below), 39.1 (real spines), 39.2 (story library) and 78.1 (the library on the live app).
- **Phase 124 is now "Your editions and wishlist"**, so that "library" only means the story library.
- **Design chats use the `huashu-design` skill** instead of the frontend design skill, with the overrides under "How a phase works".
- **The story library's preparation moves and becomes three phases** (Bobi, the same evening): **38.1** (split the omnibus), **38.2** (match the side stories) and **38.3** (one PDF per story) replace 35.1, which was never built. Its number stays empty and no other number moves. The form (36, 37) is built first; nothing needs the library before 39.2.
- **Library pages are counted, not estimated:** Bobi counts pages from PDFs, so every library story becomes a PDF (`GEN2-DECISIONS.md`, D18 L6).
- **Phases 36 and 37 follow the picks of phase 35** (`docs/design/add-edit-entry-picks.md`): no confirm tick box, no Delete on the form, one box for people.

### Changed after approval (26 Dec 2026)
- **The story library's plan is settled further**, from Bobi's planning chat (`docs/design/library-pdf/`, committed with phase 38; D18 L4, L6, L8). Phases 38.1, 38.2, 38.3, 39.2 and 78.1 say so below. No number moves.

### Changed after approval (28 Dec 2026)
- **New phase 52.1 (the menus and tabs of Reading and Explore)**, from Bobi's picks for the two section pages (`docs/design/section-pages-picks.md`). No number moves.
- **Phases 54, 56 and 58 follow the picks** of 53, 55 and 57: name plates instead of rows with monograms, no volume ladder, shelves instead of a split strip, and nothing that says how many names are not met yet.

### Changed after approval (29 Dec 2026)
- **Phases 60, 61, 63, 65, 66 and 68 follow the picks** of 59, 62, 64 and 67 (`docs/design/rubric-picks.md`, `rubric-version-picks.md`, `how-its-calculated-picks.md`, `settings-picks.md`): one stage with three buttons instead of a page of figures, a list of changes instead of the dot chart, one long page to read instead of folding topics, rooms instead of an index and rows. No number moves.
- **Phases 69 to 72 (the Google Sheet) are built in one run against a fake sheet** (`GEN2-DECISIONS.md`, D18 F11). Their checks in the test copy follow afterwards, with Bobi. No number moves.

### Changed after approval (30 Dec 2026)
- **Two phases added, no number moves:** 72.1 (two columns of the sheet put right) and 74.1 (the automatic comparison of gen 1 and gen 2). They are built in one run with 73 and 74 (`GEN2-DECISIONS.md`, D18 F12).
- **Phases 73 and 74 no longer use Google Drive** (`GEN2-DECISIONS.md`, D9 W3): the nightly backup goes into the private Blob store, and the laptop fetches its copies.

## How a phase works
- **One phase = one Claude Code session = one branch = one squashed commit** (design phases from 35 on have none of their own, see below). CI must be green. Vercel builds a preview with its own Neon branch; Bobi checks it on the laptop and the phone; then it merges.
- **The app's version is the last finished phase that shipped code** (0.25 after phase 25; a design phase from 35 on has no version, so 0.34.1 is followed by 0.36). The switch from gen 1 (phase 78) makes it 1.0.
- Every phase adds its notes to "What's new" (from phase 13) and the runbook, and records mid-phase choices in "Changed during phase N".
- **(laptop)** marks a phase that must run on the laptop because it needs Bobi's private local files.
- **Two lanes** (25 Dec 2026, D18): one build in Claude Code and one design in a chat may run at the same time, with the design at most one design phase ahead of the build. The design lane only writes in `docs/design/`. **Never two builds at once:** every build touches the same files (the contract, the version, this file, the decisions).
- **Design phases: the choosing happens in the Claude desktop app, the building here** (changed 20 Dec 2026, D17, and 25 Dec 2026, D18):
  1. **The hand-off.** Claude Code, or a planning chat in Bobi's project, writes `docs/design/<page>-brief.md`: one prompt to paste as it is into a new chat in Bobi's project in the Claude desktop app, and the list of files to attach with it (the spec's section, gen 1's screenshots, the design tokens, earlier picks). The prompt tells that Claude to use the `huashu-design` skill and to work in the way below, **which wins over the skill's own steps:**
     - the skill's "three directions" are question 1: three whole-page layouts that differ in structure, not only in style; the smaller questions follow;
     - the app's look is settled: `web/src/design/tokens.ts` and the earlier picks are the brand, so no new palette or fonts;
     - no official art, logos or pictures from the web, whatever the skill says about real assets; made-up names only;
     - the skill's own check (look at screenshots of the work, fix the worst, look again) is done before anything is shown;
     - replies are in English, and the skill's own files (its gate files and logs) stay out of the repository.
  2. **The choices, in the chat, not in artifacts.** Claude asks numbered design questions, each with three options (A, B, C), every option shown in the chat on its own, so each stays large enough to judge (an artifact holding many options makes each one small). Bobi answers "question 1, B". If no option fits, Claude gives three new options for that question, and again until one does.
  3. **One artifact, at the end.** Only when every question is settled does Claude build one artifact with everything Bobi chose. The picks (`docs/design/<page>-picks.md`) and that prototype come back to the repository.
  4. **The end of the design phase:** the picks and the prototype are in `docs/design/`. No app code, branch, preview or version; the files are committed with the next build phase, whose notes mention them.
  5. **The build phase builds the page once,** on real data. First the page and its states with test data on localhost, where Bobi checks the look; then the server part; then one preview and one merge. (Until phase 34, a design phase also shipped the page on made-up samples.)
- **Every page build includes its "with its page" items** (D14): filters in the address, page titles, return to where you were, skeleton loaders, error summaries, screen-reader announcements, charts viewable as tables, info icons linking to "How it's calculated", 320 px and 200 % zoom checks, and browser tests for its main flow (from phase 30).
- **Languages join one at a time:** Go (phase 2), React and TypeScript (phase 11), Python (phase 21). Each gets a short introduction in `docs/` when it joins.

## Importance tiers

| Tier | Name | Score | Meaning |
| --- | --- | --- | --- |
| 6 | **Foundational** | 10/10 | Everything after stands on it, or it changes the whole app at once |
| 5 | **Critical** | 9/10 | Core daily use, the safety of your data, or the parts every page relies on |
| 4 | **Major** | 7–8/10 | A full page or feature you'll use often |
| 3 | **Notable** | 5–6/10 | A clear improvement or a secondary page |
| 2 | **Modest** | 3–4/10 | A small feature or a convenience |
| 1 | **Minor** | 1–2/10 | A small touch with little impact |

## Blocks

| Block | Phases | What |
| --- | --- | --- |
| 0 | 0.1–0.4 | Your preparation |
| A | 1–10 (with 1.1) | Foundations: the repo, the first deploy, the Go rules engine, the database, the API (Go joins) |
| B | 11–13 | The web app's skeleton, sign-in, versions (React joins) |
| C | 14–20 | Design exploration, the design system, the app shell, the installable app |
| D | 21–23 | Gen 1's data moves in (Python joins) |
| E | 24–30 | Logging pages, the offline outbox, the Daily Log, Home, browser tests |
| F | 31–41 (with 34.1, 38.1–38.3, 39.1, 39.2) | Side stories, ratings, files, covers and spines, the story library, Rankings |
| G | 42–52 (with 45.1, 52.1) | The queue, volumes, chapter maps, Journey, Stats |
| H | 53–66 | Characters, Locations, Camps, the Rubric pages, How it's calculated |
| I | 67–74 (with 72.1, 74.1) | Settings, the Google Sheet, backups |
| J | 75–78 (with 78.1) | Parity and the switch (version 1.0) |
| K | 79–91 | Streaks, forecasts and recaps (deadline: 30 Jun 2027) |
| L | 92–95 | The spoiler system upgrade and the next master lists |
| M | 96–100 | Undo, Trash, history and other safety |
| N | 101–103 | The other three themes and screenshot tests |
| O | 104–106 | Command palette and search |
| P | 107–114 | Character and location pages |
| Q | 115–120 | Tags, quotes, reviews, analysis |
| R | 121–132 | Releases, your editions, re-reads, comparison, the world timeline |
| S | 133–134 | Exports and the calendar feed |
| T | 135–136 | Later, optional: sync and the Android app |

## Deadlines
- **Phase 89 (the day-365 recap) must ship before Wednesday 30 Jun 2027.** That's why block K comes straight after the switch.
- **Phase 92 (the next master lists) must happen before Bobi finishes Volume 9.** If that comes first, the research run is done earlier and gen 1 gets the lists through its own loader; phase 92 then only loads them into gen 2. (On 9 Dec 2026 Bobi had finished Volume 6 and not started Volume 7.)
- The free Android "limited distribution" account (0.1, optional) before Google's developer verification reaches Bulgaria in 2027. *Deferred by Bobi on 9 Dec 2026; revisit in early 2027.*

---

## Phase 0: your preparation

**Done 9 Dec 2026.** Full results: `GEN2-DECISIONS.md`, "Phase 0 record".

| Step | Result |
| --- | --- |
| 0.1 Accounts | GitHub repository (public), Vercel Hobby, Neon Free in Frankfurt, the Drive API on; no card asked. The optional Android account is **deferred** to early 2027 (see Deadlines). |
| 0.2 Tools | Git, Go, Node.js with pnpm, Python with uv, the GitHub and Vercel CLIs, VS Code with its extensions, Claude Code. |
| 0.3 Folder | `C:\dev\rezero-db` with `docs/` and `data/` filled; 0 commits; `data/sealed` blocked for Claude Code. |
| 0.4 Sheet and backups | The sheet's test copy shared with the service account; the Drive backup folder created. |

Left over for phase 1.1: Vercel's function region (Frankfurt, next to Neon).

---

## Block A: foundations (Go joins)

**Phase 1 · Repository, CI and the spoiler guard** · Critical · 9/10
- Builds: the full root `CLAUDE.md` (project, spoiler and phase rules; each language's folder, code rules and `CLAUDE.md` arrive when that language joins: 2, 11, 21); LF line endings; `.gitignore` for `data/` and `.env`; GitHub Actions CI (lint, secret scan, dependency checks) and Dependabot; the spoiler guard as a local pre-commit hook against your master lists and as a CI check against a salted, hashed list kept as a GitHub secret, matching whole words, with an allowlist (kept as hashes) for hidden names that are also ordinary English words. The guard scans **the whole first commit** (`docs/spec`, the golden files, the research reports already in `docs/research/`), not only new files; the screenshots are images it can't read (accepted: taken with covers blank and only met names). Scripts that read `data/sealed/` print only counts.
- You check: the public repo on GitHub; CI green; a test commit with a planted made-up name is blocked, showing only the file and line.

**Phase 1.1 · The first deploy** · Critical · 9/10
- Builds: the Vercel project linked to the repository; the function region set to Frankfurt, next to Neon; a preview for every branch, production only from `main` after CI; a placeholder page and a minimal Go function at `/api/v1/health` answering "ok" (Go's introduction still comes in phase 2); preview addresses opened on the phone (Vercel's own sign-in wall on previews switched off if it blocks the S26: no real data exists before phase 21, and the app's sign-in arrives in phase 12).
- You check: the preview address opens on the laptop and the S26; the health address answers "ok"; Vercel shows Frankfurt as the function region.

**Phase 2 · Rules engine 1: scoring** · Foundational · 10/10
- Builds: a short introduction to Go; the `server/` folder with its `CLAUDE.md` and Go code rules (the Go code lives in `server/`; `api/` holds only Vercel's entry file, decided in phase 1.1); the `scoring` package (v3, v2, the sum formula, Yield, Worth it, uncapped, Shift, the seven bands from the displayed score, ties by uncapped); the rounding helper (half away from zero, 28-digit division); the `float64` ban; golden tests over `sidecontent-v3` and `v2-archive` and every named scoring check in `10`; fuzz tests; the **golden-check page**, served by Go on the preview.
- You check: every scoring row on the golden-check page is green (the Awkward Duo shows 5.08, both ±0.28 Shifts, v2's −1.5 shows 0.0).

**Phase 3 · Rules engine 2: the journey** · Foundational · 10/10
- Builds: journey days by Sofia date (time-zone data built in); item progress from the first text page; daily stats and streaks; Monday–Sunday weeks; the timeline (arcs, blocks, day ranges); read-around; reading position and reach. Golden tests over `daily-log` and `journey-timeline` and the journey checks in `10`.
- You check: the journey section is green (110 reading days, longest streak 21, best day 65 on 10 Aug 2026, Volume 2's 272 text pages, Arc 3's not-read days).

**Phase 4 · Rules engine 3: the queue and chapters** · Critical · 9/10
- Builds: queue projections (counted items, pages left, pace, cumulative days, plan totals, groups); chapter maths (ends from starts, names, problems, states, day splits by pages, current part, ribbon marks). A fuzz test that reordering never changes the finish date.
- You check: the queue and chapter sections of the golden-check page are green.

**Phase 5 · Rules engine 4: the reveal package** · Foundational · 10/10
- Builds: met names, "first seen", aliases matched only against listed names, the cover rule, the chapter-title rule, "show all covers", and arc and story-period names past your position: the one package every API answer goes through. Canary tests with made-up hidden names.
- You check: the reveal section is green, and no canary name shows anywhere.

**Phase 6 · Database 1: schema and migrations** · Foundational · 10/10
- Builds: branches in the existing Neon project (Frankfurt) for development, tests and every preview, with automatic clean-up (a preview's branch deleted when its phase merges; only the last few restore points kept), because Neon Free limits the number of branches (check the current limit); every table of D6 in its area (`core`, `media`, `ops`, `sheet`, `auth`) with UUIDv4 keys, version numbers, `deleted_at`, the change counter and `processed_ops`; the database's own checks; goose migrations with up and down; CI makes a restore-point branch before migrating.
- You check: the golden-check page lists every table; Neon shows the branches; CI runs a migration up and down.

**Phase 7 · Database 2: seeds, queries and logins** · Critical · 9/10
- Builds: the seeds (arcs, story periods, source types, Volumes 1–46 as works with their publications, rubric v2 and v3 with components and texts, the five camps, settings); **the seeds are committed to a public repo, so they hold no name past your position**: arcs, periods and volumes past it are numbers and structure only, and their names come later through the reference loader (phase 23); sqlc queries; one database login per area; a generator of made-up data (with canaries) for tests and design mockups.
- You check: the seed counts on the golden-check page (10 arcs, 46 volumes, 13 source types, 2 rubric versions, 7 components, 5 camps).

**Phase 8 · API 1: the contract and the core** · Foundational · 10/10
- Builds: the OpenAPI contract file; the Go server generated from it under `/api/v1`; problem-details errors with `E-` IDs; the log table (IDs, never names); `/api/v1/health`; security headers; decimals as strings; CI's health check after each deploy.
- You check: `/api/v1/health` on the preview shows the database and the version; a deliberately bad request returns an error ID that is in the log.

**Phase 9 · API 2: the first views** · Critical · 9/10
- Builds: the first read views (home, side content, a story) through `reveal` and the rules engine; the preview requests (score line, "pages after this"); the change log on every save; version numbers for edit conflicts.
- You check: a dev page renders each view with its computed numbers; made-up hidden names are absent.

**Phase 10 · API 3: leak and contract tests** · Critical · 9/10
- Builds: canary scanning of every route, header, error and log; the differential test (answers identical with and without rows past your position); identical "not found" answers; no-store caching on gated routes; Schemathesis contract tests and the breaking-change check.
- You check: CI shows the leak and contract suites green; a deliberately leaking test route makes CI fail.

## Block B: the web app's skeleton (React joins)

**Phase 11 · Web app skeleton** · Critical · 9/10
- Builds: a short introduction to TypeScript and React; the `web/` folder with its `CLAUDE.md` and code rules; Vite, React, TypeScript (strict), TanStack Router and Query, Tailwind; the client generated from the contract; the one formatting module (Sofia dates, "28 Nov 2026", numbers, "1 page"); the crash panel with its error ID, reported to the API; `/dev/crash`; Vitest; a plain page showing today's journey day.
- You check: the preview opens on both devices and shows "Day N"; `/dev/crash` shows the panel with an ID that's in the log.

**Phase 12 · Sign-in** · Critical · 9/10
- Builds: the admin account created by a command; the password hashed with argon2id; sessions in `auth`, revocable; a locked-down cookie; slowed repeated failures; sign out and sign out everywhere; an accessible sign-in page (password managers and paste work); **every API route locked** except `/api/v1/health` and the golden-check page; **sign-in tests in CI** (wrong password refused, revoked session refused, no route reachable without a session).
- You check: sign in on the laptop and the phone; wrong passwords slow down; "sign out everywhere" logs the other device out; signed out, the API refuses everything but health.

**Phase 13 · Versions and "What's new"** · Modest · 4/10
- Builds: the version from the last finished phase; a changelog from each phase's notes; the "What's new" page.
- You check: the app shows 0.13, and "What's new" lists phases 1, 1.1, 2…13.

## Block C: design

**Phase 14 · Design concept 1** · Major · 7/10
- Builds: a first visual direction as a clickable Home page with sample data, on laptop and phone, with its motion. Claude proposes three directions for phases 14–16 (starting from the seeds: the atlas, the observatory, the codex) unless you name others. *(13 Dec 2026: the atlas became phase 14 and the observatory phase 15; the codex was replaced by concept 3, "spirit lights through the year", see phase 16.)*
- You check: try it on both devices and note what you like.

**Phase 15 · Design concept 2** · Major · 7/10
- Builds and you check: as in phase 14, a second direction.

**Phase 16 · Design concept 3: spirit lights through the year** · Major · 7/10
- Builds: a clickable Home at `/concept/3`, made like concepts 1 and 2 from `docs/design/concept-3-brief.md`: behind sign-in, linked from Home's last line and the other concepts' headers, with the shared made-up samples and Dark only. At the top is a painted nature scene, one of twelve: four seasons, each with its own place, and three times of day, each with one slow motion of its own. Below it is the calm spirit-lights deck: the greeting, Now reading with a thread of warm light, the shelf as spines, this week's seven lights, Up next and Queue finishes. A spine grows into a stand-in volume page. **A scene picker on the page (for example a drop-down), kept in the address, shows each of the twelve scenes, on the preview and on production.** The scene is **not tied to the clock yet**: choosing it by the date and Sofia's time comes later. Only the current scene loads. The brief's open questions on the spines and on motion are settled with you first.
- You check: all twelve scenes through the picker, on the laptop and the S26 (the shorter phone band keeps each scene's focal point); the samples; the page transition; reduce motion on and off. Then you pick one of the three concepts; it's recorded in `docs/design/`.
- *Note (13 Dec 2026):* if concept 3 is picked, drawing all twelve scenes properly will likely need more phases. Bobi's idea: one per season, as decimal phases after the design-system phases. They aren't added yet; that's decided after the pick. Tying the scene to the date and Sofia's time (and the brief's questions on season dates and hours) waits for that later work too.

**Phase 16.1 · Concept 3's Home, redesigned** · Notable · 6/10
- Builds: Bobi's picks from the Claude desktop app (`docs/design/concept-3-picks.md`): Alegreya and Alegreya Sans, a new hero (the scene line, "Day N" linking to a stand-in Journey page), Now reading as a bar filled with seven spirit colours, the week as seven coloured spirits, the shelf's last five spines with Up next beside it, Queue finishes off Home, a Log reading spirit pill, and more motion on every page (the scene's particles drift into the deck). The scene pictures, the picker and the samples are unchanged.
- You check: the Home on the laptop and the S26 with all twelve scenes; the bar at different progress (the samples); the stand-in Journey and Volume pages; reduce motion on and off.

**Phase 17 · Design system 1: foundations** · Foundational · 10/10
- Builds: tokens from the chosen concept (colour, type, spacing, corners, motion); the Dark theme; the plan for Light, High contrast and Black and white; the score-band colours per theme (contrast and colour-blindness checked); self-hosted fonts; Tailwind configured from the tokens.
- You check: a token page with colours, type and bands, and its contrast report all passing.
- *Note (13 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D10 "Phase 17"):* Dark and Light are built and Automatic follows the device; the whole app takes the scene's palette (12 dark, 12 light); High contrast and Black and white are drafts shown on the token page (`/dev/tokens`) until Settings; the score bands are red, orange, yellow, green, teal, ocean, sapphire; concepts 1 and 2 are deleted in this phase.

**Phase 18 · Design system 2: components** · Critical · 9/10
- Builds: buttons, fields, chips (the score chip names its band for tooltips and screen readers), status icons, ribbons, list rows and phone cards, panels, empty, error and loading states, the snackbar rules; the headless accessible library (chosen in phase 11: React Aria Components); a components showcase page.
- You check: the showcase on both devices, with the keyboard, and with the device's reduce-motion on.
- *Note (14 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D10 "Phase 18"):* built at `/dev/components`; buttons are deep fills with a cyan edge, never bright ("filled shapes are scores"); new danger tokens; Lucide plus our own symbols for icons; the band's new wording is the small phase 18.1 (Go side), built right after phase 18; the five older pages use the components.

**Phase 18.1 · Score band names** · Notable · 4/10
- Builds: the API names the seven score bands red, orange, yellow, green, teal, ocean, sapphire and labels them by range only ("Score band 5–5.99"): Go's band list and label, the contract's name list, the golden checks' two expected texts, the tests and the sample data.
- You check: the preview's /golden is all green and its two band lines have no bracket; a score chip's hover label on /dev/components says "Score band 5–5.99".

**Phase 19 · Design system 3: app shell and motion** · Critical · 9/10
- Builds: the menu in a browser tab and the bottom bar in the installed app; the floating Log button; the Settings gear; skip link and landmarks; page titles; the 404 page; focus never hidden; page transitions; Motion with reduced motion; the motion switch (Full, Reduced, Off); the voice and tone sheet.
- You check: move around on both devices; the transitions; the motion switch changes what moves.
- *Note (14 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D10 "Phase 19"):* the Settings gear opens a small stand-in Settings page (`/settings`: the motion switch and a preview of the installed app's bottom bar, kept on the device; the real Settings page stays phase 68); Reading, Side content, Explore and Log are stand-in pages until their phases; transitions are a bolder Full (slide and settle, sections in one by one), a fade for Reduced, none for Off; the voice and tone sheet is `docs/voice-and-tone.md`; the shell also wraps the developer pages, but not concept 3.

**Phase 20 · The installable app** · Notable · 5/10
- Builds: the manifest, the full icon set, a service worker caching only the app's own files, long-press shortcuts (Log reading, Daily Log), safe areas.
- You check: install it on the S26 and the laptop; long-press the icon; nothing hides under the camera cut-out or gesture bar.
- *Note (14 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D10 "Phase 20"):* the icon is "spirit lights" (seven small lights in a ring round a cyan glow, plain shapes made by `npm run gen:icons`); the service worker is TypeScript built by Vite to `/sw.js` and keeps only the app's own static files (never the API, `/golden`, `/dev/views`, another origin or a save); the theme colour follows the device; both shortcuts exist now ("Daily Log" opens a stand-in until phase 28); the installed-app preview switch moved to `/dev/components`; the manifest link is fetched with the cookie so a preview can be installed. Offline stays phase 26.

## Block D: gen 1's data moves in (Python joins)

**Phase 21 · Move tool 1** (laptop) · Critical · 9/10
- Builds: a short introduction to Python; the Python code rules and `CLAUDE.md`; `tools/move`, which reads gen 1's Excel download (you first put a fresh backup and its Excel download in `data/sealed/gen1/`), translates everything into the new model (D6's outline) and writes to a Neon branch, emptying and reloading on every run; the fact-count report against the backup's own `backup.json`.
- You check: the report's counts match (106 side stories, 128 sessions, 204 ratings, 714 values…).
- *Note (15 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` DB5 "Phase 21"):* the translation list is `docs/move-translation.md`; the tool is `tools/move/` (its own uv project); it signs in as `rezero_move` (migration 00013) and is kept off production by three locks; the first real run is on `dev`, and files wait for phase 22. Bobi runs `move inspect` on the real files first, so gen 1's column names are confirmed before the real move.

**Phase 22 · Move tool 2: files and the app-data checks** (laptop) · Critical · 9/10
- Builds: the private Blob store; covers and the attached file uploaded, with their media rows; the golden app-data checks from `10` through the API. *Added in phase 4:* the Reading Queue's projected dates and the volumes' chapter rows compared with gen 1's on the same day (phase 4's checks had no golden file, only the spec's worked examples). *Added in phase 5:* the reveal rules on the real data, compared with gen 1 on the same day: covers for Volumes 1–7 and the stories showing a book's cover (19 on 5–6 Dec 2026, from `10`), and the names listed (gen 1's Characters and Locations pages said 82 characters and 19 places on 7 Dec 2026). Phase 5's checks had no golden file either.
- You check: the app-data section of the golden-check page is green with your real (filtered) data: 106 entries (Arc 1 9, Arc 2 60, Arc 3 37), 102 rated, six at 10.00, 46 queue items, covers for Volumes 1–7.
- *Note (15 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` DB5 "Phase 22"):* the tool uploads straight to a private Blob store (standard library only, token in `.env`), reuses files by checksum and never deletes one; all files move; a bad file stops the run before any write. The app-data checks are a section on `/golden` for a signed-in visitor, outside the 487; doc 10's numbers are the expected values (Bobi has read nothing since 5–7 Dec) and date-dependent values are compared by eye with gen 1 on the same day. Migration 00014 gives `rezero_move` the media area.

**Phase 23 · The reference loader** (laptop) · Major · 8/10
- Builds: the loader for the master lists and research files (adds only missing names, as gen 1 did); it regenerates the spoiler guard's hashed list.
- You check: the met-name counts match gen 1; the leak suite also passes on your real data.
- *Note (17 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` DB4 "Phase 23"):* the loader is Go (`server/cmd/reference`, commands `load`, `guard-names`, `leakcheck`) with its own insert-only login `rezero_ref` (migration 00015); it adds only missing names (master lists) and missing chapter maps (research file) and never touches a row that is there; the guard's `build --names` takes the names reveal hides and shows from the database. Run on `dev` only in this phase. First-chapter data is not in it: reveal has no such rule yet.

## Block E: logging pages and Home

**Phase 24 · Design: Log reading** · Major · 7/10
- Builds: three versions of Log reading. You pick one.
- *Note (18 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D10 "Phase 24"):* the design was made in the Claude desktop app as one direction refined in rounds (`docs/design/log-reading-picks.md`), not three versions. Phase 24 builds that page at `/log` with made-up samples and every state, web only, nothing saved; the stand-in sums in `web/src/pages/log/stand-in.ts` are a recorded exception that phase 25 deletes.

**Phase 25 · Build: Log reading** · Critical · 9/10
- Builds: the page as picked, now **the server side and real data** for the page phase 24 built (`docs/design/log-reading-picks.md`, "What the server sends"): the item-list view, the bigger session preview (live line, field messages, notes, overlap, quick-button targets, snap table, thread geometry), the save, the status automation, the overlap check, and the words on `/log/{id}/edit`; the samples and `stand-in.ts` go. It opens on the item logged most recently (or `?story=`, `?volume=`) with the next page filled in; ribbon and current chapter; +5, +10, +20, To the end; the live "N pages read · pages a–b · X / Y after this"; More options (re-read, estimated, notes); the item list order; the status automation and "Set Completed?"; back to where you came from; the duplicate and overlap warning.
- You check: log a session on the phone; a story goes to Reading; "Set Completed?" appears on its last page.
- *Note (18 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D8 "Phase 25"):* done as built above, with one opening view and one preview route, a device-made operation ID for repeat-safe saves, the sample strip removed, and **edit built but delete only worded** (it comes with the Daily Log's undo and Trash in phase 28). `stand-in.ts` is deleted.

**Phase 26 · The offline outbox** · Major · 8/10
- Builds: saves queued on the device with their own IDs, sent on open, on reconnecting and through background sync; "pending" marks; the Sofia date fixed at logging; persistent storage; the app opening offline on its last data, "as of…"; the offline banner.
- You check: flight mode on the phone, log pages, flight mode off: the session arrives once, with the right date.
- *Note (19 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D15 "Phase 26"):* every new session goes through the outbox (kept on the device first, sent at once when the server can be reached); offline the Log page keeps the last view and the server checks on send; a refused one is kept as "Couldn't send" with Fix it and Discard on `/waiting`; signing out with sessions waiting asks; the day is fixed on the device with Intl (no Temporal module) and `loggedAt` keeps the log order; sending on open, on reconnecting and through background sync; the last copies of Home and Log reading's opening view open offline "as of…". Edit and Set Completed? stay online-only.

**Phase 27 · Design: Daily Log** · Major · 7/10
- Builds: three versions. You pick one.
- *Note (20 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D10 "Phase 27"):* the design was made in the Claude desktop app as one direction refined in rounds (`docs/design/daily-log-picks.md`), not three versions. Phase 27 builds that page at `/daily-log` with made-up samples (the ten states and an eleventh, "After January") on the laptop and the phone, web only, nothing saved; the stand-in sums in `web/src/pages/daily-log/stand-in.ts` are a recorded exception that phase 28 deletes. Version 0.27.

**Phase 28 · Build: Daily Log** · Major · 8/10
- Builds: the strip (today, streaks, days, pages), the heatmap from 1 Jul, sessions as a diary with the chapters each covered and finished, 20 days at a time, editing and deleting sessions.
- You check: every number matches gen 1's Daily Log on the same day.
- *Note (20 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 27"):* the server side of the page phase 27 built: `GET /views/daily-log` and the diary pages (20 reading days at a time, the numbers and words ready-made, the chapter line in the picks' wording), the day details, **delete with Undo (10 s), the Trash ("Recently deleted", 30 days) and Restore**, and the edit page's Delete; the samples and `stand-in.ts` go. Defaults: a delete never moves a status; the edit page's Delete works at once with Undo.
- *Note (20 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 28"):* done as the note above says, with the diary cursor by date, every day's details sent with the page, the Trash emptied on write (30 days, no job) and Restore that restores and then warns on overlapping pages. No migration. Version 0.28.

**Phase 29 · Build: Home** · Critical · 9/10
- Builds: the chosen concept's Home with live data: greeting by Sofia time, Day N, currently reading (cover, detail line, ribbon, chapter line, Log pages), up next with the queue's finish date, your shelf, this week, section links; a speed-budget check in CI.
- You check: side by side with gen 1's Home on the same day: day number, current item, chapter line, shelf.
- *Note (20 Dec 2026, Bobi's picks, `GEN2-DECISIONS.md` D10 "Phase 29"):* Home at `/` is concept 3's picked Home on live data, inside the app shell, on tokens, in Light as well as Dark. Go writes every word (the contract grew additively). No finish date on Home and no section links (the shell has them); "165" and the spines lead to stand-in pages. `/concept/3` redirects to `/`. The speed budget is a size-and-time check on the build plus a timing of `GET /views/home` in CI, not a browser run (that fits phase 30). No migration, no new module. Version 0.29.

**Phase 30 · Browser tests** · Major · 8/10
- Builds: Playwright flows (sign in, log pages, offline logging) at laptop and phone sizes, accessibility scans, the on-screen spoiler check, 320 px and 200 % zoom checks. From here on, every page phase adds its own flow.
- You check: the browser suites green in CI, and a recorded run of the log-pages flow.
- *Note (20 Dec 2026, Bobi’s picks, `GEN2-DECISIONS.md` D12 “Phase 30”):* Playwright in Chromium (laptop and phone sizes) runs in a new CI job, **Browser**, against the built web app, the Go API and made-up data; production waits for it, the preview does not. It covers sign in, Home, Log reading, offline logging in real IndexedDB, the Daily Log and the shell, with axe on every page in Dark and Light, a hidden-value search of everything the browser shows or keeps, and the 320 px and 200 % zoom checks (A11Y-5). The log-pages run is always recorded (artifact `browser-report`, 14 days). Six findings are recorded for their own chats (the design system’s inline style blocked by the CSP, the Daily Log calendar at 320 px, its day sheet’s Close button out of sight, the −1/+1 names on a phone, an uncaught view-transition AbortError, the gold chapter name in Light). Version 0.30. Every page phase from here adds its flow to `web/e2e/` (`web/CLAUDE.md`).

## Block F: side stories, ratings, files

**Phase 31 · Design: Side content list** · Major · 7/10
- Builds: the design hand-off, your picks in the desktop app, then the page built from them with sample data (see "How a phase works").
- *Note (24 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 31"):* done as above: the picks are `docs/design/side-content-list-picks.md`, and the page at `/side-content` runs on made-up samples until phase 32. Version 0.31.

**Phase 32 · Build: Side content list** · Major · 8/10
- Builds: search (names, Focus text, characters and aliases, places, camp); status and arc chips with counts; More filters; filter chips with "Showing N of M" and Clear all; arc banners with count and average; rows, phone cards and tablet lines; density; sorting; filters in the address; the covers grid view.
- You check: filter combinations give gen 1's counts; coming back from a story keeps the list where it was.
- *Note (24 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 32"):* done as above; the page tallies the counts, and the character filter matches any role. There are no removable filter chips (pick 8B). Version 0.32.

**Phase 33 · Design: Story page** · Major · 7/10
- Builds: the design hand-off, your picks in the desktop app, then the page built from them with sample data (see "How a phase works").
- *Note (24 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 33"):* done as above: the picks are `docs/design/story-page-picks.md`, and `/side-content/{id}` runs on made-up samples until phase 34. Version 0.33.

**Phase 34 · Build: Story page** · Critical · 9/10
- Builds: the title area; the rating panel (chip, version, Worth it, component bars, Yield, rated on, other versions with Shift); the reading panel (ribbon, sessions, queue); the chapters panel; About (people and places as links, notes; unmet names leave no trace, D8); the draft notice with Confirm entry; Delete with gen 1's rules.
- You check: several stories against gen 1's screenshots; confirm a draft.
- *Note (25 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 34"):* done as above. The buttons of later phases are there, greyed out, with "Comes later" (Add to queue: 43; Track chapters and the chapter buttons: 47; Set cover and the files: 38). Version 0.34.

**Phase 34.1 · Faster checks** · Notable · 6/10
- Builds: the fuzz tests move out of the Go job: they run every night on `main`, and on a push that changes the code a target tests (`FuzzLogCheck` only when the log check itself changes); the browser tests split across 3 machines, each with its own Postgres and API, all of them needed before publishing; the lint and sqlc tools kept between runs if that saves time; `web/.tanstack/` in `.gitignore`. Every other check, the golden checks included, still runs on every push.
- You check: a phase branch is green in about 4 minutes (8.5 before) and `main` is live in about 6 (11 before), read from the real runs; a push that breaks a rule on purpose still starts its fuzz test.

**Phase 35 · Design: Add / edit entry** · Notable · 6/10
- Also designs: "pick from library" (choose a story and its details fill in); phase 39.2 builds it, not 36.
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (25 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 35"):* done as above: the picks are `docs/design/add-edit-entry-picks.md`, the prototype is in `docs/design/add-edit-entry-prototype/`. Phase 36 commits them. No version.

**Phase 35.1** · moved on 25 Dec 2026, before it was built: see phases 38.1, 38.2 and 38.3. The number stays empty.

**Phase 36 · Build: Add / edit entry 1** · Major · 8/10
- Builds: the whole form from the phase 35 picks, without the rating: the title area with the name; the story's fields (four always open, four under More details); one box for people (everyone starts as Supporting, met names suggested while typing, an arrow moves them to Main and back) and one for places; the focus note as a plain field; notes; the bottom bar with `Save changes`, `Save and confirm` and `Confirm entry`; the list of problems in that bar; the unsaved-changes question; choosing field by field when the story was changed on the other device; back to the list with the row glowing. Unmet links are kept on save, without a word about them. A story's rating stays as it is.
- Not here: Delete (it stays on the Story page only), "Safe after" (never shown; the old value is kept), the rating (37), the library (39.2).
- You check: add a test entry and delete it from its Story page; edit an imported story, then Save and confirm; leave with unsaved changes; save the same story from two devices; unmet links still there after saving (shown by tests and counts, never by a name).
- *Note (25 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 36"):* done as above: the form without the rating, on real data. Version 0.36.

**Phase 37 · Build: Add / edit entry 2** · Major · 7/10
- Builds: the v3 rating from the phase 35 picks: a light to drag or a number to type for each value, the ± button for Craft on the phone, the live panel with the sum, Worth it and the score, which also shows in the bottom bar; the rating date and Clear rating; the two notes, each saying whether it shows now; a folded line per Draft version; Fill from Focus as the names in the focus note, tapped to add (only on a story still to confirm).
- You check: the Awkward Duo's values in a scratch entry show 5.08; on a story to confirm, tap the names in its focus note.
- *Note (26 Dec 2026, `GEN2-DECISIONS.md` D10 "Phase 37"):* done as above, and the Story page now shows the two rating notes in their places. Version 0.37.

**Phase 38 · The media service** · Major · 8/10
- Builds: the Python media service: upload tokens (browser straight to Blob), byte checks, thumbnails and WebP, streaming delivery only after the API allows it; the Python parts' scoped keys; on the story page, set a cover (shared with its book) and attach, open and remove files, with "File missing".
- You check: attach a PDF from the phone; set a cover; an unreached volume shows its placeholder.

**Phase 38.1 · Split the omnibus** (laptop) · Major · 7/10
- First: find out how the omnibus is built (its own contents, how many levels, how many pictures), as counts only. Side stories may sit in a "Bonus Short Stories" part at the end of each volume, which would separate them from the main story (`docs/design/library-pdf/library-sources.md`).
- Builds: a script you run in your own window. It reads the omnibus (one EPUB of about 300 MB) by its own table of contents, cuts it into pieces and sorts them into three piles: the main web novel (set aside, never imported), side stories, and unclear. The pieces and their index stay in `data/sealed/library/`, under neutral names. It never changes the omnibus, is safe to run again, and prints counts only.
- Settled with you first: what to do if the table of contents is poor.
- You check: the count in each pile, never a title.
- *Note (27 Dec 2026, `GEN2-DECISIONS.md` D18 L7):* done as above: the contents list is good, so it cuts by the rules in `docs/design/library-pdf/library-sources.md`. The tool is `tools/library/`. Version 0.38.1.

**Phase 38.2 · Match the side stories** (laptop) · Major · 8/10
- Builds: the full list of side stories (title, arc, the volume it comes after, source), read by a script from witchcult.cc's side story list (366 entries) into `data/sealed/library/`, after checking the site's terms; its side-content EPUB is a cross-check and fills gaps (`docs/design/library-pdf/library-sources.md`). Then a match of every piece to that list, to your side story folder and to the stories already in the app. An unclear piece shows you a title only when every likely match is a story you may already see (D18 L2); the others are only a number, and wait until you have read further. The list and the matches stay in `data/sealed/library/`.
- Settled with you first: whether the site's terms allow reading the list (if not, how else it is made without you or Claude reading later titles), and which copy wins when a story is in both places.
- You check: counts only (matched, unclear, in both places, missing, without a placement).
- *Note (27 Dec 2026, `GEN2-DECISIONS.md` D18 L2, L7):* the list and the matches were made in Bobi's planning chat instead of by a script, so no website is read. `library match` checks them against the pieces: 379 rows, 271 stories, every count as expected. The hiding rule now goes by arc. Version 0.38.2.

**Phase 38.3 · One PDF per story** (laptop) · Notable · 6/10
- Builds: one PDF for every matched story, all made with the same settings, under a neutral name (`story-0147.pdf`), with its pages counted from the PDF. The counts are checked against stories whose page count is already known; a story that can't be counted reliably is marked as an estimate. The PDFs go into your private Drive. It also makes a list of old page counts to correct (a story you have read, the old count, the true count, the reason) and changes nothing itself: you approve the corrections, applied in phase 78.1.
- Read before planning: `docs/design/library-pdf/library-pdf-look.md`, where the page size, font, margins and picture rules are settled.
- Settled with you first: what is under "Still open" there.
- You check: known stories next to their counted pages; one PDF downloaded from Drive and opened on the phone; the count of PDFs against the count of matched stories.
- *Note (27 Dec 2026):* 276 PDFs for 271 stories, 7,672 pages, no estimate and no failed check. The PDFs are sorted into one folder per arc. The old page counts are only compared (`library pages`, a file for phase 78.1). Version 0.38.3.

**Phase 39 · Cover import** · Notable · 5/10
- Builds: importing covers from links with gen 1's byte checks; the "Show all covers" setting.
- You check: import a cover from a link; a GIF or a web page is refused.
- *Note (27 Dec 2026):* the server fetches the link itself, from public https addresses only. "Show all covers" is off until you turn it on, and changes covers only. Version 0.39.

**Phase 39.1 · Real spines** · Modest · 4/10
- Builds: a spine picture per volume (the English edition), uploaded through the media service into the private store; shown on Home's shelf and wherever a spine stands, under the same reveal rule as covers; the invented spine stays for every volume without one. Upload only: nothing searches for spines, and they can be added one at a time.
- You check: the spines of Volumes 1 to 6 on the shelf; a volume without one keeps its invented spine.
- *Note (27 Dec 2026):* Settings has a Spines part, and a script imports a whole folder at once. A web search found no spine pictures that could be taken, so none are stored yet. Version 0.39.1.

**Phase 39.2 · Story library** · Critical · 9/10
- Builds: the library in a table of its own, outside every list, count, stat and golden check; an importer like the reference loader (its own insert-only login, `--check`, counts only, safe to run again) that never changes a story already in the app; the hiding rule in `reveal` (D18); "pick from library" on Add entry; the pages counted in 38.3, with "about" only on a story marked as an estimate; **Open** on a story's page, opening its PDF in your private Drive; translator's notes and credits (cut out of the PDFs in 38.3) on the story's page, in a part of their own. Hidden library titles join the spoiler guard's list and the leak check. Runs on `dev`.
- You check: your 106 stories and every stat are unchanged; the leak check passes; pick a story and see its details filled in; Open works on the phone.
- *Note (27 Dec 2026):* built, and tested on made-up data; the import on `dev` is Bobi's to run. Picking fills in name, arc and pages; Placement, Source and Book stay empty, because the list only knows where a story was published. EX 1 to 6 are not part of it. Version 0.39.2.

**Phase 40 · Design: Rankings** · Notable · 5/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 41 · Build: Rankings** · Notable · 6/10
- Builds: ranks with shared ties, arc, status and camp filters, the chip and uncapped value on one line, the footnote.
- You check: the six 10.00 entries ordered by uncapped; counts match gen 1.
- *Note (28 Dec 2026):* built from Bobi's picks (`docs/design/rankings-picks.md`) in the run of phases 41, 45 and 43. The server sends the whole list in rank order; the page only counts places inside a filter, so filters also work offline. Version 0.41.

## Block G: the queue, volumes, chapters, Journey, Stats

**Phase 42 · Design: Reading Queue** · Major · 7/10
- Also designs: adding a story straight from the story library.
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 43 · Build: Reading Queue** · Major · 8/10
- Builds: adding a story straight from the story library (designed in 42); the title as the forecast; folding groups and bridge labels; projected days and dates; the current item with its ribbon and "about N reading days"; reordering by drag and by buttons; adding items; the pace field; finished items kept faint.
- You check: the same finish date as gen 1 on the same day; reorder on the phone with the buttons.
- *Note (28 Dec 2026):* built from Bobi's picks (`docs/design/reading-queue-picks.md`) in the run of phases 41, 45 and 43. By his picks there are no folding groups, and finished items stand as books on a shelf instead of faint rows. A typed item is finished once its last page is logged (03, "Reading Queue"). The version stays 0.45.

**Phase 44 · Design: Volumes** · Notable · 6/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 45 · Build: Volumes** · Major · 7/10
- Builds: "N of 30 volumes read"; the shelf by arc; rows; a volume's view (facts, ribbon, chapters with day pills, side stories read after it with Move and Add, scheduled after it, more details, edit); `#volume-N` links; the past-reach rule.
- You check: Volume 6's "read after it" shows 8 stories in queue order; Volume 8 shows only its number, pages and plan.
- *Note (28 Dec 2026):* built from Bobi's picks (`docs/design/volumes-picks.md`) in the run of phases 41, 45 and 43. "Fill in pages" is greyed until phase 47. Migration 00019 adds the "no volume" choice. Version 0.45.

**Phase 45.1 · Pictures that come back** · Modest · 3/10
- Builds: the two things Bobi found while checking phase 45: covers and spines that at times didn't load (`blob.unreachable`), and real spines cut to one width on the Volumes shelf.
- You check: Volumes on the laptop shows every cover and spine, or they come by themselves; the spines show whole.
- *Note (28 Dec 2026):* the media service opened its connections with a message too big for one packet, and from the laptop those hung at times. The message is small now, the service tries again, uses one connection for many pictures, and the page tries again too. Version 0.45.1.

**Phase 46 · Design: Chapter map editor** · Modest · 4/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 47 · Build: Chapter map editor** · Notable · 6/10
- Builds: rows per part with start pages and worked-out ends; "Start pages in order"; the problems box; "Track chapters"; attaching a parked map.
- You check: type the start pages of a volume; a problem blocks saving with a plain sentence.
- *Note (28 Dec 2026):* built from Bobi's picks (`docs/design/chapter-editor-picks.md`) in the run of phases 47, 49, 50 and 52. By his picks there is no problems box: each problem stands at its row. A story takes its parts from a prepared book ("Use parts from a book"). Version 0.47.

**Phase 48 · Design: Journey** · Notable · 6/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (28 Dec 2026):* by Bobi's picks (`docs/design/journey-picks.md`) the two tabs are gone: Journey is one page with one picture.

**Phase 49 · Build: Journey, the picture** · Major · 7/10
- Builds: one page, no tabs: the day number; a line per started arc with its days, spines, breaks and finished chapters; the opened arc; "Everything in numbers" as a table; the opening animation. (Editing a volume's pages, first text page, edition and cover came with phase 45, on Volumes.)
- You check: the arcs and the table against gen 1's page; the blocks match `journey-timeline`.
- *Note (28 Dec 2026):* built in the run of phases 47, 49, 50 and 52. Version 0.49.

**Phase 50 · Build: Journey, looking closer** · Major · 7/10
- Builds: opening a volume and side stories, the enlarged days, a day's window, the day numbers in own-arc and overall numbering, the address.
- You check: the day lists match `journey-timeline` and gen 1's page.
- *Note (28 Dec 2026):* built in the run of phases 47, 49, 50 and 52. The Daily Log can now be opened at a day (`/daily-log?day=…`). Version 0.50.

**Phase 51 · Design: Stats** · Notable · 6/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 52 · Build: Stats** · Major · 7/10
- Builds: the headline sentence, four figures, pages per week, total pages over time marked at volume finishes, the score distribution, "More stats"; every chart also as a table.
- You check: the numbers match gen 1's Stats on the same day.
- *Note (28 Dec 2026):* built in the run of phases 47, 49, 50 and 52, from the picks in `docs/design/stats-picks.md`. Rankings can now be opened at a score group (`/rankings?group=…`). Version 0.52.

**Phase 52.1 · Menus and tabs for Reading and Explore** · Notable · 5/10
- Builds: `Reading` and `Explore` open a menu of their pages (a sheet above the bottom bar on the phone); tabs to the sister pages at the top of every page of a section; `/reading` leads to the Daily Log; a page that isn't built yet says `Comes later`.
- You check: every page of Reading from the menu and from the tabs, on both devices; the tabs scroll away; Back.
- *Note (28 Dec 2026):* designed together with 53, 55 and 57 (`docs/design/section-pages-picks.md`); built in the run of phases 52.1, 54, 56 and 58. Version 0.52.1.

## Block H: Explore, the Rubric, How it's calculated

**Phase 53 · Design: Characters** · Notable · 6/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (28 Dec 2026):* settled in the Claude app: `docs/design/characters-picks.md`. Phase 54 builds it.

**Phase 54 · Build: Characters** · Major · 7/10
- Builds: name plates in three sizes, with stories, what is left and the average; a character opens beside them (a sheet on the phone) with the stories to read, read and all; search and four sorts; add, rename, other names, merge as a picture, hide with Undo.
- You check: Subaru in 45 entries; merge two test names, **on the preview** (a merge can't be undone).
- *Note (28 Dec 2026):* built in the run of phases 52.1, 54, 56 and 58, from the picks in `docs/design/characters-picks.md`. Version 0.54.

**Phase 55 · Design: Locations** · Notable · 5/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (28 Dec 2026):* settled in the Claude app: `docs/design/locations-picks.md`. It says only what differs from Characters. Phase 56 builds it.

**Phase 56 · Build: Locations** · Notable · 6/10
- Builds: the plates and the panel of Characters, with one wide plate for the place with the most stories, a pin before each name, and `After Volume N` under each story.
- You check: the counts and "First seen" against gen 1.
- *Note (28 Dec 2026):* built in the run of phases 52.1, 54, 56 and 58, from the picks in `docs/design/locations-picks.md`. Version 0.56.

**Phase 57 · Design: Camps** · Modest · 4/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (28 Dec 2026):* settled in the Claude app: `docs/design/camps-picks.md`. Phase 58 builds it.

**Phase 58 · Build: Camps** · Notable · 5/10
- Builds: a shelf per camp with a book for every story (read ones solid, the others hollow, as tall as the story is long); his own camps and `No camp yet` on one shared shelf; a camp opens beside them.
- You check: the camps against gen 1.
- *Note (28 Dec 2026):* built in the run of phases 52.1, 54, 56 and 58, from the picks in `docs/design/camps-picks.md`. Version 0.58.

**Phase 59 · Design: Rubric** · Notable · 6/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (29 Dec 2026):* settled in the Claude app: `docs/design/rubric-picks.md`. Phases 60 and 61 build it.

**Phase 60 · Build: Rubric 1** · Major · 7/10
- Builds: one stage with three buttons (`The rules`, `Your scoring`, `Versions`); the typeset formula in words or with a story; the four parts as plates, each opening to a bar of its items; the range bars, two figures with the rest behind `More figures`, the scores by group, the stories without a score by their reason; the parts' items and notes in the database.
- You check: 102 rated, 4 unscored, 6 at 10.00.
- *Note (29 Dec 2026):* built in the run of phases 60, 61, 63, 65, 66 and 68, from the picks in `docs/design/rubric-picks.md`. Version 0.60.

**Phase 61 · Build: Rubric 2: versions** · Major · 7/10
- Builds: a part edited in place; the versions as plates; adding a Draft on a page of its own, where the formula grows while you type; Make Current with a small table, now and after, and Undo; renaming; deleting a Draft; adding a missing reason; every version rule from `03`.
- You check: make a test Draft current and switch back; the official numbers follow.
- *Note (29 Dec 2026):* built in the run of phases 60, 61, 63, 65, 66 and 68, from the picks in `docs/design/rubric-picks.md`. Version 0.61.

**Phase 62 · Design: Rubric version pages** · Modest · 4/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (29 Dec 2026):* settled in the Claude app: `docs/design/rubric-version-picks.md`. Phase 63 builds it.

**Phase 63 · Build: Rubric version pages** · Notable · 5/10
- Builds: a page for every version that isn't Current: how many stories went up, went down and stayed, the chosen group with the older score outlined and the newer one after it, a story opened beside the list; a Draft with few ratings as cards, with `Rate next story`; the formula and its parts at the end.
- You check: the v2 archive's Shifts match the golden file.
- *Note (29 Dec 2026):* built in the run of phases 60, 61, 63, 65, 66 and 68, from the picks in `docs/design/rubric-version-picks.md`. Version 0.63.

**Phase 64 · Design: How it's calculated** · Modest · 4/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (29 Dec 2026):* settled in the Claude app: `docs/design/how-its-calculated-picks.md`. Phase 65 builds the page, phase 66 the other topics and the info icons.

**Phase 65 · Build: How it's calculated 1** · Notable · 6/10
- Builds: one long page to read, with the list of topics and a search beside it; each topic a small drawing, its line of maths and a few sentences, from today's real data: journey day, pages read, pace, Home and Stats, started, finished and days, arcs and the timeline, streaks and rest days.
- You check: every example's numbers match the pages they explain.
- *Note (29 Dec 2026):* built in the run of phases 60, 61, 63, 65, 66 and 68, from the picks in `docs/design/how-its-calculated-picks.md`. Version 0.65.

**Phase 66 · Build: How it's calculated 2** · Notable · 6/10
- Builds: the other topics: scores, older versions with Shift and Drafts, when the queue will be finished, volumes and side stories, characters with locations and camps, covers and files (the Google Sheet's topic waits for phase 71); the info icons beside the pages' main numbers, with their bubble and the way back.
- You check: examples use only Completed stories and finished volumes.
- *Note (29 Dec 2026):* built in the run of phases 60, 61, 63, 65, 66 and 68, from the picks in `docs/design/how-its-calculated-picks.md`; The Google Sheet's topic waits for the sheet. Version 0.66.

## Block I: Settings, the sheet, backups

**Phase 67 · Design: Settings** · Notable · 5/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").
- *Note (29 Dec 2026):* settled in the Claude app: `docs/design/settings-picks.md`. Phase 68 builds the page; the sheet's, the backups' and the themes' parts are designed there too and wait for their phases.

**Phase 68 · Build: Settings** · Notable · 6/10
- Builds: rooms in a list with the chosen one open beside it: Display (row density, text size with a sample, start page, how much moves), Reading (volumes out in English), Rubric (`v3 is Current since`), Covers and spines on a shelf, How the app is doing with the version and the log's own page, About and credits; `Saved` beside each setting; a dot for What's new; `Google Sheet`, `Backups` and `Theme` with `Later`.
- You check: change text size and start page; the status section shows real values.
- *Note (29 Dec 2026):* built. The row density is the account's and the Side content button changes it too; the log reads the last 30 days in plain words; the installed app reaches Settings from the Explore sheet.

**Phase 69 · Sheet push 1: the `app_` tabs** · Critical · 9/10
- Builds: the Python push builder, from the API's filtered views, for every `app_` tab (Stories with banner rows, Ratings, Sessions, Volumes, Queue, Index, Meta, Chapters), bg_BG dates; tested against a fake sheet; it writes **only to the test copy**.
- You check: in the test copy, the Dashboard and Clean Data show the same numbers as the real sheet.

**Phase 70 · Sheet push 2: your own tabs** · Major · 8/10
- Builds: the Daily Log columns, Mainline Volumes, Journey Timeline, the Sidecontent columns and App Id; rows found by content; missing rows reported.
- You check: those tabs update in the test copy, and no other cell changed.

**Phase 71 · Sheet push 3: when it pushes** · Major · 8/10
- Builds: the push within a minute of saves (one push per burst), the daily push, Push now, the sheet dot, the error banner with Retry, the sheet status panel; the once-a-day fallback if needed.
- You check: log pages and see the test copy update once, within a minute.
- *Note (29 Dec 2026):* its part of Settings is in `docs/design/settings-picks.md`: the Google Sheet's room (linking, `Push now`, `Push after each save`), the Push plate and the line at the top of Settings.

**Phase 72 · Pull from the sheet** · Major · 8/10
- Builds: Pull from Sidecontent (ratings and new rows) with the tick-box preview, Pull's memory, the "Not pulled" list, new rows as drafts, App Ids written back.
- You check: change a rating in the test copy, Pull, accept it; decline another and it isn't offered again.
- *Note (29 Dec 2026):* its part of Settings is in `docs/design/settings-picks.md`: Pull, its page and the Pull plate.

**Phase 72.1 · Two columns put right** · Minor · 2/10
- Builds: the Focus text built as in gen 1; a volume's pages in the queue's tab from its first text page.
- You check: the comparison of 74.1.

**Phase 73 · Backups 1** · Critical · 9/10
- Builds: the nightly backup into the private store, the keep rule, the laptop's copy, the Backups room, the warning, `Download everything` (Excel and JSON).
- You check: next morning a new backup is in the list; the Excel download opens; a copy is on the laptop.
- *Note (29 Dec 2026):* its part of Settings is in `docs/design/settings-picks.md`: the Backups room (`Back up now`, `Download everything`, the warning) and the Backup plate.

**Phase 74 · Backups 2: restore and verify** · Critical · 9/10
- Builds: the restore tool into a Neon branch; Verify (counts); the runbook pages (restore, replace keys, a new laptop).
- You check: verify a backup from Settings; restore one into a branch by following the runbook.
- *Note (29 Dec 2026):* its part of Settings is in `docs/design/settings-picks.md`: `Check this backup`.

**Phase 74.1 · The automatic comparison** · Critical · 9/10
- Builds: one command that compares gen 1 and gen 2, every record and every calculated cell, with a short list of what is different on purpose and what is wrong.
- You check: run it after a fresh move; it ends with `Everything matches`, or you send its list to Claude.

## Block J: parity and the switch

**Phase 75 · Parity walkthrough** · Critical · 9/10
- Builds: a checklist of every gen-1 page and feature against gen 2, with screenshots side by side on the laptop and the real S26; a list of fixes.
- You check: you walk the whole list on both devices.
- *Note (30 Dec 2026):* `docs/parity.md` (every page and feature of gen 1 and where it is in gen 2) and the comparison of phase 74.1 come first; what is left is only what a person can judge.
- *Note (31 Dec 2026):* **done.** What Bobi found while walking through the app is in `docs/phase-notes/run-76-78.md`, Part 3. No code, so no version.

**Phase 76 · Parity fixes** · Major · 7/10
- Builds: the fixes from phase 75 (split into 76.1, 76.2… as needed).
- You check: every item on the list is ticked.
- *Note (31 Dec 2026):* **done:** the three missing things, and everything the switch needed. Version 0.76.

**Phase 77 · Restore drill** (laptop) · Critical · 9/10
- Builds: a real backup restored into a fresh branch; the app opened on it.
- You check: all your data is there, and the golden checks pass on it.
- *Note (1 Jan 2027):* **done:** a real backup put back into a branch, 36 tables and 4,140 rows, every count and checksum right. No code, so no version.

**Phase 78 · The switch** (laptop) · Foundational · 10/10
- Builds: a fresh gen-1 backup → the move → every check → gen 2's IDs into Sidecontent column X → gen 2 pushes to the real sheet → the comparison of phase 74.1 → gen 1 frozen (look-up only) → version 1.0.
- You check: the real sheet updates from gen 2; gen 1 no longer pushes; Home matches gen 1's last day.
- *Note (2 Jan 2027):* **done** on 1 and 2 Jan 2027; what went differently is in `docs/switch.md`, "How it went". Version 1.0 also brings the leak check's two false alarms to an end, the real spines to the live app, and the EX volumes' spines to Home's shelf.

**Phase 78.1 · The library on the live app** (laptop) · Major · 7/10
- Builds: phase 39.2's import, run on production after the switch (the switch loads everything afresh from gen 1, so the library has to go in again). Then the page-count corrections you approved (the list from phase 38.3): each changes the story's pages, its logged sessions, the totals and the golden numbers together.
- You check: the same counts as in phase 39.2; the leak check passes.

## Block K: streaks, forecasts, recaps (before 30 Jun 2027)

**Phase 79 · Design: streak and forecast pieces** · Notable · 6/10
- Builds: the design hand-off for the new pieces (forgiving streak with its breakdown, habit strength, range bar, dot chart, queue fan), your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 80 · Day types and the forgiving streak** · Major · 7/10
- Builds: planned rest days (2 a week, up to 48 hours afterwards) and paused days; the forgiving streak with grace 1 and its breakdown; the calm heatmap styles; neutral wording; a gentle line on Home.
- You check: mark a rest day; the forgiving streak survives one gap and shows its breakdown; gen 1's streak is unchanged.

**Phase 81 · Habit strength and the weekly goal** · Notable · 6/10
- Builds: the habit-strength score (exact decimals), "reading days" as the headline, the optional weekly goal, the 28-day consistency rate.
- You check: one missed day costs about 5 points.

**Phase 82 · The forecast engine** · Major · 7/10
- Builds: the simulation in the Go rules engine (56 days, 7-day blocks, 10,000 trials, seeded, whole numbers), the minimum history and "early estimate", the simpler fallback; golden tests with fixed seeds.
- You check: the golden-check page's forecast section green; the same range on every refresh.

**Phase 83 · The forecast on screen** · Major · 7/10
- Builds: range bars with their wording, the 20-dot chart, the queue's fan chart, the "if I read X pages a day" slider, "current chapter done by…", the calibration log.
- You check: the ranges on Home, Stats and the queue; move the slider.

**Phase 84 · The stats engine and records** · Notable · 6/10
- Builds: personal records (best day, best week, busiest month, typical reading day, longest forgiving streak, comebacks), the year / all-time switch, the pages-per-session distribution.
- You check: the records against your own memory of the log.

**Phase 85 · Design: recaps** · Notable · 5/10
- Builds: the design hand-off for the card viewer and a book's recap, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 86 · Book recaps and the card viewer** · Notable · 6/10
- Builds: a recap for every finished book (4–5 cards); the accessible viewer (never auto-advancing; tap zones, buttons, arrow keys; "Card 3 of 10").
- You check: Volume 6's recap; move through it with the keyboard and the screen reader.

**Phase 87 · Share images** · Modest · 4/10
- Builds: share images drawn in the browser, with "hide titles and covers"; the phone's share sheet with a download fallback.
- You check: share a recap card from the phone.

**Phase 88 · Design: the day-365 recap** · Notable · 6/10
- Builds: the design hand-off for the anniversary recap, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 89 · The day-365 recap** · Major · 8/10
- Builds: the 10-card anniversary recap, unlocking on Wednesday 30 Jun 2027 (testable before with a date override).
- You check: the whole recap with the override; nothing shows a chapter title or an unread title.

**Phase 90 · Milestone recaps** · Modest · 3/10
- Builds: small recaps at days 100, 200, 300 and page milestones.
- You check: the day-100 recap with the override.

**Phase 91 · On this day** · Minor · 2/10
- Builds: "A year ago today" cards on Home; meaningful from 1 Jul 2027.
- You check: with the date override.

## Block L: the spoiler system upgrade

**Phase 92 · The next master lists** (laptop) · Critical · 9/10
- Builds: loads the master lists for the next volumes, with first-appearance chapters, from a research run you do outside the project whose output goes straight into `data/` (never into a chat); regenerates the spoiler guard's list.
- You check: the counts of new names (never the names); the leak suite passes.

**Phase 93 · Chapter-level unlocking** · Major · 7/10
- Builds: names unlock at the chapter where they first appear, through the chapter maps; the volume level stays the fallback.
- You check: a name appears when you log past its chapter, not before.

**Phase 94 · Identity links and placeholders** · Notable · 6/10
- Builds: two names that are one person stay separate until the reveal, then merge; placeholders such as "the stranger in Volume 2".
- You check: with made-up test names only.

**Phase 95 · "Report spoiler"** · Modest · 4/10
- Builds: a button on any item that pushes its reveal later, with a note for you.
- You check: report a test item; it disappears until its new position.

## Block M: safety and comfort

**Phase 96 · Undo and Trash** · Notable · 6/10
- Builds: "Deleted · Undo" for about 10 seconds; a 30-day Trash with Restore; confirmations only for what can't be undone; the sheet treats trashed items as deleted.
- You check: delete a session, undo it; restore something from the Trash.

**Phase 97 · History and the activity journal** · Notable · 6/10
- Builds: a History tab on stories and volumes (revert a single field), and each story's or volume's timeline (added, started, sessions, finished, rated).
- You check: change a story, see it in History, revert it.

**Phase 98 · Bulk select and edit** · Notable · 5/10
- Builds: select many rows, then confirm, set a status, add to the queue or export, with Undo.
- You check: confirm a batch of drafts at once.

**Phase 99 · Draft autosave** · Modest · 4/10
- Builds: forms keep a draft on the device and offer "Restore draft?".
- You check: close a half-filled form and reopen it.

**Phase 100 · The integrity check page** · Modest · 4/10
- Builds: checks for orphans, missing files, overlapping sessions and sheet-versus-app differences, with links to fix them.
- You check: run it; it comes back clean.

## Block N: themes and screenshot tests

**Phase 101 · The Light theme** · Notable · 6/10
- Builds: the Light token set, its photo or background treatment, band colours checked.
- You check: every page in Light on both devices.
- *Note (29 Dec 2026):* its part of Settings is in `docs/design/settings-picks.md`: the row `Theme` in Display (its choice is still to be drawn).

**Phase 102 · High contrast, Black and white, Automatic** · Notable · 6/10
- Builds: both themes (bands as shade steps or patterns in Black and white) and "Automatic" following the device.
- You check: all four themes and Automatic on both devices.
- *Note (29 Dec 2026):* its part of Settings is in `docs/design/settings-picks.md`: the row `Theme` in Display (its choice is still to be drawn).

**Phase 103 · Screenshot comparison** · Notable · 5/10
- Builds: every page in all four themes compared against approved screenshots in CI.
- You check: the approved set; a deliberate style change gets flagged.

## Block O: command palette and search

**Phase 104 · Command palette** · Notable · 6/10
- Builds: Ctrl+K and a search icon, with recent items first and actions (Log reading, Push now, Back up now); the keyboard shortcuts and their cheat sheet.
- You check: jump anywhere from the keyboard; nothing past your position appears.

**Phase 105 · Global search** · Notable · 6/10
- Builds: the results page with counts per group, typo-tolerant and alias-aware matching (met names only), match highlighting.
- You check: misspell a name and still find it.

**Phase 106 · Previous / next and Group by** · Modest · 3/10
- Builds: previous and next on detail pages in the list's order; Group by (camp, status, source…) on the lists.
- You check: step through stories; group the list by camp.

## Block P: character and location pages

**Phase 107 · The crest generator** · Notable · 5/10
- Builds: monogram letterforms in frames with one to three ornaments from a set drawn for this app.
- You check: a sheet of sample crests.

**Phase 108 · The kit lab** · Major · 7/10
- Builds: the kit lab (colours from target contrast with Leonardo, all four themes, phone width, reduced motion, greyscale, contrast report); stored kits served filtered.
- You check: build a test kit and see it pass or fail the checks.

**Phase 109 · Design: character page** · Major · 7/10
- Builds: the design hand-off for a character page with sample kits, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 110 · Build: character pages** · Major · 7/10
- Builds: the fixed grammar with the kit's frame; every met character's page; nothing for unmet ones.
- You check: several pages on both devices in all four themes.

**Phase 111 · Design: location page** · Notable · 6/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 112 · Build: location pages** · Notable · 6/10
- Builds: every seen place's page with its kit.
- You check: several pages in all four themes.

**Phase 113 · Tiers** · Notable · 5/10
- Builds: sorting characters (side-story ones included) and places into tiers A, B and C, with promotion later.
- You check: the tier list; change one.

**Phase 114 · The first kit proposals** · Notable · 5/10
- Builds: Claude's first batch of kit proposals under D16's five safeguards, for your approval in the kit lab.
- You check: approve or reject each; every choice has a reason based only on what you've read.

## Block Q: tags, notes, analysis

**Phase 115 · Tags and themes** · Notable · 6/10
- Builds: several tags per story, grouped (themes are one group); filter and rank by tag; suggestions from tags already used.
- You check: tag a few stories and filter by them.

**Phase 116 · Design: quotes** · Modest · 4/10
- Builds: the design hand-off for the quotes page, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 117 · Quotes and highlights** · Notable · 5/10
- Builds: quotes with their book, page, note and tags; the quotes list; a quote card on Home.
- You check: save a quote from the phone; it appears on Home.

**Phase 118 · Written reviews** · Modest · 4/10
- Builds: a review per side story in Markdown, with a preview, on the story page.
- You check: write a review and see it on the story page.

**Phase 119 · Score analytics** · Modest · 4/10
- Builds: spread across bands, averages by arc and tag, which component pulls scores down.
- You check: the numbers against the Rubric page.

**Phase 120 · The "Paused" status** · Modest · 3/10
- Builds: first a check of how the sheet's formulas treat a new status, then "Paused" (left out of projections).
- You check: pause a story; the queue's projection skips it; the sheet still works.

## Block R: releases, your editions, re-reads, comparison, the world timeline

**Phase 121 · Release tracker 1: collecting** · Major · 7/10
- Builds: the weekly Python job (RanobeDB, LNRelease, the National Diet Library) dropping titles, subtitles, blurbs and covers before storing or logging; append-only observations; ISBN matching; recorded test data with fake titles for development.
- You check: the job's report (volume numbers and dates only).

**Phase 122 · Design: releases and your editions** · Notable · 5/10
- Builds: the design hand-off for the releases view and the page of your editions, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 123 · Release tracker 2: on screen** · Notable · 6/10
- Builds: dates shown like "Volume N (EN, print): 10 Mar 2027 (was Feb 2027)"; dates in the queue and publications; "volumes out in English" updating itself; the data sources page with its credits.
- You check: upcoming volumes show with dates and delays, never titles.

**Phase 124 · Your editions and wishlist** · Notable · 5/10
- Builds: the editions you own (physical, digital, PDF) and what to buy next.
- You check: mark your owned volumes.

**Phase 125 · Re-read tracking** · Notable · 5/10
- Builds: re-reads as their own journeys, with progress and stats.
- You check: start a re-read of a finished volume.

**Phase 126 · The rubric what-if lab** · Modest · 4/10
- Builds: try other values or formulas on a story without saving.
- You check: change a value and see the score move, then leave without saving.

**Phase 127 · Design: side-by-side comparison** · Modest · 3/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 128 · Side-by-side comparison** · Modest · 3/10
- Builds: two stories compared on every component, score and reading figure.
- You check: compare two stories.

**Phase 129 · Design: the world timeline** · Notable · 5/10
- Builds: the design hand-off, your picks in the desktop app, then one prototype with made-up data; no app code (see "How a phase works").

**Phase 130 · World timeline 1: the main story** · Notable · 6/10
- Builds: the main story's track up to your position.
- You check: nothing past your position.

**Phase 131 · World timeline 2: side stories** · Notable · 5/10
- Builds: side stories placed by when they happen.
- You check: the placements; fix a few by hand.

**Phase 132 · World timeline 3: IF routes** · Modest · 4/10
- Builds: IF routes on their own lane; placement fixing.
- You check: the lanes.

## Block S: exports and the calendar

**Phase 133 · Exports** · Modest · 3/10
- Builds: CSV and Markdown exports, and "Export this view" on lists.
- You check: export a filtered list.

**Phase 134 · Calendar feed** · Modest · 3/10
- Builds: projected finish dates as a calendar feed behind a secret link.
- You check: subscribe on the phone's calendar.

## Block T: later, optional

**Phase 135 · Sync for other apps** · Major · 7/10
- Builds: the "what changed since" request, full resync, the conflict screens of D15.
- You check: two devices, one change each, a clean result.

**Phase 136 · The Android app** · Major · 7/10
- Builds: the Capacitor wrapper, your signing key (backed up twice), a sideloaded APK, the outbox sending on resume.
- You check: install it on the S26 and log pages offline.

**Ideas after 1.0** (from your walk through the app, 31 Dec 2026; no phase yet)
- **A small cover in the Reading Queue,** at the right of each upcoming item.
- **Real spines for the EX volumes.** *Built with version 1.0 (2 Jan 2027); one without a picture is still drawn, with `EX 1` on it.*

---

## Not planned (backlog; any of it can be reopened)
The full companion system (P1 A); anime and manga mapping; and every catalogue item marked Out in D14.
