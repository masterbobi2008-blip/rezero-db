# 6b. The Google Sheet: the exact layout

Read from the sheet's test copy on 29 Dec 2026 (headers, keys, formats and formulas only; no content is repeated here). `06-sheet-link.md` says what may be written and why; this file says exactly where and how. Gen 1 wrote these tabs, and Bobi's formulas read them by column letter and by key. **Never move, rename, add between or drop a column or a key.** New columns may only be added at the right end.

Locale `bg_BG`, time zone Europe/Sofia. Formulas use `;`.

## The `app_` tabs
Row 1 is the header (frozen). Data starts in row 2. A tab is rewritten in full: what is left below the new data is emptied. Each tab is 5,000 rows by 40 columns.

- **Dates** are real dates (a serial number) with the pattern `d.m.yy`, set again on every push. The text copy beside them is English, `5 Dec 2026`.
- **Numbers** are written unrounded, as numbers, never as text. Work them out exactly (`03`, "Numbers"); only the last step into JSON is a float.
- **An empty value is an empty cell**, never 0, `-` or `null`.
- **Yes or no** is `Yes` / `No` where both are possible, and `Yes` or empty for flags (`Estimated`).
- **Several names** in one cell are joined with `, `.
- **IDs** are gen 2's own, as text (gen 1's were numbers). No formula reads them.

### app_Stories
Banner rows: `Arc 1`, `Arc 2`, … in column A alone, then that arc's stories in Side content's order. **The rows stand exactly as in the Sidecontent tab** (gen 1: 109 of 109 rows the same), because Clean Data reads row by row, rows 2 to 250.

| Col | Header | What |
| --- | --- | --- |
| A | Name | text; also the banner |
| B C D E | Character, World, Reach, Craft | the Current version's parts; empty when unrated |
| F | Score | capped, **unrounded** (up to 4 decimals) |
| G | v2 Score | number. Gen 1 wrote 0 for a story without a v2 rating; gen 2 leaves it **empty** |
| H | Shift | rounded to 2 decimals, Current minus v2; empty when either is missing |
| I | Chronological Placement | `Arc 2.1`, `Arc 3`, `Prequel`, `IF route`, `Between Arc 2 and 3`, or empty |
| J | Reading Placement | `After Volume 6`, or empty |
| K | Worth it | `Yes` / `No`; empty when unscored |
| L | Status | the app's words: `Upcoming`, `Reading`, `Completed`, `Bypassed`, `Dropped` |
| M | Pages | number |
| N | Safe After | text, empty so far |
| O | Read Day (overall) | first session's journey day |
| P | Days Taken | distinct session days |
| Q | Pages / Day | pages read ÷ days taken, 1 decimal |
| R | Source | the source type |
| S | Character / Faction Focus | built from the story's links: main, then supporting characters joined with `, `, then ` \| `, then the camp and the places joined with ` / ` (`Alder, Cassia \| Harbour camp / The Old Lighthouse`). The five fixed camps get ` camp` after the name, the others don't. An empty half and its ` \| ` are left out. Met names only. **Only a story without any link has the typed note.** *Corrected 30 Dec 2026: checked against all 106 stories.* |
| T | Id | |
| U | Arc | number of the banner arc |
| V | Uncapped score | unrounded |
| W | To confirm | `Yes`, or empty when confirmed |
| X | Camp | |
| Y | Main characters | met names only |
| Z | Supporting characters | met names only |
| AA | Locations | met names only |
| AB | Rating note | |
| AC | Notes | |
| AD | Pages read (log) | 0 when never read |
| AE | Pages left | Pages − Pages read, for **every** status; empty when Pages is unknown |

O, P and Q are filled only when the story has sessions.

### app_Ratings
One row per rating and part. Stories in Side content's order, inside a story the versions from old to new (v2, then v3), inside a version its parts in their own order.

A Rating Id · B Story Id · C Story · D Version (`v3`) · E Version status (`Current`, `Archived`, `Draft`) · F Rated on (date) · G Component · H Value · I Score (capped, unrounded, repeated on each row) · J Rated on (text)

### app_Sessions
Oldest first, in the order of the Daily Log. Deleted sessions are left out.

