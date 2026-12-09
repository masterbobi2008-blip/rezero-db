# 2. Data model

Gen 1 had 23 tables (MySQL). This is the same model, stack-neutral: types are "int, text, decimal, date, timestamp, bool". Gen 2 may reshape it (documents instead of tables, for example), but every fact below must still be stored. Gen 1's exact MySQL table list is in `reference/PLAN.md` Part 2.

**Principle: store only decisions and observations; calculate everything else on read.** Scores, Yield, Worth it, Shift, progress, days read, streaks, arc lengths, queue projections, chapter ends: never stored. With about 100 stories and a few hundred sessions, recalculating per request is instant and nothing goes stale.

Rules for every store:
- Scores and component values are **exact decimals** (gen 1: `DECIMAL(5,2)`), never floats.
- Timestamps are UTC. Dates without a time (session date, rated on) are date-only.
- Enums are stored as readable text ("Completed", not 2).

## Story world

**Arc**: number (1–10, unique), name (optional). Seeded 1–10.

**Volume**: number (1–46, unique), arc, pages (optional), first text page (default 1; 13 for Vol 2, 14 for Vol 3), edition (text, optional), notes (text), cover file (stored file name, optional). Seeded 1–46 with arcs (mapping in `01`).

**StoryPeriod** (chronological placement): name (unique), sort order (decimal, so new interludes slot in), kind (Prequel, Arc, Interlude, IfRoute). Seeded: Prequel 0, Arc 1 1, Between Arc 1 and 2 1.5, Arc 2 2, Arc 2.5 2.5, Arc 3 3, Arc 4 4, Arc 4.5 4.5, Arc 5–10, IF route 99.

**SourceType**: name (unique), sort order. 13 seeded, in this order: Included with LN volume, Tanpenshuu, Shouhenshuu, EX volume, Standalone novel, Web novel, Shop special, Comic Alive, Guidebook / Visual book, Blu-ray bonus, Manga volume bonus, Event special, Other.

**SourceBook**: name (unique, spoiler-free: series, type, number, e.g. "Re:Zero Tanpenshuu Volume 3"), kind (MainVolume, ExVolume, Tanpenshuu, BluRay, MangaVolume, Guidebook, Magazine, Event, Other), volume ("came with main volume N", optional), release date (optional), cover file (optional).

## Side content

