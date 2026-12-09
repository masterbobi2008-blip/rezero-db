# 11. Data inventory: what gen 1 holds and how it moves to gen 2

Taken on **7 Dec 2026, 15:29** from gen 1's own daily backup and its Excel export. Bobi keeps using gen 1 until gen 2 takes over, so **take a fresh backup on migration day**; these counts are the baseline to compare against.

## Where gen 1 keeps its data

| Place | What | Size on 7 Dec |
| --- | --- | --- |
| MySQL 8.0 database (local) | The 23 tables below (+ the migrations table) | about 2,700 rows; the SQL dump is 0.2 MB |
| `C:\ReZeroDb\covers\` | 45 cover pictures (44 WebP, 1 PNG), random stored names | 5.1 MB |
| `C:\ReZeroDb\files\` | 1 attached file (a PDF) on a side story | 0.4 MB |
| `C:\ReZeroDb\backups\` | Backup zips (database + covers + files) and their verify results | |
| `C:\ReZeroDb\logs\` | Daily log files (30 days) | not migrated |
| `C:\ReZeroDb\qa\` | Gen 1's QA screenshots of phases 28 and 29 | not migrated |
| Gen 1 repo `src/ReZeroDb.Data/MasterLists/` | Character and location master lists (later-volume names) | copied to `data/spoiler-guarded/` |
| Gen 1 repo `docs/research/` | Four research JSON files (gitignored) | copied to `data/research/` |
| Gen 1 repo `wwwroot/` | The 16 photos (32 crops) and two fonts | copied to `assets/` |
| The Google Sheet | The mirror (`app_` tabs) and Bobi's own tabs; see `06-sheet-link.md` | stays in Google |

## The snapshot in this pack (`data/snapshot/`, gitignored, never upload)
- `rezerodb-2026-12-07-152910-daily.zip`: gen 1's own backup format: `database.sql` (a full MySQL dump), `covers/` (45 files), `files/` (1 file), `backup.json` (row counts per table, migration `20261206200143_Phase29_ChapterMaps`). Gen 1 can restore it (Settings → Backups); gen 2 can read it.
- `rezerodb-2026-12-07.xlsx`: the Excel download, one sheet per table, every row, column names as in gen 1's model. Easier than the SQL dump to read from any language.
Both hold everything, including names Bobi hasn't met yet and hidden chapter titles: treat them like the research files.

## Row counts (7 Dec 2026)

| Table | Rows | Migrate? | Notes |
| --- | --- | --- | --- |
| Arc | 10 | Seed | Arcs 1–10 |
| Volume | 46 | Yes | Pages, first text page, edition, notes, cover file |
| StoryPeriod | 15 | Seed | |
| SourceType | 13 | Seed | |
| SourceBook | 44 | Yes | 42 from research + EX Volumes 4 and 5 (no stories yet) |
| SideStory | 106 | Yes | Including drafts still to confirm |
| Character | 143 | Yes | Master list + typed names; Shown, FirstVolume, aliases |
| SideStoryCharacter | 579 | Yes | Roles Main / Supporting |
| Location | 31 | Yes | |
| SideStoryLocation | 111 | Yes | |
| RubricVersion | 2 | Yes | v2 Archived, v3 Current (no Drafts made yet) |
| RubricComponent | 7 | Yes | |
| Rating | 204 | Yes | 102 v3 + 102 v2 |
| RatingValue | 714 | Yes | 102 × 4 + 102 × 3 |
| ReadingSession | 128 | Yes | Up to 18 Nov 2026 (day 141) on 7 Dec |
| QueueItem | 46 | Yes | Bobi's reading history, in order |
| ChapterMap | 43 | Yes | 30 volume, 8 story, 5 parked |
| ChapterEntry | 294 | Yes | Titles from research; no start pages typed yet |
| StoryFile | 1 | Yes | With its file from `files/` |
| AppSettings | 1 | Yes | Start date 1 Jul 2026, density, folders, English volumes 30, show all covers off |
| SheetLink | 1 | If the sheet stays | Spreadsheet id, mode AppIsMaster, last push / pull |
| SyncRun | 123 | Optional | History of imports, pushes, pulls, cutover with reports |
| SheetPullMemory | 106 | If Pull stays | What Pull last saw per story |
| __EFMigrationsHistory | 10 | No | EF Core's own bookkeeping |

## What exists only in the app (not in the sheet)
If gen 1's database were lost, these could **not** be rebuilt from the sheet. They are why the migration must come from a gen-1 backup, not from the sheet.

| Data | Where in gen 1 | Why it's app-only |
| --- | --- | --- |
| **Covers** (45 pictures) | covers folder; `Volume.CoverFile`, `SourceBook.CoverFile`, `SideStory.CoverFile` | Never mirrored |
| **Attached files** (1 PDF) | files folder; `StoryFile` | Never mirrored |
| **Source books** and which story is in which book | `SourceBook`, `SideStory.SourceBookId` | app_Stories has only the Source type |
| **Chapter maps** of books not reached, and every title of them | `ChapterMap`, `ChapterEntry` | app_Chapters has only maps switched on, and leaves hidden titles blank; parked maps aren't mirrored |
| **Unmet characters and locations**, first volumes, Shown (Auto / Met / Hidden), location aliases | `Character`, `Location` | app_Index and app_Stories list met names only |
| **Character and location links to unmet names** | `SideStoryCharacter`, `SideStoryLocation` | Left out of the mirror |
| **"Read after" overrides** on the Volumes page | `SideStory.ReadAroundVolumeId` | Never mirrored |
| **Confirmation dates** of entries | `SideStory.ConfirmedAt` | The mirror has only a "to confirm" flag |
| **Rubric version texts and component definitions**, "v3 current since" | `RubricVersion`, `RubricComponent` | Never mirrored |
| **Settings** (density, folders, volumes out in English, show all covers, planning pace) | `AppSettings` | Never mirrored (the pace shows only through app_Queue's projections) |
| **Sync history and Pull memory** | `SyncRun`, `SheetPullMemory` | App bookkeeping |
| Created / updated times of stories | `SideStory.CreatedAt`, `UpdatedAt` | Never mirrored |

**In both** (the app is the source since 2 Dec 2026; the sheet holds a copy): stories with their fields, scores and journey columns (app_Stories), ratings with dates (app_Ratings), sessions (app_Sessions and Daily Log), volumes with edition and notes (app_Volumes), the queue with projections (app_Queue), met characters, locations and camps (app_Index), the Dashboard numbers (app_Meta), and the parts of maps that are switched on (app_Chapters).

**Outside both** (files in this pack): the master lists (`data/spoiler-guarded/`), the four research files (`data/research/`), the page photos and fonts (`assets/`). The full-size photo originals stay on Bobi's PC (gen 1 `docs/look/photos/`).

## How to move it
1. Take a fresh gen-1 backup (Settings → Backups → Back up now) and Verify it.
2. Create gen 2's database with its seeds (arcs, volumes, source types, story periods, rubric versions).
3. Load the data from the backup's SQL dump or the Excel download, mapping gen 1's columns to gen 2's model (`02-data-model.md`). Enums are already text ("Completed", "Main", "Auto"). Decimals are exact (`DECIMAL(5,2)`): keep them exact. Timestamps are UTC; session and rating dates are date-only.
4. Copy the covers and files, keeping their stored names (the database refers to them by name), or rename them and update the references in the same step.
5. Check: the row counts above (or the fresh backup's `backup.json`), the golden checks in `10-golden-checks.md`, and the screenshots in `screenshots/` page by page.
6. Then decide the sheet: point gen 2's push at it (a second cutover), or retire it.
