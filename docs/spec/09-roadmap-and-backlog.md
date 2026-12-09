# 9. Roadmap carry-over and backlog

Gen 2 gets its own phase list (from 1). This file is the input for it: gen 1's features to rebuild, gen 1's phases that were planned but never built, the feature catalogue's status, and a place for Bobi's own gen-2 ideas.

## A. Parity: what gen 2 must rebuild to replace gen 1
Everything in `04-pages-and-features.md`. In gen 1's build order, which worked well:
1. Data model and seeds; the rules engine with the golden tests (`10`).
2. Moving gen 1's data in (a backup or the Excel download), checked against the counts.
3. The API (with the spoiler rules applied server-side) and its tests.
4. Pages: Side content list, story page and form, Log reading and Daily Log, Journey, Home and Stats, Reading Queue, Characters / Camps / Locations, Rubric / versions / Rankings, Volumes, chapter maps, How it's calculated, Settings.
5. Files and covers, backups and restore, logs and crash handling.
6. The sheet link (if kept), then the switch from gen 1 to gen 2 as the master (a second cutover, done once, with a gen-1 backup first).

## B. Gen 1 phases planned but not built (approved by Bobi, 5 Dec 2026)
Feature IDs are explained in `reference/CATALOGUE.md`; V numbers in `reference/DECISIONS.md`.

| Gen-1 # | Phase | What it was to build |
| --- | --- | --- |
| 30 | Trash and Undo | DATA-2: deleted items go to a Trash for 30 days with Restore; the sheet treats trashed items as deleted. FBK-1: reversible actions happen at once with "Deleted · Undo" for about 10 s; the sheet push waits for the undo window. Confirmation dialogs only for what can't be undone, naming what will be lost |
| 31 | Change history | DATA-3: every change recorded (old value, new value, time, device); a History tab on stories and volumes; put back any single field |
| 32 | Command palette and global search | NAV-1: Ctrl+K and a search icon; groups Pages, Side stories, Volumes, Characters, Locations, Actions ("Log reading", "Push now", "Back up now"), recent first. SRC-1: a results page with counts per group. Nothing past the reading position |
| 33 | Lists and forms | NAV-4: filters, tab, sort and search in the address. FRM-1: warn before leaving a form with unsaved changes. A11Y-1: Move up / down / to top on the queue |
| 34 | Reading forecast | Finish-date ranges for the current arc, the mainline to Volume 46 and the queue, on Stats with a line on Home; pace over all days, as a range; a pages-per-day goal with ahead/behind; an "if I read X pages a day" slider; when the current chapter will be finished |
| 35 | Year heatmap and recap | A full-year grid on Stats; "Your year": pages, reading days, volumes finished, top-rated reads, longest streak, best day, chapters finished |
| 36 | Tags and themes | Tags on side stories (several per story, groupable; themes are one group); filter and rank by tag; suggests tags already used |
| 37 | Character pages | A page per met character: camp, first appearance, every story with their role, average and top score, read vs upcoming, notes. None for unmet characters |
| 38 | Location pages | The same for each seen location |
| 39 | World timeline (39a–c) | Under Explore: the mainline track up to the reading position; side stories by chronological placement; IF routes on their own lane. Placements will need fixing by hand |
| 40 | Hosting | Background service on the PC, localhost only, Tailscale Serve HTTPS address, firewall rule, security headers (SEC-3, SEC-4). The real-phone walkthrough |
| 41 | Safe deploy script | REL-3: back up, publish, stop, migrate, start, health check, roll back on failure |
| 42 | Phone polish | PHONE-1 manifest and icons; FBK-3 branded reconnect screen; FRM-5 edit-conflict protection |

Some of these change shape in gen 2: an API makes FRM-5 (edit conflicts) and IO-4 (a local API) natural; a React SPA changes FBK-3 (no live connection to lose) and makes NAV-4 (state in the URL) a router concern.

## C. The feature catalogue (132 features, 5 Dec 2026)
Full text of each in `reference/CATALOGUE.md`; statuses in `reference/FEATURES.md`.
- **Approved (20):** built in gen 1: DATA-1, SEC-1, LOG-1, LOG-3, A11Y-3, READ-7. Planned (phases 30–42 above): DATA-2, FBK-1, DATA-3, NAV-1, SRC-1, NAV-4, FRM-1, A11Y-1, SEC-3, SEC-4, REL-3, PHONE-1, FBK-3, FRM-5.
- **Rejected (4):** NOTIF-1 (phone push through ntfy), NOTIF-3 (browser web push), NOTE-5 (linked notes and backlinks), READ-1 (reading timer: Bobi tracks pages, not time).
- **Not added in gen 1 phase 28:** A11Y-2 (focus never hidden), A11Y-5 (reflow and zoom checks).
- **To discuss (108):** navigation (recent items, pins, breadcrumbs, previous/next, page titles, 404 page, skip link), search and lists (typo-tolerant search, highlighting, saved views, filter chips, multi-sort, group by, bulk edit, column chooser, inline edit, export this view), forms (draft autosave, error summary, duplicate detection), feedback (snackbar rules, keep work across disconnects, progress for long jobs, sync status panel), look (light and high-contrast themes, text size, start page, motion switches, print, share cards), stats (charts as tables, period switch, personal records, on this day, habit score, score analytics), reading (Paused status, stop-point note, per-story journal, "what next?" picker), notes (quotes, session notes, written reviews, glossary), goals (multiple goals, streak freezes, milestones, weekly review), help (shortcuts, what's new, contextual help, runbook, first-run), phone (shortcuts, safe areas, offline page, bottom bar), security (sign-in, package scan, upload hardening, rate limiting), data safety (integrity check, backup alerts, backup before migrations, resilient sync), performance (thumbnails, compression, caching), logging (log viewer, health page), testing (component tests, end-to-end tests, accessibility scans, visual regression, real-database integration tests, analyzers), release (CI, versioning and changelog, feature flags), import/export (JSON export, CSV and Markdown, import with preview, read-only API, calendar feed).
- Several "to discuss" features fit a polyglot rebuild naturally from day 1: TEST-2 (end-to-end tests), TEST-5 (real-database integration tests, e.g. in containers), TEST-6 (analyzers and formatting), REL-1 (CI; check the free minutes), REL-2 (versioning), IO-1 (full JSON export), IO-4 (the API itself), SEC-5 (secrets out of the code), SEC-6 (package scan), LOG-4 (health checks).

## D. Also on the later list (from the 3 Dec visual pass)
Spoiler guard, rubric what-if lab, side-by-side comparison, re-read tracking, library / wishlist, anime and manga mapping, extra photos per page with "change photo", a covers grid on Side content, own photos for the Volumes and story pages.

## E. Open items carried from gen 1
- Second backup copy location (USB drive or a cloud-synced folder, maybe Google Drive): undecided.
- Real-phone check on the S26: never done (was gen 1 phase 40).
- How the 106 side-content entries are finally confirmed (drafts still to confirm in gen 1).
- Chapter maps have titles but no start pages yet: Bobi types them as he reads.
- Arc 4 rows (Volume 10 on) in the sheet's Mainline Volumes tab must be added before Arc 4 starts, if the sheet link is kept.
- The master lists cover Volumes 1–9: later arcs need rows (and research) before Bobi reaches them.

## F. Bobi's gen-2 ideas
*(To fill in during the first planning chats.)*