**SideStory**:
- name (unique, up to 200 chars)
- section arc (the banner group it is listed under) and sort order inside it
- story period (optional), placement volume ("after Volume N", optional), safe-after volume (optional, unused so far)
- status: Upcoming / Reading / Completed / Bypassed / Dropped
- pages (optional)
- source type (optional), source book (optional)
- camp: Emilia / Crusch / Felt / Priscilla / Anastasia / Other (optional); camp other (typed name when Other)
- focus note (the sheet's "Characters | setting" free text, kept as typed)
- rating note (e.g. "Waiting for the full text"), notes (long text)
- confirmed at (timestamp; empty = imported draft still to confirm)
- cover file (own cover, used only when its book has none)
- read-around volume (manual override of the log-based "read after"; empty = follow the log)
- created at, updated at

**Character**: name (unique), aliases (comma-separated), first volume (optional), shown (Auto / Met / Hidden), from master list (bool). Every character is separate (three siblings are three rows).

**SideStoryCharacter**: story + character (key), role (Main / Supporting), position. A story may have several Mains. Deleted with the story.

**Location**: same fields as Character. **SideStoryLocation**: story + location (key), position.

## Ratings

**RubricVersion**: code (unique: "v2", "v3"), name, status (Draft / Current / Archived; exactly one Current), score decimals (v2 1, v3 2), calculator key ("v2", "v3", "sum"), definition text (paragraphs and **bold** only), introduced on (date, optional).

**RubricComponent**: version, code (unique within the version), name, min, max (decimals), role (Yield / Modifier / Additive), definition text, sort order.
- v2: Psychology 0 to 4.5, Lore 0 to 4.5, Delivery −3 to +1 (all Additive).
- v3: Character, World, Reach 0 to 5 (Yield); Craft −3 to +1 (Modifier). Definitions in `03`.

**Rating**: story + version (unique pair), rated on (date, optional; imported ratings have none), notes.

**RatingValue**: rating + component (key), value (decimal). All components of a rating are filled or none; each value within its component's range.

## Reading

**ReadingSession**: date, kind (Mainline / SideContent / ReRead / Other), exactly one of volume, side story or other title (typed), page from, page to (to ≥ from), is estimated (bool; imported sessions whose note says "estimated" or "assumed"), notes.

**QueueItem**: position (unique, 1…n), bridge label (optional heading), exactly one of volume, side story or custom title, pages override (for typed items, or a book with no page count), notes. Finished items stay as history.

**ChapterMap**: one per volume or per side story, never both; neither = "parked" (a researched book not in the database yet). Is on (a side story's "Track chapters"; volumes always show). Research key (unique, e.g. "volume-7", "entry-220", "ex-4"), research name, created at.

**ChapterEntry**: map, position, kind (Prologue / Chapter / Interlude / Epilogue / Other), number (chapters only), label (names an Other part), title (from research; shown only when the book is reached), start page (optional until typed). Only start pages are stored; ends are calculated (`03`). Deleted with the map; a story's map is deleted with the story.

## Files

**StoryFile**: story, original file name, stored name (unique random name in the files folder), size in bytes, added at. PDF, EPUB, Word and images up to 100 MB.

Covers are image files referenced by stored name from Volume, SourceBook or SideStory. Up to 10 MB, JPEG / PNG / WebP, at least 200 × 200 px for imports.

## Settings and the sheet link

**AppSettings** (one row): start date (1 Jul 2026), planning pace override (decimal 0.1–999.9, optional), stats from day (1), current rubric version, date format ("d MMM yyyy"), list density (Comfortable / Compact), files folder (`C:\ReZeroDb`), show all covers (false), backup folder, second backup folder (empty), English volumes released (30, range 1–46).

**SheetLink** (one row): spreadsheet id (set in Settings, never in code), mode (SheetIsMaster before cutover, AppIsMaster after), auto push, last push at, last pull at.

**SyncRun**: direction (Import / Push / Pull / Cutover), started at, finished at, status (Running / Succeeded / Failed), rows read, rows written, report (long text: every fix, add, change and error).

**SheetPullMemory**: key ("rating:{storyId}" or "new:{name}"), value (the cells last seen, e.g. "2.5|1.1|2.6|0.3"), seen at. Stops Pull from offering the same thing twice.

## Seeds (created with the database)
Arcs 1–10; Volumes 1–46 with arcs and first text pages; 13 source types; story periods; rubric v2 (Archived) and v3 (Current, introduced 28 Nov 2026) with their components and texts; the settings row; the sheet-link row with an empty spreadsheet id. The character and location master lists (`data/`) are loaded at startup: only missing names are added, matched by name or alias; an existing name only gains a first volume or aliases it lacks.

## Relationships at a glance
```text
Arc 1─* Volume 1─* SourceBook ("came with")
Arc 1─* SideStory (banner group)        StoryPeriod 1─* SideStory
Volume 1─* SideStory (placement, safe after, read-around)
SourceType 1─* SideStory                 SourceBook 1─* SideStory
SideStory *─* Character (role, position)  SideStory *─* Location (position)
RubricVersion 1─* RubricComponent         RubricVersion 1─* Rating *─1 SideStory
Rating 1─* RatingValue *─1 RubricComponent
Volume | SideStory | typed title  1─* ReadingSession
Volume | SideStory | typed title  1─* QueueItem
Volume | SideStory 1─0..1 ChapterMap 1─* ChapterEntry
SideStory 1─* StoryFile
SheetLink 1─* SyncRun
```