A Id · B Date · C Overall day · D Arc · E Arc day · F Type (`Mainline`, `Side content`) · G Item (`Volume 6`, or the story's name) · H Volume (mainline only) · I Story Id (side stories only) · J Pages from · K Pages to · L Pages read · M Estimated (`Yes` or empty) · N Notes · O Date (text)

Gen 1's log had only those two types. For the others write `Re-read` and `Other`.

### app_Volumes
All 46 volumes by number.

A Volume · B Arc · C Pages (only of volumes reached) · D First text page · E Edition · F Started (day) · G Finished (day) · H Days read · I Pages read · J Pages / Day (1 decimal) · K Notes

### app_Queue
In queue order, finished items included.

A # · B Bridge (the heading) · C Item · D Kind (`Volume`, `Side content`, for typed items `Something else`) · E Volume · F Story Id · G Status (`Finished` for a volume that is done, else the status word) · H Score (unrounded) · I Pages (a volume's counted from its first text page: 272, not 284; *corrected 30 Dec 2026*) · J Pages read · K Pages left (0 when finished) · L Counted (`Yes` / `No`) · M Days needed (unrounded) · N Cumulative days (unrounded) · O Projected day · P Projected date (date) · Q Notes · R Projected date (text)

M to P and R are empty for an item that isn't counted.

### app_Index
One row per name and story: first all `Character` rows, then `Camp`, then `Location`; names A to Z inside a kind, a name's stories A to Z by title. A met name in no story has one row with only A to C. Stories without a camp have no row.

A Kind · B Name · C Aliases (characters only; empty for a camp or a place) · D Story Id · E Story · F Role (`Main` / `Supporting`, characters only)

### app_Meta
Header `Key`, `Value`. **The keys are read by name; every letter counts.** Rows 2 to 19 in this order. Each definition was checked against the other tabs.

| Key | Value |
| --- | --- |
| Pushed at | text, `7 Dec 2026, 15:24` |
| Journey start date | text, `1 Jul 2026` |
| Journey day today | today's journey day |
| Last logged day | the journey day of the latest session |
| Volumes finished | count |
| Last finished volume | highest finished volume |
| Mainline pages read | from the log |
| Average days per volume | days read ÷ finished volumes, over finished volumes |
| Mainline pages per reading day | mainline pages read ÷ distinct days with mainline reading, unrounded |
| Entries | all side stories |
| Entries to confirm | |
| Side pages read | from the log |
| Side pages still to read | **pages left** of Upcoming and Reading stories |
| Still to read, worth it | how many Upcoming and Reading stories have Worth it = Yes |
| Pages in those | the **pages left** of those stories (put right on 31 Dec 2026 by the real sheet) |
| Total pages read | |
| Pages per day | total pages read ÷ journey day today, unrounded (put right on 31 Dec 2026 by the real sheet) |
| Side content share | side pages read ÷ total pages read, as a fraction (0.29…) |

### app_Chapters
One row per part of every map shown.

A Book · B Book type (`Volume`, `Side story`) · C Volume · D Story Id · E Part (its place, 1, 2, 3…) · F Kind (`Prologue`, `Chapter`, `Interlude`, `Epilogue`, `Other`) · G Chapter (its number) · H Name (`Chapter 3`, `Interlude 2`) · I Title (**empty while hidden**) · J Start page · K End page · L Pages · M Pages read (log) · N Reading days · O Pages / Day · P Finished on (date) · Q Map (`Pages to fill in` seen; the app's own words for a finished map) · R Finished on (text)

## Bobi's own tabs
Rows are found by content, never by position. A cell that isn't named here is never written, also not with the same value.

### Daily Log
Headers in row 4, data in rows 5 to 604 (600 rows, because the formulas end there). Oldest first. Written: **A** Date (the cell's own format `dd.MM.yyyy` stays), **C** Item, **D** Type, **E** Pages from, **F** Pages to, **H** Notes. Rows after the last session are emptied in those six columns. **B, G and J to Q are formulas or Bobi's.** More than 600 sessions: write the first 600 and report the rest.

### Mainline Volumes
Header in row 1. Arc rows (`Arc 1`, merged A to G) and `Total` rows stand between the volumes. A volume's row has its number in **A**. Written: **B** Pages and **G** Notes. C to F and every `Total` row are formulas. Volumes 1 to 9 have rows; the others are reported as missing.

### Journey Timeline
Header in row 1. A block's row is found by its words in **A**: `Volume 6`, `Side content after Volume 6`. Written: **B**, the days read in the arc's own count, as text, like `1, 3-4, 7-9`. The rows `Arc 3 · days spent (so far)` and `Arc 3 · overall days (from → to, so far)` are formulas. C to I and N to Q are formulas.

The settings are found by their words in **K**, the value goes into **L**: `Arc 1 length (days)`, `Arc 2 length (days)`, `Arc 3 length so far (days)` (an arc that is over says `length (days)`, the running one `length so far (days)`; match both), and `Total days of the journey so far`. The `Arc N starts after overall day` rows are not written: some are numbers of Bobi's, some formulas.

### Sidecontent
Header in row 1, a banner row per arc (merged A to M). Written, only for rows whose **X** (`App Id`) holds an ID of the app: **L** Status, **O** Read Day, **P** Days Taken, **Q** Pages / Day. X itself is written only when linking by name and after a Pull took a new row.

Read by Pull: A Name, B to E the Current version's parts (found by the header's words), I, J, L, M, N, R, S, X. F, G, H and K are formulas or old values and are never read as input. V1 is a formula.

**In the test copy X holds gen 1's numbers.** They are not gen 2's IDs and are never treated as such: linking by name replaces them.

## What reads the app's tabs
- **Dashboard** B6, B10 to B13, B21, B22, B26, B27, B31: `VLOOKUP("<key>";app_Meta!$A:$B;2;FALSE)` for Last logged day, Volumes finished, Mainline pages read, Average days per volume, Mainline pages per reading day, Side pages read, Side pages still to read, Still to read worth it, Pages in those, Pages per day.
- **Sidecontent** V1 and **Sidecontent v2 archive** S1: Last finished volume.
- **Clean Data** rows 2 to 250: app_Stories A, B, C, D, E, F, G, I, J, K, L, M, O, R, S, by the same row number. An unscored story's F must be empty, not text.
