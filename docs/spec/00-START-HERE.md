# Re:Zero DB gen 2: start here

Written 7 Dec 2026, the day after gen 1's phase 29a.

## Where gen 2 comes from

**Gen 1** replaced Bobi's Google Sheet "Re:Zero master database" with a personal web app. It was built in 29 phases (27 Nov to 6 Dec 2026), one Claude Code session each:

| Block | Phases | What it gave |
| --- | --- | --- |
| Engine and import | 1–5 | Data model, the scoring engine proven against the sheet, the sheet import, the journey engine |
| First pages | 6–10 | Side content list, story page and form, Daily Log, Journey, Dashboard |
| Cutover | 11 | The app became the master; the sheet became a live mirror |
| Everyday features | 12–15 | Reading Queue, Characters / Camps / Locations, Rubric and Rankings with Draft versions, Pull of ratings from the sheet |
| First look and data | 16–20 | First visual pass, navigation, Home, Stats, master lists with the "met" spoiler rule, story files and covers |
| Protect and modernise | 21–22 | Backups with verify and restore, .NET 10, log files, crash panel |
| Visual overhaul | 23–28 | The look of `05-look.md` on every page, the Volumes page, polish and accessibility checks |
| Everyday use | 29, 29a | Chapter maps, cover import |

Gen 1 runs on Bobi's PC: Blazor Web App (Interactive Server, .NET 10), MySQL 8.0 through EF Core, MudBlazor, xUnit (1,092 tests), the Google Sheets API through a service account. It has no API: the pages call services that call the database directly.

**Gen 2** is the official project from 7 Dec 2026. It keeps everything gen 1 does and learned, and rebuilds it from scratch as a polyglot app at a scale Bobi has not built before: a TypeScript front end (probably React), an API, a back end in one or more languages, a new database, and possibly native desktop and Android apps with sync (`12-research-ideas.md`). Everything in these files is a skeleton of suggestions: Bobi may choose to do any part differently. Bobi checks the app by using it (manual QA), not by reading code, so the safety net (tests per service, contract tests, CI) is part of the plan. His research ideas are in `12-research-ideas.md`; his other gen-2 ideas are added as they are discussed, and every decision goes into `GEN2-DECISIONS.md`, which wins over these files.

## What carries over unchanged

- **The domain and the data** (`01`, `02`): arcs, volumes, side stories, ratings, rubric versions, sessions, the queue, characters, locations, camps, source books, files, covers, chapter maps.
- **Every rule and calculation** (`03`): scores and rounding, the journey maths, streaks, queue projections, chapter maths, and the spoiler rules. They are proven against the sheet; the golden files (`10`) check any new implementation.
- **The pages and what they do** (`04`), and **the look** (`05`), including the 16 photos and two fonts in `assets/`.
- **Bobi's rules**: discussion first, free, no secrets in files, no spoilers, exact decimals, "28 Nov 2026" dates.
- **Bobi's data**: 106 side stories, 102 rated with v3, 46 volumes (6 finished), 128 reading sessions since 1 Jul 2026, the queue history, the chapter maps, 45 covers and an attached file. It moves over from a gen-1 backup: what there is and what exists only in the app is in `11-data-inventory.md`; a snapshot of 7 Dec 2026 sits in the repo's `data/snapshot/` (never uploaded).
- **What gen 1 looks like**: screenshots of every page (desktop in the project files; tablet and phone in the repo's `screenshots/`).

## What is open (to settle in the first planning chats)

1. **Languages and parts.** Which part is written in what. One shape that fits "polyglot" without being artificial:
   - a **rules engine** (scores, journey maths, projections, chapter maths): pure functions, no I/O, tested against `golden/` (any language with exact decimals);
   - an **API** (REST, GraphQL or gRPC) that owns the database and applies the spoiler rules before anything leaves the server;
   - a **React front end** (TypeScript) that only talks to the API;
   - **workers** for the slow jobs (sheet push, daily backups, cover downloads), possibly in another language;
   - the **database** of choice (PostgreSQL, SQLite, a document store…), plus a file store for covers and attachments.
   These are options to discuss, not decisions.
2. **Database.** Not MySQL. Whatever it is: exact decimals for score values, UTC timestamps, date-only dates, readable enums.
3. **API style and contract.** REST with OpenAPI, GraphQL or gRPC; who generates the TypeScript types.
4. **Exact decimals in every language that touches scores** (see `03-rules-and-maths.md`, "Numbers").
5. **The Google Sheet.** Keep the mirror and Pull (`06`), keep only the mirror, or drop the sheet. Gen 1's sheet formulas now read the app's tabs, so dropping it is Bobi's call.
6. **Hosting and access.** Gen 1 planned the home PC as the server, reached from the phone through Tailscale (no cloud, free). Gen 2 could do the same, or containers (Docker), or a free cloud tier (check the free rule).
7. **Sign-in.** Gen 1 had none (one user, Tailscale limits who can reach it). An API reachable over a network may want one.
8. **Moving the data.** Read a gen-1 backup (`mysqldump` SQL, or the Excel download) into the new database once, then check the golden numbers and the counts in `10-golden-checks.md`.
9. **The phase list.** Gen 2 gets its own, from phase 1. Gen 1's unbuilt phases (30 onward) and the 108 undiscussed catalogue features are in `09`.

## Things gen 1's stack did for free that gen 2 must do on purpose

- **Hidden data never reached the browser.** Blazor Server draws pages on the server, so a name or chapter title the spoiler rules hid was simply never sent. With React and an API, everything in a JSON response is visible in the browser's developer tools. The API must leave out what is hidden, exactly as gen 1's services did.
- **One language for the maths.** Gen 1 had one C# library of rules. If gen 2 computes the same thing in two languages (say, a live score preview in React and the stored score in the back end), both must pass the same golden tests, or the preview comes from the API.
- **Live updates.** Blazor kept a live connection, so a page reloaded when a session was logged elsewhere. Gen 2 needs its own way (refetch, server-sent events, WebSockets) if that matters.
- **Rounding.** C# `decimal` with `MidpointRounding.AwayFromZero` was one line. JavaScript has no decimal type; Python's `round()` and .NET's default round halves to even. See `03`.
