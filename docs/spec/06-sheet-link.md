# 6. The Google Sheet link

Whether gen 2 keeps this is open (see `00-START-HERE.md`). This is how gen 1 does it, so gen 2 can keep it working or retire it knowingly. Bobi's sheet formulas now read the app's `app_` tabs, so if the push stops, the sheet's Dashboard, Clean Data and index tabs stop updating.

## The idea
- **The app is the master** (since cutover, 2 Dec 2026). The sheet is a live **mirror** plus a lab for experiments.
- **Push:** the app writes its data into the sheet a few seconds after every save.
- **Pull:** the only way back. Ratings Bobi writes in the sheet's Sidecontent tab (and new rows he adds there) reach the app only when he presses Pull and accepts each change in a preview.
- **Each cell has exactly one writer.** No two-way sync: copies drift (the sheet once had "Emilia's Starry Sky Classroom" in one tab and "Starry Star" in two others).

## Connection
- Google Sheets API, through a **service account** of a free Google Cloud project (no billing; Sheets API enabled). The sheet is shared with the service account as **Editor** (Viewer until cutover).
- The key file sits outside the repo; its path is a secret (gen 1: user-secrets `GoogleSheets:ServiceAccountKeyPath`). The spreadsheet ID is stored in the database (set by pasting the link in Settings), never in code or tests (tests use a made-up ID).
- Values are read unformatted, so the sheet's comma decimals (bg_BG locale) don't matter.
- **The sheet uses the bg_BG locale:** formulas written through the API use `;` as the argument separator, and Google writes month names in Bulgarian. That's why the app_ tabs keep real dates formatted `d.m.yy` ("1.7.26") and add an English text copy of each date column as the tab's last column.

## The write rule (tested in gen 1: `SheetLink/SheetWritePolicy.cs`, `tests/.../SheetLinkRuleTests.cs`)
The app may write only these. Every other cell is Bobi's.

| Tab | What the app writes |
| --- | --- |
| app_Stories | Sidecontent's columns A–S layout with banner rows, so Clean Data was re-pointed by swapping the tab name: every field plus Score, uncapped, Worth it, Shift, Read Day, Days Taken, Pages / Day. Unmet names left out |
| app_Ratings | One row per rating × component, version, version status, rated on (date + "Rated on (text)") |
| app_Sessions | Every session: date, overall day, arc, arc day, item, pages (+ "Date (text)") |
| app_Volumes | Volumes with arc, pages, first text page, started, finished, days read |
| app_Queue | The queue with projections: status, score, pages, pages read, pages left, counted, days needed, cumulative days, projected day and date (+ "Projected date (text)") |
| app_Index | Characters, camps, locations (met names only) |
| app_Meta | Key → value pairs for VLOOKUP: the Dashboard numbers, push time, today's journey day, "Last finished volume" |
| app_Chapters | One row per part of every map shown: book, part, kind, number, title (blank while hidden), start/end page, pages, pages read, reading days, pages/day, finished on (+ text), map state |
| Daily Log | Columns A, C–F, H only (B and G are Bobi's formulas) |
| Mainline Volumes | Columns B and G of rows that exist (rows for new arcs are added by hand in a short session first) |
| Journey Timeline | Column B per block (typed format "1, 3-4") and column L for the "Arc N length" and "Total days of the journey so far" settings, found by their label in K |
| Sidecontent | Columns L, O–Q (Status, Read Day, Days Taken, Pages / Day) of rows with an App Id, and column X "App Id" |

Rows are found by **content** (App Id, volume number, label), never by fixed position. A missing row is reported in the push report, never guessed.

## Push (gen 1: `SheetLink/Mirror/`, `Web/Background/MirrorPushWorker.cs`)
- Triggered by any save (a database interceptor marks "data changed"; sync-run and pull-memory saves are ignored).
- Waits for 5 s of quiet after a save (at most 30 s), then pushes. Retries a failed push every minute. Also pushes at startup and once a day (the journey day is live).
- The app_ tabs are rewritten in full; date columns get their pattern again on every push.
- Every push is a SyncRun with a report. A failure shows the error banner with Retry; the badge shows "behind since …".
- The builder that decides what to write is pure and tested against a fake sheet.

## Pull (gen 1: `SheetLink/Pull/`)
- Settings → Pull from the sheet (after cutover only). Reads Sidecontent A:X.
- **Offers:**
  - Ratings of the Current version (Sidecontent's columns named after its components: B–E for v3) that differ from both the app **and** what Pull last saw (memory). A rating cleared in the sheet never removes the app's.
  - **New rows** (no App Id): read with the import's cleaning rules, arrive as drafts to confirm; their App Id is written into column X (the row is found again by name before writing).
  - A row without an Id whose name matches an app entry with no row: offered as a link (writes the Id).
- A preview lists every offer with tick boxes (all ticked). Only ticked ones are applied. Declined ratings aren't offered again until the sheet changes; declined new rows are remembered by name.
- A pulled rating is dated today. Bad cells (text, out of range, half filled), unknown or repeated App Ids are listed as "Not pulled".
- Changes to existing entries' details are made in the app, never pulled.
- Every Pull is a SyncRun and sets "last pull at".

## Import (history)
Before cutover the app imported the sheet (refused since). Cleaning rules, in case gen 2 ever re-reads the sheet: trim Status and Placement; "Afterr Volume 7" → After Volume 7; Skip and Non-canonical variants → no placement; pages "----" → empty; "Starry Star" → the Sidecontent name; entries with no status and no v3 rating get the note "Waiting for the full text"; sessions noted "estimated" or "assumed" are flagged; a story with sessions but status Upcoming → Reading. Full details in `reference/PLAN.md` Part 1.

## Cutover (history, 2 Dec 2026)
Wrote each entry's Id into Sidecontent column X (matched by name), set the mode to AppIsMaster with auto push, then ran the first push. Sheet formulas changed the same day: Clean Data reads app_Stories (its Status column turns Completed into Read and Reading into Upcoming); the Dashboard reads app_Meta by key; Sidecontent V1 and the v2 archive S1 read app_Meta "Last finished volume".
