# The move: gen 1 → gen 2, table by table

**Phase 21** (15 Dec 2026). Approved by Bobi on 15 Dec 2026 (all seven decisions T1 to T7, option "a"). This is the translation list D6 DB5 promised ("written when the move phase is planned"). It says what `tools/move` does with every table and column of gen 1's Excel download. It is a gen-2 document: the stack-neutral description of gen 1's data is `docs/spec/02-data-model.md` and `11-data-inventory.md`. If this file and `GEN2-DECISIONS.md` disagree, the decisions file wins.

The tool is Python (`tools/move/`, introduction in `docs/python-intro.md`, how to run it in `docs/runbook.md`, "The move"). Bobi runs it on the laptop, in his own window, on the real backup. Claude never opens the real files (`data/sealed/`).

## What goes in and what comes out
- **In:** a fresh gen-1 backup zip (only its `backup.json` is read) and gen 1's Excel download (one sheet per table, every row), both put in `data/sealed/gen1/`.
- **Out:** rows in a Neon branch. Every run **empties what the last move wrote and loads again** (one transaction: all or nothing). The seeded rows stay and are **filled in**, never duplicated.
- **Not this phase:** covers, the attached file and Blob (phase 22), the golden app-data checks through the API (22), the master lists and research files (23).

## Rules for every table
- **IDs.** Every new row gets a random UUIDv4 made in Python (D6 V1). Gen 1's whole-number IDs only link rows while the tool runs; none is stored. Each run makes new IDs.
- **Bookkeeping.** `version` and `change_seq` belong to the database's trigger. `created_at` and `updated_at` take gen 1's value where gen 1 had one (stories, chapter maps) and the time of the move otherwise.
- **Enums** arrive as text and are matched ignoring case, spaces and underscores ("IF route", "IfRoute" and "if_route" are one). A word the tool doesn't know stops the run (`value.unknown_word`).
- **Decimals are exact.** A number cell goes through its shortest text, so 2.6 stays 2.6 and never becomes 2.600000000000000088…; no float is ever used in a sum. Rating values must fit `numeric(5,2)` and sit inside their component's range; the planning pace must fit `numeric(4,1)`.
- **Dates** are plain dates (a date cell must be midnight). **Timestamps** are read as UTC: gen 1 stored UTC and an Excel cell has no zone.
- **Text** is copied as typed: an empty or blank cell becomes empty (NULL), nothing is trimmed inside.
- **Calculated numbers are never stored** (D6): the tool writes what gen 1 stored (decisions and observations); the rules are the API's job.
- **Checks made before anything is written** (a failure is a short code, the table, the sheet's own row number and the column, never a value): unique names and keys, every reference points somewhere, "exactly one of" rules, page ranges, a rating's values all there or none, exactly one Current rubric version.

## Seeds: filled in, never duplicated
Recognised the way the golden page counts them: arcs and volumes by number, story periods by sort order, source types by name (case ignored), rubric versions and components by code, the five camps by name, the one settings row.

| Gen 1 | Gen 2 | What happens |
| --- | --- | --- |
| Arc (10) | `core.arc` | Matched by number. The **name is copied** (T1). |
| StoryPeriod (15) | `core.story_period` | Matched by sort order; the kind must equal the seed's. The **name is copied** (T1). |
| SourceType (13) | `core.source_type` | Matched by name. A type gen 2 doesn't know stops the run. |
| Volume (46) | `core.work` + `core.main_volume` + `core.publication`, all seeded | Matched by number. `Pages`, `FirstTextPage` (only when gen 1 has a value), `Notes` go to the work; `Edition` to the volume's own book. The volume's arc must equal the seed's. `CoverFile`: phase 22. |
| RubricVersion (2 or more) | `core.rubric_version` | Matched by code. Gen 1's exact name, status, decimals, calculator, **definition text** and introduced-on replace the seed's (phase 7's decision: v2's text exists only in gen 1). A version the seeds don't have (a Draft) is a new row. A seeded version missing from gen 1 stops the run. |
| RubricComponent (7 or more) | `core.rubric_component` | Matched by version and code; name, range, role, definition and order are gen 1's. A new one is a new row. |
| AppSettings (1) | `core.settings` | The seeded row gets gen 1's values. **Dropped** (D6): the files folder and the two backup folders. `CurrentRubricVersionId`, if present, must be the Current version. |
| (the five camps) | `core.entity` | Found by name and left as they are. |

## Everything else
| Gen 1 | Gen 2 | Rules |
| --- | --- | --- |
| SourceBook | `core.publication` | `Name`, `ReleaseDate`; `VolumeId` → `came_with_volume`; no number (gen 1 had none). The **source type** is decided by T2. A book of kind **MainVolume** is merged into the volume's seeded book (T3) and makes no row. `CoverFile`: phase 22. |
| SideStory | `core.work` (kind `side_story`) + `core.side_story` | `Name` → title (unique ignoring case); `Pages`; `Notes`; the book → `publication_id`; `CreatedAt`/`UpdatedAt` on both rows. On the story: status; `SectionArcId` → `banner_arc`; `SortOrder` → `banner_sort_key`; period (by sort order), placement, safe-after, read-after override (as volume numbers); source type (by name); `FocusNote`, `RatingNote`, `ConfirmedAt`. `CoverFile`: phase 22. **Camp:** a name that is a seeded camp finds it (case ignored); `Other` plus `CampOther` makes or finds a camp entity (T4); `Other` with nothing typed is no camp (counted); any other word stops the run. |
| Character, Location | `core.entity` (kind `character` / `location`) + `core.entity_alias` | `Name` (unique per kind, ignoring case), first volume (number), `Shown` → visibility, `FromMasterList`. **Aliases:** gen 1 kept them as comma-separated text; each piece is trimmed and becomes a row in order. Empty pieces and repeats (case ignored) are dropped and counted. |
| SideStoryCharacter, SideStoryLocation | `core.work_entity` | Story → work, person or place → entity; `Role` (characters only); `Position`. A pair may appear once. |
| Rating | `core.rating` | Story → work; version by gen-1 ID; `RatedOn`; `Notes`. One per story and version. |
| RatingValue | `core.rating_value` | The exact value. Checked, never changed: inside the component's range, at most two decimals, the component belongs to the rating's version, and a rating has **all** its components or **none** (a rating with none is counted). |
| ReadingSession | `core.reading_session` | `Date` → session date; exactly one of volume (→ the volume's seeded work), side story (→ its work) or `OtherTitle` (→ a work of kind `other`, below); pages (`PageTo` ≥ `PageFrom`); `IsEstimated`; `Notes`. **`Kind`:** `ReRead` → `is_reread = true` (any link); `Mainline` must link a volume, `SideContent` a story, `Other` a typed title, or the run stops. **`logged_at`** (T5): gen 1's `CreatedAt` if the sheet has one, otherwise the session's date at 17:00 UTC plus one second per place in that day (by gen-1 ID), which keeps gen 1's order. |
| QueueItem | `core.queue_entry` | Exactly one of volume, story or `CustomTitle` (→ a work of kind `other`). `Position` × 1000 → `sort_key` (gaps, so a move later changes one row). `BridgeLabel` → heading; `PagesOverride`; `Notes`. |
| ChapterMap | `core.chapter_map` | Volume or story → work; neither → **parked** (no work); both stops the run. `IsOn` → `track_chapters`; `ResearchKey` (unique ignoring case); `ResearchName`; `CreatedAt`. |
| ChapterEntry | `core.chapter_part` | `Position`, `Kind`, `Title`, `StartPage`. A number only on a chapter and a label only on an "other" part, or the run stops. |
| SyncRun | `ops.job_run` | `job` = `gen1.sheet.import`, `.push`, `.pull` or `.cutover`; start, finish, status, rows read and written. **The report text is never read** (T6): it becomes "Moved from gen 1 (sync run N)". A run still "Running" in gen 1 becomes failed with its finish set to its start. |
| StoryFile | (phase 22) | Counted; the file's bytes come with phase 22. |
| SheetLink, SheetPullMemory | not moved | No home until the sheet link (phase 69); they stay in the gen-1 backup. Pull's memory holds names in its keys. |
| `__EFMigrationsHistory` | not moved | EF Core's own bookkeeping. |

### Typed titles become works of kind `other`
A session's `OtherTitle` and a queue item's `CustomTitle` each become one work of kind `other`, **one per title** (case and outer spaces ignored, the first spelling kept), shared by every session and queue item that typed it. A typed title that equals a side story's name stays a work of its own (T7) and is counted in the report.

## The decisions (Bobi, 15 Dec 2026)
- **T1. Arc and story-period names are copied** into the seeded rows. The data moves whole; the API's reveal rules (5a) hide an arc's or period's name until its first volume is reached. The repository never holds them.
- **T2. A source book's source type** is the one its stories share. A book with no stories that name a type, or whose stories disagree, takes it from its kind: MainVolume → Included with LN volume; ExVolume → EX volume; Tanpenshuu → Tanpenshuu; BluRay → Blu-ray bonus; MangaVolume → Manga volume bonus; Guidebook → Guidebook / Visual book; Event → Event special; Magazine and Other → Other. The report counts each way.
- **T3. A MainVolume book is merged** into the seeded "Re:Zero Volume N" book: its release date moves over, stories in it point to the seeded book, gen 1's own name for it is not kept.
- **T4. A typed "Other" camp** becomes a camp entity, visibility `met`, no first volume, not from a master list (as the seeded camps are). A typed name equal to an existing camp reuses it.
- **T5. `logged_at`** as above.
- **T6. SyncRun reports are not moved.** `ops.job_run.report` is not filtered by reveal, and gen 1's reports list every change with names. They stay in the gen-1 backup.
- **T7. A typed title that equals a story's name** stays a work of kind `other`.
- **Two choices made while building** (recorded in the phase notes): the tool refuses a branch that holds rows the last move didn't write (so a re-run can't wipe Bobi's own gen-2 edits), with the explicit `--discard-gen2-changes` to allow it on a non-production branch; and it never writes `core.change_log` rows (thousands per run, and an unfiltered place for values).

## Where the API doesn't filter (D8 check)
Gen 1 showed these to Bobi as typed, so nothing becomes newly visible: story names, focus, rating, work, session and queue notes, queue headings, typed titles, typed camps, a volume's edition and notes. Hidden by reveal, as for any row: unmet people and places and their aliases, chapter titles, arc and period names. **Not moved because they would land in an unfiltered place:** SyncRun reports and SheetPullMemory. **To watch in block G:** `chapter_map.research_name` of parked maps is copied; the chapter-map pages must gate it like titles.

## What the report says
One line per gen-1 table: the count in `backup.json`, the count in the Excel download, rows read, where they went, and whether they agree. Then counts of what was made from the rows (aliases dropped, typed camps, parked maps…), then what gen 2 holds after the load against what it should hold. `PASS` only if every number agrees. It is printed, saved to `data/move/report-….txt`, and kept in `ops.job_run.report`. **Counts, codes and table and column names only. Never a cell's value.**

## The gen-1 columns the tool reads
These are gen 1's EF Core names. They are my best reading of `02-data-model.md` until `move inspect` has run on the real Excel download; a column the real file names differently is a one-line fix in `tools/move/src/rezero_move/shape.py` (and here). `|` joins names the tool accepts for one column; `?` after the kind means the column may be empty or missing. Kinds: `id` (a row's own ID), `ref(Table)` (another row's ID), `int`, `dec` (exact decimal), `text`, `date` (no time), `ts` (UTC), `bool`, `enum(name)` (words). A test keeps this block identical to the tool's own list (`move shape` prints it).

```columns
Arc: Id:id Number:int Name:text?
Volume: Id:id Number:int ArcId:ref(Arc) Pages:int? FirstTextPage:int? Edition:text? Notes:text? CoverFile:text?
StoryPeriod: Id:id Name:text? SortOrder:dec Kind:enum(period_kind)
SourceType: Id:id Name:text SortOrder:int?
SourceBook: Id:id Name:text Kind:enum(book_kind) VolumeId:ref(Volume)? ReleaseDate:date? CoverFile:text?
SideStory: Id:id Name:text SectionArcId|ArcId:ref(Arc) SortOrder:dec StoryPeriodId:ref(StoryPeriod)? PlacementVolumeId|PlacementVolume:ref(Volume)? SafeAfterVolumeId|SafeAfterVolume:ref(Volume)? Status:enum(status) Pages:int? SourceTypeId:ref(SourceType)? SourceBookId:ref(SourceBook)? Camp:text? CampOther:text? FocusNote:text? RatingNote:text? Notes:text? ConfirmedAt:ts? CoverFile:text? ReadAroundVolumeId|ReadAroundVolume:ref(Volume)? CreatedAt:ts UpdatedAt:ts
Character: Id:id Name:text Aliases:text? FirstVolumeId|FirstVolume:ref(Volume)? Shown:enum(shown) FromMasterList:bool
Location: Id:id Name:text Aliases:text? FirstVolumeId|FirstVolume:ref(Volume)? Shown:enum(shown) FromMasterList:bool
SideStoryCharacter: SideStoryId:ref(SideStory) CharacterId:ref(Character) Role:enum(role) Position:int
SideStoryLocation: SideStoryId:ref(SideStory) LocationId:ref(Location) Position:int
RubricVersion: Id:id Code:text Name:text Status:enum(rubric_status) ScoreDecimals:int CalculatorKey:enum(calculator) Definition:text? IntroducedOn:date?
RubricComponent: Id:id RubricVersionId:ref(RubricVersion) Code:text Name:text MinValue|Min:dec MaxValue|Max:dec Role:enum(component_role) Definition:text? SortOrder:int
Rating: Id:id SideStoryId:ref(SideStory) RubricVersionId:ref(RubricVersion) RatedOn:date? Notes:text?
RatingValue: RatingId:ref(Rating) RubricComponentId:ref(RubricComponent) Value:dec
ReadingSession: Id:id Date:date Kind:enum(session_kind) VolumeId:ref(Volume)? SideStoryId:ref(SideStory)? OtherTitle:text? PageFrom:int PageTo:int IsEstimated:bool Notes:text? CreatedAt:ts?
QueueItem: Id:id Position:int BridgeLabel:text? VolumeId:ref(Volume)? SideStoryId:ref(SideStory)? CustomTitle:text? PagesOverride:int? Notes:text?
ChapterMap: Id:id VolumeId:ref(Volume)? SideStoryId:ref(SideStory)? IsOn:bool ResearchKey:text ResearchName:text? CreatedAt:ts?
ChapterEntry: ChapterMapId:ref(ChapterMap) Position:int Kind:enum(part_kind) Number:int? Label:text? Title:text? StartPage:int?
AppSettings: StartDate:date PlanningPace:dec? StatsFromDay:int ListDensity:enum(density) DateFormat:text ShowAllCovers:bool EnglishVolumesReleased:int CurrentRubricVersionId:ref(RubricVersion)?
SyncRun: Id:id Direction:enum(direction) StartedAt:ts FinishedAt:ts? Status:enum(run_status) RowsRead:int? RowsWritten:int?
Counted only: StoryFile SheetLink SheetPullMemory __EFMigrationsHistory
```
